import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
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
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';
import { LIQUID_EASE } from '@/components/common/MotionPrimitives';
import { Avatar } from '@/components/ui';
import { cn } from '@/lib/utilities';

interface SidebarLinkItem {
  readonly label: string;
  readonly to: string;
  readonly icon: typeof Home;
}

const MAIN_LINKS: readonly SidebarLinkItem[] = [
  { label: 'Home', to: ROUTES.HOME, icon: Home },
  { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: LayoutDashboard },
  { label: 'Explore', to: ROUTES.EXPLORE, icon: Compass },
  { label: 'Problems', to: ROUTES.PROBLEMS, icon: AlertCircle },
  { label: 'Solutions', to: ROUTES.SOLUTIONS, icon: Lightbulb },
  { label: 'Communities', to: ROUTES.COMMUNITIES, icon: Users },
  { label: 'Discussions', to: ROUTES.DISCUSSIONS, icon: MessagesSquare },
  { label: 'Challenges', to: ROUTES.CHALLENGES, icon: Sparkles },
  { label: 'Collaboration', to: ROUTES.COLLABORATE, icon: Handshake },
  { label: 'Projects', to: ROUTES.PROJECTS, icon: FolderKanban },
  { label: 'Leaderboard', to: ROUTES.LEADERBOARD, icon: Trophy },
];

const EXTRA_LINKS: readonly SidebarLinkItem[] = [
  { label: 'Saved Items', to: ROUTES.SAVED, icon: Bookmark },
  { label: 'Notifications', to: ROUTES.NOTIFICATIONS, icon: Bell },
  { label: 'Messages', to: ROUTES.MESSAGES, icon: MessageSquare },
  { label: 'Admin', to: ROUTES.ADMIN, icon: ShieldCheck },
];

const BOTTOM_LINKS: readonly SidebarLinkItem[] = [
  { label: 'Help Center', to: ROUTES.HELP, icon: HelpCircle },
  { label: 'Settings', to: ROUTES.SETTINGS, icon: Settings },
  { label: 'User Profile', to: '/profile/aarav_mehta', icon: User },
];

const MOBILE_BOTTOM_TABS = [
  { label: 'Home', to: ROUTES.HOME, icon: Home },
  { label: 'Explore', to: ROUTES.EXPLORE, icon: Compass },
  { label: 'Create', to: ROUTES.CREATE_PROBLEM, icon: Plus, isCreate: true },
  { label: 'Communities', to: ROUTES.COMMUNITIES, icon: Users },
  { label: 'Profile', to: '/profile/aarav_mehta', icon: User },
] as const;

function NavSection({
  items,
  onNavigate,
}: {
  items: readonly SidebarLinkItem[];
  onNavigate?: () => void;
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
                  'flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-[var(--color-light-blue)] text-[var(--color-accent-blue)] shadow-[var(--shadow-xs)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Top Glass Header */}
      <header className="surface-glass sticky top-0 z-40 border-b border-[var(--color-border-subtle)]">
        <div className="flex h-[var(--header-height)] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-expanded={sidebarOpen}
              aria-controls="app-mobile-sidebar"
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] lg:hidden cursor-pointer"
            >
              {sidebarOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <BrandLogo to={ROUTES.HOME} />
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="hidden xl:block">
              <SupabaseStatusBadge />
            </div>
            <Link
              to={ROUTES.SEARCH}
              aria-label="Search CrowdSolve"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to={ROUTES.NOTIFICATIONS}
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-[var(--color-accent-blue)]"
              />
            </Link>
            <Link
              to={ROUTES.CREATE_PROBLEM}
              className="hidden h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-3.5 text-sm font-medium text-white shadow-[var(--shadow-xs)] transition-all hover:bg-[var(--color-accent-blue-hover)] active:scale-[0.98] sm:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Problem</span>
            </Link>
            <Link
              to="/profile/aarav_mehta"
              aria-label="User profile preview"
              className="rounded-full transition-transform hover:scale-105"
            >
              <Avatar name="Aarav Mehta" size="sm" />
            </Link>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop Sticky Left Sidebar */}
        <aside
          aria-label="Application navigation"
          className="sticky top-[var(--header-height)] hidden h-[calc(100dvh-var(--header-height))] w-[var(--sidebar-width)] shrink-0 flex-col justify-between overflow-y-auto border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/72 px-3 py-4 backdrop-blur-sm lg:flex"
        >
          <div className="flex flex-col gap-5">
            <NavSection items={MAIN_LINKS} />
            <div className="border-t border-[var(--color-border-subtle)] pt-4">
              <NavSection items={EXTRA_LINKS} />
            </div>
          </div>

          <div className="mt-6 border-t border-[var(--color-border-subtle)] pt-4">
            <NavSection items={BOTTOM_LINKS} />
          </div>
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {sidebarOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                aria-hidden="true"
                onClick={() => setSidebarOpen(false)}
                className="fixed inset-0 bg-[#192b40]/25 backdrop-blur-[3px]"
              />
              <motion.aside
                id="app-mobile-sidebar"
                aria-label="Mobile application navigation"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.28, ease: LIQUID_EASE }}
                className="relative z-10 flex w-[min(82dvw,18.5rem)] flex-col justify-between overflow-y-auto border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-4 shadow-[var(--shadow-lg)]"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between px-2 pb-1">
                    <BrandLogo to={ROUTES.HOME} />
                    <button
                      type="button"
                      onClick={() => setSidebarOpen(false)}
                      aria-label="Close navigation menu"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <NavSection items={MAIN_LINKS} onNavigate={() => setSidebarOpen(false)} />
                  <div className="border-t border-[var(--color-border-subtle)] pt-3">
                    <NavSection items={EXTRA_LINKS} onNavigate={() => setSidebarOpen(false)} />
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-[var(--color-border-subtle)] pt-3">
                  <NavSection items={BOTTOM_LINKS} onNavigate={() => setSidebarOpen(false)} />
                  <div className="px-2">
                    <SupabaseStatusBadge />
                  </div>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content (bottom padding on mobile clears fixed bottom nav) */}
        <main
          id="main-content"
          className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10"
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="surface-glass fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border-subtle)] px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="mx-auto grid h-[var(--mobile-nav-height)] max-w-md grid-cols-5 items-center">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const isCreate = 'isCreate' in tab && tab.isCreate;
            return (
              <li key={tab.to} className="flex justify-center">
                <NavLink
                  to={tab.to}
                  aria-label={tab.label}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] px-2 py-1.5 text-[10px] font-medium transition-colors',
                      isCreate
                        ? 'h-11 w-11 bg-[var(--color-accent-blue)] text-white shadow-[var(--shadow-sm)]'
                        : isActive
                          ? 'text-[var(--color-accent-blue)]'
                          : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
                    )
                  }
                >
                  <Icon className={cn('h-5 w-5', isCreate && 'h-5 w-5')} aria-hidden="true" />
                  {!isCreate && <span>{tab.label}</span>}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
