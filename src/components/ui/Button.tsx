import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utilities';

export type ButtonVariant =
  | 'primary'
  | 'solve'
  | 'secondary'
  | 'outline'
  | 'glass'
  | 'ghost'
  | 'danger';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'cs-btn-primary',
  solve:
    'bg-[var(--color-accent-green-solid)] text-[var(--color-text-inverse)] border border-transparent hover:bg-[var(--color-accent-green-solid-hover)] shadow-[var(--shadow-btn-solve)] active:scale-[0.975] motion-reduce:active:scale-100',
  secondary:
    'bg-[var(--color-bg-ice)] text-[var(--color-text-primary)] border border-[var(--color-border-subtle)] hover:bg-[var(--color-bg-subtle)] active:scale-[0.975] motion-reduce:active:scale-100',
  outline:
    'bg-[var(--color-control-outline-bg)] text-[var(--color-text-primary)] border border-[var(--color-border-default)] hover:bg-[var(--color-control-outline-hover-bg)] hover:border-[var(--color-border-strong)] shadow-[var(--shadow-xs)] active:scale-[0.975] motion-reduce:active:scale-100',
  glass: 'cs-glass-pill text-[var(--color-text-primary)]',
  ghost:
    'bg-transparent text-[var(--color-text-secondary)] border border-transparent hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] active:scale-[0.975] motion-reduce:active:scale-100',
  danger:
    'bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)] border border-[var(--color-accent-rose-border)] hover:bg-[var(--color-accent-rose-hover-bg)] active:scale-[0.975] motion-reduce:active:scale-100',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-8 px-3 py-1 text-xs rounded-[var(--radius-sm)] gap-1.5',
  md: 'min-h-9.5 px-4 py-1.5 text-sm rounded-[var(--radius-sm)] gap-2',
  lg: 'min-h-11 px-5 py-2 text-sm rounded-[var(--radius-md)] gap-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      type = 'button',
      children,
      ...props
    },
    ref,
  ) => {
    const busy = isLoading || loading;
    const isDisabled = disabled || busy;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={busy || undefined}
        className={cn(
          'inline-flex items-center justify-center font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 cursor-pointer',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-pulse" aria-hidden="true" />
        ) : (
          leftIcon
        )}
        <span>{children}</span>
        {!busy && rightIcon}
      </button>
    );
  },
);

Button.displayName = 'Button';
