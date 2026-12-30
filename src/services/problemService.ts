import type { Database, Json, ProblemPostTypeDb, ProblemStatusDb, ProblemVisibilityDb } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type ProblemRow = Database['public']['Tables']['problems']['Row'];

export interface ProblemLinkItem {
  url: string;
  label?: string;
}

export interface SimilarProblemMatch {
  id: string;
  title: string;
  status: string;
  solutions_count: number;
  votes_score: number;
  created_at: string;
  similarity_score: number;
}

export interface RelatedProblemSummary {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  status: string;
  solutions_count: number;
  comments_count: number;
  votes_score: number;
  created_at: string;
  relevance_score: number;
}

export interface CreateProblemInput {
  title: string;
  description: string;
  categoryId: string;
  communityId?: string | null;
  status?: Exclude<ProblemStatusDb, 'solved'>;
  visibility?: ProblemVisibilityDb;
  postType?: ProblemPostTypeDb;
  expectedOutcome?: string | null;
  deadlineAt?: string | null;
  links?: ProblemLinkItem[];
  isAnonymous?: boolean;
  bountyPoints?: number;
}

export interface UpdateProblemInput {
  title?: string;
  description?: string;
  categoryId?: string;
  communityId?: string | null;
  status?: Exclude<ProblemStatusDb, 'solved'>;
  visibility?: ProblemVisibilityDb;
  postType?: ProblemPostTypeDb;
  expectedOutcome?: string | null;
  deadlineAt?: string | null;
  links?: ProblemLinkItem[];
  isAnonymous?: boolean;
  bountyPoints?: number;
}

const MAX_PAGE_SIZE = 50;

export const problemService = {
  async createProblem(input: CreateProblemInput): Promise<ServiceResult<ProblemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to create a problem.', 401);
    }

    const { data, error } = await client
      .from('problems')
      .insert({
        author_id: userData.user.id,
        category_id: input.categoryId,
        community_id: input.communityId ?? null,
        title: input.title.trim(),
        description: input.description.trim(),
        status: input.status ?? 'open',
        visibility: input.visibility ?? 'public',
        post_type: input.postType ?? 'problem',
        expected_outcome: input.expectedOutcome?.trim() || null,
        deadline_at: input.deadlineAt ?? null,
        links: (input.links ?? []) as unknown as Json,
        is_anonymous: Boolean(input.isAnonymous),
        bounty_points: Math.max(0, Math.floor(input.bountyPoints ?? 0)),
      })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to create problem.') };
    }
    return ok(data);
  },

  async getProblemById(id: string): Promise<ServiceResult<ProblemRow | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('problems')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load problem.') };
    return ok(data);
  },

  async listProblems(options?: {
    limit?: number;
    offset?: number;
    categoryId?: string;
    communityId?: string;
    status?: ProblemStatusDb;
  }): Promise<ServiceResult<ProblemRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const limit = Math.min(Math.max(options?.limit ?? 20, 1), MAX_PAGE_SIZE);
    const offset = Math.max(options?.offset ?? 0, 0);

    let query = client
      .from('problems')
      .select('*')
      .is('deleted_at', null)
      .neq('status', 'draft')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false, nullsFirst: false })
      .range(offset, offset + limit - 1);

    if (options?.categoryId) query = query.eq('category_id', options.categoryId);
    if (options?.communityId) query = query.eq('community_id', options.communityId);
    if (options?.status) query = query.eq('status', options.status);

    const { data, error } = await query;
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load problems.') };
    return ok(data ?? []);
  },

  async listMyProblems(includeDrafts = true): Promise<ServiceResult<ProblemRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to view your problems.', 401);
    }

    let query = client
      .from('problems')
      .select('*')
      .eq('author_id', userData.user.id)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false });

    if (!includeDrafts) query = query.neq('status', 'draft');

    const { data, error } = await query;
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load your problems.') };
    return ok(data ?? []);
  },

  async updateProblem(id: string, input: UpdateProblemInput): Promise<ServiceResult<ProblemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    // Enforce the 1-hour edit window for published posts when changing content
    const isContentEdit =
      input.title !== undefined ||
      input.description !== undefined ||
      input.expectedOutcome !== undefined ||
      input.links !== undefined;

    if (isContentEdit) {
      const { data: existing } = await client
        .from('problems')
        .select('created_at, status')
        .eq('id', id)
        .maybeSingle();

      if (existing && existing.status !== 'draft' && existing.created_at) {
        const ageMs = Date.now() - new Date(existing.created_at).getTime();
        if (ageMs > 60 * 60 * 1000) {
          return {
            ok: false,
            error: {
              code: 'EDIT_WINDOW_EXPIRED',
              message: 'Posts can only be edited within 1 hour of publishing. You can still delete this post.',
              status: 403,
            },
          };
        }
      }
    }

    const patch: Database['public']['Tables']['problems']['Update'] = {};
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.categoryId !== undefined) patch.category_id = input.categoryId;
    if (input.communityId !== undefined) patch.community_id = input.communityId;
    if (input.status !== undefined) patch.status = input.status;
    if (input.visibility !== undefined) patch.visibility = input.visibility;
    if (input.postType !== undefined) patch.post_type = input.postType;
    if (input.expectedOutcome !== undefined) patch.expected_outcome = input.expectedOutcome?.trim() || null;
    if (input.deadlineAt !== undefined) patch.deadline_at = input.deadlineAt;
    if (input.links !== undefined) patch.links = input.links as unknown as Json;
    if (input.isAnonymous !== undefined) patch.is_anonymous = input.isAnonymous;
    if (input.bountyPoints !== undefined) patch.bounty_points = Math.max(0, Math.floor(input.bountyPoints));

    const { data, error } = await client
      .from('problems')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update problem.') };
    }
    return ok(data);
  },

  async softDeleteProblem(id: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await (
      client as unknown as {
        rpc: (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ error: { code?: string; message?: string } | null }>;
      }
    ).rpc('soft_delete_problem', { p_problem_id: id });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete problem.') };
    return ok(null);
  },

  async findSimilarProblems(
    title: string,
    options?: { categoryId?: string | null; excludeId?: string | null },
  ): Promise<ServiceResult<SimilarProblemMatch[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const clean = title.trim();
    if (clean.length < 3) return ok([]);

    const { data, error } = await client.rpc('find_similar_problems', {
      p_title: clean,
      p_category_id: options?.categoryId ?? null,
      p_exclude_id: options?.excludeId ?? null,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to check similar problems.') };
    }
    return ok(
      (data ?? []).map((r) => ({
        ...r,
        solutions_count: Number(r.solutions_count ?? 0),
        votes_score: Number(r.votes_score ?? 0),
        similarity_score: Number(r.similarity_score ?? 0),
      })),
    );
  },

  async getRelatedProblems(problemId: string, limit = 6): Promise<ServiceResult<RelatedProblemSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('get_related_problems', {
      p_problem_id: problemId,
      p_limit: Math.min(Math.max(limit, 1), 20),
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load related problems.') };
    }
    return ok(
      (data ?? []).map((r) => ({
        ...r,
        solutions_count: Number(r.solutions_count ?? 0),
        comments_count: Number(r.comments_count ?? 0),
        votes_score: Number(r.votes_score ?? 0),
        relevance_score: Number(r.relevance_score ?? 0),
      })),
    );
  },
};
