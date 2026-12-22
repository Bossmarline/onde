import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type SearchProblemResult =
  Database['public']['Functions']['search_problems']['Returns'][number];

export type ProblemSearchSort =
  | 'latest'
  | 'oldest'
  | 'most_voted'
  | 'most_discussed'
  | 'most_solutions';

export interface SearchProblemsInput {
  query?: string;
  categorySlug?: string;
  status?: string;
  sort?: ProblemSearchSort;
  limit?: number;
  offset?: number;
}

export const searchService = {
  async searchProblems(input: SearchProblemsInput): Promise<ServiceResult<SearchProblemResult[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('search_problems', {
      p_query: input.query?.trim() || null,
      p_category_slug: input.categorySlug?.trim() || null,
      p_status: input.status?.trim() || null,
      p_sort: input.sort ?? 'latest',
      p_limit: Math.min(Math.max(input.limit ?? 20, 1), 50),
      p_offset: Math.max(input.offset ?? 0, 0),
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Search failed. Please try again.') };
    return ok(data ?? []);
  },
};
