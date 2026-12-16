import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary font-semibold hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed',
  secondary:
    'bg-surface-container text-on-surface border border-outline-variant hover:bg-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed',
  ghost:
    'bg-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed',
  danger:
    'bg-error-container text-on-error-container border border-error/30 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed',
};

export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded px-4 py-2 text-sm font-semibold transition-colors duration-150 ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
