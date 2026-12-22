import { Link } from 'react-router-dom';
import { APP_META, ROUTES } from '@/constants';
import { cn } from '@/lib/utilities';

export interface BrandLogoProps {
  to?: string;
  showTagline?: boolean;
  pill?: boolean;
  className?: string;
}

export function BrandLogo({
  to = ROUTES.LANDING,
  showTagline = false,
  pill = false,
  className,
}: BrandLogoProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-2.5 no-underline transition-all hover:opacity-95',
        pill
          ? 'sky-pill rounded-full px-3 py-1.5 pr-4 sm:gap-3 sm:px-5 sm:py-2.5'
          : 'rounded-[var(--radius-sm)]',
        className,
      )}
    >
      <span aria-hidden="true" className="flex h-8 w-9 shrink-0 items-center justify-center sm:h-9 sm:w-10">
        <svg viewBox="0 0 64 48" className="h-8 w-9 drop-shadow-[0_3px_8px_rgba(24,99,255,0.28)] sm:h-9 sm:w-10" fill="none">
          <defs>
            <linearGradient id="csLogoMain" x1="16" y1="4" x2="48" y2="46" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B89FF" />
              <stop offset="60%" stopColor="#1A63FF" />
              <stop offset="100%" stopColor="#0E48D8" />
            </linearGradient>
            <linearGradient id="csLogoSide" x1="0" y1="8" x2="0" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#5AA1FF" />
              <stop offset="100%" stopColor="#1C60F5" />
            </linearGradient>
          </defs>
          {/* Left silhouette */}
          <circle cx="14.5" cy="17.5" r="6.8" fill="url(#csLogoSide)" />
          <path
            d="M4.5 39.5c0-6.5 4.4-11 10-11 2.4 0 4.6.9 6.3 2.5-2.1 2.5-3.4 5.9-3.6 9.8H7.2c-1.5 0-2.7-1.1-2.7-1.3Z"
            fill="url(#csLogoSide)"
          />
          {/* Right silhouette */}
          <circle cx="49.5" cy="17.5" r="6.8" fill="url(#csLogoSide)" />
          <path
            d="M46.8 40.8c-.2-3.9-1.5-7.3-3.6-9.8 1.7-1.6 3.9-2.5 6.3-2.5 5.6 0 10 4.5 10 11 0 .2-1.2 1.3-2.7 1.3h-10Z"
            fill="url(#csLogoSide)"
          />
          {/* Center foreground silhouette */}
          <circle cx="32" cy="13" r="8.6" fill="url(#csLogoMain)" />
          <path
            d="M17.8 41.2c0-8.4 6.3-14.2 14.2-14.2s14.2 5.8 14.2 14.2c0 1.9-1.5 3.3-3.4 3.3H21.2c-1.9 0-3.4-1.4-3.4-3.3Z"
            fill="url(#csLogoMain)"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-tight">
        <span className="whitespace-nowrap text-[15px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-[19px]">
          {APP_META.name}
        </span>
        {showTagline && (
          <span className="whitespace-nowrap text-[9.5px] font-medium tracking-[0.005em] text-[var(--color-text-secondary)] sm:text-[11px]">
            {APP_META.tagline}
          </span>
        )}
      </span>
    </Link>
  );
}
