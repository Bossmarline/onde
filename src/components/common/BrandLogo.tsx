import { Link } from 'react-router-dom';
import { ROUTES } from '@/constants';
import { cn } from '@/lib/utilities';

export interface BrandLogoProps {
  to?: string;
  showTagline?: boolean;
  showVerified?: boolean;
  className?: string;
}

export function BrandLogo({
  to = ROUTES.LANDING,
  showTagline = false,
  showVerified = true,
  className,
}: BrandLogoProps) {
  return (
    <Link
      to={to}
      className={cn(
        'group inline-flex items-center gap-2 rounded-full no-underline transition-opacity hover:opacity-90',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#38BDF8] via-[#2563EB] to-[#1D4ED8] text-white shadow-[0_6px_18px_rgba(37,99,235,0.28),inset_0_1px_0_rgba(255,255,255,0.55)] transition-transform duration-200 group-hover:scale-105"
      >
        <svg viewBox="0 0 32 32" className="h-[22px] w-[22px]" fill="none">
          <path
            d="M21.5 11.4a7.2 7.2 0 1 0 0 9.2"
            stroke="#FFFFFF"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-[1.1]">
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[17px] font-bold tracking-[-0.03em] text-[var(--color-text-primary)]">
          CrowdSolve
          {showVerified && (
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-[17px] w-[17px] shrink-0 text-[#1D7BFF]"
              fill="currentColor"
            >
              <path d="M10 1.25l2.2 1.65 2.75-.1.95 2.58 2.25 1.58-.75 2.65.75 2.65-2.25 1.58-.95 2.58-2.75-.1L10 18.75l-2.2-1.65-2.75.1-.95-2.58-2.25-1.58.75-2.65-.75-2.65 2.25-1.58.95-2.58 2.75.1L10 1.25zm3.78 6.47a.75.75 0 00-1.06-1.06L9 10.38 7.28 8.66a.75.75 0 10-1.06 1.06l2.25 2.25a.75.75 0 001.06 0l4.25-4.25z" />
            </svg>
          )}
        </span>
        {showTagline && (
          <span className="hidden whitespace-nowrap text-[10.5px] font-medium text-[var(--color-text-muted)] sm:block">
            Don&apos;t Just Scroll. Solve Something.
          </span>
        )}
      </span>
    </Link>
  );
}
