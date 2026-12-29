import type { UserRole } from '@/types';
import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface AdminDashboardStats {
  total_users: number;
  active_users: number;
  online_users: number;
  new_users_today: number;
  suspended_users: number;
  banned_users: number;
  total_posts: number;
  total_problems: number;
  unanswered_problems: number;
  total_solutions: number;
  total_comments: number;
  total_likes: number;
  total_followers: number;
  total_reports: number;
  pending_reports: number;
  total_communities: number;
  total_media: number;
  total_stories: number;
  daily_posts: number;
  weekly_posts: number;
  monthly_posts: number;
  user_growth_series: Array<{ day: string; count: number }>;
  activity_series: Array<{ day: string; posts: number; comments: number; solutions: number }>;
}

export interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  bio?: string;
  role: string;
  is_verified: boolean;
  is_suspended: boolean;
  account_status: string;
  can_post: boolean;
  can_comment: boolean;
  can_message: boolean;
  warn_count: number;
  suspended_until?: string | null;
  ban_reason?: string | null;
  last_seen_at?: string | null;
  created_at: string;
  posts_count: number;
  solutions_count: number;
  comments_count: number;
  followers_count: number;
  following_count: number;
  reputation: number;
}

export interface AdminReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string;
  category?: string;
  moderator_notes?: string | null;
  status: string;
  created_at: string;
}

export interface AdminModerationLogRow {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string;
  actor_id?: string | null;
  created_at: string;
}

export interface AdminActivityLogRow {
  id: string;
  event_type: string;
  summary: string;
  created_at: string;
}

export interface AdminProblemRow {
  id: string;
  title: string;
  description: string;
  status: string;
  visibility: string;
  author_id: string;
  category_id: string;
  votes_score: number;
  solutions_count: number;
  comments_count: number;
  is_pinned?: boolean;
  is_featured?: boolean;
  comments_locked?: boolean;
  solutions_disabled?: boolean;
  is_spam?: boolean;
  deleted_at?: string | null;
  created_at: string;
}

export interface AdminSolutionRow {
  id: string;
  problem_id: string;
  author_id: string;
  title: string;
  content: string;
  votes_score: number;
  is_pinned?: boolean;
  is_featured?: boolean;
  is_spam?: boolean;
  deleted_at?: string | null;
  created_at: string;
}

export interface AdminCommentRow {
  id: string;
  problem_id: string | null;
  solution_id: string | null;
  author_id: string;
  content: string;
  is_pinned?: boolean;
  is_spam?: boolean;
  deleted_at?: string | null;
  created_at: string;
}

export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image_url?: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface AdminBannerRow {
  id: string;
  title: string;
  message: string;
  cta_label: string | null;
  cta_url: string | null;
  tone: string;
  is_pinned: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AdminSupportTicketRow {
  id: string;
  user_id: string | null;
  ticket_type: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
}

export interface AdminMediaRow {
  id: string;
  problem_id: string;
  uploader_id: string;
  storage_bucket: string;
  storage_path: string;
  media_type: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export interface AdminPlatformSettings {
  id: string;
  site_name: string;
  site_description: string;
  contact_email: string | null;
  seo_title: string;
  seo_description: string;
  registration_enabled: boolean;
  posting_enabled: boolean;
  comments_enabled: boolean;
  solutions_enabled: boolean;
  uploads_enabled: boolean;
  maintenance_mode: boolean;
  read_only_mode: boolean;
  emergency_lockdown: boolean;
  max_upload_mb: number;
  max_image_mb?: number;
  allowed_image_formats?: string[];
  homepage_sections: Record<string, boolean>;
  feature_flags: Record<string, boolean>;
  updated_at?: string;
}

export interface AdminUserDetails {
  posts: Array<{ id: string; title: string; status: string; is_spam: boolean; deleted_at: string | null; created_at: string }>;
  solutions: Array<{ id: string; problem_id: string; title: string; votes_score: number; is_spam: boolean; deleted_at: string | null; created_at: string }>;
  comments: Array<{ id: string; problem_id: string | null; content: string; is_spam: boolean; deleted_at: string | null; created_at: string }>;
  warnings: Array<{ id: string; reason: string; created_at: string }>;
  reputation_history: Array<{ id: string; delta: number; previous_points: number; new_points: number; reason: string; created_at: string }>;
  activity_logs: Array<{ id: string; event_type: string; summary: string; created_at: string }>;
}

export interface AdminMessagingSafetyStats {
  total_conversations: number;
  total_messages: number;
  pending_requests: number;
  dm_restricted_users: number;
  open_user_reports: number;
  total_user_blocks: number;
}

export interface AdminLoginLogRow {
  id: string;
  user_id: string | null;
  email: string | null;
  status: string;
  user_agent: string | null;
  created_at: string;
}

export interface AdminSystemHealth {
  db_status: string;
  checked_at: string;
  tables: Record<string, number>;
  storage: {
    post_media_files: number;
    post_media_bytes: number;
    image_count: number;
    active_stories: number;
  };
  trash: {
    deleted_problems: number;
    deleted_solutions: number;
    deleted_comments: number;
    deleted_accounts: number;
  };
  errors_last_24h: number;
}

export interface AdminOverviewStats {
  usersCount: number;
  problemsCount: number;
  openReportsCount: number;
  communitiesCount: number;
}

type DynamicResult<T = unknown> = Promise<{ data: T | null; error: unknown; count?: number | null }>;
type DynamicClient = {
  from: (table: string) => {
    select: (cols: string, opts?: { count?: 'exact'; head?: boolean }) => {
      order: (col: string, opts: { ascending: boolean }) => {
        limit: (n: number) => DynamicResult<unknown[]>;
      };
      eq: (col: string, val: unknown) => {
        order: (col2: string, opts: { ascending: boolean }) => {
          limit: (n: number) => DynamicResult<unknown[]>;
        };
        maybeSingle: () => DynamicResult<unknown>;
      } & DynamicResult<unknown[]>;
      not: (col: string, op: string, val: unknown) => {
        order: (col2: string, opts: { ascending: boolean }) => {
          limit: (n: number) => DynamicResult<unknown[]>;
        };
      };
      is: (col: string, val: unknown) => {
        order: (col2: string, opts: { ascending: boolean }) => {
          limit: (n: number) => DynamicResult<unknown[]>;
        };
      };
      maybeSingle: () => DynamicResult<unknown>;
      limit: (n: number) => DynamicResult<unknown[]>;
    } & DynamicResult<unknown[]>;
    insert: (row: Record<string, unknown>) => DynamicResult<unknown>;
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: unknown) => DynamicResult<unknown>;
    };
    delete: () => {
      eq: (col: string, val: unknown) => DynamicResult<unknown>;
    };
  };
  rpc: (fn: string, args?: Record<string, unknown>) => DynamicResult<unknown>;
};

export function exportRowsToCsv(filename: string, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const first = rows[0];
  if (!first) return;
  const headers = Object.keys(first);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const adminService = {
  async getDashboardStats(days = 14): Promise<ServiceResult<AdminDashboardStats>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_get_dashboard_stats', { p_days: days });
    if (!error && data) {
      return ok(data as AdminDashboardStats);
    }

    // Fallback to direct exact counts if Migration 008 not executed yet
    const [users, problems, openReports, communities, solutions, comments] = await Promise.all([
      raw.from('profiles').select('id', { count: 'exact', head: true }),
      raw.from('problems').select('id', { count: 'exact', head: true }),
      raw.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      raw.from('communities').select('id', { count: 'exact', head: true }),
      raw.from('solutions').select('id', { count: 'exact', head: true }),
      raw.from('comments').select('id', { count: 'exact', head: true }),
    ]);

    return ok({
      total_users: users.count ?? 0,
      active_users: 0,
      online_users: 0,
      new_users_today: 0,
      suspended_users: 0,
      banned_users: 0,
      total_posts: problems.count ?? 0,
      total_problems: problems.count ?? 0,
      unanswered_problems: 0,
      total_solutions: solutions.count ?? 0,
      total_comments: comments.count ?? 0,
      total_likes: 0,
      total_followers: 0,
      total_reports: openReports.count ?? 0,
      pending_reports: openReports.count ?? 0,
      total_communities: communities.count ?? 0,
      total_media: 0,
      total_stories: 0,
      daily_posts: 0,
      weekly_posts: 0,
      monthly_posts: 0,
      user_growth_series: [],
      activity_series: [],
    });
  },

  async getOverviewStats(): Promise<ServiceResult<AdminOverviewStats>> {
    const res = await this.getDashboardStats(14);
    if (!res.ok) return res;
    return ok({
      usersCount: res.data.total_users,
      problemsCount: res.data.total_problems,
      openReportsCount: res.data.pending_reports,
      communitiesCount: res.data.total_communities,
    });
  },

  async listUsers(options?: { search?: string; filter?: string; limit?: number; offset?: number }): Promise<ServiceResult<AdminUserRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_list_users', {
      p_search: options?.search ?? '',
      p_filter: options?.filter ?? 'all',
      p_limit: options?.limit ?? 50,
      p_offset: options?.offset ?? 0,
    });

    if (!error && Array.isArray(data)) {
      return ok(
        (data as AdminUserRow[]).map((u) => ({
          ...u,
          posts_count: Number(u.posts_count ?? 0),
          solutions_count: Number(u.solutions_count ?? 0),
          comments_count: Number(u.comments_count ?? 0),
          followers_count: Number(u.followers_count ?? 0),
          following_count: Number(u.following_count ?? 0),
          reputation: Number(u.reputation ?? 0),
        })),
      );
    }

    // Fallback to base profiles (M001–M007)
    const fb = await raw
      .from('profiles')
      .select('id, username, display_name, role, is_suspended, created_at')
      .order('created_at', { ascending: false })
      .limit(options?.limit ?? 50);

    if (fb.error) return { ok: false, error: normalizeServiceError(fb.error, 'Unable to load users.') };
    return ok(
      ((fb.data ?? []) as Array<Record<string, unknown>>).map((u) => ({
        id: String(u.id),
        username: String(u.username),
        display_name: String(u.display_name),
        role: String(u.role ?? 'user'),
        is_verified: Boolean(u.is_verified),
        is_suspended: Boolean(u.is_suspended),
        account_status: u.is_suspended ? 'suspended' : 'active',
        can_post: true,
        can_comment: true,
        can_message: true,
        warn_count: 0,
        created_at: String(u.created_at),
        posts_count: 0,
        solutions_count: 0,
        comments_count: 0,
        followers_count: 0,
        following_count: 0,
        reputation: 0,
      })),
    );
  },

  async userAction(input: {
    targetUserId: string;
    action:
      | 'verify'
      | 'unverify'
      | 'warn'
      | 'suspend'
      | 'ban'
      | 'unban'
      | 'toggle_post'
      | 'toggle_comment'
      | 'toggle_message'
      | 'edit_profile'
      | 'delete_account';
    reason?: string;
    displayName?: string;
    username?: string;
    bio?: string;
    suspendDays?: number;
  }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_update_user_controls', {
      p_target_user_id: input.targetUserId,
      p_action: input.action,
      p_reason: input.reason ?? '',
      p_display_name: input.displayName ?? null,
      p_username: input.username ?? null,
      p_bio: input.bio ?? null,
      p_suspend_days: input.suspendDays ?? 7,
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Action failed. Ensure Migration 008 is applied.') };

    const notifyActions = new Set([
      'verify',
      'unverify',
      'warn',
      'suspend',
      'ban',
      'unban',
      'toggle_post',
      'toggle_comment',
      'toggle_message',
      'delete_account',
    ]);
    if (notifyActions.has(input.action)) {
      const fnClient = client as unknown as {
        functions?: {
          invoke: (
            fn: string,
            opts: { body: Record<string, unknown> },
          ) => Promise<{ data: unknown; error: unknown }>;
        };
      };
      if (fnClient.functions?.invoke) {
        void fnClient.functions
          .invoke('report-notifications', {
            body: {
              direct_admin_action: {
                target_user_id: input.targetUserId,
                action: input.action,
                reason: input.reason ?? '',
                suspend_days: input.suspendDays ?? 7,
              },
            },
          })
          .then((res) => {
            if (res?.error) {
              console.warn('[CrowdSolve] Direct admin email invoke failed:', res.error);
            }
          })
          .catch((err) => {
            console.warn('[CrowdSolve] Direct admin email invoke error:', err);
          });
      }
    }

    return ok(data);
  },

  async assignRole(targetUserId: string, newRole: UserRole, reason = ''): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('assign_user_role', {
      p_target_user_id: targetUserId,
      p_new_role: newRole,
      p_reason: reason.trim(),
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update role.') };
    return ok(data);
  },

  async adjustReputation(targetUserId: string, delta: number, reason: string): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_adjust_reputation', {
      p_target_user_id: targetUserId,
      p_delta: delta,
      p_reason: reason.trim(),
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to adjust reputation.') };
    return ok(data);
  },

  async manageContent(
    entityType: 'problem' | 'solution' | 'comment',
    entityId: string,
    action: string,
    reason = '',
  ): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_manage_content', {
      p_entity_type: entityType,
      p_entity_id: entityId,
      p_action: action,
      p_reason: reason,
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Content action failed. Ensure Migration 008 is applied.') };
    return ok(data);
  },

  async listProblems(limit = 60): Promise<ServiceResult<AdminProblemRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw
      .from('problems')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load posts.') };
    return ok((data ?? []) as AdminProblemRow[]);
  },

  async listSolutions(limit = 60): Promise<ServiceResult<AdminSolutionRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw
      .from('solutions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load solutions.') };
    return ok((data ?? []) as AdminSolutionRow[]);
  },

  async listComments(limit = 80): Promise<ServiceResult<AdminCommentRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw
      .from('comments')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load comments.') };
    return ok((data ?? []) as AdminCommentRow[]);
  },

  async listReports(limit = 60): Promise<ServiceResult<AdminReportRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load reports.') };
    return ok((data ?? []) as AdminReportRow[]);
  },

  async listCategories(): Promise<ServiceResult<AdminCategoryRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true })
      .limit(100);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load categories.') };
    return ok((data ?? []) as AdminCategoryRow[]);
  },

  async upsertCategory(cat: {
    id?: string;
    name: string;
    slug: string;
    description?: string;
    icon?: string;
    sort_order?: number;
    is_active?: boolean;
  }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const payload = {
      name: cat.name.trim(),
      slug: cat.slug.trim().toLowerCase(),
      description: cat.description?.trim() ?? '',
      icon: cat.icon?.trim() || 'tag',
      sort_order: cat.sort_order ?? 100,
      is_active: cat.is_active ?? true,
    };
    const res = cat.id
      ? await raw.from('categories').update(payload).eq('id', cat.id)
      : await raw.from('categories').insert(payload);
    if (res.error) return { ok: false, error: normalizeServiceError(res.error, 'Unable to save category.') };
    return ok(res.data);
  },

  async deleteCategory(id: string): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { error } = await raw.from('categories').delete().eq('id', id);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Cannot delete category (may be in use).') };
    return ok(null);
  },

  async listBanners(): Promise<ServiceResult<AdminBannerRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.from('homepage_banners').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load banners.') };
    return ok((data ?? []) as AdminBannerRow[]);
  },

  async createBanner(b: { title: string; message: string; tone?: string; is_pinned?: boolean }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { error } = await raw.from('homepage_banners').insert({
      title: b.title.trim(),
      message: b.message.trim(),
      tone: b.tone ?? 'info',
      is_pinned: Boolean(b.is_pinned),
      is_active: true,
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to create banner.') };
    return ok(null);
  },

  async deleteBanner(id: string): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { error } = await raw.from('homepage_banners').delete().eq('id', id);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete banner.') };
    return ok(null);
  },

  async broadcastNotification(input: {
    title: string;
    message: string;
    targetMode: 'all' | 'selected' | 'group';
    targetUserIds?: string[];
    targetGroup?: string;
  }): Promise<ServiceResult<{ sent_count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.rpc('admin_broadcast_notification', {
      p_title: input.title,
      p_message: input.message,
      p_target_mode: input.targetMode,
      p_target_user_ids: input.targetUserIds ?? [],
      p_target_group: input.targetGroup ?? null,
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Broadcast failed.') };
    return ok((data as { sent_count: number }) ?? { sent_count: 0 });
  },

  async listSupportTickets(): Promise<ServiceResult<AdminSupportTicketRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load tickets.') };
    return ok((data ?? []) as AdminSupportTicketRow[]);
  },

  async replyTicket(id: string, status: string, reply: string): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { error } = await raw.from('support_tickets').update({ status, admin_reply: reply, replied_at: new Date().toISOString() }).eq('id', id);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update ticket.') };
    return ok(null);
  },

  async listMedia(limit = 60): Promise<ServiceResult<AdminMediaRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.from('post_media').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load media.') };
    return ok((data ?? []) as AdminMediaRow[]);
  },

  async getPlatformSettings(): Promise<ServiceResult<AdminPlatformSettings | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.from('platform_settings').select('*').eq('id', 'default').maybeSingle();
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load platform settings.') };
    return ok(data as AdminPlatformSettings | null);
  },

  async updatePlatformSettings(patch: Partial<AdminPlatformSettings>): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { error } = await raw.from('platform_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 'default');
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to save settings.') };
    return ok(null);
  },

  async getSystemHealth(): Promise<ServiceResult<AdminSystemHealth>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.rpc('admin_get_system_health');
    if (error) return { ok: false, error: normalizeServiceError(error, 'System health RPC requires Migration 008.') };
    return ok(data as AdminSystemHealth);
  },

  async listModerationLogs(limit = 80): Promise<ServiceResult<AdminModerationLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw
      .from('moderation_logs')
      .select('id, action, target_type, target_id, reason, actor_id, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load moderation logs.') };
    return ok((data ?? []) as AdminModerationLogRow[]);
  },

  async listActivityLogs(limit = 60): Promise<ServiceResult<AdminActivityLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw
      .from('activity_logs')
      .select('id, event_type, summary, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load activity logs.') };
    return ok((data ?? []) as AdminActivityLogRow[]);
  },

  async listAnnouncements(limit = 40): Promise<ServiceResult<Array<{ id: string; title: string; message: string; target_mode: string; target_count: number; status: string; created_at: string }>>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.from('scheduled_announcements').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load announcements.') };
    return ok((data ?? []) as Array<{ id: string; title: string; message: string; target_mode: string; target_count: number; status: string; created_at: string }>);
  },

  async listReputationHistory(limit = 50): Promise<ServiceResult<Array<{ id: string; user_id: string; delta: number; previous_points: number; new_points: number; reason: string; created_at: string }>>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;
    const { data, error } = await raw.from('reputation_history').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load reputation history.') };
    return ok((data ?? []) as Array<{ id: string; user_id: string; delta: number; previous_points: number; new_points: number; reason: string; created_at: string }>);
  },

  async getUserDetails(targetUserId: string): Promise<ServiceResult<AdminUserDetails>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_get_user_details', {
      p_target_user_id: targetUserId,
    });
    if (!error && data) {
      return ok(data as AdminUserDetails);
    }

    // Fallback to direct scoped reads if Migration 013 has not been executed yet
    const [postsRes, solsRes, comsRes, warnRes, repRes] = await Promise.all([
      raw.from('problems').select('id, title, status, is_spam, deleted_at, created_at').eq('author_id', targetUserId).order('created_at', { ascending: false }).limit(20),
      raw.from('solutions').select('id, problem_id, title, votes_score, is_spam, deleted_at, created_at').eq('author_id', targetUserId).order('created_at', { ascending: false }).limit(20),
      raw.from('comments').select('id, problem_id, content, is_spam, deleted_at, created_at').eq('author_id', targetUserId).order('created_at', { ascending: false }).limit(20),
      raw.from('user_warnings').select('id, reason, created_at').eq('user_id', targetUserId).order('created_at', { ascending: false }).limit(20),
      raw.from('reputation_history').select('id, delta, previous_points, new_points, reason, created_at').eq('user_id', targetUserId).order('created_at', { ascending: false }).limit(20),
    ]);

    return ok({
      posts: (postsRes.data ?? []) as AdminUserDetails['posts'],
      solutions: (solsRes.data ?? []) as AdminUserDetails['solutions'],
      comments: (comsRes.data ?? []) as AdminUserDetails['comments'],
      warnings: (warnRes.data ?? []) as AdminUserDetails['warnings'],
      reputation_history: (repRes.data ?? []) as AdminUserDetails['reputation_history'],
      activity_logs: [],
    });
  },

  async getMessagingSafetyStats(): Promise<ServiceResult<AdminMessagingSafetyStats>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw.rpc('admin_get_messaging_safety_stats');
    if (error || !data) {
      return {
        ok: false,
        error: normalizeServiceError(error, 'Messaging safety metrics require Migration 013.'),
      };
    }
    return ok(data as AdminMessagingSafetyStats);
  },

  async listAdminLoginLogs(limit = 40): Promise<ServiceResult<AdminLoginLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { data, error } = await raw
      .from('admin_login_logs')
      .select('id, user_id, email, status, user_agent, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load admin access logs.') };
    }
    return ok((data ?? []) as AdminLoginLogRow[]);
  },

  async deleteMediaRecord(media: Pick<AdminMediaRow, 'id' | 'storage_bucket' | 'storage_path'>): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { error: dbErr } = await raw.from('post_media').delete().eq('id', media.id);
    if (dbErr) {
      return { ok: false, error: normalizeServiceError(dbErr, 'Unable to remove media record.') };
    }
    // Best-effort storage object cleanup
    try {
      await client.storage.from(media.storage_bucket).remove([media.storage_path]);
    } catch {
      // Ignore if already deleted from bucket
    }
    return ok(null);
  },

  async deleteCommunity(id: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const raw = client as unknown as DynamicClient;

    const { error } = await raw.from('communities').delete().eq('id', id);
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to delete community.') };
    }
    return ok(null);
  },
};
