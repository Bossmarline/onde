import { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { Button } from '@/components/ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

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

const SESSION_DISMISS_KEY = 'cs_pwa_install_popup_dismissed';

/**
 * Reusable Install / Download App button for Settings & Profile.
 */
export function DownloadAppButton({
  className,
  size = 'sm',
  variant = 'secondary',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'secondary' | 'ghost';
}) {
  const { installed, isIos, promptInstall } = usePwaInstall();
  const [hint, setHint] = useState<string | null>(null);

  if (installed) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> App Installed
      </span>
    );
  }

  const onClick = async () => {
    const res = await promptInstall();
    if (res === 'ios' || isIos) {
      setHint('Tap Share → "Add to Home Screen" in Safari to install CrowdSolve.');
    } else if (res === 'unavailable') {
      setHint('Open your browser menu (⋮) → "Install app" or "Add to Home screen".');
    } else {
      setHint(null);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button size={size} variant={variant} onClick={() => void onClick()} className={className}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download App
      </Button>
      {hint && <p className="text-[11.5px] text-[var(--color-text-muted)]">{hint}</p>}
    </div>
  );
}

/**
 * Popup Install App prompt shown to ALL users (new and old) until installed,
 * plus real-time Offline connectivity banner.
 */
export function PwaStatusBar() {
  const { installed, isIos, promptInstall } = usePwaInstall();
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [instructionText, setInstructionText] = useState<string | null>(null);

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
      sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    const res = await promptInstall();
    if (res === 'ios' || isIos) {
      setInstructionText('Tap Share → "Add to Home Screen" in Safari to install CrowdSolve.');
    } else if (res === 'unavailable') {
      setInstructionText('Open your browser menu (⋮) → "Install app" or "Add to Home screen".');
    } else if (res === 'accepted') {
      handleDismiss();
    }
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

      {!installed && !dismissed && (
        <div
          role="dialog"
          aria-label="Download CrowdSolve App"
          className="fixed inset-x-3 bottom-[84px] z-50 mx-auto max-w-[400px] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[360px]"
        >
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--color-accent-blue-border)] bg-white p-4 shadow-[0_14px_40px_rgba(25,43,64,0.16)]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--color-text-primary)]">
                    Download CrowdSolve App
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Faster access, full-screen feel & offline support.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close download popup"
                onClick={handleDismiss}
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {instructionText ? (
              <p className="rounded-xl bg-[var(--color-bg-ice)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)]">
                {instructionText}
              </p>
            ) : (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" className="flex-1" onClick={() => void handleInstallClick()}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download Now
                </Button>
                <Button size="sm" variant="ghost" onClick={handleDismiss}>
                  Later
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
