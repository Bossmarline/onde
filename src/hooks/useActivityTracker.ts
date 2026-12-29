import { useEffect, useRef } from 'react';
import { activityTimeService } from '@/services/activityTimeService';

const HEARTBEAT_INTERVAL_MS = 30_000;

/**
 * Tracks active foreground time spent on CrowdSolve (hours/minutes/seconds)
 * for authenticated users and syncs periodically to Supabase.
 */
export function useActivityTracker(userId: string | undefined): void {
  const bufferedSecondsRef = useRef(0);
  const lastTickRef = useRef<number>(0);
  const sessionStartedRef = useRef(false);

  useEffect(() => {
    if (!userId) return;

    lastTickRef.current = Date.now();
    sessionStartedRef.current = false;

    const flush = (isNewSession = false) => {
      const now = Date.now();
      if (document.visibilityState === 'visible') {
        const delta = Math.floor((now - lastTickRef.current) / 1000);
        if (delta > 0 && delta <= 180) {
          bufferedSecondsRef.current += delta;
        }
      }
      lastTickRef.current = now;

      const toSend = Math.min(bufferedSecondsRef.current, 180);
      if (toSend <= 0 && !isNewSession) return;
      bufferedSecondsRef.current = Math.max(0, bufferedSecondsRef.current - toSend);
      void activityTimeService.recordHeartbeat(toSend, isNewSession);
    };

    // Mark session open once per mount
    if (!sessionStartedRef.current) {
      sessionStartedRef.current = true;
      void activityTimeService.recordHeartbeat(0, true);
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        flush(false);
      } else {
        lastTickRef.current = Date.now();
      }
    }, HEARTBEAT_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flush(false);
      } else {
        lastTickRef.current = Date.now();
      }
    };

    const onBeforeUnload = () => {
      flush(false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
      flush(false);
    };
  }, [userId]);
}
