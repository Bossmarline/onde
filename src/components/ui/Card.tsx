import type { HTMLAttributes, MouseEvent } from 'react';
import { cn } from '@/lib/utilities';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  glass?: boolean;
  spotlight?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingClasses = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function Card({
  interactive = false,
  glass = false,
  spotlight = false,
  padding = 'md',
  className,
  onMouseMove,
  ...props
}: CardProps) {
  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (spotlight) {
      const rect = e.currentTarget.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * 100;
      const my = ((e.clientY - rect.top) / rect.height) * 100;
      e.currentTarget.style.setProperty('--mx', `${mx.toFixed(1)}%`);
      e.currentTarget.style.setProperty('--my', `${my.toFixed(1)}%`);
    }
    onMouseMove?.(e);
  };

  return (
    <div
      onMouseMove={spotlight ? handleMove : onMouseMove}
      className={cn(
        glass ? 'cs-floating-glass' : 'cs-surface',
        'rounded-[var(--radius-lg)]',
        spotlight && 'cs-spotlight',
        interactive &&
          'transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--color-border-default)] hover:shadow-[var(--shadow-md)]',
        paddingClasses[padding],
        className,
      )}
      {...props}
    />
  );
}
