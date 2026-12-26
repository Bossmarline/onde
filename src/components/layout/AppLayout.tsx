import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  Bookmark,
  Compass,
  FolderKanban,
  Handshake,
  HelpCircle,
  Home,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessageSquare,
  MessagesSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import {
  BrandLogo,
  LIQUID_EASE,
  LIQUID_SPRING,
  MagneticWrap,
  ScrollProgressBar,
  SupabaseStatusBadge,
} from '@/components/common';
import { Avatar } from '@/components/ui';
import { BottomDock } from './BottomDock';
import { cn } from '@/lib/utilities';

interface SidebarLinkItem {
  readonly label: string;
  readonly to: string;
  readonly icon: typeof Home;
}

const MAIN_LINKS: readonly SidebarLinkItem[] = [
  { label: 'Home', to: ROUTES.HOME, icon: Home },
  { label: 'Explore', to: ROUTES.EXPLORE, icon: Compass },
  { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: LayoutDashboard },
  { label: 'Problems', to: ROUTES.PROBLEMS, icon: AlertCircle },
  { label: 'Solutions', to: ROUTES.SOLUTIONS, icon: Lightbulb },
  { label: 'Communities', to: ROUTES.COMMUNITIES, icon: Users },
  { label: 'Discussions', to: ROUTES.DISCUSSIONS, icon: MessagesSquare },
  { label: 'Challenges', to: ROUTES.CHALLENGES, icon: Sparkles },
  { label: 'Collaborate', to: ROUTES.COLLABORATE, icon: Handshake },
  { label: 'Projects', to: ROUTES.PROJECTS, icon: FolderKanban },
  { label: 'Contributors', to: ROUTES.LEADERBOARD, icon: Trophy },
];

const EXTRA_LINKS: readonly SidebarLinkItem[] = [
  { label: 'Saved Posts', to: ROUTES.SAVED, icon: Bookmark },
  { label: 'Notifications', to: ROUTES.NOTIFICATIONS, icon: Bell },
  { label: 'Messages', to: ROUTES.MESSAGES, icon: MessageSquare },
];

function NavSection({
  items,
  onNavigate,
  layoutPrefix,
}: {
  items: readonly SidebarLinkItem[];
  onNavigate?: () => void;
  layoutPrefix?: string;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.to}>
            <NavLink
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-[13.5px] font-medium transition-colors duration-150',
                  isActive
                    ? 'text-[var(--color-accent-blue)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]/70 hover:text-[var(--color-text-primary)]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && layoutPrefix && (
                    <motion.span
                      layoutId={`${layoutPrefix}-active`}
                      transition={LIQUID_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--color-accent-blue-soft)] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] border border-[var(--color-accent-blue-border)]/60"
                    />
                  )}
                  <Icon
                    className={cn(
                      'relative z-10 h-4 w-4 shrink-0',
                      isActive ? 'text-[var(--color-accent-blue)]' : 'text-[var(--color-text-muted)]',
                    )}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { user, profile, isModeratorOrAdmin } = useAuth();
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
    navigate(q ? `${ROUTES.SEARCH}?q=${encodeURIComponent(q)}` : ROUTES.SEARCH);
    searchInputRef.current?.blur();
  };

  const extraItems: readonly SidebarLinkItem[] = isModeratorOrAdmin
    ? [...EXTRA_LINKS, { label: 'Admin Console', to: ROUTES.ADMIN, icon: ShieldCheck }]
    : EXTRA_LINKS;

  const profilePath = profile?.username
    ? `/profile/${profile.username}`
    : user
      ? ROUTES.SETTINGS
      : ROUTES.LOGIN;

  const displayName = profile?.display_name ?? user?.email ?? 'Account';

  const bottomItems: readonly SidebarLinkItem[] = [
    { label: 'Help Center', to: ROUTES.HELP, icon: HelpCircle },
    { label: 'Settings', to: ROUTES.SETTINGS, icon: Settings },
    { label: user ? 'Profile' : 'Sign In', to: profilePath, icon: User },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Translucent macOS top toolbar */}
      <header className="cs-header sticky top-0 z-40">
        <div className="flex h-[var(--header-height)] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-expanded={sidebarOpen}
              aria-controls="app-mobile-sidebar"
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="cs-glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-primary)] lg:hidden cursor-pointer"
            >
              {sidebarOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
            <BrandLogo to={ROUTES.HOME} />
          </div>

          <form
            onSubmit={handleSearch}
            role="search"
            className="hidden max-w-md flex-1 items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-white/80 px-3.5 transition-all focus-within:border-[var(--color-accent-blue)] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(0,98,245,0.1)] md:flex"
          >
            <Search className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search problems, solutions, communities..."
              aria-label="Global search"
              className="h-9 w-full bg-transparent text-[13px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
            />
            <kbd className="shrink-0 rounded bg-[var(--color-bg-ice)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--color-text-muted)]">
              ⌘K
            </kbd>
          </form>

          <div className="flex items-center gap-2">
            <div className="hidden xl:block">
              <SupabaseStatusBadge />
            </div>
            <Link
              to={ROUTES.SEARCH}
              aria-label="Search Crowd Solve"
              className="cs-glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] md:hidden"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to={ROUTES.MESSAGES}
              aria-label="Messages"
              className="cs-glass-pill hidden h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] sm:inline-flex"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to={ROUTES.NOTIFICATIONS}
              aria-label="Notifications"
              className="cs-glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div className="hidden sm:inline-flex">
              <MagneticWrap strength={0.16}>
                <Link
                  to={ROUTES.PROBLEMS_CREATE}
                  className="cs-btn-primary inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-medium"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Ask the Crowd</span>
                </Link>
              </MagneticWrap>
            </div>
            {user ? (
              <Link
                to={profilePath}
                aria-label={displayName}
                className="rounded-full ring-2 ring-white shadow-[var(--shadow-xs)] transition-transform hover:scale-105"
              >
                <Avatar name={displayName} src={profile?.avatar_url ?? undefined} size="sm" />
              </Link>
            ) : (
              <Link
                to={ROUTES.LOGIN}
                className="cs-glass-pill inline-flex h-9 items-center rounded-full px-3.5 text-xs font-medium text-[var(--color-text-primary)]"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-0 lg:gap-4 lg:px-4 lg:py-4">
        {/* Floating macOS / Arc-inspired Sidebar */}
        <aside
          aria-label="Application navigation"
          className="cs-floating-glass sticky top-[calc(var(--header-height)+16px)] hidden h-[calc(100dvh-var(--header-height)-32px)] w-[var(--sidebar-width)] shrink-0 flex-col justify-between overflow-y-auto rounded-[var(--radius-xl)] p-3 lg:flex"
        >
          <div className="flex flex-col gap-4">
            <div>
              <p className="mb-1.5 px-3 text-[10.5px] font-semibold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
                Discover
              </p>
              <NavSection items={MAIN_LINKS} layoutPrefix="desktop-sidebar" />
            </div>
            <div className="border-t border-[var(--color-border-subtle)] pt-3">
              <p className="mb-1.5 px-3 text-[10.5px] font-semibold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
                Workspace
              </p>
              <NavSection items={extraItems} layoutPrefix="desktop-sidebar" />
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-3">
            <NavSection items={bottomItems} layoutPrefix="desktop-sidebar" />
          </div>
        </aside>

        {/* Mobile Slide-Over Drawer */}
        <AnimatePresence>
          {sidebarOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                aria-hidden="true"
                onClick={() => setSidebarOpen(false)}
                className="fixed inset-0 bg-slate-900/28 backdrop-blur-sm"
              />
              <motion.aside
                id="app-mobile-sidebar"
                aria-label="Mobile application navigation"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.26, ease: LIQUID_EASE }}
                className="cs-floating-glass relative z-10 flex w-[min(84dvw,19rem)] flex-col justify-between overflow-y-auto rounded-r-[var(--radius-xl)] px-3 py-4 shadow-[var(--shadow-lg)]"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between px-2 pb-1">
                    <BrandLogo to={ROUTES.HOME} />
                    <button
                      type="button"
                      onClick={() => setSidebarOpen(false)}
                      aria-label="Close navigation menu"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <NavSection items={MAIN_LINKS} onNavigate={() => setSidebarOpen(false)} />
                  <div className="border-t border-[var(--color-border-subtle)] pt-3">
                    <NavSection items={extraItems} onNavigate={() => setSidebarOpen(false)} />
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-[var(--color-border-subtle)] pt-3">
                  <NavSection items={bottomItems} onNavigate={() => setSidebarOpen(false)} />
                  <div className="px-2">
                    <SupabaseStatusBadge />
                  </div>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <main
          id="main-content"
          className="min-w-0 flex-1 px-4 py-5 pb-28 sm:px-6 lg:px-3 lg:py-2 lg:pb-12"
        >
          <Outlet />
        </main>
      </div>

      <div className="lg:hidden">
        <BottomDock />
      </div>
    </div>
  );
}
