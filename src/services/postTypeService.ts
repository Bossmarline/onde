import { getSupabaseClient } from '@/lib/supabase';
import { fail, ok, type ServiceResult } from './errors';
import { PRIMARY_POST_TYPE_CONFIGS, type ManagedPostType } from '@/lib/postTypeMeta';

export interface PostTypeSettingRow {
  post_type: ManagedPostType;
  label: string;
  description: string;
  is_enabled: boolean;
  sort_order: number;
}

const DEFAULT_SETTINGS: PostTypeSettingRow[] = PRIMARY_POST_TYPE_CONFIGS.map((c, idx) => ({
  post_type: c.key,
  label: c.label,
  description: c.description,
  is_enabled: true,
  sort_order: idx + 1,
}));

export const postTypeService = {
  async listSettings(): Promise<ServiceResult<PostTypeSettingRow[]>> {
    const client = getSupabaseClient();
    if (!client) return ok(DEFAULT_SETTINGS);
    try {
      const { data, error } = await (
        client as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              order: (col: string, opts?: { ascending?: boolean }) => Promise<{
                data: PostTypeSettingRow[] | null;
                error: { message: string } | null;
              }>;
            };
          };
        }
      )
        .from('post_type_settings')
        .select('post_type, label, description, is_enabled, sort_order')
        .order('sort_order', { ascending: true });

      if (error || !data || data.length === 0) return ok(DEFAULT_SETTINGS);
      return ok(data);
    } catch {
      return ok(DEFAULT_SETTINGS);
    }
  },

  async setEnabled(postType: ManagedPostType, isEnabled: boolean): Promise<ServiceResult<boolean>> {
    const client = getSupabaseClient();
    if (!client) return fail('UNCONFIGURED', 'Supabase is not configured.', 503);
    try {
      const { error } = await (
        client as unknown as {
          from: (t: string) => {
            update: (row: unknown) => {
              eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
            };
          };
        }
      )
        .from('post_type_settings')
        .update({ is_enabled: isEnabled, updated_at: new Date().toISOString() })
        .eq('post_type', postType);

      if (error) return fail('DB_ERROR', error.message, 400);
      return ok(true);
    } catch (err) {
      return fail('NETWORK_ERROR', err instanceof Error ? err.message : 'Update failed.', 500);
    }
  },

  async adminOverrideStatus(
    problemId: string,
    payload: { status?: string; postType?: string; reason: string },
  ): Promise<ServiceResult<boolean>> {
    const client = getSupabaseClient();
    if (!client) return fail('UNCONFIGURED', 'Supabase is not configured.', 503);
    try {
      const { error } = await (
        client as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ error: { message: string } | null }>;
        }
      ).rpc('admin_override_problem_status', {
        p_problem_id: problemId,
        p_status: payload.status ?? null,
        p_post_type: payload.postType ?? null,
        p_reason: payload.reason,
      });

      if (error) return fail('RPC_ERROR', error.message, 400);
      return ok(true);
    } catch (err) {
      return fail('NETWORK_ERROR', err instanceof Error ? err.message : 'Override failed.', 500);
    }
  },
};
