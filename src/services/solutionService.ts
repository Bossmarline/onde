import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { attachmentService, type PostMediaRecord } from './attachmentService';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type SolutionRow = Database['public']['Tables']['solutions']['Row'];
export type ProblemRow = Database['public']['Tables']['problems']['Row'];
export type SolutionReplyRow = Database['public']['Tables']['solution_replies']['Row'];

export interface SolutionReactionSummary {
  solution_id: string;
  upvotes: number;
  downvotes: number;
  score: number;
  my_vote: -1 | 1 | null;
}

export interface SolutionReplyWithAuthor extends SolutionReplyRow {
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
}

export interface PopularSolutionSummary {
  id: string;
  problem_id: string;
  problem_title: string;
  problem_status: string;
  category_name: string;
  category_slug: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  title: string;
  content: string;
  votes_score: number;
  upvotes_count: number;
  downvotes_count: number;
  replies_count: number;
  is_accepted: boolean;
  created_at: string;
}

export const solutionService = {
  async listByProblem(problemId: string, sort: 'votes' | 'latest' = 'votes'): Promise<ServiceResult<SolutionRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const query = client
      .from('solutions')
      .select('*')
      .eq('problem_id', problemId)
      .is('deleted_at', null);

    const ordered =
      sort === 'votes'
        ? query.order('votes_score', { ascending: false }).order('created_at', { ascending: false })
        : query.order('created_at', { ascending: false });

    const { data, error } = await ordered;
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load solutions.') };
    return ok(data ?? []);
  },

  async submitSolution(input: {
    problemId: string;
    title: string;
    content: string;
  }): Promise<ServiceResult<SolutionRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to submit a solution.', 401);
    }

    const { data, error } = await client
      .from('solutions')
      .insert({
        problem_id: input.problemId,
        author_id: userData.user.id,
        title: input.title.trim(),
        content: input.content.trim(),
      })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to submit solution.') };
    }
    return ok(data);
  },

  async updateSolution(
    id: string,
    input: { title?: string; content?: string },
  ): Promise<ServiceResult<SolutionRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const patch: Database['public']['Tables']['solutions']['Update'] = {};
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.content !== undefined) patch.content = input.content.trim();

    const { data, error } = await client
      .from('solutions')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update solution.') };
    }
    return ok(data);
  },

  async softDeleteSolution(id: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client
      .from('solutions')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete solution.') };
    return ok(null);
  },

  /** Calls atomic PostgreSQL RPC accept_solution(p_problem_id, p_solution_id). */
  async acceptSolution(problemId: string, solutionId: string): Promise<ServiceResult<ProblemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('accept_solution', {
      p_problem_id: problemId,
      p_solution_id: solutionId,
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to accept solution.') };
    }
    return ok(data);
  },

  /** Calls atomic PostgreSQL RPC clear_accepted_solution(p_problem_id). */
  async clearAcceptedSolution(problemId: string): Promise<ServiceResult<ProblemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('clear_accepted_solution', {
      p_problem_id: problemId,
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to remove accepted solution.') };
    }
    return ok(data);
  },

  async toggleReaction(
    solutionId: string,
    vote: -1 | 1,
  ): Promise<ServiceResult<{ my_vote: -1 | 1 | null; upvotes: number; downvotes: number; score: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('toggle_solution_reaction', {
      p_solution_id: solutionId,
      p_vote: vote,
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to save reaction.') };
    }
    const payload = data as { my_vote?: number | null; upvotes?: number; downvotes?: number; score?: number };
    return ok({
      my_vote: payload.my_vote === 1 || payload.my_vote === -1 ? payload.my_vote : null,
      upvotes: Number(payload.upvotes ?? 0),
      downvotes: Number(payload.downvotes ?? 0),
      score: Number(payload.score ?? 0),
    });
  },

  async getReactionsSummary(solutionIds: string[]): Promise<ServiceResult<Record<string, SolutionReactionSummary>>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    if (solutionIds.length === 0) return ok({});

    const { data: userData } = await client.auth.getUser();
    const myId = userData.user?.id ?? null;

    const { data, error } = await client
      .from('solution_reactions')
      .select('solution_id, user_id, vote')
      .in('solution_id', solutionIds);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load solution reactions.') };
    }

    const map: Record<string, SolutionReactionSummary> = {};
    for (const id of solutionIds) {
      map[id] = { solution_id: id, upvotes: 0, downvotes: 0, score: 0, my_vote: null };
    }
    for (const row of data ?? []) {
      const entry = map[row.solution_id];
      if (!entry) continue;
      if (row.vote === 1) entry.upvotes += 1;
      else if (row.vote === -1) entry.downvotes += 1;
      entry.score = entry.upvotes - entry.downvotes;
      if (myId && row.user_id === myId) {
        entry.my_vote = row.vote;
      }
    }
    return ok(map);
  },

  async listReplies(solutionId: string): Promise<ServiceResult<SolutionReplyWithAuthor[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('solution_replies')
      .select('*, profiles:author_id(username, display_name, avatar_url, is_verified)')
      .eq('solution_id', solutionId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load solution replies.') };
    }

    const rows = (data ?? []) as unknown as Array<
      SolutionReplyRow & {
        profiles?: { username: string; display_name: string; avatar_url: string | null; is_verified?: boolean } | null;
      }
    >;

    return ok(
      rows.map((r) => ({
        id: r.id,
        solution_id: r.solution_id,
        author_id: r.author_id,
        parent_reply_id: r.parent_reply_id,
        content: r.content,
        created_at: r.created_at,
        updated_at: r.updated_at,
        deleted_at: r.deleted_at,
        author_username: r.profiles?.username ?? 'member',
        author_display_name: r.profiles?.display_name ?? 'Member',
        author_avatar_url: r.profiles?.avatar_url ?? null,
        author_is_verified: Boolean(r.profiles?.is_verified),
      })),
    );
  },

  async addReply(input: {
    solutionId: string;
    content: string;
    parentReplyId?: string | null;
  }): Promise<ServiceResult<SolutionReplyRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to reply.', 401);
    }
    const clean = input.content.trim();
    if (!clean) return fail('EMPTY_REPLY', 'Reply cannot be empty.', 400);

    const { data, error } = await client
      .from('solution_replies')
      .insert({
        solution_id: input.solutionId,
        author_id: userData.user.id,
        parent_reply_id: input.parentReplyId ?? null,
        content: clean,
      })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to post reply.') };
    }
    return ok(data);
  },

  async deleteReply(replyId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client
      .from('solution_replies')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', replyId);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to delete reply.') };
    }
    return ok(null);
  },

  async listMedia(solutionId: string): Promise<ServiceResult<PostMediaRecord[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('solution_media')
      .select('*')
      .eq('solution_id', solutionId)
      .order('sort_order', { ascending: true });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load solution media.') };
    }
    return ok(data ?? []);
  },

  async uploadMedia(
    solutionId: string,
    file: File,
    sortOrder = 0,
    onProgress?: (pct: number) => void,
  ): Promise<ServiceResult<PostMediaRecord>> {
    return attachmentService.uploadSolutionMedia(solutionId, file, sortOrder, onProgress);
  },

  async listPopularSolutions(limit = 20, offset = 0): Promise<ServiceResult<PopularSolutionSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: PopularSolutionSummary[] | null; error: unknown }>;
    }).rpc('get_popular_solutions', {
      p_limit: Math.min(Math.max(limit, 1), 50),
      p_offset: Math.max(offset, 0),
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load popular solutions.') };
    }
    return ok(
      (data ?? []).map((s) => ({
        ...s,
        author_is_verified: Boolean(s.author_is_verified),
        votes_score: Number(s.votes_score ?? 0),
        upvotes_count: Number(s.upvotes_count ?? 0),
        downvotes_count: Number(s.downvotes_count ?? 0),
        replies_count: Number(s.replies_count ?? 0),
        is_accepted: Boolean(s.is_accepted),
      })),
    );
  },
};
