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
        'inline-flex items-center gap-2.5 rounded-[var(--radius-sm)] no-underline transition-opacity hover:opacity-85',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--color-text-primary)] text-white"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="9" r="3" />
          <circle cx="16.5" cy="10.5" r="2.5" />
          <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
          <path d="M15.5 14.5c2.2 0 4 1.5 4 4" />
        </svg>
      </span>
      <span className="flex flex-col leading-tight">
        <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.02em] text-[var(--color-text-primary)]">
          {APP_META.name}
        </span>
        {showTagline && (
          <span className="hidden whitespace-nowrap text-[11px] font-normal text-[var(--color-text-muted)] sm:block">
            {APP_META.tagline}
          </span>
        )}
      </span>
    </Link>
  );
}
