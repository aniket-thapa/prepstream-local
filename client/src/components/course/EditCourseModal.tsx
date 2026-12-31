import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useUpdateCourse } from '../../api/hooks';
import type { CourseSummary } from '../../api/types';
import { formatSpeed } from '../../utils/format';

interface EditCourseModalProps {
  course: CourseSummary | null;
  onClose: () => void;
}

const EXAM_PRESETS = ['UPSC', 'SSC', 'GATE', 'Banking / IBPS', 'Railways / RRB', 'State PCS', 'Defence'];
const SPEED_PRESETS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export function EditCourseModal({ course, onClose }: EditCourseModalProps) {
  const [courseTitle, setCourseTitle] = useState('');
  const [examTag, setExamTag] = useState('');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [preferredSpeed, setPreferredSpeed] = useState(1);
  const [isPinned, setIsPinned] = useState(false);

  const updateCourse = useUpdateCourse();

  useEffect(() => {
    if (!course) {
      return;
    }
    setCourseTitle(course.title);
    setExamTag(course.examTag);
    setSubject(course.subject);
    setTeacher(course.teacher);
    setPreferredSpeed(course.preferredSpeed);
    setIsPinned(course.isPinned);
    updateCourse.reset();
    // Reset form only when a different course is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course?.courseKey]);

  useEffect(() => {
    if (!course) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [course, onClose]);

  if (!course) {
    return null;
  }

  const errorMessage = updateCourse.error instanceof Error ? updateCourse.error.message : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!courseTitle.trim() || !examTag.trim() || !subject.trim() || !teacher.trim()) {
      return;
    }
    updateCourse.mutate(
      {
        courseKey: course.courseKey,
        payload: {
          courseTitle: courseTitle.trim(),
          examTag: examTag.trim(),
          subject: subject.trim(),
          teacher: teacher.trim(),
          preferredSpeed: Number(preferredSpeed.toFixed(2)),
          isPinned,
        },
      },
      {
        onSuccess: () => onClose(),
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close edit course dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit course"
        className="relative flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text-primary">Edit course</h2>
            <p className="pt-1 text-[11px] text-text-secondary">
              Updates apply to all {course.topicCount}{' '}
              {course.topicCount === 1 ? 'topic' : 'topics'} in this course.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit course dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div>
              <label htmlFor="course-title" className="block text-xs font-medium text-text-secondary">
                Course title
              </label>
              <input
                id="course-title"
                type="text"
                value={courseTitle}
                onChange={(event) => setCourseTitle(event.target.value)}
                required
                maxLength={200}
                className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
              />
            </div>

            <div>
              <label htmlFor="course-exam" className="block text-xs font-medium text-text-secondary">
                Exam tag
              </label>
              <input
                id="course-exam"
                type="text"
                value={examTag}
                onChange={(event) => setExamTag(event.target.value)}
                required
                maxLength={80}
                list="course-exam-presets"
                className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
              />
              <datalist id="course-exam-presets">
                {EXAM_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setExamTag(preset)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      examTag === preset
                        ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                        : 'border-border-subtle text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="course-subject" className="block text-xs font-medium text-text-secondary">
                  Subject
                </label>
                <input
                  id="course-subject"
                  type="text"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  required
                  maxLength={80}
                  placeholder="e.g. Polity, Quant"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>
              <div>
                <label htmlFor="course-teacher" className="block text-xs font-medium text-text-secondary">
                  Teacher
                </label>
                <input
                  id="course-teacher"
                  type="text"
                  value={teacher}
                  onChange={(event) => setTeacher(event.target.value)}
                  required
                  maxLength={120}
                  placeholder="e.g. Gagan Sir"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="course-speed" className="block text-xs font-medium text-text-secondary">
                  Preferred playback speed
                </label>
                <span className="font-mono text-xs font-semibold tabular-nums text-accent-primary">
                  {formatSpeed(preferredSpeed)}
                </span>
              </div>
              <input
                id="course-speed"
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={preferredSpeed}
                onChange={(event) => setPreferredSpeed(Number(event.target.value))}
                className="mt-2 w-full accent-accent-primary"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SPEED_PRESETS.map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => setPreferredSpeed(speed)}
                    className={`rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                      Math.abs(preferredSpeed - speed) < 0.001
                        ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                        : 'border-border-subtle text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    {formatSpeed(speed)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2.5">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(event) => setIsPinned(event.target.checked)}
                className="h-4 w-4 accent-accent-primary"
              />
              <span className="text-sm text-text-primary">Pin course to sidebar</span>
            </label>

            {errorMessage && (
              <div className="flex items-start gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{errorMessage}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-border-subtle px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={updateCourse.isPending}
              className="rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateCourse.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updateCourse.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
