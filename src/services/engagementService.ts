import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface PostEngagement {
  problem_id: string;
  likes_count: number;
  comments_count: number;
  solutions_count: number;
  shares_count: number;
  views_count: number;
  saves_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  created_at: string;
  problems_count: number;
  solutions_count: number;
  accepted_count: number;
  reputation: number;
}

export interface RecentlyViewedItem {
  problem_id: string;
  viewed_at: string;
  title: string;
  status: string;
  category_name: string;
  category_slug: string;
}

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: unknown }>;
};

export const engagementService = {
  async togglePostLike(problemId: string): Promise<ServiceResult<{ liked: boolean; count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('toggle_post_like', {
      p_problem_id: problemId,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Sign in to like this post.') };
    }
    const payload = data as { liked?: boolean; count?: number } | null;
    return ok({
      liked: Boolean(payload?.liked),
      count: Number(payload?.count ?? 0),
    });
  },

  async toggleRepost(
    problemId: string,
    note?: string | null,
  ): Promise<ServiceResult<{ reposted: boolean; count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('toggle_repost', {
      p_problem_id: problemId,
      p_note: note ?? null,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Sign in to repost this item.') };
    }
    const payload = data as { reposted?: boolean; count?: number } | null;
    return ok({
      reposted: Boolean(payload?.reposted),
      count: Number(payload?.count ?? 0),
    });
  },

  async toggleProblemFollow(problemId: string): Promise<ServiceResult<{ following: boolean }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('toggle_problem_follow', {
      p_problem_id: problemId,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Sign in to follow this thread.') };
    }
    const payload = data as { following?: boolean } | null;
    return ok({ following: Boolean(payload?.following) });
  },

  async isFollowingProblem(problemId: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return false;

    const { data } = await client
      .from('problem_follows')
      .select('problem_id')
      .eq('user_id', userData.user.id)
      .eq('problem_id', problemId)
      .maybeSingle();

    return Boolean(data);
  },

  async recordRecentlyViewed(problemId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return;

    await client.from('recently_viewed').upsert(
      {
        user_id: userData.user.id,
        problem_id: problemId,
        viewed_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,problem_id' },
    );
  },

  async listRecentlyViewed(limit = 20): Promise<ServiceResult<RecentlyViewedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return ok([]);

    const { data, error } = await client
      .from('recently_viewed')
      .select('problem_id, viewed_at, problems:problem_id(title, status, categories:category_id(name, slug))')
      .eq('user_id', userData.user.id)
      .order('viewed_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load recently viewed items.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      problem_id: string;
      viewed_at: string;
      problems?: { title: string; status: string; categories?: { name: string; slug: string } | null } | null;
    }>;

    return ok(
      rows.flatMap((r) =>
        r.problems
          ? [
              {
                problem_id: r.problem_id,
                viewed_at: r.viewed_at,
                title: r.problems.title,
                status: r.problems.status,
                category_name: r.problems.categories?.name ?? 'General',
                category_slug: r.problems.categories?.slug ?? 'general',
              },
            ]
          : [],
      ),
    );
  },

  async clearRecentlyViewed(): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { error } = await client
      .from('recently_viewed')
      .delete()
      .eq('user_id', userData.user.id);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to clear viewing history.') };
    }
    return ok(null);
  },

  subscribeToPostLikes(problemId: string, onChange: () => void): () => void {
    const client = getSupabaseClient();
    if (!client || !problemId) return () => undefined;

    const channel: RealtimeChannel = client
      .channel(`post-likes-${problemId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'post_likes',
          filter: `problem_id=eq.${problemId}`,
        },
        () => onChange(),
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  },

  async toggleCommentLike(commentId: string): Promise<ServiceResult<{ liked: boolean; count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('toggle_comment_like', {
      p_comment_id: commentId,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Sign in to like this comment.') };
    }
    const payload = data as { liked?: boolean; count?: number } | null;
    return ok({
      liked: Boolean(payload?.liked),
      count: Number(payload?.count ?? 0),
    });
  },

  async toggleFollowUser(targetUserId: string): Promise<ServiceResult<{ following: boolean; followersCount: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as RpcClient).rpc('toggle_follow_user', {
      p_target_user_id: targetUserId,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update follow status.') };
    }
    const payload = data as { following?: boolean; followers_count?: number } | null;
    return ok({
      following: Boolean(payload?.following),
      followersCount: Number(payload?.followers_count ?? 0),
    });
  },

  async listFollowingIds(): Promise<ServiceResult<string[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return ok([]);

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (k: string, v: string) => Promise<{ data: Array<{ following_id: string }> | null; error: unknown }>;
        };
      };
    })
      .from('user_follows')
      .select('following_id')
      .eq('follower_id', userData.user.id);

    if (error) return ok([]);
    return ok((data ?? []).map((r) => r.following_id));
  },

  async recordEvent(
    problemId: string,
    eventType: 'view' | 'share' | 'not_interested' | 'hide_post',
  ): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) {
      return fail('UNAUTHENTICATED', 'Sign in required to save feedback.', 401);
    }

    if (eventType === 'view') {
      void this.recordRecentlyViewed(problemId);
      const { error: viewErr } = await (client as unknown as RpcClient).rpc('record_problem_view', {
        p_problem_id: problemId,
      });
      if (!viewErr) return ok(null);
    }

    const { error } = await (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
      };
    })
      .from('engagement_events')
      .insert({
        problem_id: problemId,
        user_id: userData.user.id,
        event_type: eventType,
      });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to record event.') };
    }
    return ok(null);
  },

  async recordTopicSignal(categoryId: string, delta = 1.0): Promise<void> {
    const client = getSupabaseClient();
    if (!client || !categoryId) return;
    await (client as unknown as RpcClient).rpc('record_topic_signal', {
      p_category_id: categoryId,
      p_delta: delta,
    });
  },

  async getEngagement(problemIds: string[]): Promise<ServiceResult<PostEngagement[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    if (problemIds.length === 0) return ok([]);

    const { data, error } = await (client as unknown as RpcClient).rpc('get_problem_engagement', {
      p_problem_ids: problemIds,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load engagement counts.') };
    }
    return ok(((data ?? []) as PostEngagement[]).map((r) => ({
      ...r,
      likes_count: Number(r.likes_count ?? 0),
      comments_count: Number(r.comments_count ?? 0),
      solutions_count: Number(r.solutions_count ?? 0),
      shares_count: Number(r.shares_count ?? 0),
      views_count: Number(r.views_count ?? 0),
      saves_count: Number(r.saves_count ?? 0),
    })));
  },

  async listUserInterests(): Promise<ServiceResult<string[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return ok([]);

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => Promise<{ data: Array<{ category_id: string }> | null; error: unknown }>;
        };
      };
    })
      .from('user_interests')
      .select('category_id')
      .eq('user_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load interests.') };
    return ok((data ?? []).map((r) => r.category_id));
  },

  async setUserInterest(categoryId: string, selected: boolean): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return fail('UNAUTHENTICATED', 'Please sign in to save interests.', 401);

    const table = (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
        delete: () => {
          eq: (c1: string, v1: string) => {
            eq: (c2: string, v2: string) => Promise<{ error: unknown }>;
          };
        };
      };
    }).from('user_interests');

    const { error } = selected
      ? await table.insert({ user_id: userData.user.id, category_id: categoryId })
      : await table.delete().eq('user_id', userData.user.id).eq('category_id', categoryId);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update interest.') };
    return ok(null);
  },

  async listRealContributors(limit = 20): Promise<ServiceResult<LeaderboardEntry[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const max = Math.min(Math.max(limit, 1), 50);

    // Fetch real points + profiles
    const { data: ptsData } = await (client as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          order: (col: string, o: { ascending: boolean }) => {
            limit: (n: number) => Promise<{
              data: Array<{
                user_id: string;
                total_points: number;
                solutions_submitted: number;
                solutions_accepted: number;
                profiles?: {
                  id: string;
                  username: string;
                  display_name: string;
                  avatar_url: string | null;
                  bio: string;
                  created_at: string;
                } | null;
              }> | null;
            }>;
          };
        };
      };
    })
      .from('user_points')
      .select('user_id, total_points, solutions_submitted, solutions_accepted, profiles:user_id(id, username, display_name, avatar_url, bio, created_at)')
      .order('total_points', { ascending: false })
      .limit(max);

    if (ptsData && ptsData.length > 0) {
      return ok(
        ptsData
          .filter((r) => r.profiles)
          .map((r) => ({
            id: r.profiles?.id ?? r.user_id,
            username: r.profiles?.username ?? 'member',
            display_name: r.profiles?.display_name ?? 'Member',
            avatar_url: r.profiles?.avatar_url ?? null,
            bio: r.profiles?.bio ?? '',
            created_at: r.profiles?.created_at ?? new Date().toISOString(),
            problems_count: 0,
            solutions_count: Number(r.solutions_submitted ?? 0),
            accepted_count: Number(r.solutions_accepted ?? 0),
            reputation: Number(r.total_points ?? 0),
          })),
      );
    }

    const { data, error } = await client
      .from('profiles')
      .select('id, username, display_name, avatar_url, bio, created_at')
      .order('created_at', { ascending: false })
      .limit(max);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load contributors.') };

    return ok(
      (data ?? []).map((p) => ({
        ...p,
        problems_count: 0,
        solutions_count: 0,
        accepted_count: 0,
        reputation: 0,
      })),
    );
  },
};
