import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface PollOption {
  id: string;
  label: string;
  votes_count: number;
  sort_order: number;
}

export interface PollData {
  id: string;
  question: string;
  expires_at: string | null;
  total_votes: number;
  my_vote_option_id: string | null;
  options: PollOption[];
}

export const pollService = {
  async createPoll(
    problemId: string,
    question: string,
    optionLabels: string[],
  ): Promise<ServiceResult<PollData>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const cleanQ = question.trim();
    const cleanOpts = optionLabels.map((s) => s.trim()).filter(Boolean).slice(0, 6);
    if (cleanQ.length < 3 || cleanOpts.length < 2) {
      return fail('VALIDATION_ERROR', 'Provide a poll question and at least 2 options.', 400);
    }

    const { data: pollRow, error: pollErr } = await (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => {
          select: (c: string) => { single: () => Promise<{ data: { id: string; question: string; expires_at: string | null } | null; error: unknown }> };
        };
      };
    })
      .from('polls')
      .insert({ problem_id: problemId, question: cleanQ })
      .select('id, question, expires_at')
      .single();

    if (pollErr || !pollRow) {
      return { ok: false, error: normalizeServiceError(pollErr, 'Unable to create poll. Check Migration 007.') };
    }

    const { data: optionsData, error: optErr } = await (client as unknown as {
      from: (t: string) => {
        insert: (rows: Array<Record<string, unknown>>) => {
          select: (c: string) => Promise<{ data: PollOption[] | null; error: unknown }>;
        };
      };
    })
      .from('poll_options')
      .insert(
        cleanOpts.map((label, idx) => ({
          poll_id: pollRow.id,
          label,
          sort_order: idx,
        })),
      )
      .select('id, label, votes_count, sort_order');

    if (optErr) {
      return { ok: false, error: normalizeServiceError(optErr, 'Unable to save poll options.') };
    }

    return ok({
      id: pollRow.id,
      question: pollRow.question,
      expires_at: pollRow.expires_at,
      total_votes: 0,
      my_vote_option_id: null,
      options: (optionsData ?? []).sort((a, b) => a.sort_order - b.sort_order),
    });
  },

  async votePoll(pollId: string, optionId: string): Promise<ServiceResult<PollData>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc('vote_poll', {
      p_poll_id: pollId,
      p_option_id: optionId,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Sign in to vote in this poll.') };
    }
    const payload = data as Partial<PollData> & { poll_id?: string };
    return ok({
      id: payload.poll_id ?? pollId,
      question: payload.question ?? '',
      expires_at: payload.expires_at ?? null,
      total_votes: Number(payload.total_votes ?? 0),
      my_vote_option_id: payload.my_vote_option_id ?? null,
      options: (payload.options ?? []).map((o) => ({
        id: o.id,
        label: o.label,
        votes_count: Number(o.votes_count ?? 0),
        sort_order: Number(o.sort_order ?? 0),
      })),
    });
  },
};
