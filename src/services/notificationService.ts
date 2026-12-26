import { getSupabaseClient } from '@/lib/supabase';
import { ROUTES } from '@/constants';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface NotificationRecord {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  type: string;
  entity_type: string | null;
  entity_id: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export function getNotificationTargetRoute(notification: NotificationRecord): string {
  if (notification.entity_type === 'problem' && notification.entity_id) {
    return `/problem/${notification.entity_id}`;
  }
  if (notification.entity_type === 'solution' && notification.entity_id) {
    return ROUTES.SOLUTIONS;
  }
  if (notification.entity_type === 'profile' && notification.entity_id) {
    return ROUTES.LEADERBOARD;
  }
  if (notification.type === 'user_followed') {
    return ROUTES.LEADERBOARD;
  }
  return ROUTES.NOTIFICATIONS;
}

export const notificationService = {
  async listMine(limit = 30): Promise<ServiceResult<NotificationRecord[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          order: (c: string, o: { ascending: boolean }) => {
            limit: (n: number) => Promise<{ data: NotificationRecord[] | null; error: unknown }>;
          };
        };
      };
    })
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 100));

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load notifications.') };
    return ok(data ?? []);
  },

  async getUnreadCount(): Promise<number> {
    const client = getSupabaseClient();
    if (!client) return 0;

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return 0;

    const { count } = await (client as unknown as {
      from: (t: string) => {
        select: (cols: string, opts: { count: 'exact'; head: boolean }) => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: boolean) => Promise<{ count: number | null }>;
          };
        };
      };
    })
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', userData.user.id)
      .eq('is_read', false);

    return Number(count ?? 0);
  },

  async markAllRead(): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to update notifications.', 401);
    }

    const { error } = await (client as unknown as {
      from: (t: string) => {
        update: (v: { is_read: boolean }) => {
          eq: (c: string, val: string) => {
            eq: (c2: string, val2: boolean) => Promise<{ error: unknown }>;
          };
        };
      };
    })
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', userData.user.id)
      .eq('is_read', false);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to mark notifications read.') };
    return ok(null);
  },

  async markRead(notificationId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to update notifications.', 401);
    }

    const { error } = await (client as unknown as {
      from: (t: string) => {
        update: (v: { is_read: boolean }) => {
          eq: (c: string, val: string) => {
            eq: (c2: string, val2: string) => Promise<{ error: unknown }>;
          };
        };
      };
    })
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('recipient_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to mark notification read.') };
    return ok(null);
  },
};
