import { useEffect, useState } from 'react';
import { Check, Copy, Monitor, QrCode, Wifi, X } from 'lucide-react';
import { useHealth } from '../../api/hooks';

interface LanShareQrModalProps {
  open: boolean;
  onClose: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to a temporary textarea below.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}

export function LanShareQrModal({ open, onClose }: LanShareQrModalProps) {
  const [copied, setCopied] = useState(false);
  const healthQuery = useHealth();
  const health = healthQuery.data;
  const lanUrl = health?.lanUrl ?? null;

  useEffect(() => {
    if (!open) {
      return;
    }
    setCopied(false);
    void healthQuery.refetch();
    // Refresh only when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const handleCopy = async () => {
    if (!lanUrl) {
      return;
    }
    const ok = await copyText(lanUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close LAN share dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="LAN sharing"
        className="relative flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold text-text-primary">
              <Wifi className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Share on Local Wi-Fi
            </h2>
            <p className="pt-1 text-xs text-text-secondary">
              Scan the QR code on a phone or tablet connected to the same network.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close LAN share dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {healthQuery.isLoading ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <div className="h-48 w-48 animate-pulse rounded-xl bg-bg-hover" />
              <div className="h-4 w-40 animate-pulse rounded bg-bg-hover" />
            </div>
          ) : lanUrl ? (
            <>
              <div className="flex justify-center">
                {health?.qrDataUrl ? (
                  <img
                    src={health.qrDataUrl}
                    alt={`QR code for ${lanUrl}`}
                    width={224}
                    height={224}
                    className="h-56 w-56 rounded-xl border border-border-subtle bg-text-primary p-2"
                  />
                ) : (
                  <div className="flex h-56 w-56 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-subtle bg-bg-surface text-text-muted">
                    <QrCode className="h-10 w-10" aria-hidden="true" />
                    <span className="text-xs">QR unavailable</span>
                  </div>
                )}
              </div>

              <div className="mt-5 rounded-xl border border-border-subtle bg-bg-surface p-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                  LAN URL
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <a
                    href={lanUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate font-mono text-sm text-accent-primary hover:text-accent-hover"
                  >
                    {lanUrl}
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    aria-label="Copy LAN URL"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-status-complete" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-text-secondary">
                Phones and tablets on the same Wi-Fi or hotspot can open this link to stream
                lectures, read PDFs, and keep separate profiles. The server stays on this machine.
              </p>
            </>
          ) : (
            <div className="rounded-xl border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-xs leading-relaxed text-status-warning">
              No LAN IPv4 address detected. Connect this computer to Wi-Fi or a hotspot, then reopen
              this dialog.
            </div>
          )}

          <div className="mt-4 flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-xs text-text-secondary">
            <Monitor className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-mono">
              This computer: {health?.localUrl ?? `http://localhost:${health?.port ?? 3456}`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
