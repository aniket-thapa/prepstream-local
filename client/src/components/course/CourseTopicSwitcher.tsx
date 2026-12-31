import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronRight, ChevronUp, ListTree } from 'lucide-react';
import type { VideoCourseTopic } from '../../api/types';

interface CourseTopicSwitcherProps {
  courseKey: string;
  courseTitle: string;
  currentTopicTitle: string;
  topics: VideoCourseTopic[];
}

function topicParentLabel(relativePath: string): string | null {
  const segments = relativePath.split(' / ').filter(Boolean);
  if (segments.length <= 1) {
    return null;
  }
  return segments.slice(0, -1).join(' › ');
}

export function CourseTopicSwitcher({
  courseKey,
  courseTitle,
  currentTopicTitle,
  topics,
}: CourseTopicSwitcherProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  if (!courseKey && topics.length <= 1) {
    return null;
  }

  const getResumeId = (topic: VideoCourseTopic) =>
    topic.resumeVideoId ?? topic.firstVideoId ?? null;

  const titleCounts = new Map<string, number>();
  for (const topic of topics) {
    titleCounts.set(topic.title, (titleCounts.get(topic.title) ?? 0) + 1);
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            <ListTree className="h-3 w-3" aria-hidden="true" />
            Course
          </p>
          <nav
            aria-label="Course topic breadcrumb"
            className="mt-1 flex min-w-0 items-center gap-1 text-xs"
          >
            {courseKey ? (
              <Link
                to={`/courses/${encodeURIComponent(courseKey)}`}
                className="max-w-[55%] truncate font-medium text-text-secondary transition-colors hover:text-accent-hover"
                title={courseTitle}
              >
                {courseTitle}
              </Link>
            ) : (
              <span className="max-w-[55%] truncate font-medium text-text-secondary">
                {courseTitle}
              </span>
            )}
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
            <span
              className="min-w-0 flex-1 truncate font-semibold text-text-primary"
              title={currentTopicTitle}
            >
              {currentTopicTitle}
            </span>
          </nav>
        </div>
        {topics.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-haspopup="listbox"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1.5 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            Topics
            {open ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {open && topics.length > 0 && (
        <ul
          role="listbox"
          aria-label="Course topics"
          className="max-h-72 space-y-0.5 overflow-y-auto border-t border-border-subtle bg-bg-elevated/60 p-1.5"
        >
          {topics.map((topic, index) => {
            const targetId = getResumeId(topic);
            const isCurrent = topic.isCurrent;
            const duplicateTitle = (titleCounts.get(topic.title) ?? 0) > 1;
            const disambiguator = duplicateTitle
              ? topicParentLabel(topic.relativePath) ??
                (topic.relativePath && topic.relativePath !== topic.title
                  ? topic.relativePath
                  : null)
              : null;
            return (
              <li key={topic.id} role="option" aria-selected={isCurrent}>
                <button
                  type="button"
                  disabled={!targetId}
                  onClick={() => {
                    if (!targetId) {
                      return;
                    }
                    setOpen(false);
                    navigate(`/watch/${targetId}`);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    isCurrent
                      ? 'bg-accent-primary/12 text-accent-primary'
                      : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  }`}
                >
                  <span className="w-5 shrink-0 font-mono text-[10px] tabular-nums text-text-muted">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1">
                    {disambiguator && (
                      <span
                        className="block truncate text-[10px] text-text-muted"
                        title={topic.relativePath}
                      >
                        {disambiguator} ›
                      </span>
                    )}
                    <span
                      className={`block truncate font-medium ${
                        isCurrent ? 'text-accent-primary' : 'text-text-primary'
                      }`}
                      title={duplicateTitle ? `${topic.title} — ${topic.relativePath}` : topic.title}
                    >
                      {topic.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-text-muted">
                      <span className="font-mono tabular-nums">
                        {topic.completedCount}/{topic.videoCount}
                      </span>
                      {topic.completedCount >= topic.videoCount && topic.videoCount > 0 && (
                        <CheckCircle2
                          className="h-3 w-3 text-status-complete"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
