import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  Menu,
  MessageSquare,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import {
  BrandLogo,
  LIQUID_SPRING,
  MagneticWrap,
  ScrollProgressBar,
  SupabaseStatusBadge,
} from '@/components/common';
import { Avatar } from '@/components/ui';
import { BottomDock } from './BottomDock';
import { cn } from '@/lib/utilities';

const NAV_LINKS = [
  { label: 'Home', to: ROUTES.LANDING, end: true },
  { label: 'Explore', to: ROUTES.EXPLORE, end: false },
  { label: 'Solutions', to: ROUTES.SOLUTIONS, end: false },
  { label: 'Communities', to: ROUTES.COMMUNITIES, end: false },
  { label: 'About', to: ROUTES.ABOUT, end: false },
] as const;

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    if (!q) {
      navigate(ROUTES.SEARCH);
      return;
    }
    navigate(`${ROUTES.SEARCH}?q=${encodeURIComponent(q)}`);
    searchInputRef.current?.blur();
  };

  const profilePath = profile?.username
    ? `/profile/${profile.username}`
    : user
      ? ROUTES.SETTINGS
      : ROUTES.LOGIN;

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Floating macOS-inspired translucent navigation */}
      <header className="cs-header sticky top-0 z-40">
        <div className="mx-auto flex h-[var(--header-height)] w-full max-w-[var(--content-max-width)] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-5">
            <BrandLogo to={ROUTES.LANDING} />

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-0.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/75 p-1 lg:flex"
            >
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'relative rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'text-[var(--color-text-primary)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="public-nav-pill"
                          transition={LIQUID_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.08)] border border-[var(--color-border-subtle)]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Animated expanding search bar */}
            <form
              onSubmit={handleSearch}
              role="search"
              className={cn(
                'hidden items-center gap-2 rounded-full border bg-white/80 px-3 transition-all duration-250 md:flex',
                searchFocused
                  ? 'w-64 border-[var(--color-accent-blue)] bg-white shadow-[0_0_0_3px_rgba(0,98,245,0.1)]'
                  : 'w-44 border-[var(--color-border-subtle)] hover:border-[var(--color-border-default)] lg:w-52',
              )}
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchValue}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search..."
                aria-label="Search problems, solutions, and communities"
                className="h-8.5 w-full min-w-0 bg-transparent text-[13px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
              />
              <kbd className="hidden shrink-0 rounded bg-[var(--color-bg-ice)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--color-text-muted)] xl:inline-block">
                ⌘K
              </kbd>
            </form>

            <Link
              to={ROUTES.NOTIFICATIONS}
              aria-label="Notifications"
              className="cs-glass-pill hidden h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] sm:inline-flex"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              to={ROUTES.MESSAGES}
              aria-label="Messages"
              className="cs-glass-pill hidden h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] xl:inline-flex"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </Link>

            {user ? (
              <>
                <div className="hidden sm:inline-flex">
                  <MagneticWrap strength={0.18}>
                    <Link
                      to={ROUTES.PROBLEMS_CREATE}
                      className="cs-btn-primary inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ask</span>
                    </Link>
                  </MagneticWrap>
                </div>
                <Link
                  to={profilePath}
                  aria-label="User profile"
                  className="inline-flex rounded-full ring-2 ring-white shadow-[var(--shadow-xs)] transition-transform hover:scale-105"
                >
                  <Avatar
                    name={profile?.display_name ?? user.email ?? 'Member'}
                    src={profile?.avatar_url ?? undefined}
                    size="sm"
                  />
                </Link>
              </>
            ) : (
              <>
                <Link
                  to={ROUTES.LOGIN}
                  className="hidden h-9 items-center rounded-full px-3 text-[13px] font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] sm:inline-flex"
                >
                  Sign In
                </Link>
                <MagneticWrap strength={0.18}>
                  <Link
                    to={ROUTES.REGISTER}
                    className="cs-btn-primary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </MagneticWrap>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="cs-glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-primary)] lg:hidden cursor-pointer"
            >
              {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <ScrollProgressBar />

        {menuOpen && (
          <nav
            aria-label="Mobile menu"
            className="cs-floating-glass border-t border-[var(--color-border-subtle)] px-4 py-3 lg:hidden"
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
              <Link
                to={ROUTES.SEARCH}
                onClick={() => setMenuOpen(false)}
                className="rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
              >
                Search
              </Link>
              {!user && (
                <Link
                  to={ROUTES.LOGIN}
                  onClick={() => setMenuOpen(false)}
                  className="mt-1 rounded-full border border-[var(--color-border-default)] bg-white px-3 py-2 text-center text-sm font-medium text-[var(--color-text-primary)]"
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
        className="mx-auto w-full max-w-[var(--content-max-width)] flex-1 px-4 py-6 pb-28 sm:px-6 sm:py-10 lg:pb-16"
      >
        <Outlet />
      </main>

      <footer className="mt-auto border-t border-[var(--color-border-subtle)] bg-white/75 backdrop-blur-md pb-[calc(var(--mobile-nav-height)+24px+env(safe-area-inset-bottom))] lg:pb-0">
        <div className="mx-auto grid w-full max-w-[var(--content-max-width)] gap-8 px-4 py-10 sm:grid-cols-[1.5fr_1fr_1fr_1fr] sm:px-6">
          <div className="flex flex-col gap-3">
            <BrandLogo showTagline to={ROUTES.LANDING} />
            <p className="max-w-xs text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
              A calm, visual problem-solving workspace where people publish real challenges, compare thoughtful solutions, and build together.
            </p>
            <div className="pt-1">
              <SupabaseStatusBadge />
            </div>
          </div>

          <div className="flex flex-col gap-2.5 text-[13px]">
            <p className="text-xs font-semibold tracking-[0.04em] text-[var(--color-text-muted)] uppercase">
              Product
            </p>
            <Link to={ROUTES.HOME} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Home Feed</Link>
            <Link to={ROUTES.EXPLORE} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Explore</Link>
            <Link to={ROUTES.SOLUTIONS} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Solutions</Link>
            <Link to={ROUTES.PROBLEMS_CREATE} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Ask the Crowd</Link>
          </div>

          <div className="flex flex-col gap-2.5 text-[13px]">
            <p className="text-xs font-semibold tracking-[0.04em] text-[var(--color-text-muted)] uppercase">
              Community
            </p>
            <Link to={ROUTES.COMMUNITIES} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Communities</Link>
            <Link to={ROUTES.CHALLENGES} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Challenges</Link>
            <Link to={ROUTES.DISCUSSIONS} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Discussions</Link>
            <Link to={ROUTES.LEADERBOARD} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Contributors</Link>
          </div>

          <div className="flex flex-col gap-2.5 text-[13px]">
            <p className="text-xs font-semibold tracking-[0.04em] text-[var(--color-text-muted)] uppercase">
              Platform
            </p>
            <Link to={ROUTES.ABOUT} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">About</Link>
            <Link to={ROUTES.FAQ} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">FAQ</Link>
            <Link to={ROUTES.GUIDELINES} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Guidelines</Link>
            <Link to={ROUTES.PRIVACY} className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">Privacy & Terms</Link>
          </div>
        </div>
      </footer>

      <div className="lg:hidden">
        <BottomDock />
      </div>
    </div>
  );
}
