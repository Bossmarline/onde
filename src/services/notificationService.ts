import { getSupabaseClient } from '@/lib/supabase';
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
