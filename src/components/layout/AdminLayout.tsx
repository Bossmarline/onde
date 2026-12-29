import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  FileText,
  Flag,
  FolderTree,
  HardDrive,
  Home,
  LayoutDashboard,
  LifeBuoy,
  Lightbulb,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { BrandLogo } from '@/components/common';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/utilities';

const NAV_GROUPS = [
  {
    title: 'Command Center',
    items: [
      { label: 'Dashboard', to: ROUTES.ADMIN, icon: LayoutDashboard, end: true },
      { label: 'Analytics', to: ROUTES.ADMIN_ANALYTICS, icon: BarChart3, end: false },
      { label: 'System Health', to: ROUTES.ADMIN_HEALTH, icon: Activity, end: false },
    ],
  },
  {
    title: 'Users & Moderation',
    items: [
      { label: 'Users', to: ROUTES.ADMIN_USERS, icon: Users, end: false },
      { label: 'Reports', to: ROUTES.ADMIN_REPORTS, icon: Flag, end: false },
      { label: 'Reputation', to: ROUTES.ADMIN_REPUTATION, icon: Award, end: false },
      { label: 'Trash & Recovery', to: ROUTES.ADMIN_TRASH, icon: Trash2, end: false },
    ],
  },
  {
    title: 'Content & Discovery',
    items: [
      { label: 'Posts & Problems', to: ROUTES.ADMIN_PROBLEMS, icon: AlertCircle, end: false },
      { label: 'Solutions', to: ROUTES.ADMIN_SOLUTIONS, icon: Lightbulb, end: false },
      { label: 'Comments', to: ROUTES.ADMIN_COMMENTS, icon: MessageSquare, end: false },
      { label: 'Categories', to: ROUTES.ADMIN_CATEGORIES, icon: FolderTree, end: false },
      { label: 'Communities', to: ROUTES.ADMIN_COMMUNITIES, icon: FileText, end: false },
      { label: 'Homepage', to: ROUTES.ADMIN_HOMEPAGE, icon: Home, end: false },
      { label: 'Media & Storage', to: ROUTES.ADMIN_MEDIA, icon: HardDrive, end: false },
    ],
  },
  {
    title: 'Comms & Support',
    items: [
      { label: 'Notifications', to: ROUTES.ADMIN_NOTIFICATIONS, icon: Bell, end: false },
      { label: 'Messaging Safety', to: ROUTES.ADMIN_MESSAGES, icon: MessagesSquare, end: false },
      { label: 'Support Tickets', to: ROUTES.ADMIN_SUPPORT, icon: LifeBuoy, end: false },
      { label: 'Time & Help Guide', to: ROUTES.ADMIN_GUIDE, icon: Activity, end: false },
    ],
  },
  {
    title: 'Security & Governance',
    items: [
      { label: 'Roles & Admins', to: ROUTES.ADMIN_ROLES, icon: UserCog, end: false },
      { label: 'Security Center', to: ROUTES.ADMIN_SECURITY, icon: Lock, end: false },
      { label: 'Audit Logs', to: ROUTES.ADMIN_AUDIT, icon: ScrollText, end: false },
      { label: 'Platform Controls', to: ROUTES.ADMIN_CONTROLS, icon: Sliders, end: false },
      { label: 'Settings', to: ROUTES.ADMIN_SETTINGS, icon: Settings, end: false },
    ],
  },
] as const;

export function AdminLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickFilter, setQuickFilter] = useState('');

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.LANDING);
  };

  const renderNav = (isMobile = false) => (
    <div className="flex flex-col gap-4">
      {(!collapsed || isMobile) && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--color-text-muted)]" />
          <input
            type="search"
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            placeholder="Jump to module..."
            aria-label="Filter admin modules"
            className="h-8.5 w-full rounded-full border border-[var(--color-border-subtle)] bg-white/85 pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[#1D6BFF] focus:outline-none"
          />
        </div>
      )}

      {NAV_GROUPS.map((group) => {
        const filtered = group.items.filter(
          (i) => !quickFilter.trim() || i.label.toLowerCase().includes(quickFilter.trim().toLowerCase()),
        );
        if (filtered.length === 0) return null;
        return (
          <div key={group.title} className="flex flex-col gap-1">
            {(!collapsed || isMobile) && (
              <p className="px-2.5 text-[10.5px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                {group.title}
              </p>
            )}
            {filtered.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors',
                      collapsed && !isMobile && 'justify-center px-2',
                      isActive
                        ? 'bg-gradient-to-r from-[#EBF3FF] to-[#DCEBFF] text-[#1D6BFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-white/75 hover:text-[var(--color-text-primary)]',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[#F3F7FD]">
      <a href="#admin-main" className="skip-link">
        Skip to main content
      </a>

      <header className="cs-header sticky top-0 z-40">
        <div className="flex h-[60px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="cs-glass-pill inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="cs-glass-pill hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full lg:inline-flex"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
            <BrandLogo to={ROUTES.ADMIN} />
            <Badge tone="info" className="hidden sm:inline-flex">
              <ShieldCheck className="h-3 w-3" /> Super Admin
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-medium text-[var(--color-text-muted)] md:inline">
              {user?.email}
            </span>
            <Link
              to={ROUTES.HOME}
              className="cs-glass-pill inline-flex h-8.5 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">App</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-600 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px] flex-1 gap-4 p-3 sm:p-4">
        <aside
          aria-label="Super Admin navigation"
          className={cn(
            'cs-floating-glass sticky top-[76px] hidden h-[calc(100dvh-92px)] shrink-0 overflow-y-auto rounded-[24px] p-3 transition-all duration-200 lg:block',
            collapsed ? 'w-[68px]' : 'w-[244px]',
          )}
        >
          {renderNav(false)}
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/30 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="cs-floating-glass relative z-10 flex h-full w-[min(85dvw,19rem)] flex-col overflow-y-auto rounded-r-[24px] p-4 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#1D6BFF]" />
                  <span className="text-sm font-bold text-[#0F1E33]">Super Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close admin menu"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/80"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNav(true)}
            </aside>
          </div>
        )}

        <main id="admin-main" className="min-w-0 flex-1 pb-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
