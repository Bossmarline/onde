import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Bookmark,
  Compass,
  FolderKanban,
  Handshake,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  Lightbulb,
  LogIn,
  Menu,
  MessageSquare,
  MessagesSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { Dialog } from '@/components/ui';
import { cn } from '@/lib/utilities';

const MORE_GROUPS = [
  {
    heading: 'Explore & Solve',
    items: [
      { label: 'Home Feed', to: ROUTES.HOME, icon: Home },
      { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: LayoutDashboard },
      { label: 'Explore', to: ROUTES.EXPLORE, icon: Compass },
      { label: 'Problems', to: ROUTES.PROBLEMS, icon: AlertCircle },
      { label: 'Create Problem', to: ROUTES.PROBLEMS_CREATE, icon: Plus },
      { label: 'Solutions', to: ROUTES.SOLUTIONS, icon: Lightbulb },
      { label: 'Categories', to: ROUTES.CATEGORIES, icon: Compass },
      { label: 'Search', to: ROUTES.SEARCH, icon: Search },
    ],
  },
  {
    heading: 'Collaborate & Account',
    items: [
      { label: 'Discussions', to: ROUTES.DISCUSSIONS, icon: MessagesSquare },
      { label: 'Collaborate', to: ROUTES.COLLABORATE, icon: Handshake },
      { label: 'Projects', to: ROUTES.PROJECTS, icon: FolderKanban },
      { label: 'Saved Items', to: ROUTES.SAVED, icon: Bookmark },
      { label: 'Notifications', to: ROUTES.NOTIFICATIONS, icon: Bell },
      { label: 'Messages', to: ROUTES.MESSAGES, icon: MessageSquare },
      { label: 'Settings', to: ROUTES.SETTINGS, icon: Settings },
    ],
  },
  {
    heading: 'Platform & Access',
    items: [
      { label: 'About', to: ROUTES.ABOUT, icon: Info },
      { label: 'FAQ', to: ROUTES.FAQ, icon: HelpCircle },
      { label: 'Guidelines', to: ROUTES.GUIDELINES, icon: ShieldCheck },
      { label: 'Sign In', to: ROUTES.LOGIN, icon: LogIn },
      { label: 'Register', to: ROUTES.REGISTER, icon: UserPlus },
    ],
  },
] as const;

export function BottomDock() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();

  const navItems = [
    { label: 'Home', to: ROUTES.LANDING, icon: Home, active: pathname === '/' || pathname === ROUTES.HOME },
    { label: 'Problems', to: ROUTES.PROBLEMS, icon: AlertCircle, active: pathname.startsWith('/problems') },
    { label: 'Challenges', to: ROUTES.CHALLENGES, icon: Trophy, active: pathname.startsWith('/challenges') },
    { label: 'Community', to: ROUTES.COMMUNITIES, icon: Users, active: pathname.startsWith('/communit') || pathname.startsWith('/discussions') },
  ];

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border-subtle)] bg-white/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid h-[var(--mobile-nav-height)] max-w-[600px] grid-cols-5 items-stretch px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to} className="flex">
                <NavLink
                  to={item.to}
                  aria-current={item.active ? 'page' : undefined}
                  className={cn(
                    'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                    item.active
                      ? 'text-[var(--color-accent-blue)]'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={item.active ? 2.2 : 1.8} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            );
          })}
          <li className="flex">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className="flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <Menu className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Navigate CrowdSolve"
        description="Jump to any section of the platform."
        className="max-w-xl"
      >
        <div className="flex flex-col gap-5">
          {MORE_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="mb-2 text-[11px] font-semibold tracking-[0.05em] text-[var(--color-text-muted)] uppercase">
                {group.heading}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMoreOpen(false)}
                      className="cs-surface flex items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Dialog>
    </>
  );
}
