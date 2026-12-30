import { useEffect, useRef, useState } from 'react';
import { Gauge, Minus, Plus } from 'lucide-react';
import { formatSpeed } from '../../utils/format';

interface SpeedMenuProps {
  speed: number;
  onChange: (speed: number) => void;
  onOpenChange?: (open: boolean) => void;
}

const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4];

export function SpeedMenu({ speed, onChange, onOpenChange }: SpeedMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const stepSpeed = (delta: number) => {
    onChange(Math.min(4, Math.max(0.25, Math.round((speed + delta) * 100) / 100)));
  };

  return (
    <div ref={rootRef} className="relative" data-player-control>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        title="Playback speed"
        aria-label={`Playback speed ${formatSpeed(speed)}`}
        aria-expanded={open}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2 font-mono text-xs font-medium tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary ${
          open ? 'bg-white/20 text-white' : 'text-white/90 hover:bg-white/15 hover:text-white'
        }`}
      >
        <Gauge className="h-4 w-4" aria-hidden="true" />
        {formatSpeed(speed)}
      </button>

      {open && (
        <div
          className="absolute bottom-10 right-0 z-30 w-64 rounded-xl border border-border-subtle bg-bg-elevated p-3 shadow-2xl"
          data-player-control
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Fine tune speed
            </p>
            <span className="font-mono text-xs font-semibold tabular-nums text-accent-primary">
              {formatSpeed(speed)}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepSpeed(-0.1)}
              disabled={speed <= 0.25}
              aria-label="Decrease speed by 0.1x"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-bg-surface text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <input
              type="range"
              min={0.25}
              max={4}
              step={0.05}
              value={speed}
              onChange={(event) => onChange(Number(event.target.value))}
              aria-label="Fine tune playback speed"
              className="min-w-0 flex-1 accent-accent-primary"
            />
            <button
              type="button"
              onClick={() => stepSpeed(0.1)}
              disabled={speed >= 4}
              aria-label="Increase speed by 0.1x"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-bg-surface text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-center font-mono text-[10px] tabular-nums text-text-muted">
            0.25x — 4.0x · ±0.1x buttons
          </p>

          <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-border-subtle pt-3">
            {SPEED_PRESETS.map((preset) => {
              const active = Math.abs(speed - preset) < 0.001;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange(preset)}
                  className={`rounded-lg border px-1.5 py-1.5 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                    active
                      ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                      : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  {formatSpeed(preset)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
