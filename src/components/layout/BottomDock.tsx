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
  const [expanded, setExpanded] = useState(false);
  const [showMsgBubble, setShowMsgBubble] = useState(false);
  const prevUnreadRef = useRef(0);
  const collapseTimerRef = useRef<number | null>(null);

  const triggerExpand = () => {
    setExpanded(true);
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
    }
    collapseTimerRef.current = window.setTimeout(() => {
      setExpanded(false);
      collapseTimerRef.current = null;
    }, 10_000);
  };

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
    };
  }, []);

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

  const itemBase = cn(
    'relative flex min-w-0 w-full flex-col items-center justify-center rounded-full text-[9.5px] font-semibold leading-none transition-all duration-200 min-[380px]:text-[10px]',
    expanded ? 'h-[52px] gap-0.5 px-0.5 min-[380px]:px-1' : 'h-[34px] gap-0 px-0',
  );
  const iconClass = cn(
    'relative z-10 shrink-0 transition-all duration-200',
    expanded ? 'h-[20px] w-[20px]' : 'h-[16px] w-[16px]',
  );
  const activeText = 'text-[var(--color-accent-blue)]';
  const inactiveText = 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]';

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-[calc(10px+env(safe-area-inset-bottom,0px))] safe-area-inset-left safe-area-inset-right sm:px-4">
        <nav
          aria-label="Mobile navigation"
          className={cn(
            'cs-floating-glass pointer-events-auto relative grid grid-cols-6 items-center gap-0 rounded-full shadow-[var(--shadow-lg)] transition-all duration-300 ease-out',
            expanded
              ? 'h-[64px] w-full max-w-[460px] px-1.5 sm:gap-0.5 sm:px-2'
              : 'h-[40px] w-full max-w-[230px] px-1',
          )}
        >
          <NavLink
            to={ROUTES.HOME}
            onClick={triggerExpand}
            aria-label={t('nav.home')}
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
              className={iconClass}
              strokeWidth={homeActive ? 2.2 : 1.85}
              fill={homeActive ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            {expanded && (
              <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
                {t('nav.home')}
              </span>
            )}
          </NavLink>

          <NavLink
            to={ROUTES.EXPLORE}
            onClick={triggerExpand}
            aria-label={t('nav.explore')}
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
              className={iconClass}
              strokeWidth={exploreActive ? 2.2 : 1.85}
              aria-hidden="true"
            />
            {expanded && (
              <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
                {t('nav.explore')}
              </span>
            )}
          </NavLink>

          <NavLink
            to={ROUTES.STREAM}
            onClick={triggerExpand}
            aria-label={locale === 'hi' ? 'स्ट्रीम' : 'Stream'}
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
              className={iconClass}
              strokeWidth={streamActive ? 2.2 : 1.85}
              aria-hidden="true"
            />
            {expanded && (
              <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
                {locale === 'hi' ? 'स्ट्रीम' : 'Stream'}
              </span>
            )}
          </NavLink>

          {/* Raised Create (+) Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                triggerExpand();
                setCreateOpen(true);
              }}
              aria-label="Open create menu"
              aria-haspopup="dialog"
              aria-expanded={createOpen}
              className={cn(
                'cs-btn-primary inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-btn-primary-start)] to-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)] ring-2 ring-[var(--color-bg-surface)] shadow-[var(--shadow-btn-primary)] transition-all duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none',
                expanded
                  ? '-mt-4 h-[44px] w-[44px] ring-4 min-[380px]:-mt-5 min-[380px]:h-[48px] min-[380px]:w-[48px]'
                  : '-mt-2 h-[32px] w-[32px]',
              )}
            >
              <Plus
                className={cn(
                  'shrink-0 transition-all duration-200',
                  expanded ? 'h-5 w-5 min-[380px]:h-6 min-[380px]:w-6' : 'h-4 w-4',
                )}
                strokeWidth={2.5}
                aria-hidden="true"
              />
            </button>
          </div>

          <NavLink
            to={ROUTES.MESSAGES}
            onClick={triggerExpand}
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
                className={iconClass}
                strokeWidth={messagesActive ? 2.2 : 1.85}
                fill={messagesActive ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              {user && safeUnreadMessages > 0 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute rounded-full bg-rose-500 ring-2 ring-white',
                    expanded ? '-right-0.5 -top-0.5 h-2.5 w-2.5' : '-right-1 -top-1 h-2 w-2',
                  )}
                />
              )}
            </span>
            {expanded && (
              <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
                {locale === 'hi' ? t('nav.messages') : 'Messages'}
              </span>
            )}
          </NavLink>

          <NavLink
            to={profilePath}
            onClick={triggerExpand}
            aria-label={t('nav.profile')}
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
              className={iconClass}
              strokeWidth={profileActive ? 2.2 : 1.85}
              fill={profileActive ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            {expanded && (
              <span className="relative z-10 max-w-full truncate tracking-[-0.015em]">
                {t('nav.profile')}
              </span>
            )}
          </NavLink>
        </nav>
      </div>

      <CreateActionSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}
