import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utilities';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingClasses = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6 sm:p-7',
};

export function Card({
  interactive = false,
  padding = 'md',
  className,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'cs-surface rounded-[var(--radius-lg)]',
        interactive &&
          'transition-[border-color,box-shadow] duration-150 hover:border-[var(--color-border-default)] hover:shadow-[var(--shadow-sm)]',
        paddingClasses[padding],
        className,
      )}
      {...props}
    />
  );
}
