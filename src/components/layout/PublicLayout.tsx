import { Link, Outlet } from 'react-router-dom';
import { Bell, Search } from 'lucide-react';
import { ROUTES } from '@/constants';
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';
import { BottomDock } from './BottomDock';

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Exact floating pill header matching reference design */}
      <header className="sticky top-0 z-30 pt-2.5 pb-2">
        <div className="mx-auto flex w-full max-w-[960px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
          <BrandLogo pill showTagline to={ROUTES.LANDING} />

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              to={ROUTES.SEARCH}
              aria-label="Search Crowd Solve"
              className="sky-pill inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95 sm:h-12 sm:w-12"
            >
              <Search className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" strokeWidth={2.2} aria-hidden="true" />
            </Link>

            <Link
              to={ROUTES.NOTIFICATIONS}
              aria-label="Notifications"
              className="sky-pill relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95 sm:h-12 sm:w-12"
            >
              <Bell className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" strokeWidth={2.2} aria-hidden="true" />
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#ef4444] ring-2 ring-white sm:top-2.5 sm:right-2.5 sm:h-2.5 sm:w-2.5"
              />
            </Link>

            <Link
              to="/profile/techmind"
              aria-label="TechMind profile"
              className="sky-pill inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full p-0.5 transition-transform hover:scale-105 active:scale-95 sm:h-12 sm:w-12"
            >
              <img
                src="/images/avatar-techmind.webp"
                alt="User profile"
                className="h-full w-full rounded-full object-cover"
              />
            </Link>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[960px] flex-1 px-3.5 pt-2 pb-10 sm:px-6 sm:pt-3"
      >
        <Outlet />
      </main>

      {/* Clean subtle footer positioned above bottom dock */}
      <footer className="mx-auto mb-[calc(var(--mobile-nav-height)+18px)] w-full max-w-[960px] px-3.5 pt-2 sm:px-6">
        <div className="sky-panel flex flex-col items-center justify-between gap-3 rounded-[20px] px-5 py-3.5 text-xs text-[var(--color-text-secondary)] sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 font-medium">
            <Link to={ROUTES.ABOUT} className="hover:text-[var(--color-royal-blue)]">
              About
            </Link>
            <Link to={ROUTES.FAQ} className="hover:text-[var(--color-royal-blue)]">
              FAQ
            </Link>
            <Link to={ROUTES.GUIDELINES} className="hover:text-[var(--color-royal-blue)]">
              Guidelines
            </Link>
            <Link to={ROUTES.PRIVACY} className="hover:text-[var(--color-royal-blue)]">
              Privacy
            </Link>
            <Link to={ROUTES.TERMS} className="hover:text-[var(--color-royal-blue)]">
              Terms
            </Link>
            <Link to={ROUTES.LOGIN} className="text-[var(--color-royal-blue)] hover:underline">
              Sign In
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <SupabaseStatusBadge />
            <span className="hidden text-[11px] text-[var(--color-text-muted)] md:inline">
              Sample UI Metrics
            </span>
          </div>
        </div>
      </footer>

      <BottomDock />
    </div>
  );
}
