import type { ReactNode } from 'react';
import { cn } from '@/lib/utilities';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  image?: string;
  imageAlt?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  image,
  imageAlt,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'cs-surface flex flex-col items-center justify-center overflow-hidden rounded-[var(--radius-xl)] px-6 py-10 text-center sm:py-12',
        className,
      )}
    >
      {image ? (
        <div className="mb-5 w-full max-w-xs overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] shadow-[var(--shadow-sm)]">
          <img
            src={image}
            alt={imageAlt ?? title}
            loading="lazy"
            className="aspect-[16/9] w-full object-cover"
          />
        </div>
      ) : (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)] shadow-[var(--shadow-xs)]">
          {icon}
        </div>
      )}
      <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
