export const NOTE_TAG_OPTIONS = [
  { value: 'REVISION', label: 'Revision', color: 'var(--accent-primary)' },
  { value: 'FORMULA', label: 'Formula / Concept', color: 'var(--tag-formula)' },
  { value: 'TRICK', label: 'Trick', color: 'var(--status-complete)' },
  { value: 'PYQ', label: 'PYQ / Exam Important', color: 'var(--tag-pyq)' },
  { value: 'DOUBT', label: 'Doubt', color: 'var(--tag-doubt)' },
] as const;

export type NoteTagValue = (typeof NOTE_TAG_OPTIONS)[number]['value'];

export function noteTagMeta(tag: string): {
  value: string;
  label: string;
  color: string;
} {
  const found = NOTE_TAG_OPTIONS.find((option) => option.value === tag);
  if (found) {
    return found;
  }
  return { value: tag, label: tag, color: 'var(--text-secondary)' };
}
