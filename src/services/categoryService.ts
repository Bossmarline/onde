import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type CategoryRow = Database['public']['Tables']['categories']['Row'];

export const categoryService = {
  async listActive(): Promise<ServiceResult<CategoryRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load categories.') };
    return ok(data ?? []);
  },

  async getBySlug(slug: string): Promise<ServiceResult<CategoryRow | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load category.') };
    return ok(data);
  },
};
