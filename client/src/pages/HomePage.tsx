import { Link } from 'react-router-dom';
import { ArrowRight, FolderPlus, FolderOpen } from 'lucide-react';
import { useFolders } from '../api/hooks';

export function HomePage() {
  const foldersQuery = useFolders();
  const folders = foldersQuery.data ?? [];

  return (
    <div className="mx-auto max-w-4xl">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Home</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Your offline lecture library and study dashboard.
        </p>
      </header>

      <div className="mt-6">
        {foldersQuery.isLoading ? (
          <div className="rounded-xl border border-border-subtle bg-bg-surface p-6">
            <div className="h-5 w-48 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
          </div>
        ) : folders.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg-elevated text-accent-primary">
              <FolderOpen className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-text-primary">
              Start your offline library
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
              Register a local folder with your downloaded lectures. PrepStream will index it
              in natural lecture order without touching your files.
            </p>
            <Link
              to="/settings"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              Add Lecture Folder
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border border-border-subtle bg-bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
                  Registered roots
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-text-primary">
                  {folders.length}
                </p>
                <p className="mt-1 text-sm text-text-secondary">
                  Indexed folders become playlists in Courses &amp; Playlists.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/courses"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  Open Courses
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover"
                >
                  Manage folders
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
