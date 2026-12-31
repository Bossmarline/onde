import { useState } from 'react';
import { cn, getInitials } from '@/lib/utilities';

export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  className?: string;
}

const sizeClasses = {
  xs: 'h-6 w-6 text-[0.625rem]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-lg',
};

const dotSizeClasses = {
  xs: 'h-2 w-2 right-0 bottom-0',
  sm: 'h-2.5 w-2.5 right-0 bottom-0',
  md: 'h-2.5 w-2.5 right-0.5 bottom-0.5',
  lg: 'h-3 w-3 right-0.5 bottom-0.5',
  xl: 'h-3.5 w-3.5 right-1 bottom-1',
};

export function Avatar({ name, src, size = 'md', online, className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && failedSrc !== src);

  const inner = showImage ? (
    <img
      src={src}
      alt={name}
      onError={() => setFailedSrc(src ?? null)}
      className={cn(
        'rounded-[var(--radius-full)] object-cover object-center border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]',
        online === undefined ? cn(sizeClasses[size], className) : 'h-full w-full',
      )}
    />
  ) : (
    <span
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[var(--radius-full)] border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] font-semibold text-[var(--color-accent-blue)]',
        online === undefined ? cn(sizeClasses[size], className) : 'h-full w-full',
      )}
    >
      {getInitials(name)}
    </span>
  );

  if (online === undefined) {
    return inner;
  }

  return (
    <span className={cn('relative inline-flex shrink-0', sizeClasses[size], className)}>
      {inner}
      {online && (
        <span
          title="Online"
          className={cn(
            'absolute rounded-full bg-[var(--color-online-dot)] ring-2 ring-[var(--color-online-ring)]',
            dotSizeClasses[size],
          )}
        >
          <span className="sr-only">Online</span>
        </span>
      )}
    </span>
  );
}
