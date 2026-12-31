import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PORT, REPO_ROOT } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const STATE_TTL_MS = 10 * 60 * 1000;
const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const AUTH_REQUEST_TIMEOUT_MS = 10_000;

export interface OAuthCredentials {
  configured: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface PublicOAuthConfig {
  configured: boolean;
  clientIdMasked: string;
  redirectUri: string;
}

export interface PublicDriveAccount {
  id: string;
  email: string;
  displayName: string;
  isConnected: boolean;
  rootCount?: number;
  createdAt: string;
  updatedAt: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GoogleUserInfoResponse {
  email?: string;
  name?: string;
  sub?: string;
}

const oauthStates = new Map<string, number>();
const refreshPromises = new Map<string, Promise<string>>();

let dotEnvCache: Record<string, string> | null = null;

function readDotEnv(): Record<string, string> {
  if (dotEnvCache) {
    return dotEnvCache;
  }
  const parsed: Record<string, string> = {};
  try {
    const content = fs.readFileSync(path.join(REPO_ROOT, '.env'), 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) {
        continue;
      }
      const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
      const separator = normalized.indexOf('=');
      if (separator <= 0) {
        continue;
      }
      const key = normalized.slice(0, separator).trim();
      let value = normalized.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key) {
        parsed[key] = value;
      }
    }
  } catch {
    // .env is optional; missing file falls through to empty values.
  }
  dotEnvCache = parsed;
  return parsed;
}

function envValue(key: string): string {
  const direct = process.env[key]?.trim();
  if (direct) {
    return direct;
  }
  return readDotEnv()[key]?.trim() ?? '';
}

export function getRedirectUri(): string {
  return `http://localhost:${PORT}/api/gdrive/callback`;
}

export function getClientOrigin(): string {
  const origin = envValue('CLIENT_ORIGIN');
  return origin ? origin.replace(/\/$/, '') : '';
}

export async function getOAuthCredentials(): Promise<OAuthCredentials> {
  const row = await prisma.googleOAuthConfig.findUnique({ where: { id: 'singleton' } });
  const clientId = row?.clientId.trim() || envValue('GOOGLE_CLIENT_ID');
  const clientSecret = row?.clientSecret.trim() || envValue('GOOGLE_CLIENT_SECRET');
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri: getRedirectUri(),
  };
}

function maskClientId(clientId: string): string {
  const trimmed = clientId.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.length <= 8) {
    return '••••••••';
  }
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

export async function getPublicOAuthConfig(): Promise<PublicOAuthConfig> {
  const credentials = await getOAuthCredentials();
  return {
    configured: credentials.configured,
    clientIdMasked: maskClientId(credentials.clientId),
    redirectUri: credentials.redirectUri,
  };
}

export async function saveOAuthConfig(
  clientId: string,
  clientSecret: string,
): Promise<PublicOAuthConfig> {
  await prisma.googleOAuthConfig.upsert({
    where: { id: 'singleton' },
    update: {
      clientId: clientId.trim(),
      clientSecret: clientSecret.trim(),
    },
    create: {
      id: 'singleton',
      clientId: clientId.trim(),
      clientSecret: clientSecret.trim(),
    },
  });
  return getPublicOAuthConfig();
}

function pruneExpiredStates(now: number): void {
  for (const [state, createdAt] of oauthStates) {
    if (now - createdAt > STATE_TTL_MS) {
      oauthStates.delete(state);
    }
  }
}

export function createOAuthState(): string {
  const now = Date.now();
  pruneExpiredStates(now);
  const state = randomBytes(24).toString('hex');
  oauthStates.set(state, now);
  return state;
}

export function consumeOAuthState(state: string): boolean {
  const now = Date.now();
  pruneExpiredStates(now);
  const createdAt = oauthStates.get(state);
  if (createdAt === undefined) {
    return false;
  }
  oauthStates.delete(state);
  return now - createdAt <= STATE_TTL_MS;
}

export async function buildGoogleAuthUrl(): Promise<string> {
  const credentials = await getOAuthCredentials();
  if (!credentials.configured) {
    throw new HttpError(400, 'Google OAuth is not configured');
  }

  const existingRefresh = await prisma.googleDriveAccount.findFirst({
    where: { isConnected: true, refreshToken: { not: '' } },
    select: { id: true },
  });
  const prompt = existingRefresh ? 'select_account' : 'consent';

  const params = new URLSearchParams({
    client_id: credentials.clientId,
    redirect_uri: credentials.redirectUri,
    response_type: 'code',
    scope: GOOGLE_DRIVE_SCOPES.join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt,
    state: createOAuthState(),
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

async function readJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function exchangeCodeForToken(
  code: string,
  credentials: OAuthCredentials,
): Promise<GoogleTokenResponse> {
  let response: Response;
  try {
    response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        redirect_uri: credentials.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(503, 'Unable to reach Google OAuth servers');
  }

  const payload = await readJsonSafely<GoogleTokenResponse>(response);
  if (!response.ok || !payload?.access_token) {
    throw new HttpError(
      502,
      `Google token exchange failed${payload?.error ? `: ${payload.error}` : ''}`,
    );
  }
  return payload;
}

async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfoResponse> {
  let response: Response;
  try {
    response = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(503, 'Unable to reach Google user info service');
  }

  const payload = await readJsonSafely<GoogleUserInfoResponse>(response);
  if (!response.ok || !payload?.email) {
    throw new HttpError(502, 'Unable to read Google account profile');
  }
  return payload;
}

function toPublicAccount(
  account: {
    id: string;
    email: string;
    displayName: string;
    isConnected: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  rootCount?: number,
): PublicDriveAccount {
  return {
    id: account.id,
    email: account.email,
    displayName: account.displayName,
    isConnected: account.isConnected,
    ...(rootCount !== undefined ? { rootCount } : {}),
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}

export async function handleOAuthCallback(code: string): Promise<PublicDriveAccount> {
  const credentials = await getOAuthCredentials();
  if (!credentials.configured) {
    throw new HttpError(400, 'Google OAuth is not configured');
  }

  const tokens = await exchangeCodeForToken(code, credentials);
  const accessToken = tokens.access_token;
  if (!accessToken) {
    throw new HttpError(502, 'Google token exchange returned no access token');
  }

  const profile = await fetchGoogleUserInfo(accessToken);
  const email = profile.email?.trim();
  if (!email) {
    throw new HttpError(502, 'Google account email is unavailable');
  }

  const existing = await prisma.googleDriveAccount.findUnique({ where: { email } });
  const refreshToken = tokens.refresh_token || existing?.refreshToken || '';
  if (!refreshToken) {
    throw new HttpError(
      502,
      'Google did not return a refresh token. Revoke access and try connecting again.',
    );
  }

  const expiresInSec =
    typeof tokens.expires_in === 'number' && tokens.expires_in > 0 ? tokens.expires_in : 3600;
  const tokenExpiry = new Date(Date.now() + expiresInSec * 1000);
  const displayName = profile.name?.trim() || existing?.displayName || email;

  const account = await prisma.googleDriveAccount.upsert({
    where: { email },
    update: {
      displayName,
      accessToken,
      ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
      tokenExpiry,
      isConnected: true,
    },
    create: {
      email,
      displayName,
      accessToken,
      refreshToken,
      tokenExpiry,
      isConnected: true,
    },
  });

  return toPublicAccount(account);
}

async function performTokenRefresh(accountId: string): Promise<string> {
  const credentials = await getOAuthCredentials();
  if (!credentials.configured) {
    throw new HttpError(400, 'Google OAuth is not configured');
  }

  const account = await prisma.googleDriveAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new HttpError(404, 'Google Drive account not found');
  }
  if (!account.isConnected) {
    throw new HttpError(401, 'Google Drive account is disconnected. Reconnect Google Drive.');
  }
  if (!account.refreshToken) {
    await prisma.googleDriveAccount.update({
      where: { id: account.id },
      data: { isConnected: false },
    });
    throw new HttpError(401, 'Google Drive connection expired. Reconnect Google Drive.');
  }

  let response: Response;
  try {
    response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        refresh_token: account.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(503, 'Unable to reach Google OAuth servers');
  }

  const payload = await readJsonSafely<GoogleTokenResponse>(response);
  if (!response.ok || !payload?.access_token) {
    if (payload?.error === 'invalid_grant') {
      await prisma.googleDriveAccount.update({
        where: { id: account.id },
        data: { isConnected: false },
      });
      throw new HttpError(401, 'Google Drive connection expired. Reconnect Google Drive.');
    }
    throw new HttpError(
      502,
      `Failed to refresh Google Drive access token${payload?.error ? `: ${payload.error}` : ''}`,
    );
  }

  const accessToken = payload.access_token;
  const expiresInSec =
    typeof payload.expires_in === 'number' && payload.expires_in > 0 ? payload.expires_in : 3600;
  const tokenExpiry = new Date(Date.now() + expiresInSec * 1000);

  await prisma.googleDriveAccount.update({
    where: { id: account.id },
    data: {
      accessToken,
      tokenExpiry,
      ...(payload.refresh_token ? { refreshToken: payload.refresh_token } : {}),
    },
  });

  return accessToken;
}

/**
 * Returns a valid access token, refreshing with a per-account shared Promise
 * when expiry is within 5 minutes. Concurrent Range requests coalesce onto one
 * refresh call so Google is never hit with parallel refresh requests.
 */
export async function getAccessToken(
  accountId: string,
  options: { forceRefresh?: boolean } = {},
): Promise<string> {
  const account = await prisma.googleDriveAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new HttpError(404, 'Google Drive account not found');
  }
  if (!account.isConnected) {
    throw new HttpError(401, 'Google Drive account is disconnected. Reconnect Google Drive.');
  }

  const expiresAt = account.tokenExpiry.getTime();
  if (!options.forceRefresh && expiresAt - Date.now() > REFRESH_MARGIN_MS) {
    return account.accessToken;
  }

  const inFlight = refreshPromises.get(accountId);
  if (inFlight) {
    return inFlight;
  }

  let refreshPromise: Promise<string>;
  refreshPromise = performTokenRefresh(accountId).finally(() => {
    if (refreshPromises.get(accountId) === refreshPromise) {
      refreshPromises.delete(accountId);
    }
  });
  refreshPromises.set(accountId, refreshPromise);
  return refreshPromise;
}

export async function listDriveAccounts(): Promise<PublicDriveAccount[]> {
  const accounts = await prisma.googleDriveAccount.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      _count: { select: { rootFolders: { where: { isRemoved: false } } } },
    },
  });
  return accounts.map((account) => toPublicAccount(account, account._count.rootFolders));
}

export async function disconnectDriveAccount(
  accountId: string,
  removeRoots: boolean,
): Promise<{ disconnected: boolean; rootsRemoved: number }> {
  const account = await prisma.googleDriveAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new HttpError(404, 'Google Drive account not found');
  }

  if (!removeRoots) {
    await prisma.googleDriveAccount.update({
      where: { id: account.id },
      data: { isConnected: false },
    });
    return { disconnected: true, rootsRemoved: 0 };
  }

  const roots = await prisma.rootFolder.findMany({
    where: { driveAccountId: account.id },
    select: { id: true },
  });
  const rootIds = roots.map((root) => root.id);
  await prisma.$transaction([
    ...(rootIds.length > 0
      ? [
          prisma.playlist.updateMany({
            where: { rootFolderId: { in: rootIds } },
            data: { isOnline: false },
          }),
        ]
      : []),
    prisma.rootFolder.updateMany({
      where: { driveAccountId: account.id },
      data: { isRemoved: true, isOnline: false, driveAccountId: null },
    }),
    prisma.googleDriveAccount.delete({ where: { id: account.id } }),
  ]);
  refreshPromises.delete(account.id);
  return { disconnected: true, rootsRemoved: roots.length };
}
