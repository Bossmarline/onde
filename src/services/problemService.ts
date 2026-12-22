import type { Database, ProblemStatusDb, ProblemVisibilityDb } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type ProblemRow = Database['public']['Tables']['problems']['Row'];

export interface CreateProblemInput {
  title: string;
  description: string;
  categoryId: string;
  status?: Exclude<ProblemStatusDb, 'solved'>;
  visibility?: ProblemVisibilityDb;
}

export interface UpdateProblemInput {
  title?: string;
  description?: string;
  categoryId?: string;
  status?: Exclude<ProblemStatusDb, 'solved'>;
  visibility?: ProblemVisibilityDb;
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
        title: input.title.trim(),
        description: input.description.trim(),
        status: input.status ?? 'open',
        visibility: input.visibility ?? 'public',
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

    const patch: Database['public']['Tables']['problems']['Update'] = {};
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.categoryId !== undefined) patch.category_id = input.categoryId;
    if (input.status !== undefined) patch.status = input.status;
    if (input.visibility !== undefined) patch.visibility = input.visibility;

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

    const { error } = await client
      .from('problems')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete problem.') };
    return ok(null);
  },
};
