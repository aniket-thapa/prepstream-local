import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
}

const GROUPS: Array<{ title: string; items: ShortcutItem[] }> = [
  {
    title: 'Playback',
    items: [
      { keys: ['Space', 'K'], description: 'Play / Pause' },
      { keys: ['J'], description: 'Rewind 10 seconds' },
      { keys: ['L'], description: 'Forward 10 seconds' },
      { keys: ['←'], description: 'Rewind 5 seconds' },
      { keys: ['→'], description: 'Forward 5 seconds' },
      { keys: ['0', '9'], description: 'Jump to 0% – 90% of lecture' },
      { keys: ['Shift', 'N'], description: 'Next lecture in playlist' },
      { keys: ['Shift', 'P'], description: 'Previous lecture in playlist' },
    ],
  },
  {
    title: 'Speed',
    items: [
      { keys: ['Shift', '.'], description: 'Increase speed by 0.25x' },
      { keys: ['Shift', ','], description: 'Decrease speed by 0.25x' },
      { keys: [']'], description: 'Fine increase speed by 0.1x' },
      { keys: ['['], description: 'Fine decrease speed by 0.1x' },
      { keys: ['D'], description: 'Toggle Smart Silence Skipping' },
    ],
  },
  {
    title: 'Audio & View',
    items: [
      { keys: ['↑'], description: 'Volume up 5%' },
      { keys: ['↓'], description: 'Volume down 5%' },
      { keys: ['M'], description: 'Mute / Unmute' },
      { keys: ['F'], description: 'Toggle fullscreen' },
      { keys: ['T'], description: 'Toggle theater mode' },
      { keys: ['P'], description: 'Toggle Picture-in-Picture' },
    ],
  },
  {
    title: 'Study Tools',
    items: [
      { keys: ['N'], description: 'Pause and add a timestamped note' },
      { keys: ['A'], description: 'Set A-B loop start point' },
      { keys: ['B'], description: 'Set A-B loop end point' },
      { keys: ['Esc'], description: 'Clear A-B loop' },
      { keys: ['?'], description: 'Toggle this shortcut sheet' },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <button
        type="button"
        aria-label="Close keyboard shortcuts"
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />
      <div className="relative flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Keyboard shortcuts</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Shortcuts are disabled while typing in inputs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid gap-6 overflow-y-auto px-5 py-5 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                {group.title}
              </h3>
              <ul className="mt-3 space-y-2.5">
                {group.items.map((item) => (
                  <li
                    key={`${group.title}-${item.description}`}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <span className="text-text-secondary">{item.description}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((key, index) => (
                        <kbd
                          key={`${key}-${index}`}
                          className="rounded-md border border-border-subtle bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-primary"
                        >
                          {key}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
