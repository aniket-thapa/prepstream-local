import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Zap } from 'lucide-react';
import { formatSpeed } from '../../utils/format';

export interface SilenceSettingsView {
  enabled: boolean;
  skipSpeed: number;
  thresholdDb: number;
  minSilenceMs: number;
  globalThresholdDb: number;
  playlistThresholdDb: number | null;
}

export interface SilenceSettingsPatch {
  enabled?: boolean;
  skipSpeed?: number;
  thresholdDb?: number;
  minSilenceMs?: number;
  playlistOverride?: boolean;
}

interface DynamicSpeedPopoverProps {
  settings: SilenceSettingsView;
  baseSpeed: number;
  isSkipping: boolean;
  sessionSavedSec: number;
  getLiveDb: () => number;
  onChange: (patch: SilenceSettingsPatch) => void;
  onOpenChange?: (open: boolean) => void;
}

const MIC_PRESETS = [
  { label: 'Quiet Mic', db: -42 },
  { label: 'Balanced', db: -35 },
  { label: 'Noisy Room', db: -28 },
] as const;

const METER_MIN_DB = -60;
const METER_MAX_DB = 0;

function formatSavedDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  }
  return `${secs}s`;
}

export function DynamicSpeedPopover({
  settings,
  baseSpeed,
  isSkipping,
  sessionSavedSec,
  getLiveDb,
  onChange,
  onOpenChange,
}: DynamicSpeedPopoverProps) {
  const [open, setOpen] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const meterFillRef = useRef<HTMLDivElement>(null);
  const meterTextRef = useRef<HTMLSpanElement>(null);

  const effectiveSkipSpeed = Math.min(4, Math.max(settings.skipSpeed, baseSpeed));

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;
      if (!trigger || !popover) {
        return;
      }

      const margin = 12;
      const gap = 8;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      const triggerRect = trigger.getBoundingClientRect();
      const popoverRect = popover.getBoundingClientRect();
      const availableAbove = Math.max(0, triggerRect.top - gap - margin);
      const availableBelow = Math.max(0, viewportHeight - triggerRect.bottom - gap - margin);
      const placeAbove =
        availableAbove >= popover.scrollHeight || availableAbove >= availableBelow;
      const availableHeight = Math.max(64, placeAbove ? availableAbove : availableBelow);
      const height = Math.min(popover.scrollHeight, availableHeight);
      const top = placeAbove
        ? Math.max(margin, triggerRect.top - gap - height)
        : Math.min(viewportHeight - margin - height, triggerRect.bottom + gap);
      const left = Math.min(
        Math.max(margin, triggerRect.right - popoverRect.width),
        viewportWidth - margin - popoverRect.width,
      );

      setPopoverPosition({ top, left, maxHeight: availableHeight });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [open, settings.playlistThresholdDb]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  // 60fps dB meter only while the popover is open; updates DOM directly so the
  // player tree does not re-render on every animation frame.
  useEffect(() => {
    if (!open) {
      return;
    }
    let frameId = 0;
    const threshold = settings.thresholdDb;
    const renderFrame = () => {
      const db = getLiveDb();
      const clamped = Math.min(METER_MAX_DB, Math.max(METER_MIN_DB, db));
      const percent = ((clamped - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB)) * 100;
      const fill = meterFillRef.current;
      if (fill) {
        fill.style.width = `${percent}%`;
        fill.style.backgroundColor =
          db >= threshold ? 'var(--status-complete)' : '#4B5563';
      }
      const text = meterTextRef.current;
      if (text) {
        text.textContent = db <= -99 ? '−∞ dB' : `${db.toFixed(1)} dB`;
      }
      frameId = window.requestAnimationFrame(renderFrame);
    };
    frameId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(frameId);
  }, [open, getLiveDb, settings.thresholdDb]);

  const thresholdPercent =
    ((Math.min(METER_MAX_DB, Math.max(METER_MIN_DB, settings.thresholdDb)) - METER_MIN_DB) /
      (METER_MAX_DB - METER_MIN_DB)) *
    100;

  const buttonColor = isSkipping
    ? 'bg-status-complete/20 text-status-complete'
    : settings.enabled
      ? 'bg-accent-primary/20 text-accent-primary'
      : 'text-[#9CA3AF] hover:bg-white/15 hover:text-white';

  return (
    <div ref={rootRef} className="relative flex items-center gap-1" data-player-control>
      {sessionSavedSec >= 10 && (
        <span
          className="hidden items-center rounded-full border border-status-complete/35 bg-status-complete/15 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-status-complete sm:inline-flex"
          title="Time saved by Smart Silence Skipping this session"
        >
          Saved {formatSavedDuration(sessionSavedSec)}
        </span>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setPopoverPosition(null);
          setOpen((value) => !value);
        }}
        title="Smart Silence Skipping (D)"
        aria-label={
          settings.enabled
            ? `Smart Silence Skipping on${isSkipping ? `, skipping at ${formatSpeed(effectiveSkipSpeed)}` : ''}`
            : 'Smart Silence Skipping off'
        }
        aria-expanded={open}
        className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary ${
          open ? 'bg-white/20 text-white' : buttonColor
        } ${isSkipping ? 'animate-pulse' : ''}`}
      >
        <Zap
          className="h-4 w-4"
          fill={settings.enabled || isSkipping ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
        {isSkipping ? (
          <span className="font-mono tabular-nums">{formatSpeed(effectiveSkipSpeed)}</span>
        ) : settings.enabled ? (
          <span className="flex items-center gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wide">Auto</span>
            <span className="h-1.5 w-1.5 rounded-full bg-accent-primary" aria-hidden="true" />
          </span>
        ) : null}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          className="fixed z-[100] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-border-subtle bg-bg-elevated p-3.5 shadow-2xl"
          data-player-control
          style={{
            top: popoverPosition?.top ?? 0,
            left: popoverPosition?.left ?? 0,
            maxHeight: popoverPosition?.maxHeight ?? 'calc(100dvh - 24px)',
            visibility: popoverPosition ? 'visible' : 'hidden',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <Zap className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                Dynamic Speed
              </p>
              <p className="mt-0.5 text-[10px] text-text-muted">
                Fast-forward silence, snap back on speech
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              aria-label="Toggle Smart Silence Skipping"
              onClick={() => onChange({ enabled: !settings.enabled })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium transition-colors ${
                settings.enabled
                  ? 'border-accent-primary/50 bg-accent-primary/15 text-accent-primary'
                  : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  settings.enabled ? 'bg-accent-primary' : 'bg-text-muted'
                }`}
              />
              {settings.enabled ? 'On' : 'Off'}
              <kbd className="rounded border border-border-subtle bg-bg-base px-1 font-mono text-[9px] text-text-secondary">
                D
              </kbd>
            </button>
          </div>

          {/* Real-time dB level meter */}
          <div className="mt-3">
            <div className="flex items-center justify-between text-[10px] text-text-muted">
              <span>Live audio level</span>
              <span ref={meterTextRef} className="font-mono tabular-nums text-text-secondary">
                −∞ dB
              </span>
            </div>
            <div
              className="relative mt-1.5 h-3 overflow-hidden rounded-full border border-border-subtle bg-bg-base"
              role="meter"
              aria-label="Live microphone level"
              aria-valuemin={METER_MIN_DB}
              aria-valuemax={METER_MAX_DB}
              aria-valuenow={Math.round(settings.thresholdDb)}
            >
              <div
                ref={meterFillRef}
                className="h-full rounded-full transition-[width] duration-75"
                style={{ width: '0%', backgroundColor: '#4B5563' }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 w-px bg-status-warning"
                style={{ left: `${thresholdPercent}%` }}
                title={`Threshold ${settings.thresholdDb} dB`}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9px] tabular-nums text-text-muted">
              <span>-60</span>
              <span>-30</span>
              <span>0 dB</span>
            </div>
          </div>

          {/* Mic presets */}
          <div className="mt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              Mic preset
            </p>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {MIC_PRESETS.map((preset) => {
                const active = Math.abs(settings.thresholdDb - preset.db) < 0.5;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChange({ thresholdDb: preset.db })}
                    className={`rounded-lg border px-1.5 py-1.5 text-[10px] font-medium transition-colors ${
                      active
                        ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                        : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    <span className="block">{preset.label}</span>
                    <span className="mt-0.5 block font-mono tabular-nums text-[9px] opacity-80">
                      {preset.db} dB
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fine sliders */}
          <div className="mt-3 space-y-3 border-t border-border-subtle pt-3">
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="silence-threshold" className="text-text-secondary">
                  Silence Threshold
                </label>
                <span className="font-mono tabular-nums text-text-primary">
                  {settings.thresholdDb} dB
                </span>
              </div>
              <input
                id="silence-threshold"
                type="range"
                min={-55}
                max={-15}
                step={1}
                value={settings.thresholdDb}
                onChange={(event) => onChange({ thresholdDb: Number(event.target.value) })}
                className="mt-1 w-full accent-accent-primary"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="silence-skip-speed" className="text-text-secondary">
                  Skip Speed
                </label>
                <span className="font-mono tabular-nums text-text-primary">
                  {formatSpeed(settings.skipSpeed)}
                </span>
              </div>
              <input
                id="silence-skip-speed"
                type="range"
                min={1.5}
                max={4}
                step={0.25}
                value={settings.skipSpeed}
                onChange={(event) => onChange({ skipSpeed: Number(event.target.value) })}
                className="mt-1 w-full accent-accent-primary"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="silence-trigger-delay" className="text-text-secondary">
                  Trigger Delay
                </label>
                <span className="font-mono tabular-nums text-text-primary">
                  {settings.minSilenceMs} ms
                </span>
              </div>
              <input
                id="silence-trigger-delay"
                type="range"
                min={200}
                max={1500}
                step={50}
                value={settings.minSilenceMs}
                onChange={(event) => onChange({ minSilenceMs: Number(event.target.value) })}
                className="mt-1 w-full accent-accent-primary"
              />
            </div>
          </div>

          {/* Per-playlist calibration */}
          <div className="mt-3 border-t border-border-subtle pt-3">
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-text-secondary">
              <input
                type="checkbox"
                checked={settings.playlistThresholdDb !== null}
                onChange={(event) => onChange({ playlistOverride: event.target.checked })}
                className="accent-accent-primary"
              />
              Save threshold for this playlist only
            </label>
            {settings.playlistThresholdDb !== null && (
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-text-muted">
                <span className="font-mono tabular-nums">
                  Playlist override · global {settings.globalThresholdDb} dB
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ playlistOverride: false })}
                  className="font-medium text-accent-primary transition-colors hover:text-accent-hover"
                >
                  Reset to Global
                </button>
              </div>
            )}
          </div>
        </div>,
        document.fullscreenElement ?? document.body,
      )}
    </div>
  );
}
