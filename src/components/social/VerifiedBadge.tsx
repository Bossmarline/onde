import { cn } from '@/lib/utilities';

export function VerifiedBadge({ className, title = 'Verified member' }: { className?: string; title?: string }) {
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox="0 0 20 20"
      className={cn('inline-block h-[15px] w-[15px] shrink-0 text-[#1D7BFF]', className)}
      fill="currentColor"
    >
      <path d="M10 1.25l2.2 1.65 2.75-.1.95 2.58 2.25 1.58-.75 2.65.75 2.65-2.25 1.58-.95 2.58-2.75-.1L10 18.75l-2.2-1.65-2.75.1-.95-2.58-2.25-1.58.75-2.65-.75-2.65 2.25-1.58.95-2.58 2.75.1L10 1.25zm3.78 6.47a.75.75 0 00-1.06-1.06L9 10.38 7.28 8.66a.75.75 0 10-1.06 1.06l2.25 2.25a.75.75 0 001.06 0l4.25-4.25z" />
    </svg>
  );
}
