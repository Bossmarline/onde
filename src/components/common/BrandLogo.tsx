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
        'inline-flex items-center gap-2.5 rounded-[var(--radius-sm)] no-underline transition-opacity hover:opacity-90',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-accent-blue)] shadow-[var(--shadow-xs)]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <circle cx="9.25" cy="9" r="2.6" fill="#F8FBFE" />
          <circle cx="15.5" cy="9" r="1.9" fill="#82DBAE" />
          <path
            d="M6.8 16.6c1.2-2.2 3-3.2 5.2-3.2s4 1 5.2 3.2"
            stroke="#F8FBFE"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--color-text-primary)]">
          {APP_META.name}
        </span>
        {showTagline && (
          <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
            {APP_META.tagline}
          </span>
        )}
      </span>
    </Link>
  );
}
