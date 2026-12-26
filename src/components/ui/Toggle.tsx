import { useId } from 'react';
import { cn } from '@/lib/utilities';

export interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  id: customId,
  className,
}: ToggleProps) {
  const generatedId = useId();
  const id = customId ?? generatedId;

  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <label
          htmlFor={id}
          className={cn(
            'text-sm font-medium text-[var(--color-text-primary)]',
            disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
          )}
        >
          {label}
        </label>
        {description && (
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{description}</p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer',
          'after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[\'\']',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)]'
            : 'border-[var(--color-border-strong)] bg-[var(--color-bg-ice)]',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-[var(--color-toggle-thumb)] shadow-sm transition-transform duration-150 ease-out motion-reduce:transition-none',
            checked ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}
