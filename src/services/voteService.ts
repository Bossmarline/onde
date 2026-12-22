import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type VoteValue = -1 | 1;

export const voteService = {
  async setProblemVote(problemId: string, value: VoteValue): Promise<ServiceResult<VoteValue>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to vote on problems.', 401);
    }

    const { error } = await client
      .from('problem_votes')
      .upsert(
        { problem_id: problemId, user_id: userData.user.id, value },
        { onConflict: 'problem_id,user_id' },
      );

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to record vote.') };
    return ok(value);
  },

  async removeProblemVote(problemId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to manage votes.', 401);
    }

    const { error } = await client
      .from('problem_votes')
      .delete()
      .eq('problem_id', problemId)
      .eq('user_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to remove vote.') };
    return ok(null);
  },

  async setSolutionVote(solutionId: string, value: VoteValue): Promise<ServiceResult<VoteValue>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to vote on solutions.', 401);
    }

    const { error } = await client
      .from('solution_votes')
      .upsert(
        { solution_id: solutionId, user_id: userData.user.id, value },
        { onConflict: 'solution_id,user_id' },
      );

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to record vote.') };
    return ok(value);
  },

  async removeSolutionVote(solutionId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to manage votes.', 401);
    }

    const { error } = await client
      .from('solution_votes')
      .delete()
      .eq('solution_id', solutionId)
      .eq('user_id', userData.user.id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to remove vote.') };
    return ok(null);
  },
};
