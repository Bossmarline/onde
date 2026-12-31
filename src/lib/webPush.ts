/**
 * Browser Web Push / Local Notification helper (no paid third-party SDK).
 * Lets users opt in to instant browser notifications via the existing Service Worker.
 */

const WEB_PUSH_PREF_KEY = 'cs_web_push_enabled';

export type PushSupportState = 'unsupported' | 'default' | 'granted' | 'denied';

export function getWebPushStatus(): PushSupportState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as PushSupportState;
}

export function isWebPushEnabled(): boolean {
  if (getWebPushStatus() !== 'granted') return false;
  try {
    return localStorage.getItem(WEB_PUSH_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setWebPushEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(WEB_PUSH_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

export async function requestWebPushPermission(): Promise<PushSupportState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const result = (await Notification.requestPermission()) as PushSupportState;
  if (result === 'granted') {
    setWebPushEnabled(true);
  }
  return result;
}

export async function showLocalWebNotification(
  title: string,
  body: string,
  url = '/notifications',
  tag = 'crowdsolve-notification',
): Promise<boolean> {
  if (!isWebPushEnabled()) return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag,
          renotify: true,
          silent: false,
          vibrate: [150, 80, 150],
          data: { url },
        } as NotificationOptions);
        return true;
      }
    }
    const n = new Notification(title, {
      body,
      icon: '/icons/icon-192.png',
      tag,
    });
    n.onclick = () => {
      window.focus();
      window.location.href = url;
    };
    return true;
  } catch {
    return false;
  }
}
