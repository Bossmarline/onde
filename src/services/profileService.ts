import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, fail, type ServiceResult } from './errors';
import type { FeedItem } from './recommendationService';

export interface ProfileStatsRecord {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  is_verified: boolean;
  created_at: string;
  followers_count: number;
  following_count: number;
  problems_count: number;
  solutions_count: number;
  accepted_count: number;
  reputation: number;
  is_following: boolean;
}

export interface UserSolutionSummary {
  id: string;
  problem_id: string;
  problem_title: string;
  title: string;
  content: string;
  votes_score: number;
  is_accepted: boolean;
  created_at: string;
}

export const profileService = {
  async getByUsername(username: string): Promise<ServiceResult<ProfileStatsRecord | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    // Try rich RPC from Migration 007 first
    const { data: rpcData, error: rpcError } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: ProfileStatsRecord[] | null; error: unknown }>;
    }).rpc('get_profile_stats', { p_username: username });

    if (!rpcError && Array.isArray(rpcData)) {
      const row = rpcData[0];
      if (!row) return ok(null);
      return ok({
        ...row,
        is_verified: Boolean(row.is_verified),
        followers_count: Number(row.followers_count ?? 0),
        following_count: Number(row.following_count ?? 0),
        problems_count: Number(row.problems_count ?? 0),
        solutions_count: Number(row.solutions_count ?? 0),
        accepted_count: Number(row.accepted_count ?? 0),
        reputation: Number(row.reputation ?? 0),
        is_following: Boolean(row.is_following),
      });
    }

    // Fallback to base profiles table (M001–M006 compatibility)
    const { data: base, error: baseErr } = await client
      .from('profiles')
      .select('id, username, display_name, avatar_url, bio, created_at')
      .ilike('username', username)
      .maybeSingle();

    if (baseErr) {
      return { ok: false, error: normalizeServiceError(baseErr, 'Unable to load profile.') };
    }
    if (!base) return ok(null);

    return ok({
      id: base.id,
      username: base.username,
      display_name: base.display_name,
      avatar_url: base.avatar_url,
      bio: base.bio ?? '',
      is_verified: false,
      created_at: base.created_at,
      followers_count: 0,
      following_count: 0,
      problems_count: 0,
      solutions_count: 0,
      accepted_count: 0,
      reputation: 0,
      is_following: false,
    });
  },

  async listUserProblems(authorId: string, limit = 20): Promise<ServiceResult<FeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('problems')
      .select(
        'id, author_id, category_id, title, description, status, accepted_solution_id, votes_score, solutions_count, comments_count, created_at, profiles:author_id(username, display_name, avatar_url), categories:category_id(name, slug)',
      )
      .eq('author_id', authorId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load user posts.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      id: string;
      author_id: string;
      category_id: string;
      title: string;
      description: string;
      status: string;
      accepted_solution_id: string | null;
      votes_score: number;
      solutions_count: number;
      comments_count: number;
      created_at: string;
      profiles?: { username: string; display_name: string; avatar_url: string | null } | null;
      categories?: { name: string; slug: string } | null;
    }>;

    return ok(
      rows.map((r) => ({
        id: r.id,
        author_id: r.author_id,
        author_username: r.profiles?.username ?? 'member',
        author_display_name: r.profiles?.display_name ?? 'Member',
        author_avatar_url: r.profiles?.avatar_url ?? null,
        author_is_verified: false,
        category_id: r.category_id,
        category_name: r.categories?.name ?? 'General',
        category_slug: r.categories?.slug ?? 'general',
        title: r.title,
        description: r.description,
        status: r.status,
        post_type: 'problem',
        accepted_solution_id: r.accepted_solution_id,
        created_at: r.created_at,
        likes_count: Math.max(0, Number(r.votes_score ?? 0)),
        comments_count: Number(r.comments_count ?? 0),
        solutions_count: Number(r.solutions_count ?? 0),
        shares_count: 0,
        views_count: 0,
        liked_by_me: false,
        saved_by_me: false,
        is_following_author: false,
        media: [],
        poll: null,
        tags: [],
        score: 0,
      })),
    );
  },

  async listUserSolutions(authorId: string, limit = 20): Promise<ServiceResult<UserSolutionSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('solutions')
      .select('id, problem_id, title, content, votes_score, created_at, problems:problem_id(title, accepted_solution_id)')
      .eq('author_id', authorId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load user solutions.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      id: string;
      problem_id: string;
      title: string;
      content: string;
      votes_score: number;
      created_at: string;
      problems?: { title: string; accepted_solution_id: string | null } | null;
    }>;

    return ok(
      rows.map((s) => ({
        id: s.id,
        problem_id: s.problem_id,
        problem_title: s.problems?.title ?? 'Problem',
        title: s.title,
        content: s.content,
        votes_score: Number(s.votes_score ?? 0),
        is_accepted: s.problems?.accepted_solution_id === s.id,
        created_at: s.created_at,
      })),
    );
  },

  async updateProfile(patch: {
    displayName?: string;
    username?: string;
    bio?: string;
    avatarUrl?: string;
  }): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to edit your profile.', 401);
    }

    const updates: {
      display_name?: string;
      username?: string;
      bio?: string;
      avatar_url?: string;
    } = {};
    if (patch.displayName !== undefined) updates.display_name = patch.displayName.trim();
    if (patch.username !== undefined) updates.username = patch.username.trim().toLowerCase();
    if (patch.bio !== undefined) updates.bio = patch.bio.trim();
    if (patch.avatarUrl !== undefined) updates.avatar_url = patch.avatarUrl;

    const { error } = await client
      .from('profiles')
      .update(updates)
      .eq('id', userData.user.id);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update profile.') };
    }
    return ok(null);
  },
};
