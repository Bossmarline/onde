import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';
import { BottomDock } from './BottomDock';
import { cn } from '@/lib/utilities';

const NAV_LINKS = [
  { label: 'Explore', to: ROUTES.EXPLORE },
  { label: 'Problems', to: ROUTES.PROBLEMS },
  { label: 'Challenges', to: ROUTES.CHALLENGES },
  { label: 'Categories', to: ROUTES.CATEGORIES },
  { label: 'About', to: ROUTES.ABOUT },
] as const;

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-bg-canvas)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="cs-header sticky top-0 z-30">
        <div className="mx-auto flex h-[var(--header-height)] w-full max-w-[var(--content-max-width)] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-7">
            <BrandLogo to={ROUTES.LANDING} />
            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-[var(--color-bg-ice)] text-[var(--color-text-primary)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <Link
                to={ROUTES.DASHBOARD}
                className="cs-btn-primary inline-flex h-9 items-center rounded-[var(--radius-sm)] px-3.5 text-sm font-medium transition-colors"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to={ROUTES.LOGIN}
                  className="hidden h-9 items-center rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] sm:inline-flex"
                >
                  Sign In
                </Link>
                <Link
                  to={ROUTES.REGISTER}
                  className="cs-btn-primary inline-flex h-9 items-center rounded-[var(--radius-sm)] px-3.5 text-sm font-medium transition-colors"
                >
                  Get Started
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-white text-[var(--color-text-primary)] md:hidden cursor-pointer"
            >
              {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            aria-label="Mobile menu"
            className="border-t border-[var(--color-border-subtle)] bg-white px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
                >
                  {item.label}
                </Link>
              ))}
              {!user && (
                <Link
                  to={ROUTES.LOGIN}
                  onClick={() => setMenuOpen(false)}
                  className="mt-1 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] px-3 py-2 text-center text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-ice)]"
                >
                  Sign In
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[var(--content-max-width)] flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <Outlet />
      </main>

      <footer className="mt-auto border-t border-[var(--color-border-subtle)] bg-white pb-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom))] md:pb-0">
        <div className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-col items-start justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
          <div className="flex flex-col gap-2">
            <BrandLogo to={ROUTES.LANDING} />
            <p className="max-w-sm text-xs leading-relaxed text-[var(--color-text-muted)]">
              A community-powered platform for publishing real-world problems, sharing practical solutions, and collaborating in the open.
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[var(--color-text-secondary)]">
              <Link to={ROUTES.ABOUT} className="hover:text-[var(--color-text-primary)]">
                About
              </Link>
              <Link to={ROUTES.FAQ} className="hover:text-[var(--color-text-primary)]">
                FAQ
              </Link>
              <Link to={ROUTES.GUIDELINES} className="hover:text-[var(--color-text-primary)]">
                Guidelines
              </Link>
              <Link to={ROUTES.PRIVACY} className="hover:text-[var(--color-text-primary)]">
                Privacy
              </Link>
              <Link to={ROUTES.TERMS} className="hover:text-[var(--color-text-primary)]">
                Terms
              </Link>
            </div>
            <SupabaseStatusBadge />
          </div>
        </div>
      </footer>

      <div className="md:hidden">
        <BottomDock />
      </div>
    </div>
  );
}
