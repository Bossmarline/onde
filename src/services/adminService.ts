import type { UserRole } from '@/types';
import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  role: string;
  is_suspended: boolean;
  created_at: string;
}

export interface AdminReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string;
  status: string;
  created_at: string;
}

export interface AdminModerationLogRow {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string;
  created_at: string;
}

export interface AdminActivityLogRow {
  id: string;
  event_type: string;
  summary: string;
  created_at: string;
}

export interface AdminOverviewStats {
  usersCount: number;
  problemsCount: number;
  openReportsCount: number;
  communitiesCount: number;
}

interface UntypedClient {
  from: (table: string) => {
    select: (cols: string, opts?: { count?: 'exact'; head?: boolean }) => {
      order: (col: string, opts: { ascending: boolean }) => {
        limit: (n: number) => Promise<{ data: unknown[] | null; error: unknown }>;
      };
      eq: (col: string, val: unknown) => Promise<{ count: number | null; error: unknown }>;
    } & Promise<{ count: number | null; error: unknown }>;
  };
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
}

export const adminService = {
  async getOverviewStats(): Promise<ServiceResult<AdminOverviewStats>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    try {
      const [users, problems, openReports, communities] = await Promise.all([
        raw.from('profiles').select('id', { count: 'exact', head: true }),
        raw.from('problems').select('id', { count: 'exact', head: true }),
        raw.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        raw.from('communities').select('id', { count: 'exact', head: true }),
      ]);

      return ok({
        usersCount: users.count ?? 0,
        problemsCount: problems.count ?? 0,
        openReportsCount: openReports.count ?? 0,
        communitiesCount: communities.count ?? 0,
      });
    } catch (err) {
      return { ok: false, error: normalizeServiceError(err, 'Unable to load admin metrics.') };
    }
  },

  async listUsers(limit = 50): Promise<ServiceResult<AdminUserRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    const { data, error } = await raw
      .from('profiles')
      .select('id, username, display_name, role, is_suspended, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load users.') };
    return ok((data ?? []) as AdminUserRow[]);
  },

  async listReports(limit = 50): Promise<ServiceResult<AdminReportRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    const { data, error } = await raw
      .from('reports')
      .select('id, target_type, target_id, reason, details, status, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load reports.') };
    return ok((data ?? []) as AdminReportRow[]);
  },

  async listModerationLogs(limit = 50): Promise<ServiceResult<AdminModerationLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    const { data, error } = await raw
      .from('moderation_logs')
      .select('id, action, target_type, target_id, reason, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load moderation logs.') };
    return ok((data ?? []) as AdminModerationLogRow[]);
  },

  async listActivityLogs(limit = 50): Promise<ServiceResult<AdminActivityLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    const { data, error } = await raw
      .from('activity_logs')
      .select('id, event_type, summary, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load activity logs.') };
    return ok((data ?? []) as AdminActivityLogRow[]);
  },

  async assignRole(targetUserId: string, newRole: UserRole, reason = ''): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    const { data, error } = await raw.rpc('assign_user_role', {
      p_target_user_id: targetUserId,
      p_new_role: newRole,
      p_reason: reason.trim(),
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update user role.') };
    return ok(data);
  },

  async setSuspension(targetUserId: string, suspended: boolean, reason = ''): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as UntypedClient;

    const { data, error } = await raw.rpc('set_user_suspension', {
      p_target_user_id: targetUserId,
      p_suspended: suspended,
      p_reason: reason.trim(),
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update suspension status.') };
    return ok(data);
  },
};
