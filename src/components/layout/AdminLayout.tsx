import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Flag,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Users,
  UsersRound,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { BrandLogo } from '@/components/common';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/utilities';

const ADMIN_LINKS = [
  { label: 'Overview', to: ROUTES.ADMIN, icon: LayoutDashboard, end: true },
  { label: 'Users', to: ROUTES.ADMIN_USERS, icon: Users, end: false },
  { label: 'Problems', to: ROUTES.ADMIN_PROBLEMS, icon: AlertCircle, end: false },
  { label: 'Reports', to: ROUTES.ADMIN_REPORTS, icon: Flag, end: false },
  { label: 'Communities', to: ROUTES.ADMIN_COMMUNITIES, icon: UsersRound, end: false },
  { label: 'Moderation', to: ROUTES.ADMIN_MODERATION, icon: ShieldAlert, end: false },
  { label: 'Settings', to: ROUTES.ADMIN_SETTINGS, icon: Settings, end: false },
] as const;

export function AdminLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-bg-canvas)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="surface-glass sticky top-0 z-40 border-b border-[var(--color-border-subtle)]">
        <div className="flex h-[var(--header-height)] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo to={ROUTES.ADMIN} />
            <Badge tone="teal">Admin Shell</Badge>
          </div>
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Exit to app
          </Link>
        </div>
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label="Administration navigation"
          className="flex gap-1 overflow-x-auto border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/75 p-3 md:w-[var(--sidebar-width)] md:shrink-0 md:flex-col md:border-r md:border-b-0 md:py-5"
        >
          {ADMIN_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--color-accent-teal-soft)] text-[var(--color-accent-teal)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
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
