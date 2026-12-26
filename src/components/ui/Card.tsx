import type { HTMLAttributes, MouseEvent } from 'react';
import { cn } from '@/lib/utilities';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  glass?: boolean;
  spotlight?: boolean;
  variant?: 'default' | 'glass' | 'solid' | 'muted';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingClasses = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const surfaceClasses = {
  default: 'cs-surface',
  glass: 'cs-floating-glass',
  solid: 'cs-surface-solid',
  muted: 'cs-surface-muted',
};

export function Card({
  interactive = false,
  glass = false,
  spotlight = false,
  variant,
  padding = 'md',
  className,
  onMouseMove,
  ...props
}: CardProps) {
  const resolvedVariant = variant ?? (glass ? 'glass' : 'default');

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (spotlight) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const mx = ((e.clientX - rect.left) / rect.width) * 100;
        const my = ((e.clientY - rect.top) / rect.height) * 100;
        e.currentTarget.style.setProperty('--mx', `${mx.toFixed(1)}%`);
        e.currentTarget.style.setProperty('--my', `${my.toFixed(1)}%`);
      }
    }
    onMouseMove?.(e);
  };

  return (
    <div
      onMouseMove={spotlight ? handleMove : onMouseMove}
      className={cn(
        surfaceClasses[resolvedVariant],
        'rounded-[var(--radius-lg)]',
        spotlight && 'cs-spotlight',
        interactive &&
          'cs-card-interactive transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--color-border-default)] hover:shadow-[var(--shadow-md)]',
        paddingClasses[padding],
        className,
      )}
      {...props}
    />
  );
}
