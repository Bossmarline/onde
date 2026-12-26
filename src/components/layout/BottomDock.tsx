import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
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
import { LIQUID_SPRING } from '@/components/common/MotionPrimitives';
import { cn } from '@/lib/utilities';

const MORE_GROUPS = [
  {
    heading: 'Discover & Solve',
    items: [
      { label: 'Home Feed', to: ROUTES.HOME, icon: Home },
      { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: LayoutDashboard },
      { label: 'Problems', to: ROUTES.PROBLEMS, icon: AlertCircle },
      { label: 'Solutions', to: ROUTES.SOLUTIONS, icon: Lightbulb },
      { label: 'Categories', to: ROUTES.CATEGORIES, icon: Compass },
      { label: 'Challenges', to: ROUTES.CHALLENGES, icon: Trophy },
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

  const leftItems = [
    { label: 'Home', to: ROUTES.HOME, icon: Home, active: pathname === '/' || pathname === ROUTES.HOME },
    { label: 'Explore', to: ROUTES.EXPLORE, icon: Compass, active: pathname.startsWith('/explore') || pathname.startsWith('/categories') },
  ];

  const rightItems = [
    { label: 'Groups', to: ROUTES.COMMUNITIES, icon: Users, active: pathname.startsWith('/communit') || pathname.startsWith('/discussions') },
  ];

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(10px+env(safe-area-inset-bottom))]">
        <nav
          aria-label="Mobile navigation"
          className="cs-floating-glass pointer-events-auto grid h-[64px] w-full max-w-[440px] grid-cols-5 items-center rounded-full px-1.5 shadow-[0_14px_38px_rgba(15,35,75,0.14),inset_0_1px_0_rgba(255,255,255,0.95)]"
        >
          {leftItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={item.active ? 'page' : undefined}
                className={cn(
                  'relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-medium transition-colors',
                  item.active
                    ? 'text-[var(--color-accent-blue)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {item.active && (
                  <motion.span
                    layoutId="mobile-dock-pill"
                    transition={LIQUID_SPRING}
                    aria-hidden="true"
                    className="absolute inset-x-1 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
                  />
                )}
                <Icon className="relative z-10 h-[19px] w-[19px]" strokeWidth={item.active ? 2.2 : 1.8} aria-hidden="true" />
                <span className="relative z-10">{item.label}</span>
              </NavLink>
            );
          })}

          {/* Raised Floating Create Button */}
          <div className="flex items-center justify-center">
            <Link
              to={ROUTES.PROBLEMS_CREATE}
              aria-label="Ask the Crowd"
              className="cs-btn-primary -mt-5 inline-flex h-12 w-12 items-center justify-center rounded-full ring-4 ring-white/90 shadow-[0_10px_24px_rgba(0,98,245,0.34)] transition-transform active:scale-95"
            >
              <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
            </Link>
          </div>

          {rightItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={item.active ? 'page' : undefined}
                className={cn(
                  'relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-medium transition-colors',
                  item.active
                    ? 'text-[var(--color-accent-blue)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {item.active && (
                  <motion.span
                    layoutId="mobile-dock-pill"
                    transition={LIQUID_SPRING}
                    aria-hidden="true"
                    className="absolute inset-x-1 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
                  />
                )}
                <Icon className="relative z-10 h-[19px] w-[19px]" strokeWidth={item.active ? 2.2 : 1.8} aria-hidden="true" />
                <span className="relative z-10">{item.label}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Menu className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      </div>

      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Navigate Crowd Solve"
        description="Jump to any feed, community hub, or workspace."
        className="max-w-xl"
      >
        <div className="flex flex-col gap-5">
          {MORE_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="mb-2 text-[11px] font-semibold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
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
                      <Icon className="h-4 w-4 shrink-0 text-[var(--color-accent-blue)]" aria-hidden="true" />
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
