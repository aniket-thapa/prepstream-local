import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Loader2,
  Plug,
  RefreshCw,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useDisconnectGdriveAccount,
  useGdriveAccounts,
  useGdriveAuthUrl,
  useGdriveConfig,
  useSaveGdriveConfig,
} from '../../api/hooks';
import type { GoogleDriveAccountDto } from '../../api/types';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DriveFolderBrowserModal } from './DriveFolderBrowserModal';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const okay = document.execCommand('copy');
      textarea.remove();
      return okay;
    } catch {
      return false;
    }
  }
}

export function GoogleDriveSettingsSection() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [setupOpen, setSetupOpen] = useState(true);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [callbackNotice, setCallbackNotice] = useState<'connected' | 'error' | null>(null);
  const [browserAccount, setBrowserAccount] = useState<GoogleDriveAccountDto | null>(null);
  const [accountToDisconnect, setAccountToDisconnect] = useState<GoogleDriveAccountDto | null>(
    null,
  );

  const configQuery = useGdriveConfig();
  const accountsQuery = useGdriveAccounts();
  const saveConfig = useSaveGdriveConfig();
  const authUrl = useGdriveAuthUrl();
  const disconnectAccount = useDisconnectGdriveAccount();

  const config = configQuery.data;
  const accounts = accountsQuery.data ?? [];
  const redirectUri =
    config?.redirectUri ??
    `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3456'}/api/gdrive/callback`;
  const authPending = saveConfig.isPending || authUrl.isPending;

  useEffect(() => {
    if (config && !config.configured) {
      setSetupOpen(true);
    }
  }, [config?.configured]); // eslint-disable-line react-hooks/exhaustive-deps

  const gdriveStatus = searchParams.get('gdrive');
  useEffect(() => {
    if (gdriveStatus !== 'connected' && gdriveStatus !== 'error') {
      return;
    }
    setCallbackNotice(gdriveStatus);
    if (gdriveStatus === 'connected') {
      void queryClient.invalidateQueries({ queryKey: ['gdrive-accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['sync-status'] });
    }
    const next = new URLSearchParams(searchParams);
    next.delete('gdrive');
    setSearchParams(next, { replace: true });
    // Only react to the callback query parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gdriveStatus]);

  const handleCopyRedirect = async () => {
    const okay = await copyToClipboard(redirectUri);
    setCopyState(okay ? 'copied' : 'failed');
    window.setTimeout(() => setCopyState('idle'), 2000);
  };

  const requestAuthUrl = () => {
    setAuthError(null);
    authUrl.mutate(undefined, {
      onSuccess: (data) => {
        window.location.assign(data.url);
      },
      onError: (error) => {
        setAuthError(error instanceof Error ? error.message : 'Unable to start Google sign-in.');
      },
    });
  };

  const handleConnect = () => {
    setAuthError(null);
    const trimmedId = clientId.trim();
    const trimmedSecret = clientSecret.trim();

    if (trimmedId || trimmedSecret) {
      if (!trimmedId || !trimmedSecret) {
        setAuthError(
          'Enter both Client ID and Client Secret, or leave both blank to use saved credentials.',
        );
        return;
      }
      saveConfig.mutate(
        { clientId: trimmedId, clientSecret: trimmedSecret },
        {
          onSuccess: () => {
            setClientSecret('');
            requestAuthUrl();
          },
          onError: (error) => {
            setAuthError(
              error instanceof Error ? error.message : 'Unable to save OAuth credentials.',
            );
          },
        },
      );
      return;
    }

    if (!config?.configured) {
      setAuthError('Enter your Google OAuth Client ID and Client Secret first.');
      return;
    }
    requestAuthUrl();
  };

  const handleConfirmDisconnect = () => {
    if (!accountToDisconnect) {
      return;
    }
    disconnectAccount.mutate(
      { accountId: accountToDisconnect.id },
      {
        onSuccess: () => {
          setAccountToDisconnect(null);
        },
      },
    );
  };

  const handleCancelDisconnect = () => {
    disconnectAccount.reset();
    setAccountToDisconnect(null);
  };

  const displayedError =
    authError ?? (authUrl.error instanceof Error ? authUrl.error.message : null);

  return (
    <section className="mt-8 rounded-xl border border-border-subtle bg-bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
            <Cloud className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text-primary">Google Drive (Optional)</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-text-secondary">
              Connect read-only access to browse and sync only the specific Drive folders you
              choose. Local folders keep working offline and no Drive files are ever modified.
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-bg-elevated px-2.5 py-1 text-[11px] font-medium text-text-secondary">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              config?.configured ? 'bg-status-complete' : 'bg-text-muted'
            }`}
            aria-hidden="true"
          />
          {config?.configured ? 'OAuth configured' : 'Setup required'}
        </span>
      </div>

      {callbackNotice && (
        <div
          className={`mt-4 flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs ${
            callbackNotice === 'connected'
              ? 'border-status-complete/40 bg-status-complete/10 text-status-complete'
              : 'border-status-danger/40 bg-status-danger/10 text-status-danger'
          }`}
        >
          <span className="flex items-start gap-2">
            {callbackNotice === 'connected' ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {callbackNotice === 'connected'
              ? 'Google Drive connected. You can now add a Drive folder.'
              : 'Google Drive connection failed. Check your OAuth credentials and try again.'}
          </span>
          <button
            type="button"
            onClick={() => setCallbackNotice(null)}
            aria-label="Dismiss Google Drive status message"
            className="shrink-0 rounded p-0.5 opacity-80 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border-subtle bg-bg-base/50">
        <button
          type="button"
          onClick={() => setSetupOpen((value) => !value)}
          aria-expanded={setupOpen}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left"
        >
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-text-primary">
            {setupOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
            )}
            OAuth Setup
          </span>
          <span className="truncate font-mono text-[11px] text-text-muted">
            {config?.clientIdMasked ? `Client ID: ${config.clientIdMasked}` : 'Client ID not saved'}
          </span>
        </button>

        {setupOpen && (
          <div className="space-y-3.5 border-t border-border-subtle px-3.5 py-3.5">
            <div>
              <p className="text-xs font-medium text-text-secondary">Authorized Redirect URI</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-2.5 py-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-text-primary">
                  {redirectUri}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyRedirect()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated px-2 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                >
                  {copyState === 'copied' ? (
                    <Check className="h-3 w-3 text-status-complete" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy'}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-text-muted">
                Add this exact URI to your Google Cloud OAuth 2.0 Web application client, then
                paste its Client ID and Client Secret below.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="gdrive-client-id"
                  className="block text-xs font-medium text-text-secondary"
                >
                  Client ID
                </label>
                <input
                  id="gdrive-client-id"
                  type="text"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={
                    config?.configured
                      ? `Saved: ${config.clientIdMasked}`
                      : 'Google OAuth Client ID'
                  }
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>
              <div>
                <label
                  htmlFor="gdrive-client-secret"
                  className="block text-xs font-medium text-text-secondary"
                >
                  Client Secret
                </label>
                <input
                  id="gdrive-client-secret"
                  type="password"
                  value={clientSecret}
                  onChange={(event) => setClientSecret(event.target.value)}
                  autoComplete="new-password"
                  placeholder={config?.configured ? 'Saved (enter to replace)' : 'Google OAuth Client Secret'}
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleConnect}
                disabled={authPending}
                className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {authPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plug className="h-4 w-4" aria-hidden="true" />
                )}
                Connect Google Drive
              </button>
              {config?.configured && (
                <span className="text-[11px] text-text-muted">
                  Leave both fields blank to use saved credentials.
                </span>
              )}
            </div>

            {configQuery.isError && (
              <p className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                {configQuery.error instanceof Error
                  ? configQuery.error.message
                  : 'Unable to load Google Drive configuration.'}
              </p>
            )}
            {displayedError && (
              <p className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                {displayedError}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Connected Accounts</h3>
            <p className="mt-0.5 text-[11px] text-text-secondary">
              Tokens stay on this machine and are never returned by the API.
            </p>
          </div>
          {accountsQuery.isFetching && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-text-muted" aria-hidden="true" />
          )}
        </div>

        <div className="mt-3 space-y-2.5">
          {accountsQuery.isLoading && (
            <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-bg-base/40 p-3.5">
              <div className="h-9 w-9 animate-pulse rounded-lg bg-bg-elevated" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-bg-elevated" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
              </div>
            </div>
          )}

          {accountsQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
              <span>
                {accountsQuery.error instanceof Error
                  ? accountsQuery.error.message
                  : 'Unable to load Google Drive accounts.'}
              </span>
              <button
                type="button"
                onClick={() => void accountsQuery.refetch()}
                className="rounded-md border border-status-danger/40 px-2.5 py-1 font-medium hover:bg-status-danger/15"
              >
                Retry
              </button>
            </div>
          )}

          {!accountsQuery.isLoading && !accountsQuery.isError && accounts.length === 0 && (
            <div className="rounded-xl border border-dashed border-border-subtle bg-bg-base/40 px-4 py-6 text-center">
              <p className="text-sm font-medium text-text-secondary">
                No Google Drive account connected
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Local study remains 100% offline. Connect Drive only if you want to stream selected
                cloud folders.
              </p>
            </div>
          )}

          {accounts.map((account) => (
            <article
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-base/40 p-3.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-text-primary">
                      {account.displayName || account.email}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        account.isConnected
                          ? 'bg-status-complete/10 text-status-complete'
                          : 'bg-status-warning/10 text-status-warning'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          account.isConnected ? 'bg-status-complete' : 'bg-status-warning'
                        }`}
                        aria-hidden="true"
                      />
                      {account.isConnected ? 'Connected' : 'Reconnect Required'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-xs text-text-secondary">
                    {account.email}
                  </p>
                  <p className="mt-1 text-[11px] text-text-muted">
                    <span className="font-mono tabular-nums">{account.rootCount}</span>{' '}
                    {account.rootCount === 1 ? 'Drive folder' : 'Drive folders'} registered
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {!account.isConnected ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      if (config?.configured) {
                        requestAuthUrl();
                      } else {
                        setSetupOpen(true);
                        setAuthError(
                          'Re-enter your Google OAuth credentials above, then click Connect Google Drive.',
                        );
                      }
                    }}
                    disabled={authPending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-status-warning/50 bg-status-warning/10 px-2.5 py-1.5 text-xs font-medium text-status-warning transition-colors hover:bg-status-warning/20 disabled:opacity-60"
                  >
                    {authPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Reconnect Google Drive
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBrowserAccount(account)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Drive Folder
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    disconnectAccount.reset();
                    setAccountToDisconnect(account);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-status-danger/50 hover:bg-status-danger/10 hover:text-status-danger"
                >
                  <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                  Disconnect
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      <DriveFolderBrowserModal
        open={browserAccount !== null}
        accountId={browserAccount?.id ?? null}
        accountEmail={browserAccount?.email}
        onClose={() => setBrowserAccount(null)}
      />

      <ConfirmDialog
        open={accountToDisconnect !== null}
        title="Disconnect Google Drive account?"
        description={
          accountToDisconnect ? (
            <>
              <span className="font-medium text-text-primary">
                {accountToDisconnect.displayName || accountToDisconnect.email}
              </span>{' '}
              will be disconnected from PrepStream. Your indexed Drive playlists, progress, and
              notes stay in the database and remain searchable offline. No files in Google Drive
              are ever touched.
            </>
          ) : null
        }
        confirmLabel={disconnectAccount.isPending ? 'Disconnecting...' : 'Disconnect Account'}
        pending={disconnectAccount.isPending}
        errorMessage={
          disconnectAccount.error instanceof Error ? disconnectAccount.error.message : null
        }
        onCancel={handleCancelDisconnect}
        onConfirm={handleConfirmDisconnect}
      />
    </section>
  );
}
