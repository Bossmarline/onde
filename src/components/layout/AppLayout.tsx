import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, Compass, Home, Plus, Search, User, Users, Bookmark, Settings, ShieldCheck } from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { notificationService } from '@/services';
import { BrandLogo, ScrollProgressBar } from '@/components/common';
import { Avatar } from '@/components/ui';
import { BottomDock } from './BottomDock';
import { cn } from '@/lib/utilities';

export function AppLayout() {
  const { user, profile, isModeratorOrAdmin } = useAuth();
  const { pathname } = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    if (!user) {
      return;
    }
    notificationService.getUnreadCount().then((c) => {
      if (active) setUnreadCount(c);
    });
    const timer = window.setInterval(() => {
      notificationService.getUnreadCount().then((c) => {
        if (active) setUnreadCount(c);
      });
    }, 45000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user, pathname]);

  const profilePath = profile?.username
    ? `/profile/${profile.username}`
    : user
      ? ROUTES.SETTINGS
      : ROUTES.LOGIN;
  const displayName = profile?.display_name ?? user?.email ?? 'Account';

  const desktopLinks = [
    { label: 'Home', to: ROUTES.HOME, icon: Home },
    { label: 'Explore', to: ROUTES.EXPLORE, icon: Compass },
    { label: 'Communities', to: ROUTES.COMMUNITIES, icon: Users },
    { label: 'Saved', to: ROUTES.SAVED, icon: Bookmark },
    { label: 'Settings', to: ROUTES.SETTINGS, icon: Settings },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-bg-canvas)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Compact, translucent macOS top header matching reference mockup */}
      <header className="cs-header sticky top-0 z-40">
        <div className="mx-auto flex h-[60px] w-full max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <BrandLogo to={ROUTES.HOME} showVerified />

            {/* Subtle desktop-only nav links */}
            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {desktopLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors',
                        isActive
                          ? 'bg-[#EAF2FF] text-[#1D6BFF]'
                          : 'text-[var(--color-text-secondary)] hover:bg-white/75 hover:text-[var(--color-text-primary)]',
                      )
                    }
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              {isModeratorOrAdmin && (
                <NavLink
                  to={ROUTES.ADMIN}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'bg-[#EAF2FF] text-[#1D6BFF]'
                        : 'text-[var(--color-text-secondary)] hover:bg-white/75 hover:text-[var(--color-text-primary)]',
                    )
                  }
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Admin</span>
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={ROUTES.NOTIFICATIONS}
              aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
              className="cs-glass-pill relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95"
            >
              <Bell className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden="true" />
              {user && unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#FF3B30] ring-2 ring-white"
                />
              )}
            </Link>

            <Link
              to={ROUTES.SEARCH}
              aria-label="Search CrowdSolve"
              className="cs-glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95"
            >
              <Search className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
            </Link>

            <Link
              to={ROUTES.PROBLEMS_CREATE}
              aria-label="Create post"
              className="cs-btn-primary hidden h-10 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#2B82FF] to-[#0D5EFF] px-4 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(13,94,255,0.28)] lg:inline-flex"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
              <span>Create</span>
            </Link>

            <Link
              to={profilePath}
              aria-label={user ? displayName : 'Sign in'}
              className="hidden rounded-full ring-2 ring-white shadow-[var(--shadow-xs)] transition-transform hover:scale-105 lg:inline-flex"
            >
              {user ? (
                <Avatar name={displayName} src={profile?.avatar_url ?? undefined} size="sm" />
              ) : (
                <span className="cs-glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-primary)]">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </Link>
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      {/* Focused, comfortable reading width social canvas */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[760px] flex-1 px-3 py-3 pb-28 sm:px-5 sm:py-5 lg:max-w-[780px] lg:pb-14"
      >
        <Outlet />
      </main>

      <div className="lg:hidden">
        <BottomDock />
      </div>
    </div>
  );
}
