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

/**
 * Realistic post-card skeleton with image-first layout matching LiveFeedCard
 * so perceived load is smooth and causes minimal layout shift.
 */
export function FeedCardSkeleton({ withImage = true }: { withImage?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="cs-surface flex flex-col gap-3 rounded-[24px] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-2.5 w-20 rounded-full" />
          </div>
        </div>
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>

      {withImage && <Skeleton className="h-52 w-full rounded-2xl sm:h-64" />}

      <Skeleton className="h-4 w-4/5 rounded-full" />
      <Skeleton className="h-3.5 w-full rounded-full" />
      <Skeleton className="h-3.5 w-2/3 rounded-full" />

      <div className="mt-1 flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-6 w-14 rounded-full" />
          <Skeleton className="h-6 w-14 rounded-full" />
          <Skeleton className="h-6 w-12 rounded-full" />
        </div>
        <Skeleton className="h-6 w-8 rounded-full" />
      </div>
    </div>
  );
}
