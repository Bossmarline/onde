import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utilities';

export type BadgeTone = 'blue' | 'green' | 'teal' | 'amber' | 'rose' | 'neutral' | 'info' | 'success';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  variant?: BadgeTone;
  children: ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  blue: 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)] border-[var(--color-accent-blue-border)]',
  info: 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)] border-[var(--color-accent-blue-border)]',
  green:
    'bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)] border-[var(--color-accent-green-border)]',
  success:
    'bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)] border-[var(--color-accent-green-border)]',
  teal: 'bg-[var(--color-accent-teal-soft)] text-[var(--color-accent-teal)] border-[var(--color-accent-teal-border)]',
  amber:
    'bg-[var(--color-accent-amber-soft)] text-[var(--color-accent-amber)] border-[var(--color-accent-amber-border)]',
  rose: 'bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)] border-[var(--color-accent-rose-border)]',
  neutral:
    'bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] border-[var(--color-border-default)]',
};

export function Badge({ tone, variant, className, children, ...props }: BadgeProps) {
  const resolvedTone = tone ?? variant ?? 'neutral';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-full)] border px-2.5 py-0.5 text-xs font-medium tracking-[0.01em] leading-tight',
        toneClasses[resolvedTone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
