import { cn } from '@/lib/utilities';

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('cs-skeleton rounded-[var(--radius-sm)]', className)}
    />
  );
}
