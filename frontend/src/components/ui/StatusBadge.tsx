type BadgeTone = 'gold' | 'pitch' | 'neutral' | 'danger';

interface StatusBadgeProps {
  tone?: BadgeTone;
  label: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  gold: 'bg-warning-container text-on-warning-container border border-warning/30',
  pitch: 'bg-secondary-container text-on-secondary-container border border-secondary/30',
  neutral: 'bg-surface-container-high text-on-surface-variant border border-outline-variant',
  danger: 'bg-error-container text-on-error-container border border-error/30',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  gold: 'bg-warning',
  pitch: 'bg-success',
  neutral: 'bg-outline',
  danger: 'bg-error',
};

export function StatusBadge({ tone = 'neutral', label }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASSES[tone]}`}
    >
      <span className={`size-1.5 rounded-full ${DOT_CLASSES[tone]}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
