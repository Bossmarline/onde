import { Link } from 'react-router-dom';
import { APP_META, ROUTES } from '@/constants';
import { cn } from '@/lib/utilities';

export interface BrandLogoProps {
  to?: string;
  showTagline?: boolean;
  className?: string;
}

export function BrandLogo({
  to = ROUTES.LANDING,
  showTagline = false,
  className,
}: BrandLogoProps) {
  return (
    <Link
      to={to}
      className={cn(
        'group inline-flex items-center gap-2.5 rounded-[var(--radius-sm)] no-underline transition-opacity hover:opacity-90',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#1b78ff] via-[#0062f5] to-[#0d8259] text-white shadow-[0_4px_12px_rgba(0,98,245,0.26),inset_0_1px_0_rgba(255,255,255,0.45)] transition-transform duration-200 group-hover:scale-105"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-[17px] w-[17px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="9.2" cy="8.8" r="3" />
          <circle cx="16.8" cy="10.4" r="2.3" />
          <path d="M3.5 19c0-3 2.6-5.1 5.7-5.1s5.7 2.1 5.7 5.1" />
          <path d="M15.8 14.5c2.2 0 4.2 1.6 4.2 4.1" />
        </svg>
      </span>
      <span className="flex flex-col leading-[1.15]">
        <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.025em] text-[var(--color-text-primary)]">
          {APP_META.name}
        </span>
        {showTagline && (
          <span className="hidden whitespace-nowrap text-[10.5px] font-medium text-[var(--color-text-muted)] sm:block">
            {APP_META.tagline}
          </span>
        )}
      </span>
    </Link>
  );
}
