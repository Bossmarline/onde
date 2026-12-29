import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type FeatureRequestCategory =
  | 'ui_ux'
  | 'social'
  | 'messaging'
  | 'performance'
  | 'security'
  | 'mobile_pwa'
  | 'moderation'
  | 'other';

export type FeatureRequestStatus =
  | 'new'
  | 'under_review'
  | 'planned'
  | 'in_progress'
  | 'shipped'
  | 'declined';

export const FEATURE_REQUEST_CATEGORIES: ReadonlyArray<{ value: FeatureRequestCategory; label: string }> = [
  { value: 'ui_ux', label: 'Design & UI' },
  { value: 'social', label: 'Posts & Social' },
  { value: 'messaging', label: 'Messaging' },
  { value: 'mobile_pwa', label: 'Mobile & App' },
  { value: 'performance', label: 'Speed & Performance' },
  { value: 'security', label: 'Privacy & Security' },
  { value: 'moderation', label: 'Safety & Moderation' },
  { value: 'other', label: 'Other' },
] as const;

export const FEATURE_STATUS_META: Record<
  FeatureRequestStatus,
  { label: string; tone: 'neutral' | 'info' | 'amber' | 'success' | 'rose' }
> = {
  new: { label: 'New', tone: 'info' },
  under_review: { label: 'Under Review', tone: 'amber' },
  planned: { label: 'Planned', tone: 'info' },
  in_progress: { label: 'In Progress', tone: 'amber' },
  shipped: { label: 'Shipped', tone: 'success' },
  declined: { label: 'Declined', tone: 'neutral' },
};

export interface FeatureRequestItem {
  id: string;
  author_id: string | null;
  author_username: string;
  title: string;
  description: string;
  category: FeatureRequestCategory;
  status: FeatureRequestStatus;
  votes_count: number;
  admin_response: string | null;
  voted_by_me: boolean;
  created_at: string;
  updated_at: string;
}

type RawClient = {
  from: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        limit: (n: number) => Promise<{ data: unknown[] | null; error: unknown }>;
      };
      eq: (col: string, val: string) => Promise<{ data: unknown[] | null; error: unknown }>;
    };
    insert: (row: Record<string, unknown>) => {
      select: (cols: string) => {
        single: () => Promise<{ data: unknown; error: unknown }>;
      };
    };
  };
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
};

export const featureRequestService = {
  async list(sort: 'top' | 'newest' = 'top'): Promise<ServiceResult<FeatureRequestItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw
      .from('feature_requests')
      .select('*, profiles:author_id(username)')
      .order(sort === 'top' ? 'votes_count' : 'created_at', { ascending: false })
      .limit(100);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load feature requests.') };
    }

    const { data: userData } = await client.auth.getUser();
    const myVotes = new Set<string>();
    if (userData.user) {
      const { data: voteRows } = await raw
        .from('feature_request_votes')
        .select('feature_request_id')
        .eq('user_id', userData.user.id);
      if (Array.isArray(voteRows)) {
        for (const v of voteRows as Array<{ feature_request_id?: string }>) {
          if (v.feature_request_id) myVotes.add(v.feature_request_id);
        }
      }
    }

    const items: FeatureRequestItem[] = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
      const prof = row.profiles as { username?: string } | null | undefined;
      return {
        id: String(row.id),
        author_id: (row.author_id as string | null) ?? null,
        author_username: prof?.username ?? 'member',
        title: String(row.title ?? ''),
        description: String(row.description ?? ''),
        category: (row.category as FeatureRequestCategory) ?? 'other',
        status: (row.status as FeatureRequestStatus) ?? 'new',
        votes_count: Number(row.votes_count ?? 0),
        admin_response: (row.admin_response as string | null) ?? null,
        voted_by_me: myVotes.has(String(row.id)),
        created_at: String(row.created_at ?? ''),
        updated_at: String(row.updated_at ?? ''),
      };
    });

    return ok(items);
  },

  async create(input: {
    title: string;
    description: string;
    category: FeatureRequestCategory;
  }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to suggest a feature.', 401);
    }

    if (input.title.trim().length < 4) {
      return fail('INVALID_TITLE', 'Please add a short title (at least 4 characters).', 400);
    }
    if (input.description.trim().length < 10) {
      return fail('INVALID_DESC', 'Please describe your idea (at least 10 characters).', 400);
    }

    const raw = client as unknown as RawClient;
    const { data, error } = await raw
      .from('feature_requests')
      .insert({
        author_id: userData.user.id,
        title: input.title.trim().slice(0, 140),
        description: input.description.trim().slice(0, 2000),
        category: input.category,
        status: 'new',
      })
      .select('id')
      .single();

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to submit feature suggestion.') };
    }
    return ok(data);
  },

  async toggleVote(requestId: string): Promise<ServiceResult<{ voted: boolean; votes_count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('toggle_feature_request_vote', {
      p_request_id: requestId,
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update vote.') };
    }
    return ok(data as { voted: boolean; votes_count: number });
  },

  async adminUpdate(input: {
    id: string;
    status: FeatureRequestStatus;
    adminResponse?: string;
  }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_update_feature_request', {
      p_id: input.id,
      p_status: input.status,
      p_admin_response: input.adminResponse?.trim() || null,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update feature request.') };
    }
    return ok(data);
  },
};
