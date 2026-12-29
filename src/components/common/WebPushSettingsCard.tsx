import { useState } from 'react';
import { BellRing, CheckCircle2, Send } from 'lucide-react';
import {
  getWebPushStatus,
  isWebPushEnabled,
  requestWebPushPermission,
  setWebPushEnabled,
  showLocalWebNotification,
  type PushSupportState,
} from '@/lib/webPush';
import { Badge, Button, Card, useToast } from '@/components/ui';

export function WebPushSettingsCard() {
  const { push } = useToast();
  const [status, setStatus] = useState<PushSupportState>(() => getWebPushStatus());
  const [enabled, setEnabled] = useState<boolean>(() => isWebPushEnabled());
  const [busy, setBusy] = useState(false);

  const handleEnable = async () => {
    setBusy(true);
    const next = await requestWebPushPermission();
    setStatus(next);
    if (next === 'granted') {
      setEnabled(true);
      await showLocalWebNotification(
        'Crowd Solve Notifications Enabled',
        'You will now receive instant alerts for replies, likes, follows, and messages.',
        '/notifications',
      );
      push({ variant: 'success', title: 'Web Push enabled', description: 'Test alert sent.' });
    } else if (next === 'denied') {
      setEnabled(false);
      push({
        variant: 'error',
        title: 'Permission blocked',
        description: 'Allow notifications in your browser site settings and try again.',
      });
    } else if (next === 'unsupported') {
      push({
        variant: 'error',
        title: 'Not supported',
        description: 'Your current browser does not support Web Push notifications.',
      });
    }
    setBusy(false);
  };

  const handleToggle = () => {
    const next = !enabled;
    setWebPushEnabled(next);
    setEnabled(next);
    push({
      variant: 'success',
      title: next ? 'Web Push resumed' : 'Web Push paused',
    });
  };

  const handleTest = async () => {
    const ok = await showLocalWebNotification(
      'Crowd Solve Test Notification',
      'Your browser notifications are working perfectly.',
      '/notifications',
    );
    if (ok) {
      push({ variant: 'success', title: 'Test notification sent' });
    } else {
      push({ variant: 'error', title: 'Could not send notification', description: 'Enable permission first.' });
    }
  };

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
          <BellRing className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
          Web Push Notifications
          {status === 'granted' && enabled && (
            <Badge tone="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Active
            </Badge>
          )}
          {status === 'denied' && <Badge tone="rose">Blocked</Badge>}
        </h2>
        <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
          Get instant browser alerts on Android, iOS (installed app), and desktop when someone likes, comments, or messages you.
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {status === 'granted' ? (
          <>
            <Button size="sm" variant="secondary" onClick={() => void handleTest()}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" /> Send Test
            </Button>
            <Button size="sm" variant={enabled ? 'ghost' : 'primary'} onClick={handleToggle}>
              {enabled ? 'Pause Alerts' : 'Resume Alerts'}
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="primary"
            disabled={busy || status === 'unsupported'}
            onClick={() => void handleEnable()}
          >
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            {status === 'unsupported' ? 'Not Supported' : busy ? 'Enabling...' : 'Enable Push'}
          </Button>
        )}
      </div>
    </Card>
  );
}
