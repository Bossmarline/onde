import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type CommentRow = Database['public']['Tables']['comments']['Row'];

export const commentService = {
  async listByProblem(problemId: string, limit = 50, offset = 0): Promise<ServiceResult<CommentRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const { data, error } = await client
      .from('comments')
      .select('*')
      .eq('problem_id', problemId)
      .order('created_at', { ascending: true })
      .range(Math.max(offset, 0), Math.max(offset, 0) + safeLimit - 1);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load comments.') };
    return ok(data ?? []);
  },

  async listBySolution(solutionId: string, limit = 50, offset = 0): Promise<ServiceResult<CommentRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const { data, error } = await client
      .from('comments')
      .select('*')
      .eq('solution_id', solutionId)
      .order('created_at', { ascending: true })
      .range(Math.max(offset, 0), Math.max(offset, 0) + safeLimit - 1);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load comments.') };
    return ok(data ?? []);
  },

  async createComment(input: {
    problemId?: string;
    solutionId?: string;
    parentId?: string;
    content: string;
  }): Promise<ServiceResult<CommentRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    if (Boolean(input.problemId) === Boolean(input.solutionId)) {
      return fail('INVALID_TARGET', 'Comment must target exactly one problem or solution.', 400);
    }

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to comment.', 401);
    }

    const { data, error } = await client
      .from('comments')
      .insert({
        author_id: userData.user.id,
        problem_id: input.problemId ?? null,
        solution_id: input.solutionId ?? null,
        parent_id: input.parentId ?? null,
        content: input.content.trim(),
      })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to post comment.') };
    }
    return ok(data);
  },

  async updateComment(id: string, content: string): Promise<ServiceResult<CommentRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('comments')
      .update({ content: content.trim() })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update comment.') };
    }
    return ok(data);
  },

  async softDeleteComment(id: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client
      .from('comments')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete comment.') };
    return ok(null);
  },
};
