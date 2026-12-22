import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type ReportTargetType = 'problem' | 'solution' | 'comment' | 'community' | 'profile';

export const reportService = {
  async submitReport(input: {
    targetType: ReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }): Promise<ServiceResult<{ id: string }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    if (input.reason.trim().length < 5) {
      return fail('INVALID_REASON', 'Please provide a short reason (at least 5 characters).', 400);
    }

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to submit a report.', 401);
    }

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => {
          select: (cols: string) => {
            single: () => Promise<{ data: { id: string } | null; error: unknown }>;
          };
        };
      };
    })
      .from('reports')
      .insert({
        reporter_id: userData.user.id,
        target_type: input.targetType,
        target_id: input.targetId,
        reason: input.reason.trim(),
        details: input.details?.trim() ?? '',
      })
      .select('id')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to submit report.') };
    }
    return ok(data);
  },

  async resolveReport(input: {
    reportId: string;
    status: 'reviewing' | 'resolved' | 'dismissed';
    note?: string;
  }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc('resolve_report', {
      p_report_id: input.reportId,
      p_status: input.status,
      p_note: input.note?.trim() ?? '',
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update report.') };
    return ok(data);
  },
};
