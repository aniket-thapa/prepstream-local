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
  RefreshCw,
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
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DropdownMenu } from '../ui/DropdownMenu';
import { Input } from '../ui/Input';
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
  const [setupOpen, setSetupOpen] = useState(false);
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
    if (config) {
      setSetupOpen(!config.configured);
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
    <section aria-label="Google Drive">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-text-secondary">
          Read-only access to selected Drive folders. Local folders keep working offline.
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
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
          className={`mt-4 flex items-start justify-between gap-3 text-xs ${
            callbackNotice === 'connected' ? 'text-status-complete' : 'text-status-danger'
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

      <div className="mt-4 border-y border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
          <button
            type="button"
            onClick={() => setSetupOpen((value) => !value)}
            aria-expanded={setupOpen}
            className="inline-flex items-center gap-2 text-sm font-medium text-text-primary"
          >
            {setupOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
            )}
            OAuth setup
          </button>
          <div className="flex min-w-0 items-center gap-3">
            {config?.configured && (
              <span className="truncate font-mono text-[11px] text-text-muted">
                {config.clientIdMasked || 'Client ID saved'}
              </span>
            )}
            {config?.configured && !setupOpen && (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="shrink-0 text-xs font-medium text-accent-primary transition-colors hover:text-accent-hover"
              >
                Edit credentials
              </button>
            )}
          </div>
        </div>

        {setupOpen && (
          <div className="space-y-4 border-t border-[var(--border-subtle)] py-4">
            <div>
              <p className="text-xs font-medium text-text-secondary">Authorized redirect URI</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-bg-surface px-3 py-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-text-primary">
                  {redirectUri}
                </code>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleCopyRedirect()}
                  className="h-7 px-2 text-[11px]"
                >
                  {copyState === 'copied' ? (
                    <Check className="h-3 w-3 text-status-complete" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy'}
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-text-muted">
                Add this exact URI to your Google Cloud OAuth 2.0 Web application client, then paste
                its Client ID and Client Secret below.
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
                <Input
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
                  className="mt-1.5 h-9 font-mono text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="gdrive-client-secret"
                  className="block text-xs font-medium text-text-secondary"
                >
                  Client Secret
                </label>
                <Input
                  id="gdrive-client-secret"
                  type="password"
                  value={clientSecret}
                  onChange={(event) => setClientSecret(event.target.value)}
                  autoComplete="new-password"
                  placeholder={
                    config?.configured ? 'Saved (enter to replace)' : 'Google OAuth Client Secret'
                  }
                  className="mt-1.5 h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                variant="primary"
                onClick={handleConnect}
                loading={authPending}
              >
                Connect Google Drive
              </Button>
              {config?.configured && (
                <span className="text-[11px] text-text-muted">
                  Leave both fields blank to use saved credentials.
                </span>
              )}
            </div>

            {configQuery.isError && (
              <p className="text-xs text-status-danger">
                {configQuery.error instanceof Error
                  ? configQuery.error.message
                  : 'Unable to load Google Drive configuration.'}
              </p>
            )}
            {displayedError && <p className="text-xs text-status-danger">{displayedError}</p>}
          </div>
        )}
      </div>

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text-primary">Connected accounts</h2>
          {accountsQuery.isFetching && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-text-muted" aria-hidden="true" />
          )}
        </div>
        <p className="mt-0.5 text-xs text-text-secondary">
          Tokens stay on this machine and are never returned by the API.
        </p>

        <div className="mt-3">
          {accountsQuery.isLoading && (
            <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              <div className="flex items-center gap-3 py-4">
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 animate-pulse rounded bg-bg-elevated" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
                </div>
              </div>
            </div>
          )}

          {accountsQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-status-danger/30 py-3 text-xs text-status-danger">
              <span>
                {accountsQuery.error instanceof Error
                  ? accountsQuery.error.message
                  : 'Unable to load Google Drive accounts.'}
              </span>
              <Button size="sm" variant="secondary" onClick={() => void accountsQuery.refetch()}>
                Retry
              </Button>
            </div>
          )}

          {!accountsQuery.isLoading && !accountsQuery.isError && accounts.length === 0 && (
            <p className="border-y border-[var(--border-subtle)] py-8 text-center text-sm text-text-secondary">
              No Google Drive account connected.
            </p>
          )}

          {accounts.length > 0 && (
            <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {accounts.map((account) => (
                <li
                  key={account.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-text-primary">
                        {account.displayName || account.email}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs ${
                          account.isConnected ? 'text-status-complete' : 'text-status-warning'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            account.isConnected ? 'bg-status-complete' : 'bg-status-warning'
                          }`}
                          aria-hidden="true"
                        />
                        {account.isConnected ? 'Connected' : 'Reconnect required'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-xs text-text-secondary">
                      {account.email}
                    </p>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      <span className="font-mono tabular-nums">{account.rootCount}</span>{' '}
                      {account.rootCount === 1 ? 'Drive folder' : 'Drive folders'} registered
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!account.isConnected ? (
                      <Button
                        size="sm"
                        variant="secondary"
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
                        loading={authPending}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reconnect
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setBrowserAccount(account)}
                      >
                        <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                        Add Drive folder
                      </Button>
                    )}
                    <DropdownMenu
                      ariaLabel={`Account actions for ${account.email}`}
                      items={[
                        {
                          label: 'Disconnect',
                          icon: Unplug,
                          danger: true,
                          onSelect: () => {
                            disconnectAccount.reset();
                            setAccountToDisconnect(account);
                          },
                        },
                      ]}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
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
