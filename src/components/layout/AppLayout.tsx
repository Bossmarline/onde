import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  BookOpen,
  Command,
  Compass,
  Home,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Search,
  Settings,
  User,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useActivityTracker } from '@/hooks/useActivityTracker';
import { useTabSwipeNavigation } from '@/hooks/useTabSwipeNavigation';
import { showLocalWebNotification } from '@/lib/webPush';
import { usePreferences } from '@/app/providers/PreferencesContext';
import { useTranslation } from '@/lib/i18n';
import { messagingService, notificationService } from '@/services';
import { getSupabaseClient } from '@/lib/supabase';
import {
  BrandLogo,
  CommandPalette,
  MotionBadge,
  OnboardingTour,
  PwaStatusBar,
  ScrollProgressBar,
} from '@/components/common';
import { CreateActionSheet } from '@/components/social/CreateActionSheet';
import { Avatar, Tooltip, useToast } from '@/components/ui';
import { BottomDock } from './BottomDock';
import { cn } from '@/lib/utilities';

/**
 * Primary application shell with desktop top navigation, live Supabase Realtime
 * unread counters for messages & notifications, and the 5-item mobile bottom dock.
 */
export function AppLayout() {
  const { user, profile } = useAuth();
  const { push } = useToast();
  useActivityTracker(user?.id);
  const { preferences } = usePreferences();
  const { t, locale } = useTranslation();
  const { pathname } = useLocation();
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [commandOpen, setCommandOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshUnreadCounts = useCallback(async () => {
    if (!user) return;
    const [notifCount, msgCount] = await Promise.all([
      notificationService.getUnreadCount().catch(() => 0),
      messagingService.getUnreadCount().catch(() => 0),
    ]);
    setUnreadNotifications(notifCount);
    setUnreadMessages(msgCount);
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const loadInitial = async () => {
      const [notifCount, msgCount] = await Promise.all([
        notificationService.getUnreadCount().catch(() => 0),
        messagingService.getUnreadCount().catch(() => 0),
      ]);
      if (!active) return;
      setUnreadNotifications(notifCount);
      setUnreadMessages(msgCount);
    };

    void loadInitial();

    const client = getSupabaseClient();
    if (client) {
      try {
        void Promise.resolve(
          (client as unknown as { rpc: (fn: string) => Promise<unknown> }).rpc('touch_last_seen'),
        ).catch(() => undefined);
      } catch {
        // Ignore gracefully if RPC is unavailable.
      }
    }

    const unsubNotifications = notificationService.subscribeToNotifications(user.id, () => {
      if (active) {
        void refreshUnreadCounts();
        push({
          variant: 'info',
          title: 'New Notification',
          description: 'Someone interacted with your post or profile.',
        });
        void showLocalWebNotification(
          'New Notification — Crowd Solve',
          'Someone interacted with your post or profile.',
          '/notifications',
          'crowdsolve-notification',
        );
      }
    });
    const unsubInbox = messagingService.subscribeToInbox(user.id, () => {
      if (active) {
        void refreshUnreadCounts();
        push({
          variant: 'info',
          title: 'New Message',
          description: 'You received a new encrypted message.',
        });
        void showLocalWebNotification(
          'New Message — Crowd Solve',
          'You received a new message. Tap to open.',
          '/messages',
          'crowdsolve-message',
        );
      }
    });

    const timer = window.setInterval(() => {
      if (active && document.visibilityState === 'visible') {
        void refreshUnreadCounts();
      }
    }, 45000);

    return () => {
      active = false;
      unsubNotifications();
      unsubInbox();
      window.clearInterval(timer);
    };
  }, [user?.id, refreshUnreadCounts]);

  useEffect(() => {
    if (!user?.id) return;
    const tId = window.setTimeout(() => {
      void refreshUnreadCounts();
    }, 0);
    return () => window.clearTimeout(tId);
  }, [pathname, user?.id, refreshUnreadCounts]);

  const displayUnreadNotifications = user ? unreadNotifications : 0;
  const displayUnreadMessages = user ? unreadMessages : 0;

  const profilePath = profile?.username
    ? `/profile/${profile.username}`
    : user
      ? ROUTES.SETTINGS
      : ROUTES.LOGIN;
  const tabSwipe = useTabSwipeNavigation(profilePath);
  const displayName = profile?.display_name ?? user?.email ?? 'Account';
  const isMessagesRoute =
    pathname === ROUTES.MESSAGES || pathname.startsWith(`${ROUTES.MESSAGES}/`);

  const desktopLinks = [
    { label: t('nav.home'), to: ROUTES.HOME, icon: Home, badge: 0, xlOnly: false },
    { label: t('nav.explore'), to: ROUTES.EXPLORE, icon: Compass, badge: 0, xlOnly: false },
    { label: locale === 'hi' ? 'स्ट्रीम' : 'Stream', to: ROUTES.STREAM, icon: Layers, badge: 0, xlOnly: false },
    { label: t('nav.communities'), to: ROUTES.COMMUNITIES, icon: Users, badge: 0, xlOnly: false },
    {
      label: t('nav.messages'),
      to: ROUTES.MESSAGES,
      icon: MessageSquare,
      badge: displayUnreadMessages,
      xlOnly: false,
    },
    { label: t('nav.saved'), to: ROUTES.SAVED, icon: Bookmark, badge: 0, xlOnly: false },
    { label: t('nav.dashboard'), to: ROUTES.DASHBOARD, icon: LayoutDashboard, badge: 0, xlOnly: false },
    {
      label: locale === 'hi' ? 'ज्ञान' : 'Knowledge',
      to: '/knowledge',
      icon: BookOpen,
      badge: 0,
      xlOnly: true,
    },
    { label: t('nav.settings'), to: ROUTES.SETTINGS, icon: Settings, badge: 0, xlOnly: true },
  ];

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="cs-header sticky top-0 z-40 safe-area-inset-top">
        <div className="mx-auto flex h-[60px] w-full max-w-[1400px] items-center justify-between gap-2 px-3 sm:px-5 lg:gap-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 xl:gap-4">
            <div className="shrink-0">
              <BrandLogo to={ROUTES.HOME} showVerified />
            </div>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-0.5 lg:flex xl:gap-1"
            >
              {desktopLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'relative shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12.5px] font-medium transition-colors xl:gap-1.5 xl:px-2.5 xl:text-[13px]',
                        item.xlOnly ? 'hidden xl:inline-flex' : 'inline-flex',
                        isActive
                          ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]',
                      )
                    }
                  >
                    <Icon className="hidden h-3.5 w-3.5 shrink-0 2xl:block" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.badge > 0 && (
                      <MotionBadge
                        count={item.badge}
                        tone="blue"
                        size="sm"
                        className="ml-0.5 ring-0"
                      />
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden sm:inline-flex">
              <Tooltip content="Command Palette (Ctrl+K)" side="bottom">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Open command palette"
                  className="cs-glass-pill inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none"
                >
                  <Command className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
                </button>
              </Tooltip>
            </span>

            <Tooltip content={t('nav.notifications')} side="bottom">
              <Link
                to={ROUTES.NOTIFICATIONS}
                aria-label={
                  displayUnreadNotifications > 0
                    ? `${t('nav.notifications')} (${displayUnreadNotifications} unread)`
                    : t('nav.notifications')
                }
                className="cs-glass-pill relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none"
              >
                <Bell className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden="true" />
                {user && displayUnreadNotifications > 0 && (
                  <MotionBadge
                    count={displayUnreadNotifications}
                    tone="rose"
                    size="sm"
                    className="absolute -right-0.5 -top-0.5"
                  />
                )}
              </Link>
            </Tooltip>

            <Tooltip content="Search CrowdSolve" side="bottom">
              <Link
                to={ROUTES.SEARCH}
                aria-label="Search CrowdSolve"
                className="cs-glass-pill inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none"
              >
                <Search className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
              </Link>
            </Tooltip>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Open create menu"
              aria-haspopup="dialog"
              aria-expanded={createOpen}
              className="cs-btn-primary hidden h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[var(--color-btn-primary-start)] to-[var(--color-btn-primary-end)] px-3.5 text-[13px] font-semibold text-[var(--color-text-inverse)] shadow-[var(--shadow-btn-primary)] lg:inline-flex xl:px-4"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              <span>{t('nav.create')}</span>
            </button>

            <Tooltip content={user ? displayName : t('nav.signIn')} side="bottom">
              <Link
                to={profilePath}
                aria-label={user ? displayName : t('nav.signIn')}
                className="hidden shrink-0 rounded-full ring-2 ring-[var(--color-bg-surface)] shadow-[var(--shadow-xs)] transition-transform hover:scale-105 motion-reduce:transition-none lg:inline-flex"
              >
                {user ? (
                  <Avatar
                    name={displayName}
                    src={profile?.avatar_url ?? undefined}
                    size="sm"
                    online={preferences.show_online_status ? true : undefined}
                  />
                ) : (
                  <span className="cs-glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-text-primary)]">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
              </Link>
            </Tooltip>
          </div>
        </div>
        <ScrollProgressBar />
      </header>

      <PwaStatusBar />

      <main
        id="main-content"
        onTouchStart={tabSwipe.onTouchStart}
        onTouchEnd={tabSwipe.onTouchEnd}
        className={cn(
          'mx-auto w-full min-w-0 flex-1 pb-dock',
          isMessagesRoute
            ? 'max-w-[1280px] px-2 py-2 sm:px-4 sm:py-4 lg:px-6 lg:pb-6'
            : 'max-w-[820px] px-3 py-3 sm:px-5 sm:py-5 lg:pb-14',
        )}
      >
        <Outlet />
      </main>

      <div className="lg:hidden">
        <BottomDock
          unreadNotifications={displayUnreadNotifications}
          unreadMessages={displayUnreadMessages}
        />
      </div>

      <CreateActionSheet open={createOpen} onClose={() => setCreateOpen(false)} />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
      <OnboardingTour />
    </div>
  );
}
