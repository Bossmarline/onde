import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type ReportTargetType = 'problem' | 'solution' | 'comment' | 'community' | 'profile';

export type ReportReasonCategory =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'abusive_language'
  | 'impersonation'
  | 'scam_fraud'
  | 'misinformation'
  | 'copyright'
  | 'threats'
  | 'inappropriate_profile'
  | 'unwanted_messages'
  | 'other';

export type ReportStatus =
  | 'submitted'
  | 'open'
  | 'reviewing'
  | 'under_review'
  | 'action_taken'
  | 'no_violation'
  | 'resolved'
  | 'dismissed'
  | 'closed';

export type ModerationActionType =
  | 'warning'
  | 'remove_content'
  | 'temp_restrict'
  | 'temp_suspend'
  | 'perm_suspend'
  | 'block_messaging'
  | 'restrict_posting'
  | 'no_action'
  | 'dismiss';

export interface ReportReasonOption {
  category: ReportReasonCategory;
  label: string;
}

export const REPORT_REASONS_LIST: readonly ReportReasonOption[] = [
  { category: 'spam', label: 'Spam or misleading content' },
  { category: 'harassment', label: 'Harassment or bullying' },
  { category: 'hate_speech', label: 'Hate speech' },
  { category: 'abusive_language', label: 'Abusive or inappropriate language' },
  { category: 'impersonation', label: 'Fake account or impersonation' },
  { category: 'scam_fraud', label: 'Scams or fraud' },
  { category: 'misinformation', label: 'Misinformation' },
  { category: 'copyright', label: 'Copyright violation' },
  { category: 'threats', label: 'Threats or intimidation' },
  { category: 'inappropriate_profile', label: 'Inappropriate profile or behavior' },
  { category: 'unwanted_messages', label: 'Repeated unwanted messages' },
  { category: 'other', label: 'Other' },
] as const;

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; tone: 'neutral' | 'info' | 'amber' | 'success' | 'rose' }
> = {
  submitted: { label: 'Submitted', tone: 'info' },
  open: { label: 'Submitted', tone: 'info' },
  reviewing: { label: 'Under Review', tone: 'amber' },
  under_review: { label: 'Under Review', tone: 'amber' },
  action_taken: { label: 'Action Taken', tone: 'success' },
  resolved: { label: 'Action Taken', tone: 'success' },
  no_violation: { label: 'No Violation Found', tone: 'neutral' },
  dismissed: { label: 'Dismissed', tone: 'neutral' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export interface ModerationActionOption {
  value: ModerationActionType;
  label: string;
  defaultStatus: 'action_taken' | 'no_violation' | 'dismissed';
  needsDuration?: boolean;
  isEnforcement: boolean;
}

export const MODERATION_ACTIONS_LIST: readonly ModerationActionOption[] = [
  { value: 'warning', label: 'Warning to user', defaultStatus: 'action_taken', isEnforcement: true },
  { value: 'remove_content', label: 'Remove reported content', defaultStatus: 'action_taken', isEnforcement: true },
  { value: 'temp_restrict', label: 'Temporarily restrict account', defaultStatus: 'action_taken', needsDuration: true, isEnforcement: true },
  { value: 'temp_suspend', label: 'Temporarily suspend account', defaultStatus: 'action_taken', needsDuration: true, isEnforcement: true },
  { value: 'perm_suspend', label: 'Permanently suspend account', defaultStatus: 'action_taken', isEnforcement: true },
  { value: 'block_messaging', label: 'Block messaging privileges', defaultStatus: 'action_taken', isEnforcement: true },
  { value: 'restrict_posting', label: 'Restrict posting privileges', defaultStatus: 'action_taken', isEnforcement: true },
  { value: 'no_action', label: 'No action required', defaultStatus: 'no_violation', isEnforcement: false },
  { value: 'dismiss', label: 'Dismiss report', defaultStatus: 'dismissed', isEnforcement: false },
] as const;

export interface SubmittedReportConfirmation {
  id: string;
  report_code: string;
  status: ReportStatus;
  reason: string;
  reason_category: ReportReasonCategory;
  reported_username: string;
  created_at: string;
  email_log_id?: string | null;
}

export interface MyReportRow {
  id: string;
  report_code: string;
  target_type: ReportTargetType;
  target_id: string;
  reported_username: string;
  reason_category: ReportReasonCategory;
  reason: string;
  details: string;
  status: ReportStatus;
  public_explanation: string;
  action_taken: boolean;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface AdminReportV2Row {
  id: string;
  report_code: string;
  target_type: ReportTargetType;
  target_id: string;
  reason_category: ReportReasonCategory;
  reason: string;
  details: string;
  status: ReportStatus;
  moderation_action: ModerationActionType | null;
  action_duration_days: number | null;
  policy_violated: string | null;
  resolution_reason: string;
  public_explanation: string;
  moderator_notes: string | null;
  reporter_id: string | null;
  reporter_username: string;
  reporter_email: string;
  reported_user_id: string | null;
  reported_username: string;
  reported_display_name: string;
  reported_email: string;
  reported_account_status: string;
  assigned_to: string | null;
  assigned_username: string;
  prior_reports_count: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface ReportEmailLogRow {
  id: string;
  report_id?: string;
  report_code?: string;
  event_type: 'reporter_confirmation' | 'reporter_status_update' | 'reported_user_decision';
  recipient_email_masked: string;
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  last_error: string | null;
  provider_message_id: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface AdminReportDetail {
  report: Record<string, unknown> & {
    id: string;
    report_code: string;
    target_type: ReportTargetType;
    target_id: string;
    reason_category: ReportReasonCategory;
    reason: string;
    details: string;
    status: ReportStatus;
    moderation_action: ModerationActionType | null;
    action_duration_days: number | null;
    policy_violated: string | null;
    resolution_reason: string;
    public_explanation: string;
    assigned_to: string | null;
    created_at: string;
    updated_at: string;
  };
  target_preview: {
    title?: string;
    snippet?: string;
    status?: string;
    account_status?: string;
    deleted_at?: string | null;
    href?: string;
  };
  reporter: {
    id?: string;
    username?: string;
    display_name?: string;
    email?: string;
    total_reports_filed?: number;
  };
  reported_user: {
    id?: string;
    username?: string;
    display_name?: string;
    avatar_url?: string | null;
    email?: string;
    account_status?: string;
    is_suspended?: boolean;
    can_post?: boolean;
    can_comment?: boolean;
    can_message?: boolean;
    is_verified?: boolean;
    reputation?: number;
    warnings_count?: number;
    total_reports_received?: number;
  };
  prior_reports: Array<{
    id: string;
    report_code: string;
    target_type: string;
    reason_category: string;
    reason: string;
    status: string;
    moderation_action: string | null;
    created_at: string;
  }>;
  internal_notes: Array<{
    id: string;
    note: string;
    author_username: string;
    created_at: string;
  }>;
  history: Array<{
    id: string;
    action: string;
    previous_status: string | null;
    new_status: string | null;
    reason: string;
    actor_username: string;
    created_at: string;
  }>;
  email_logs: ReportEmailLogRow[];
}

type RawClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: unknown }>;
  functions?: {
    invoke: (
      fn: string,
      opts: { body: Record<string, unknown> },
    ) => Promise<{ data: unknown; error: unknown }>;
  };
};

async function triggerEmailNotifications(emailLogIds: Array<string | null | undefined>): Promise<void> {
  const valid = emailLogIds.filter((id): id is string => typeof id === 'string' && id.length > 0);
  if (valid.length === 0) return;
  const client = getSupabaseClient();
  if (!client) return;
  try {
    const raw = client as unknown as RawClient;
    if (raw.functions?.invoke) {
      const res = await raw.functions.invoke('report-notifications', {
        body: { email_log_ids: valid },
      });
      if (res?.error) {
        console.warn('[CrowdSolve] Email notification invoke failed:', res.error);
      }
    }
  } catch (err) {
    console.warn('[CrowdSolve] Email notification invoke error:', err);
  }
}

export function inferReasonCategory(label: string): ReportReasonCategory {
  const match = REPORT_REASONS_LIST.find(
    (r) => r.label.toLowerCase() === label.trim().toLowerCase(),
  );
  if (match) return match.category;
  const lower = label.toLowerCase();
  if (lower.includes('spam')) return 'spam';
  if (lower.includes('harass') || lower.includes('bully')) return 'harassment';
  if (lower.includes('hate')) return 'hate_speech';
  if (lower.includes('abusive') || lower.includes('language')) return 'abusive_language';
  if (lower.includes('impersonat') || lower.includes('fake')) return 'impersonation';
  if (lower.includes('scam') || lower.includes('fraud')) return 'scam_fraud';
  if (lower.includes('misinform')) return 'misinformation';
  if (lower.includes('copyright')) return 'copyright';
  if (lower.includes('threat') || lower.includes('intimidat')) return 'threats';
  if (lower.includes('profile')) return 'inappropriate_profile';
  if (lower.includes('message')) return 'unwanted_messages';
  return 'other';
}

export const reportService = {
  async submitReport(input: {
    targetType: ReportTargetType;
    targetId: string;
    reasonCategory?: ReportReasonCategory;
    reason: string;
    details?: string;
  }): Promise<ServiceResult<SubmittedReportConfirmation>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const reasonLabel = input.reason.trim();
    if (reasonLabel.length < 3) {
      return fail('INVALID_REASON', 'Please select a reason for reporting.', 400);
    }

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to submit a report.', 401);
    }

    const category = input.reasonCategory ?? inferReasonCategory(reasonLabel);
    const raw = client as unknown as RawClient;

    const { data, error } = await raw.rpc('submit_user_report', {
      p_target_type: input.targetType,
      p_target_id: input.targetId,
      p_reason_category: category,
      p_reason_label: reasonLabel,
      p_details: input.details?.trim() ?? '',
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to submit report.') };
    }

    const confirmed = data as SubmittedReportConfirmation;
    void triggerEmailNotifications([confirmed.email_log_id]);
    return ok(confirmed);
  },

  async listMyReports(search?: string): Promise<ServiceResult<MyReportRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('get_my_reports', {
      p_search: search?.trim() || null,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load your reports.') };
    }
    return ok((data as MyReportRow[] | null) ?? []);
  },

  async resolveReport(input: {
    reportId: string;
    status: 'reviewing' | 'resolved' | 'dismissed';
    note?: string;
  }): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('resolve_report', {
      p_report_id: input.reportId,
      p_status: input.status,
      p_note: input.note?.trim() ?? '',
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update report.') };
    return ok(data);
  },

  async listReportsV2(filters?: {
    status?: string;
    reasonCategory?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }): Promise<ServiceResult<AdminReportV2Row[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_list_reports_v2', {
      p_status: filters?.status && filters.status !== 'all' ? filters.status : null,
      p_reason_category:
        filters?.reasonCategory && filters.reasonCategory !== 'all' ? filters.reasonCategory : null,
      p_search: filters?.search?.trim() || null,
      p_date_from: filters?.dateFrom || null,
      p_date_to: filters?.dateTo || null,
      p_limit: filters?.limit ?? 100,
      p_offset: filters?.offset ?? 0,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load reports.') };
    return ok((data as AdminReportV2Row[] | null) ?? []);
  },

  async getReportDetail(reportId: string): Promise<ServiceResult<AdminReportDetail>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_get_report_detail', {
      p_report_id: reportId,
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load report details.') };
    }
    return ok(data as AdminReportDetail);
  },

  async addInternalNote(reportId: string, note: string): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const clean = note.trim();
    if (!clean) return fail('INVALID_NOTE', 'Note cannot be empty.', 400);

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_add_report_note', {
      p_report_id: reportId,
      p_note: clean,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to save internal note.') };
    return ok(data);
  },

  async assignReport(reportId: string, moderatorId: string | null): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_assign_report', {
      p_report_id: reportId,
      p_moderator_id: moderatorId,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to assign report.') };
    return ok(data);
  },

  async takeReportAction(input: {
    reportId: string;
    action: ModerationActionType | null;
    status: 'under_review' | 'action_taken' | 'no_violation' | 'dismissed' | 'closed';
    reason: string;
    durationDays?: number | null;
    policyViolated?: string;
    publicExplanation?: string;
  }): Promise<ServiceResult<{
    report: Record<string, unknown>;
    reporter_email_log_id: string | null;
    reported_email_log_id: string | null;
  }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    if (input.reason.trim().length < 3) {
      return fail('REASON_REQUIRED', 'Please enter a reason (at least 3 characters).', 400);
    }

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_take_report_action', {
      p_report_id: input.reportId,
      p_action: input.action,
      p_status: input.status,
      p_reason: input.reason.trim(),
      p_duration_days: input.durationDays ?? null,
      p_policy_violated: input.policyViolated?.trim() || null,
      p_public_explanation: input.publicExplanation?.trim() || null,
    });

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to apply moderation decision.') };
    }

    const result = data as {
      report: Record<string, unknown>;
      reporter_email_log_id: string | null;
      reported_email_log_id: string | null;
    };

    void triggerEmailNotifications([
      result.reporter_email_log_id,
      result.reported_email_log_id,
    ]);

    return ok(result);
  },

  async listEmailLogs(reportId?: string, limit = 50): Promise<ServiceResult<ReportEmailLogRow[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    const { data, error } = await raw.rpc('admin_list_report_email_logs', {
      p_report_id: reportId ?? null,
      p_limit: limit,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load email logs.') };
    return ok((data as ReportEmailLogRow[] | null) ?? []);
  },

  async retryEmailNotification(emailLogId: string): Promise<ServiceResult<unknown>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const raw = client as unknown as RawClient;
    if (!raw.functions?.invoke) {
      return fail('EDGE_UNAVAILABLE', 'Email notification function is not available.', 503);
    }
    const { data, error } = await raw.functions.invoke('report-notifications', {
      body: { email_log_ids: [emailLogId] },
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to retry email notification.') };
    return ok(data);
  },
};
