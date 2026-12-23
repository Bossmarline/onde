import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface ChallengeRecord {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  description: string;
  status: string;
  image_url: string | null;
  participants_count: number;
  deadline_at: string | null;
  created_at: string;
}

export interface RewardRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  points_threshold: number;
  badge_icon: string;
}

export const challengeService = {
  async listPublic(limit = 30): Promise<ServiceResult<ChallengeRecord[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          order: (col: string, o: { ascending: boolean }) => {
            limit: (n: number) => Promise<{ data: ChallengeRecord[] | null; error: unknown }>;
          };
        };
      };
    })
      .from('challenges')
      .select('id, slug, title, short_description, description, status, image_url, participants_count, deadline_at, created_at')
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load challenges.') };
    return ok(data ?? []);
  },

  async submitEntry(input: {
    challengeId: string;
    title: string;
    summary: string;
    attachmentPath?: string;
  }): Promise<ServiceResult<{ id: string }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to submit to a challenge.', 401);
    }

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => {
          select: (c: string) => {
            single: () => Promise<{ data: { id: string } | null; error: unknown }>;
          };
        };
      };
    })
      .from('challenge_submissions')
      .insert({
        challenge_id: input.challengeId,
        author_id: userData.user.id,
        title: input.title.trim(),
        summary: input.summary.trim(),
        attachment_path: input.attachmentPath ?? null,
      })
      .select('id')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to submit challenge entry.') };
    }
    return ok(data);
  },

  async listRewards(): Promise<ServiceResult<RewardRecord[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          order: (col: string, o: { ascending: boolean }) => Promise<{ data: RewardRecord[] | null; error: unknown }>;
        };
      };
    })
      .from('rewards')
      .select('id, slug, name, description, points_threshold, badge_icon')
      .order('points_threshold', { ascending: true });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load rewards.') };
    return ok(data ?? []);
  },
};
