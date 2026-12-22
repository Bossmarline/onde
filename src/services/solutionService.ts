import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type SolutionRow = Database['public']['Tables']['solutions']['Row'];
export type ProblemRow = Database['public']['Tables']['problems']['Row'];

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
};
