import { useRef, type TouchEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/constants';

function isInsideScrollableX(el: EventTarget | null): boolean {
  let node = el instanceof HTMLElement ? el : null;
  while (node && node !== document.body) {
    const tag = node.tagName.toLowerCase();
    if (
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      tag === 'dialog' ||
      node.hasAttribute('data-no-tab-swipe')
    ) {
      return true;
    }
    const style = window.getComputedStyle(node);
    const overflowX = style.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Enables mobile horizontal swipe navigation between the main bottom-dock tabs:
 * Home -> Explore -> Stream -> Messages -> Profile
 * Automatically ignores swipes inside horizontal carousels, category rails,
 * image sliders, dialogs, and text inputs.
 */
export function useTabSwipeNavigation(profilePath: string) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const startRef = useRef<{ x: number; y: number; blocked: boolean } | null>(null);

  const tabPaths = [ROUTES.HOME, ROUTES.EXPLORE, ROUTES.STREAM, ROUTES.MESSAGES, profilePath];

  const getCurrentTabIndex = (): number => {
    if (pathname === '/' || pathname === ROUTES.HOME) return 0;
    if (pathname === ROUTES.EXPLORE || pathname.startsWith(`${ROUTES.EXPLORE}/`)) return 1;
    if (pathname === ROUTES.STREAM || pathname.startsWith(`${ROUTES.STREAM}/`)) return 2;
    if (pathname === ROUTES.MESSAGES || pathname.startsWith(`${ROUTES.MESSAGES}/`)) return 3;
    if (pathname.startsWith('/profile') || pathname === ROUTES.SETTINGS) return 4;
    return -1;
  };

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    startRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      blocked: isInsideScrollableX(e.target),
    };
  };

  const onTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start || start.blocked) return;

    const currentIdx = getCurrentTabIndex();
    if (currentIdx === -1) return;

    const touch = e.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Require clear horizontal intent so vertical scrolling is never hijacked
    if (Math.abs(dx) < 85 || Math.abs(dx) < Math.abs(dy) * 1.6) return;

    if (dx < 0 && currentIdx < tabPaths.length - 1) {
      const nextPath = tabPaths[currentIdx + 1];
      if (nextPath) navigate(nextPath);
    } else if (dx > 0 && currentIdx > 0) {
      const prevPath = tabPaths[currentIdx - 1];
      if (prevPath) navigate(prevPath);
    }
  };

  return { onTouchStart, onTouchEnd };
}
