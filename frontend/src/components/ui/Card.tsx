import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, subtitle, action, children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-xl border border-outline-variant bg-surface-container-low p-6 ${className}`}
    >
      {(title || subtitle || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="font-title text-lg font-semibold text-on-surface">{title}</h2>
            )}
            {subtitle && (
              <p className="mt-1 text-xs text-on-surface-variant">{subtitle}</p>
            )}
          </div>
          {action && <div>{action}</div>}
        </header>
      )}
      <div>{children}</div>
    </section>
  );
}
