import { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { Button } from '@/components/ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'cs_pwa_install_dismissed_at';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /iP(hone|ad|od)/i.test(ua) && /WebKit/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
}

/**
 * Registers the lightweight CrowdSolve service worker once on production builds.
 */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal: app continues normally without SW
    });
  });
}

/**
 * Shared hook to drive Install App buttons anywhere in CrowdSolve.
 */
export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isRunningStandalone());

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'ios' | 'unavailable'> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        setDeferredPrompt(null);
      }
      return choice.outcome;
    }
    if (isIosSafari()) return 'ios';
    return 'unavailable';
  };

  return {
    installed,
    canPromptNative: Boolean(deferredPrompt),
    isIos: isIosSafari(),
    promptInstall,
  };
}

/**
 * Compact Install App prompt + real-time Offline connectivity banner.
 */
export function PwaStatusBar() {
  const { installed, canPromptNative, isIos, promptInstall } = usePwaInstall();
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) ?? '0');
      return Date.now() - ts < 7 * 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    const res = await promptInstall();
    if (res === 'ios') setShowIosHint(true);
  };

  return (
    <>
      {!online && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>You are offline. Viewing cached shell — live actions will resume when connected.</span>
        </div>
      )}

      {!installed && !dismissed && (canPromptNative || isIos) && (
        <div className="mx-auto flex w-full max-w-[820px] items-center justify-between gap-2 px-3 pt-2 sm:px-5">
          <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]/70 px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Smartphone className="h-4 w-4 shrink-0 text-[var(--color-accent-blue)]" aria-hidden="true" />
              <span className="truncate font-medium text-[var(--color-text-primary)]">
                {showIosHint
                  ? 'Tap Share → "Add to Home Screen" to install CrowdSolve'
                  : 'Install CrowdSolve app for faster access & offline support'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!showIosHint && (
                <Button size="sm" variant="primary" onClick={() => void handleInstallClick()}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> Install App
                </Button>
              )}
              <button
                type="button"
                aria-label="Dismiss install prompt"
                onClick={handleDismiss}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-white/60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
