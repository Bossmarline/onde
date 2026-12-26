import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type BadgeRow = Database['public']['Tables']['badges']['Row'];
export type UserStreakRow = Database['public']['Tables']['user_streaks']['Row'];

export type LeaderboardPeriod = 'weekly' | 'monthly' | 'all';

export interface UserBadgeDetail extends BadgeRow {
  awarded_at: string;
}

export interface PeriodLeaderboardEntry {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  is_verified: boolean;
  created_at: string;
  problems_count: number;
  solutions_count: number;
  accepted_count: number;
  badges_count: number;
  current_streak: number;
  reputation: number;
  period_points: number;
}

export interface ActivitySeriesPoint {
  day: string;
  posts: number;
  solutions: number;
  comments: number;
  likes: number;
}

export interface UserDashboardStats {
  posts_count: number;
  solutions_count: number;
  accepted_solutions_count: number;
  comments_count: number;
  likes_received: number;
  saves_count: number;
  followers_count: number;
  following_count: number;
  reputation: number;
  unread_notifications: number;
  unread_messages: number;
  current_streak: number;
  longest_streak: number;
  badges_count: number;
  weekly_series: ActivitySeriesPoint[];
  monthly_series: ActivitySeriesPoint[];
}

export interface LevelInfo {
  level: number;
  title: string;
  currentFloor: number;
  nextThreshold: number;
  progressPct: number;
}

const LEVEL_TIERS = [
  { level: 1, title: 'Newcomer', threshold: 0 },
  { level: 2, title: 'Contributor', threshold: 50 },
  { level: 3, title: 'Problem Solver', threshold: 150 },
  { level: 4, title: 'Specialist', threshold: 350 },
  { level: 5, title: 'Mentor', threshold: 700 },
  { level: 6, title: 'Expert', threshold: 1200 },
  { level: 7, title: 'Architect', threshold: 2000 },
  { level: 8, title: 'Champion', threshold: 3500 },
  { level: 9, title: 'Luminary', threshold: 6000 },
  { level: 10, title: 'Legend', threshold: 10000 },
] as const;

/**
 * Pure deterministic level calculation derived solely from real database points.
 */
export function levelFromPoints(points: number): LevelInfo {
  const safePts = Math.max(0, Math.floor(Number.isFinite(points) ? points : 0));
  let idx = 0;
  for (let i = 0; i < LEVEL_TIERS.length; i += 1) {
    const tier = LEVEL_TIERS[i];
    if (tier && safePts >= tier.threshold) {
      idx = i;
    } else {
      break;
    }
  }
  const current = LEVEL_TIERS[idx] ?? LEVEL_TIERS[0];
  const next = LEVEL_TIERS[idx + 1];
  if (!next) {
    return {
      level: current.level,
      title: current.title,
      currentFloor: current.threshold,
      nextThreshold: current.threshold,
      progressPct: 100,
    };
  }
  const span = Math.max(1, next.threshold - current.threshold);
  const progressPct = Math.min(100, Math.max(0, Math.round(((safePts - current.threshold) / span) * 100)));
  return {
    level: current.level,
    title: current.title,
    currentFloor: current.threshold,
    nextThreshold: next.threshold,
    progressPct,
  };
}

function isMissingM009Error(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === '42P01' ||
    e.code === '42883' ||
    e.code === 'PGRST202' ||
    e.code === 'PGRST205' ||
    /does not exist|could not find the function|schema cache/i.test(e.message ?? '')
  );
}

function migrationMissingError() {
  return fail('MIGRATION_REQUIRED', 'Badges, streaks, and advanced analytics require Migration 009.', 503);
}

export const gamificationService = {
  levelFromPoints,

  async listBadges(): Promise<ServiceResult<BadgeRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('badges')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load badges.') };
    }
    return ok(data ?? []);
  },

  async listUserBadges(userId: string): Promise<ServiceResult<UserBadgeDetail[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('user_badges')
      .select('awarded_at, badges:badge_id(*)')
      .eq('user_id', userId)
      .order('awarded_at', { ascending: false });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load earned badges.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      awarded_at: string;
      badges: BadgeRow | null;
    }>;

    return ok(
      rows
        .filter((r): r is { awarded_at: string; badges: BadgeRow } => Boolean(r.badges))
        .map((r) => ({ ...r.badges, awarded_at: r.awarded_at })),
    );
  },

  async getUserStreak(userId: string): Promise<ServiceResult<UserStreakRow | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('user_streaks')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load activity streak.') };
    }
    return ok(data);
  },

  async recordDailyActivity(): Promise<ServiceResult<UserStreakRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('record_daily_activity_streak');
    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to record activity streak.') };
    }
    return ok(data);
  },

  async evaluateMyBadges(): Promise<ServiceResult<number>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { data, error } = await client.rpc('evaluate_user_badges', {
      p_user_id: userData.user.id,
    });
    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to check badges.') };
    }
    return ok(Number(data ?? 0));
  },

  async getLeaderboard(
    period: LeaderboardPeriod = 'all',
    options?: { categoryId?: string | null; limit?: number },
  ): Promise<ServiceResult<PeriodLeaderboardEntry[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('get_leaderboard_period', {
      p_period: period,
      p_category_id: options?.categoryId ?? null,
      p_limit: Math.min(Math.max(options?.limit ?? 30, 1), 100),
    });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load leaderboard.') };
    }

    return ok(
      (data ?? []).map((r) => ({
        ...r,
        is_verified: Boolean(r.is_verified),
        problems_count: Number(r.problems_count ?? 0),
        solutions_count: Number(r.solutions_count ?? 0),
        accepted_count: Number(r.accepted_count ?? 0),
        badges_count: Number(r.badges_count ?? 0),
        current_streak: Number(r.current_streak ?? 0),
        reputation: Number(r.reputation ?? 0),
        period_points: Number(r.period_points ?? 0),
      })),
    );
  },

  async getDashboardStats(): Promise<ServiceResult<UserDashboardStats>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('get_user_dashboard_stats');
    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load dashboard stats.') };
    }

    const d = data as unknown as Partial<UserDashboardStats>;
    return ok({
      posts_count: Number(d.posts_count ?? 0),
      solutions_count: Number(d.solutions_count ?? 0),
      accepted_solutions_count: Number(d.accepted_solutions_count ?? 0),
      comments_count: Number(d.comments_count ?? 0),
      likes_received: Number(d.likes_received ?? 0),
      saves_count: Number(d.saves_count ?? 0),
      followers_count: Number(d.followers_count ?? 0),
      following_count: Number(d.following_count ?? 0),
      reputation: Number(d.reputation ?? 0),
      unread_notifications: Number(d.unread_notifications ?? 0),
      unread_messages: Number(d.unread_messages ?? 0),
      current_streak: Number(d.current_streak ?? 0),
      longest_streak: Number(d.longest_streak ?? 0),
      badges_count: Number(d.badges_count ?? 0),
      weekly_series: Array.isArray(d.weekly_series) ? d.weekly_series : [],
      monthly_series: Array.isArray(d.monthly_series) ? d.monthly_series : [],
    });
  },
};
