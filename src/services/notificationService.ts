import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';
import { ROUTES } from '@/constants';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

let notifSubSeq = 0;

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
  if (notification.type === 'new_message' || notification.entity_type === 'conversation') {
    return notification.entity_id
      ? `${ROUTES.MESSAGES}?conversation=${encodeURIComponent(notification.entity_id)}`
      : ROUTES.MESSAGES;
  }
  if (
    notification.type === 'repost' ||
    notification.type === 'followed_user_post' ||
    (notification.entity_type === 'problem' && notification.entity_id)
  ) {
    return notification.entity_id ? `/problem/${notification.entity_id}` : ROUTES.HOME;
  }
  if (
    notification.type === 'solution_liked' ||
    notification.type === 'solution_reply' ||
    (notification.entity_type === 'solution' && notification.entity_id)
  ) {
    return ROUTES.SOLUTIONS;
  }
  if (notification.type === 'achievement_unlocked' || notification.entity_type === 'badge') {
    return ROUTES.DASHBOARD;
  }
  if (notification.type === 'reputation_update' || notification.type === 'user_followed') {
    return ROUTES.LEADERBOARD;
  }
  if (notification.type === 'report_update' || notification.entity_type === 'report') {
    return ROUTES.MY_REPORTS;
  }
  if (notification.entity_type === 'profile' && notification.entity_id) {
    return ROUTES.LEADERBOARD;
  }
  return ROUTES.NOTIFICATIONS;
}

export const notificationService = {
  async listMine(limit = 30): Promise<ServiceResult<NotificationRecord[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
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

    const { count } = await client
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

    const { error } = await client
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

    const { error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('recipient_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to mark notification read.') };
    return ok(null);
  },

  async deleteNotification(notificationId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to manage notifications.', 401);
    }

    const { error } = await client
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('recipient_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete notification.') };
    return ok(null);
  },

  async clearAll(): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to clear notifications.', 401);
    }

    const { error } = await client
      .from('notifications')
      .delete()
      .eq('recipient_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to clear notifications.') };
    return ok(null);
  },

  subscribeToNotifications(
    userId: string,
    onChange: (notification?: NotificationRecord) => void,
  ): () => void {
    const client = getSupabaseClient();
    if (!client || !userId) return () => undefined;

    notifSubSeq += 1;
    const channelName = `notifications-${userId}-${notifSubSeq}`;
    let channel: RealtimeChannel | null = null;

    try {
      channel = client
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_id=eq.${userId}`,
          },
          (payload) => {
            const row = payload.new as NotificationRecord | undefined;
            onChange(row?.id ? row : undefined);
          },
        )
        .subscribe();
    } catch {
      return () => undefined;
    }

    return () => {
      if (channel) {
        void client.removeChannel(channel);
      }
    };
  },
};
