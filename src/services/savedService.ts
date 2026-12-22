import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type SavedProblemRow = Database['public']['Tables']['saved_problems']['Row'];
export type SavedSolutionRow = Database['public']['Tables']['saved_solutions']['Row'];

export const savedService = {
  async listSavedProblems(limit = 20, offset = 0): Promise<ServiceResult<SavedProblemRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('saved_problems')
      .select('*')
      .order('created_at', { ascending: false })
      .range(Math.max(offset, 0), Math.max(offset, 0) + Math.min(Math.max(limit, 1), 50) - 1);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load saved problems.') };
    return ok(data ?? []);
  },

  async saveProblem(problemId: string): Promise<ServiceResult<SavedProblemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to save problems.', 401);
    }

    const { data, error } = await client
      .from('saved_problems')
      .insert({ user_id: userData.user.id, problem_id: problemId })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to save problem.') };
    }
    return ok(data);
  },

  async unsaveProblem(problemId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to remove saved items.', 401);
    }

    const { error } = await client
      .from('saved_problems')
      .delete()
      .eq('user_id', userData.user.id)
      .eq('problem_id', problemId);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to remove saved problem.') };
    return ok(null);
  },

  async listSavedSolutions(limit = 20, offset = 0): Promise<ServiceResult<SavedSolutionRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('saved_solutions')
      .select('*')
      .order('created_at', { ascending: false })
      .range(Math.max(offset, 0), Math.max(offset, 0) + Math.min(Math.max(limit, 1), 50) - 1);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load saved solutions.') };
    return ok(data ?? []);
  },

  async saveSolution(solutionId: string): Promise<ServiceResult<SavedSolutionRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to save solutions.', 401);
    }

    const { data, error } = await client
      .from('saved_solutions')
      .insert({ user_id: userData.user.id, solution_id: solutionId })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to save solution.') };
    }
    return ok(data);
  },

  async unsaveSolution(solutionId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to remove saved items.', 401);
    }

    const { error } = await client
      .from('saved_solutions')
      .delete()
      .eq('user_id', userData.user.id)
      .eq('solution_id', solutionId);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to remove saved solution.') };
    return ok(null);
  },
};
