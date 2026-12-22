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
  MessageSquare,
  MessagesSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Star,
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
      { label: 'Admin', to: ROUTES.ADMIN, icon: ShieldCheck },
    ],
  },
] as const;

export function BottomDock() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();

  const isHomeActive = pathname === '/' || pathname === ROUTES.HOME;
  const isChallengesActive = pathname.startsWith('/challenges');
  const isCommunityActive = pathname.startsWith('/communit') || pathname.startsWith('/discussions');
  const isRewardsActive = pathname.startsWith('/leaderboard');

  const navItems = [
    { label: 'Home', to: ROUTES.LANDING, icon: Home, active: isHomeActive },
    { label: 'Challenges', to: ROUTES.CHALLENGES, icon: Trophy, active: isChallengesActive },
    { label: 'Community', to: ROUTES.COMMUNITIES, icon: Users, active: isCommunityActive },
    { label: 'Rewards', to: ROUTES.LEADERBOARD, icon: Star, active: isRewardsActive },
  ];

  return (
    <>
      <nav
        aria-label="Primary navigation"
        className="surface-glass fixed inset-x-0 bottom-0 z-40 border-t border-white/90 shadow-[0_-8px_28px_rgba(24,78,178,0.08)] pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid h-[var(--mobile-nav-height)] max-w-[960px] grid-cols-5 items-stretch px-1 sm:px-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to} className="flex">
                <NavLink
                  to={item.to}
                  aria-current={item.active ? 'page' : undefined}
                  className={cn(
                    'relative flex flex-1 flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] text-[11px] font-semibold transition-colors sm:text-xs',
                    item.active
                      ? 'text-[var(--color-royal-blue)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-royal-blue)]',
                  )}
                >
                  <Icon
                    className={cn('h-5 w-5 sm:h-[22px] sm:w-[22px]', item.active && 'fill-current')}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {item.active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 h-[3.5px] w-12 rounded-full bg-[var(--color-royal-blue)] shadow-[0_2px_8px_rgba(26,99,255,0.4)] sm:w-14"
                    />
                  )}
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
              className="relative flex flex-1 flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] text-[11px] font-semibold text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-royal-blue)] sm:text-xs cursor-pointer"
            >
              <Settings className="h-5 w-5 sm:h-[22px] sm:w-[22px]" aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More in Crowd Solve"
        description="Jump directly to any workspace, community hub, or account page."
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
                      className="sky-inner-card flex items-center gap-2 rounded-[var(--radius-sm)] px-3 py-2.5 text-xs font-semibold text-[var(--color-text-primary)] transition-all hover:border-[var(--color-accent-blue-border)] hover:text-[var(--color-royal-blue)]"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[var(--color-royal-blue)]" aria-hidden="true" />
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
