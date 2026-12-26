import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Plus, User } from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { LIQUID_SPRING } from '@/components/common/MotionPrimitives';
import { cn } from '@/lib/utilities';

/**
 * Fixed translucent rounded glass bottom navigation bar matching the reference mockup:
 * ONLY 3 primary items — Home (left), raised central Create (+) button, Profile (right).
 * Contains ZERO public admin links (verified by tests/core.test.mjs).
 */
export function BottomDock() {
  const { pathname } = useLocation();
  const { user, profile } = useAuth();

  const homeActive = pathname === '/' || pathname === ROUTES.HOME;
  const profilePath = profile?.username
    ? `/profile/${profile.username}`
    : user
      ? ROUTES.SETTINGS
      : ROUTES.LOGIN;
  const profileActive =
    pathname.startsWith('/profile') ||
    pathname === ROUTES.SETTINGS ||
    (!user && pathname === ROUTES.LOGIN);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(12px+env(safe-area-inset-bottom))]">
      <nav
        aria-label="Mobile navigation"
        className="cs-floating-glass pointer-events-auto relative grid h-[64px] w-full max-w-[400px] grid-cols-3 items-center rounded-full px-3 shadow-[0_14px_40px_rgba(15,35,75,0.14),inset_0_1px_0_rgba(255,255,255,0.95)]"
      >
        <NavLink
          to={ROUTES.HOME}
          aria-current={homeActive ? 'page' : undefined}
          className={cn(
            'relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors',
            homeActive
              ? 'text-[#1D6BFF]'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
          )}
        >
          {homeActive && (
            <motion.span
              layoutId="mobile-dock-pill"
              transition={LIQUID_SPRING}
              aria-hidden="true"
              className="absolute inset-x-3 inset-y-1 rounded-full bg-[#EAF2FF]"
            />
          )}
          <Home
            className="relative z-10 h-[21px] w-[21px]"
            strokeWidth={homeActive ? 2.2 : 1.8}
            fill={homeActive ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          <span className="relative z-10">Home</span>
        </NavLink>

        {/* Central Raised Create (+) Button */}
        <div className="flex items-center justify-center">
          <Link
            to={ROUTES.PROBLEMS_CREATE}
            aria-label="Create problem post"
            className="cs-btn-primary -mt-6 inline-flex h-[56px] w-[56px] items-center justify-center rounded-full bg-gradient-to-br from-[#3B9BFF] via-[#1D6BFF] to-[#0A52E5] text-white ring-4 ring-white/95 shadow-[0_12px_26px_rgba(29,107,255,0.38)] transition-transform duration-150 hover:scale-105 active:scale-95"
          >
            <Plus className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
          </Link>
        </div>

        <NavLink
          to={profilePath}
          aria-current={profileActive ? 'page' : undefined}
          className={cn(
            'relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors',
            profileActive
              ? 'text-[#1D6BFF]'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
          )}
        >
          {profileActive && (
            <motion.span
              layoutId="mobile-dock-pill"
              transition={LIQUID_SPRING}
              aria-hidden="true"
              className="absolute inset-x-3 inset-y-1 rounded-full bg-[#EAF2FF]"
            />
          )}
          <User
            className="relative z-10 h-[21px] w-[21px]"
            strokeWidth={profileActive ? 2.2 : 1.8}
            fill={profileActive ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          <span className="relative z-10">Profile</span>
        </NavLink>
      </nav>
    </div>
  );
}
