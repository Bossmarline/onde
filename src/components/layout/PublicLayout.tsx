import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { APP_META, ROUTES } from '@/constants';
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';
import { LIQUID_EASE } from '@/components/common/MotionPrimitives';
import { cn } from '@/lib/utilities';

const PUBLIC_NAV_LINKS = [
  { label: 'Explore', to: ROUTES.EXPLORE },
  { label: 'Categories', to: ROUTES.CATEGORIES },
  { label: 'FAQ', to: ROUTES.FAQ },
  { label: 'About', to: ROUTES.ABOUT },
] as const;

export function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="surface-glass sticky top-0 z-40 border-b border-[var(--color-border-subtle)]">
        <div className="mx-auto flex h-[var(--header-height)] w-full max-w-[var(--content-max-width)] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <BrandLogo />

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-[var(--radius-sm)] px-3.5 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              to={ROUTES.LOGIN}
              className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] px-3.5 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              Sign In
            </Link>
            <Link
              to={ROUTES.REGISTER}
              className="inline-flex h-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white shadow-[var(--shadow-xs)] transition-all hover:bg-[var(--color-accent-blue-hover)] active:scale-[0.98]"
            >
              Get Started
            </Link>
          </div>

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-nav"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              id="public-mobile-nav"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: LIQUID_EASE }}
              className="overflow-hidden border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/95 px-4 backdrop-blur-md md:hidden"
            >
              <div className="py-4">
                <ul className="flex flex-col gap-1">
                  {PUBLIC_NAV_LINKS.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'block rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]'
                              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
                          )
                        }
                      >
                        {item.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-4">
                  <Link
                    to={ROUTES.LOGIN}
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-sm font-medium text-[var(--color-text-primary)]"
                  >
                    Sign In
                  </Link>
                  <Link
                    to={ROUTES.REGISTER}
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white"
                  >
                    Get Started
                  </Link>
                </div>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[var(--content-max-width)] flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8"
      >
        <Outlet />
      </main>

      <footer className="border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/80 backdrop-blur-sm">
        <div className="mx-auto grid w-full max-w-[var(--content-max-width)] gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-2">
            <BrandLogo showTagline />
            <p className="max-w-sm text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Community-powered problem solving built for students, engineers, researchers, and
              builders across {APP_META.initialMarket} and beyond.
            </p>
            <div className="pt-1">
              <SupabaseStatusBadge />
            </div>
          </div>

          <div className="flex flex-col gap-2 text-sm">
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
              Platform
            </p>
            <Link to={ROUTES.EXPLORE} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Explore Problems
            </Link>
            <Link to={ROUTES.COMMUNITIES} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Communities
            </Link>
            <Link to={ROUTES.CHALLENGES} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Challenges
            </Link>
            <Link to={ROUTES.ABOUT} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              About
            </Link>
          </div>

          <div className="flex flex-col gap-2 text-sm">
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
              Support & Legal
            </p>
            <Link to={ROUTES.HELP} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Help Center
            </Link>
            <Link to={ROUTES.FAQ} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              FAQ
            </Link>
            <Link to={ROUTES.GUIDELINES} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Community Guidelines
            </Link>
            <Link to={ROUTES.PRIVACY} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Privacy Policy
            </Link>
            <Link to={ROUTES.TERMS} className="text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]">
              Terms of Service
            </Link>
          </div>
        </div>
        <div className="border-t border-[var(--color-border-subtle)] px-4 py-4 text-center text-xs text-[var(--color-text-muted)]">
          © 2026 CrowdSolve · Don&apos;t Just Scroll. Solve Something.
        </div>
      </footer>
    </div>
  );
}
