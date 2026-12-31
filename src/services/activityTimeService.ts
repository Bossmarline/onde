import { getSupabaseClient } from '@/lib/supabase';
import { fail, ok, type ServiceResult } from './errors';

export interface DailyActivityRow {
  activity_date: string;
  duration_seconds: number;
  sessions_count: number;
  first_opened_at: string;
  last_heartbeat_at: string;
}

export interface AdminUserTimeSummary {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  total_seconds: number;
  today_seconds: number;
  active_days: number;
  last_active_at: string | null;
}

export const activityTimeService = {
  async recordHeartbeat(seconds: number, newSession = false): Promise<ServiceResult<boolean>> {
    const client = getSupabaseClient();
    if (!client) return fail('Supabase is not configured.', 'UNCONFIGURED');
    const clamped = Math.max(0, Math.min(Math.round(seconds), 180));
    if (clamped === 0 && !newSession) return ok(true);
    try {
      const { error } = await (
        client as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ error: { message: string } | null }>;
        }
      ).rpc('record_activity_heartbeat', {
        p_seconds: clamped,
        p_new_session: newSession,
      });
      if (error) return fail('RPC_ERROR', error.message, 400);
      return ok(true);
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Heartbeat failed.', 'NETWORK_ERROR');
    }
  },

  async getCalendar(userId?: string, days = 120): Promise<ServiceResult<DailyActivityRow[]>> {
    const client = getSupabaseClient();
    if (!client) return fail('Supabase is not configured.', 'UNCONFIGURED');
    try {
      const { data, error } = await (
        client as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ data: DailyActivityRow[] | null; error: { message: string } | null }>;
        }
      ).rpc('get_user_activity_calendar', {
        p_user_id: userId ?? null,
        p_days: days,
      });
      if (error) return fail('RPC_ERROR', error.message, 400);
      return ok((data ?? []).map((r) => ({
        activity_date: r.activity_date,
        duration_seconds: Number(r.duration_seconds) || 0,
        sessions_count: Number(r.sessions_count) || 1,
        first_opened_at: r.first_opened_at,
        last_heartbeat_at: r.last_heartbeat_at,
      })));
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Failed to load calendar.', 'NETWORK_ERROR');
    }
  },

  async adminListUserTimeTotals(days = 30): Promise<ServiceResult<AdminUserTimeSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return fail('Supabase is not configured.', 'UNCONFIGURED');
    try {
      const { data, error } = await (
        client as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ data: AdminUserTimeSummary[] | null; error: { message: string } | null }>;
        }
      ).rpc('admin_list_user_time_totals', { p_days: days });
      if (error) return fail('RPC_ERROR', error.message, 400);
      return ok(
        (data ?? []).map((r) => ({
          user_id: r.user_id,
          username: r.username,
          display_name: r.display_name,
          avatar_url: r.avatar_url,
          total_seconds: Number(r.total_seconds) || 0,
          today_seconds: Number(r.today_seconds) || 0,
          active_days: Number(r.active_days) || 0,
          last_active_at: r.last_active_at,
        })),
      );
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Failed to load user time totals.', 'NETWORK_ERROR');
    }
  },
};
