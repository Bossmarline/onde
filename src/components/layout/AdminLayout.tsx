import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Flag,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Users,
  UsersRound,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { BrandLogo } from '@/components/common';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/utilities';

const ADMIN_LINKS = [
  { label: 'Overview', to: ROUTES.ADMIN, icon: LayoutDashboard, end: true, adminOnly: false },
  { label: 'Users & Roles', to: ROUTES.ADMIN_USERS, icon: Users, end: false, adminOnly: true },
  { label: 'Problems', to: ROUTES.ADMIN_PROBLEMS, icon: AlertCircle, end: false, adminOnly: false },
  { label: 'Reports', to: ROUTES.ADMIN_REPORTS, icon: Flag, end: false, adminOnly: false },
  { label: 'Communities', to: ROUTES.ADMIN_COMMUNITIES, icon: UsersRound, end: false, adminOnly: false },
  { label: 'Moderation Logs', to: ROUTES.ADMIN_MODERATION, icon: ShieldAlert, end: false, adminOnly: false },
  { label: 'Settings', to: ROUTES.ADMIN_SETTINGS, icon: Settings, end: false, adminOnly: true },
] as const;

export function AdminLayout() {
  const { role, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  const visibleLinks = ADMIN_LINKS.filter((item) => !item.adminOnly || isAdmin);

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.LANDING);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-bg-canvas)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="cs-header sticky top-0 z-40">
        <div className="flex h-[var(--header-height)] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo to={ROUTES.ADMIN} />
            <span className="hidden h-4 w-px bg-[var(--color-border-subtle)] sm:inline-block" aria-hidden="true" />
            <Badge tone="teal" className="hidden sm:inline-flex capitalize">
              {role.replace('_', ' ')}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={ROUTES.HOME}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Exit console</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] px-3 text-xs font-medium text-[var(--color-accent-rose)] transition-colors hover:bg-[#fee2e2] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label="Administration navigation"
          className="flex gap-1 overflow-x-auto border-b border-[var(--color-border-subtle)] bg-white p-3 md:w-[var(--sidebar-width)] md:shrink-0 md:flex-col md:border-r md:border-b-0 md:py-5"
        >
          {visibleLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--color-bg-ice)] text-[var(--color-text-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-canvas)] hover:text-[var(--color-text-primary)]',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
