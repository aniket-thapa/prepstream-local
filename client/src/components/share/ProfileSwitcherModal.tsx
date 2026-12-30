import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Plus, UserRound, X } from 'lucide-react';
import {
  useActivateProfile,
  useCreateProfile,
  useHealth,
  useProfiles,
} from '../../api/hooks';

interface ProfileSwitcherModalProps {
  open: boolean;
  onClose: () => void;
}

const AVATAR_COLORS = [
  '#3B82F6',
  '#10B981',
  '#8B5CF6',
  '#F59E0B',
  '#EF4444',
  '#06B6D4',
  '#EC4899',
  '#84CC16',
];

export function ProfileSwitcherModal({ open, onClose }: ProfileSwitcherModalProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [dailyGoalMins, setDailyGoalMins] = useState('180');

  const profilesQuery = useProfiles();
  const { data: health } = useHealth();
  const createProfile = useCreateProfile();
  const activateProfile = useActivateProfile();
  const activeProfileId = health?.activeProfile?.id ?? null;
  const profiles = profilesQuery.data ?? [];

  useEffect(() => {
    if (!open) {
      return;
    }
    setCreating(false);
    setName('');
    setAvatarColor(AVATAR_COLORS[0]);
    setDailyGoalMins('180');
    createProfile.reset();
    void profilesQuery.refetch();
    // Reset only when the modal opens.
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

  const errorMessage =
    createProfile.error instanceof Error
      ? createProfile.error.message
      : profilesQuery.error instanceof Error
        ? profilesQuery.error.message
        : null;

  const handleSelect = (profileId: string) => {
    if (profileId !== activeProfileId) {
      activateProfile(profileId);
    }
    onClose();
  };

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      return;
    }
    const parsedGoal = Number(dailyGoalMins);
    const goal =
      Number.isFinite(parsedGoal) && parsedGoal >= 1
        ? Math.min(1440, Math.round(parsedGoal))
        : 180;
    createProfile.mutate(
      {
        name: trimmedName,
        avatarColor,
        dailyGoalMins: goal,
      },
      {
        onSuccess: (profile) => {
          activateProfile(profile.id);
          onClose();
        },
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close profile switcher"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Local profiles"
        className="relative flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text-primary">Local Profiles</h2>
            <p className="pt-1 text-xs text-text-secondary">
              Each profile keeps its own history, notes, and playlists.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile switcher"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {profilesQuery.isLoading ? (
            <div className="space-y-2">
              {[0, 1].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-3 rounded-xl border border-border-subtle bg-bg-surface p-3"
                >
                  <div className="h-9 w-9 animate-pulse rounded-full bg-bg-hover" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-1/3 animate-pulse rounded bg-bg-hover" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-bg-hover" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-2">
              {profiles.map((profile) => {
                const isActive = profile.id === activeProfileId;
                return (
                  <li key={profile.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(profile.id)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'border-accent-primary/60 bg-accent-primary/10'
                          : 'border-border-subtle bg-bg-surface hover:bg-bg-hover'
                      }`}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                        style={{ backgroundColor: profile.avatarColor }}
                      >
                        {profile.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-text-primary">
                          {profile.name}
                        </span>
                        <span className="block text-xs text-text-secondary">
                          Daily goal {profile.dailyGoalMins} min
                        </span>
                      </span>
                      {isActive && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-primary/15 px-2 py-0.5 text-[11px] font-medium text-accent-primary">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Active
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!creating ? (
            <button
              type="button"
              onClick={() => {
                createProfile.reset();
                setCreating(true);
              }}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Profile
            </button>
          ) : (
            <form
              onSubmit={handleCreate}
              className="mt-4 space-y-3 rounded-xl border border-border-subtle bg-bg-surface p-3.5"
            >
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-text-primary">Create Profile</h3>
              </div>

              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-medium text-text-secondary"
                >
                  Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={80}
                  autoFocus
                  placeholder="e.g. Aniket, Friend / Guest"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-base px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-text-secondary">Avatar color</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AVATAR_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setAvatarColor(color)}
                      aria-label={`Choose avatar color ${color}`}
                      aria-pressed={avatarColor === color}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        avatarColor === color
                          ? 'scale-110 border-text-primary'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-goal"
                  className="block text-xs font-medium text-text-secondary"
                >
                  Daily study goal (minutes)
                </label>
                <input
                  id="profile-goal"
                  type="number"
                  min={1}
                  max={1440}
                  value={dailyGoalMins}
                  onChange={(event) => setDailyGoalMins(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-base px-3 py-2 font-mono text-sm tabular-nums text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              {errorMessage && (
                <p className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                  {errorMessage}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  disabled={createProfile.isPending}
                  className="rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createProfile.isPending || !name.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {createProfile.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Create & Switch
                </button>
              </div>
            </form>
          )}

          {errorMessage && !creating && (
            <p className="mt-3 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
              {errorMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
