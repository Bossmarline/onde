import { useId } from 'react';
import { cn } from '@/lib/utilities';

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();

  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-[var(--color-text-primary)] cursor-pointer">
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
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer',
          checked
            ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue)]'
            : 'border-[var(--color-border-default)] bg-[var(--color-bg-ice)]',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}
