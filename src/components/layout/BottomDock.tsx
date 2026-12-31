import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass, Home, Layers, MessageSquare, Plus, User } from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useTranslation } from '@/lib/i18n';
import { LIQUID_SPRING } from '@/components/common/MotionPrimitives';
import { CreateActionSheet } from '@/components/social/CreateActionSheet';
import { cn } from '@/lib/utilities';

export interface BottomDockProps {
  unreadNotifications?: number;
  unreadMessages?: number;
}

/**
 * Fixed translucent rounded glass bottom navigation bar with 6 destinations:
 * Home, Explore, Stream (full-screen vertical feed), Create (+), Messages, Profile.
 * Uses semantic theme tokens so light, dark, and high-contrast modes render crisply.
 */
export function BottomDock({ unreadMessages = 0 }: BottomDockProps) {
  const { pathname } = useLocation();
  const { user, profile } = useAuth();
  const { t, locale } = useTranslation();
  const [createOpen, setCreateOpen] = useState(false);
  const [showMsgBubble, setShowMsgBubble] = useState(false);
  const prevUnreadRef = useRef(0);

  const homeActive = pathname === '/' || pathname === ROUTES.HOME;
  const exploreActive =
    pathname === ROUTES.EXPLORE ||
    pathname.startsWith(`${ROUTES.EXPLORE}/`) ||
    pathname === ROUTES.SEARCH;
  const streamActive =
    pathname === ROUTES.STREAM || pathname.startsWith(`${ROUTES.STREAM}/`);
  const messagesActive =
    pathname === ROUTES.MESSAGES || pathname.startsWith(`${ROUTES.MESSAGES}/`);
  const profilePath = profile?.username
    ? `/profile/${profile.username}`
    : user
      ? ROUTES.SETTINGS
      : ROUTES.LOGIN;
  const profileActive =
    pathname.startsWith('/profile') ||
    pathname === ROUTES.SETTINGS ||
    pathname === ROUTES.SETTINGS_PROFILE ||
    (!user && pathname === ROUTES.LOGIN);

  const safeUnreadMessages = Number.isFinite(unreadMessages) ? Math.max(0, unreadMessages) : 0;

  useEffect(() => {
    const prev = prevUnreadRef.current;
    prevUnreadRef.current = safeUnreadMessages;
    if (!user || safeUnreadMessages <= 0) {
      setShowMsgBubble(false);
      return;
    }
    if (safeUnreadMessages > prev) {
      setShowMsgBubble(true);
      const timer = window.setTimeout(() => {
        setShowMsgBubble(false);
      }, 5000);
      return () => window.clearTimeout(timer);
    }
  }, [safeUnreadMessages, user]);

  const itemBase =
    'relative flex h-[52px] min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-full px-0.5 text-[9.5px] font-semibold leading-none transition-colors min-[380px]:px-1 min-[380px]:text-[10px]';
  const activeText = 'text-[var(--color-accent-blue)]';
  const inactiveText = 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]';

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-1.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))] safe-area-inset-left safe-area-inset-right sm:px-4">
        <nav
          aria-label="Mobile navigation"
          className="cs-floating-glass pointer-events-auto relative grid h-[64px] w-full max-w-[460px] grid-cols-6 items-center gap-0 rounded-full px-1 shadow-[var(--shadow-lg)] sm:gap-0.5 sm:px-2"
        >
          <NavLink
            to={ROUTES.HOME}
            aria-current={homeActive ? 'page' : undefined}
            className={cn(itemBase, homeActive ? activeText : inactiveText)}
          >
            {homeActive && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-x-1 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
              />
            )}
            <Home
              className="relative z-10 h-[20px] w-[20px] shrink-0"
              strokeWidth={homeActive ? 2.2 : 1.85}
              fill={homeActive ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
              {t('nav.home')}
            </span>
          </NavLink>

          <NavLink
            to={ROUTES.EXPLORE}
            aria-current={exploreActive ? 'page' : undefined}
            className={cn(itemBase, exploreActive ? activeText : inactiveText)}
          >
            {exploreActive && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-x-1 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
              />
            )}
            <Compass
              className="relative z-10 h-[20px] w-[20px] shrink-0"
              strokeWidth={exploreActive ? 2.2 : 1.85}
              aria-hidden="true"
            />
            <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
              {t('nav.explore')}
            </span>
          </NavLink>

          <NavLink
            to={ROUTES.STREAM}
            aria-current={streamActive ? 'page' : undefined}
            className={cn(itemBase, streamActive ? activeText : inactiveText)}
          >
            {streamActive && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-x-0.5 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
              />
            )}
            <Layers
              className="relative z-10 h-[19px] w-[19px] shrink-0"
              strokeWidth={streamActive ? 2.2 : 1.85}
              aria-hidden="true"
            />
            <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
              {locale === 'hi' ? 'स्ट्रीम' : 'Stream'}
            </span>
          </NavLink>

          {/* Raised Create (+) Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Open create menu"
              aria-haspopup="dialog"
              aria-expanded={createOpen}
              className="cs-btn-primary -mt-4 inline-flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-btn-primary-start)] to-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)] ring-4 ring-[var(--color-bg-surface)] shadow-[var(--shadow-btn-primary)] transition-transform duration-150 hover:scale-105 active:scale-95 motion-reduce:transition-none min-[380px]:-mt-5 min-[380px]:h-[48px] min-[380px]:w-[48px]"
            >
              <Plus className="h-5 w-5 shrink-0 min-[380px]:h-6 min-[380px]:w-6" strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>

          <NavLink
            to={ROUTES.MESSAGES}
            aria-current={messagesActive ? 'page' : undefined}
            aria-label={
              safeUnreadMessages > 0
                ? `${t('nav.messages')} (${safeUnreadMessages} unread)`
                : t('nav.messages')
            }
            className={cn(itemBase, messagesActive ? activeText : inactiveText)}
          >
            {messagesActive && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-x-1 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
              />
            )}
            <span className="relative z-10 inline-flex">
              <AnimatePresence>
                {user && safeUnreadMessages > 0 && showMsgBubble && (
                  <motion.span
                    key="msg-unread-bubble"
                    initial={{ opacity: 0, y: 6, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.85 }}
                    transition={LIQUID_SPRING}
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold leading-none text-white shadow-md"
                  >
                    {safeUnreadMessages > 99 ? '99+' : safeUnreadMessages}{' '}
                    {safeUnreadMessages === 1 ? 'message' : 'messages'}
                    <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-rose-600" />
                  </motion.span>
                )}
              </AnimatePresence>
              <MessageSquare
                className="h-[20px] w-[20px] shrink-0"
                strokeWidth={messagesActive ? 2.2 : 1.85}
                fill={messagesActive ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              {user && safeUnreadMessages > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white"
                />
              )}
            </span>
            <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
              {locale === 'hi' ? t('nav.messages') : 'Messages'}
            </span>
          </NavLink>

          <NavLink
            to={profilePath}
            aria-current={profileActive ? 'page' : undefined}
            className={cn(itemBase, profileActive ? activeText : inactiveText)}
          >
            {profileActive && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-x-1 inset-y-1 rounded-full bg-[var(--color-accent-blue-soft)]"
              />
            )}
            <User
              className="relative z-10 h-[20px] w-[20px] shrink-0"
              strokeWidth={profileActive ? 2.2 : 1.85}
              fill={profileActive ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
              {t('nav.profile')}
            </span>
          </NavLink>
        </nav>
      </div>

      <CreateActionSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}
