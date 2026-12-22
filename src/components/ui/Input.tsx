import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utilities';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, id, className, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-[var(--color-text-primary)]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-10 w-full rounded-[var(--radius-md)] border bg-[var(--color-bg-surface)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] shadow-[var(--shadow-xs)] transition-colors duration-150',
            error
              ? 'border-[var(--color-accent-rose)] focus-visible:outline-[var(--color-accent-rose)]'
              : 'border-[var(--color-border-default)] hover:border-[var(--color-border-strong)]',
            'disabled:bg-[var(--color-bg-ice)] disabled:text-[var(--color-text-muted)] disabled:cursor-not-allowed',
            className,
          )}
          {...props}
        />
        {hint && !error && (
          <p id={hintId} className="text-xs text-[var(--color-text-muted)]">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-xs font-medium text-[var(--color-accent-rose)]">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';
