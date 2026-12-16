import type { ReactNode } from 'react';
import { Button } from './Button';
import { StatusBadge } from './StatusBadge';

export function SyntheticBanner({ label }: { label?: string }) {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container px-4 py-2.5 text-xs text-on-surface-variant"
    >
      <div className="flex items-center gap-2.5">
        <StatusBadge tone="gold" label="Synthetic Demo" />
        <span>
          {label ??
            'Connected live prototype using synthetic player & tutor records — zero real child data.'}
        </span>
      </div>
    </div>
  );
}

export function LoadingState({ message = 'Loading data…' }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-8 text-center"
    >
      <span
        className="size-6 animate-spin rounded-full border-2 border-outline-variant border-t-primary"
        aria-hidden="true"
      />
      <p className="text-sm text-on-surface-variant">{message}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-outline-variant bg-surface-container-low p-8 text-center">
      <StatusBadge tone="neutral" label="Empty" />
      <h3 className="mt-1 text-sm font-semibold text-on-surface">{title}</h3>
      <p className="max-w-md text-xs text-on-surface-variant">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load records',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-xl border border-error/40 bg-error-container p-5 sm:flex-row sm:items-center"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <StatusBadge tone="danger" label="Error" />
          <h3 className="text-sm font-semibold text-on-error-container">{title}</h3>
        </div>
        <p className="text-xs text-on-error-container">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
