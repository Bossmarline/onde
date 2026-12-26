import type { Json } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, fail, type ServiceResult } from './errors';
import type { FeedItem } from './recommendationService';

export interface ProfileStatsRecord {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  cover_url?: string | null;
  location?: string | null;
  website_url?: string | null;
  social_links?: Record<string, string>;
  bio: string;
  is_verified: boolean;
  is_private?: boolean;
  last_seen_at?: string | null;
  created_at: string;
  followers_count: number;
  following_count: number;
  problems_count: number;
  posts_count?: number;
  solutions_count: number;
  accepted_count: number;
  total_likes_received?: number;
  badges_count?: number;
  current_streak?: number;
  longest_streak?: number;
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

export interface FollowUserSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio?: string;
  is_verified: boolean;
  is_following?: boolean;
  followed_at?: string;
}

export interface SuggestedUserSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  is_verified: boolean;
  followers_count: number;
  reputation: number;
  shared_interests: number;
}

export interface UserActivityEntry {
  id: string;
  type: 'problem' | 'solution' | 'repost';
  title: string;
  target_id: string;
  created_at: string;
}

function normalizeProfileStats(row: ProfileStatsRecord): ProfileStatsRecord {
  const rawLinks = row.social_links;
  const socialLinks =
    rawLinks && typeof rawLinks === 'object' && !Array.isArray(rawLinks)
      ? (rawLinks as Record<string, string>)
      : {};
  return {
    ...row,
    cover_url: row.cover_url ?? null,
    location: row.location ?? null,
    website_url: row.website_url ?? null,
    social_links: socialLinks,
    is_verified: Boolean(row.is_verified),
    is_private: Boolean(row.is_private),
    last_seen_at: row.last_seen_at ?? null,
    followers_count: Number(row.followers_count ?? 0),
    following_count: Number(row.following_count ?? 0),
    problems_count: Number(row.problems_count ?? 0),
    posts_count: Number(row.posts_count ?? row.problems_count ?? 0),
    solutions_count: Number(row.solutions_count ?? 0),
    accepted_count: Number(row.accepted_count ?? 0),
    total_likes_received: Number(row.total_likes_received ?? 0),
    badges_count: Number(row.badges_count ?? 0),
    current_streak: Number(row.current_streak ?? 0),
    longest_streak: Number(row.longest_streak ?? 0),
    reputation: Number(row.reputation ?? 0),
    is_following: Boolean(row.is_following),
  };
}

export const profileService = {
  async getByUsername(username: string): Promise<ServiceResult<ProfileStatsRecord | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    // Try rich RPC from Migration 007/009 first
    const { data: rpcData, error: rpcError } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: ProfileStatsRecord[] | null; error: unknown }>;
    }).rpc('get_profile_stats', { p_username: username });

    if (!rpcError && Array.isArray(rpcData)) {
      const row = rpcData[0];
      if (!row) return ok(null);
      return ok(normalizeProfileStats(row));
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
      cover_url: null,
      location: null,
      website_url: null,
      social_links: {},
      bio: base.bio ?? '',
      is_verified: false,
      is_private: false,
      last_seen_at: null,
      created_at: base.created_at,
      followers_count: 0,
      following_count: 0,
      problems_count: 0,
      posts_count: 0,
      solutions_count: 0,
      accepted_count: 0,
      total_likes_received: 0,
      badges_count: 0,
      current_streak: 0,
      longest_streak: 0,
      reputation: 0,
      is_following: false,
    });
  },

  async listUserProblems(authorId: string, limit = 20): Promise<ServiceResult<FeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    const isSelf = userData.user?.id === authorId;

    let query = client
      .from('problems')
      .select(
        'id, author_id, category_id, title, description, status, post_type, is_anonymous, bounty_points, links, accepted_solution_id, votes_score, solutions_count, comments_count, created_at, profiles:author_id(username, display_name, avatar_url, is_verified), categories:category_id(name, slug)',
      )
      .eq('author_id', authorId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (!isSelf) {
      query = query.eq('is_anonymous', false);
    }

    const { data, error } = await query;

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
      post_type?: string;
      is_anonymous?: boolean;
      bounty_points?: number;
      links?: Array<{ url: string; label?: string }>;
      accepted_solution_id: string | null;
      votes_score: number;
      solutions_count: number;
      comments_count: number;
      created_at: string;
      profiles?: { username: string; display_name: string; avatar_url: string | null; is_verified?: boolean } | null;
      categories?: { name: string; slug: string } | null;
    }>;

    return ok(
      rows.map((r) => ({
        id: r.id,
        author_id: r.author_id,
        author_username: r.profiles?.username ?? 'member',
        author_display_name: r.profiles?.display_name ?? 'Member',
        author_avatar_url: r.profiles?.avatar_url ?? null,
        author_is_verified: Boolean(r.profiles?.is_verified),
        category_id: r.category_id,
        category_name: r.categories?.name ?? 'General',
        category_slug: r.categories?.slug ?? 'general',
        title: r.title,
        description: r.description,
        status: r.status,
        post_type: r.post_type ?? 'problem',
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
        is_anonymous: Boolean(r.is_anonymous),
        bounty_points: Number(r.bounty_points ?? 0),
        links: Array.isArray(r.links) ? r.links : [],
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

  async listUserReposts(userId: string, limit = 20): Promise<ServiceResult<Array<{
    id: string;
    problem_id: string;
    note: string | null;
    created_at: string;
    problem_title: string;
    problem_status: string;
  }>>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('reposts')
      .select('id, problem_id, note, created_at, problems:problem_id(title, status)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load reposts.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      id: string;
      problem_id: string;
      note: string | null;
      created_at: string;
      problems?: { title: string; status: string } | null;
    }>;

    return ok(
      rows.map((r) => ({
        id: r.id,
        problem_id: r.problem_id,
        note: r.note,
        created_at: r.created_at,
        problem_title: r.problems?.title ?? 'Post',
        problem_status: r.problems?.status ?? 'open',
      })),
    );
  },

  async listUserActivity(userId: string, limit = 25): Promise<ServiceResult<UserActivityEntry[]>> {
    const [probs, sols, reps] = await Promise.all([
      this.listUserProblems(userId, limit),
      this.listUserSolutions(userId, limit),
      this.listUserReposts(userId, limit),
    ]);

    const items: UserActivityEntry[] = [];
    if (probs.ok) {
      for (const p of probs.data) {
        items.push({ id: `p-${p.id}`, type: 'problem', title: p.title, target_id: p.id, created_at: p.created_at });
      }
    }
    if (sols.ok) {
      for (const s of sols.data) {
        items.push({ id: `s-${s.id}`, type: 'solution', title: s.title, target_id: s.problem_id, created_at: s.created_at });
      }
    }
    if (reps.ok) {
      for (const r of reps.data) {
        items.push({ id: `r-${r.id}`, type: 'repost', title: r.problem_title, target_id: r.problem_id, created_at: r.created_at });
      }
    }

    items.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return ok(items.slice(0, limit));
  },

  async getFollowersList(userId: string, limit = 50): Promise<ServiceResult<FollowUserSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: FollowUserSummary[] | null; error: unknown }>;
    }).rpc('get_followers_list', { p_user_id: userId, p_limit: Math.min(Math.max(limit, 1), 100) });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load followers.') };
    }
    return ok((data ?? []).map((u) => ({ ...u, is_verified: Boolean(u.is_verified), is_following: Boolean(u.is_following) })));
  },

  async getFollowingList(userId: string, limit = 50): Promise<ServiceResult<FollowUserSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: FollowUserSummary[] | null; error: unknown }>;
    }).rpc('get_following_list', { p_user_id: userId, p_limit: Math.min(Math.max(limit, 1), 100) });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load following list.') };
    }
    return ok((data ?? []).map((u) => ({ ...u, is_verified: Boolean(u.is_verified), is_following: Boolean(u.is_following) })));
  },

  async getMutualFollowers(userId: string, limit = 20): Promise<ServiceResult<FollowUserSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: FollowUserSummary[] | null; error: unknown }>;
    }).rpc('get_mutual_followers', { p_user_id: userId, p_limit: Math.min(Math.max(limit, 1), 50) });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load mutual followers.') };
    }
    return ok((data ?? []).map((u) => ({ ...u, is_verified: Boolean(u.is_verified) })));
  },

  async getSuggestedUsers(limit = 12): Promise<ServiceResult<SuggestedUserSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SuggestedUserSummary[] | null; error: unknown }>;
    }).rpc('get_suggested_users', { p_limit: Math.min(Math.max(limit, 1), 30) });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load suggested contributors.') };
    }
    return ok(
      (data ?? []).map((u) => ({
        ...u,
        is_verified: Boolean(u.is_verified),
        followers_count: Number(u.followers_count ?? 0),
        reputation: Number(u.reputation ?? 0),
        shared_interests: Number(u.shared_interests ?? 0),
      })),
    );
  },

  async updateProfile(patch: {
    displayName?: string;
    username?: string;
    bio?: string;
    avatarUrl?: string;
    coverUrl?: string | null;
    location?: string | null;
    websiteUrl?: string | null;
    socialLinks?: Record<string, string>;
    isPrivate?: boolean;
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
      cover_url?: string | null;
      location?: string | null;
      website_url?: string | null;
      social_links?: Json;
      is_private?: boolean;
    } = {};
    if (patch.displayName !== undefined) updates.display_name = patch.displayName.trim();
    if (patch.username !== undefined) updates.username = patch.username.trim().toLowerCase();
    if (patch.bio !== undefined) updates.bio = patch.bio.trim();
    if (patch.avatarUrl !== undefined) updates.avatar_url = patch.avatarUrl;
    if (patch.coverUrl !== undefined) updates.cover_url = patch.coverUrl;
    if (patch.location !== undefined) updates.location = patch.location?.trim() || null;
    if (patch.websiteUrl !== undefined) updates.website_url = patch.websiteUrl?.trim() || null;
    if (patch.socialLinks !== undefined) updates.social_links = patch.socialLinks as unknown as Json;
    if (patch.isPrivate !== undefined) updates.is_private = patch.isPrivate;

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
