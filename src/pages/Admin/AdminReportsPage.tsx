import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Flag,
  History,
  Lock,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  adminService,
  exportRowsToCsv,
  MODERATION_ACTIONS_LIST,
  REPORT_REASONS_LIST,
  REPORT_STATUS_META,
  reportService,
  type AdminReportDetail,
  type AdminReportV2Row,
  type AdminUserRow,
  type ModerationActionType,
} from '@/services';
import {
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui';
import { formatDateTime, formatRelativeTime } from '@/lib/utilities';

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'action_taken', label: 'Action Taken' },
  { key: 'no_violation', label: 'No Violation' },
  { key: 'dismissed', label: 'Dismissed' },
  { key: 'closed', label: 'Closed' },
] as const;

type DossierTab = 'decision' | 'notes' | 'history' | 'emails';

export function AdminReportsPage() {
  const { push } = useToast();
  const [reports, setReports] = useState<AdminReportV2Row[]>([]);
  const [moderators, setModerators] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Report Detail Dossier state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<DossierTab>('decision');

  // Decision form state
  const [actionType, setActionType] = useState<ModerationActionType>('warning');
  const [targetStatus, setTargetStatus] = useState<'under_review' | 'action_taken' | 'no_violation' | 'dismissed' | 'closed'>('action_taken');
  const [actionReason, setActionReason] = useState('');
  const [durationDays, setDurationDays] = useState(7);
  const [policyViolated, setPolicyViolated] = useState('');
  const [publicExplanation, setPublicExplanation] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmActionOpen, setConfirmActionOpen] = useState(false);

  // Assignment & internal note state
  const [assigneeId, setAssigneeId] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await reportService.listReportsV2({
      status: statusFilter,
      reasonCategory: reasonFilter,
      search,
      dateFrom: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
      dateTo: dateTo ? `${dateTo}T23:59:59Z` : undefined,
      limit: 120,
    });
    if (!res.ok) {
      setError(res.error.message);
      setReports([]);
    } else {
      setReports(res.data);
    }
    setLoading(false);
  }, [statusFilter, reasonFilter, search, dateFrom, dateTo]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadReports(), 0);
    return () => window.clearTimeout(t);
  }, [loadReports]);

  useEffect(() => {
    void adminService.listUsers({ limit: 50 }).then((res) => {
      if (res.ok) {
        setModerators(
          res.data.filter((u) => ['super_admin', 'admin', 'moderator'].includes(u.role)),
        );
      }
    });
  }, []);

  const openDossier = async (reportId: string) => {
    setSelectedId(reportId);
    setActiveTab('decision');
    setDetail(null);
    setDetailLoading(true);
    setActionReason('');
    setPolicyViolated('');
    setPublicExplanation('');
    const res = await reportService.getReportDetail(reportId);
    setDetailLoading(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not load report details', description: res.error.message });
      return;
    }
    setDetail(res.data);
    setAssigneeId(res.data.report.assigned_to ?? '');
  };

  const refreshDossier = async (reportId: string) => {
    const res = await reportService.getReportDetail(reportId);
    if (res.ok) {
      setDetail(res.data);
      setAssigneeId(res.data.report.assigned_to ?? '');
    }
    void loadReports();
  };

  const handleActionSelect = (nextAction: ModerationActionType) => {
    setActionType(nextAction);
    const meta = MODERATION_ACTIONS_LIST.find((a) => a.value === nextAction);
    if (meta) setTargetStatus(meta.defaultStatus);
  };

  const executeDecision = async () => {
    if (!selectedId) return;
    if (actionReason.trim().length < 3) {
      push({ variant: 'error', title: 'Reason required', description: 'Enter at least 3 characters explaining this decision.' });
      return;
    }
    setConfirmActionOpen(false);
    setActionBusy(true);
    const actionMeta = MODERATION_ACTIONS_LIST.find((a) => a.value === actionType);
    const res = await reportService.takeReportAction({
      reportId: selectedId,
      action: actionType,
      status: targetStatus,
      reason: actionReason.trim(),
      durationDays: actionMeta?.needsDuration ? durationDays : null,
      policyViolated: policyViolated.trim() || undefined,
      publicExplanation: publicExplanation.trim() || undefined,
    });
    setActionBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({
      variant: 'success',
      title: 'Moderation decision recorded',
      description: 'History updated and automated email notifications queued.',
    });
    setActionReason('');
    setPolicyViolated('');
    setPublicExplanation('');
    await refreshDossier(selectedId);
  };

  const handleQuickStatus = async (status: 'under_review' | 'closed', reason: string) => {
    if (!selectedId) return;
    setActionBusy(true);
    const res = await reportService.takeReportAction({
      reportId: selectedId,
      action: null,
      status,
      reason,
    });
    setActionBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Status update failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Report marked ${REPORT_STATUS_META[status].label}` });
    await refreshDossier(selectedId);
  };

  const handleAssign = async () => {
    if (!selectedId) return;
    const res = await reportService.assignReport(selectedId, assigneeId || null);
    if (!res.ok) {
      push({ variant: 'error', title: 'Assignment failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: assigneeId ? 'Report assigned' : 'Report unassigned' });
    await refreshDossier(selectedId);
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !noteDraft.trim()) return;
    setNoteBusy(true);
    const res = await reportService.addInternalNote(selectedId, noteDraft.trim());
    setNoteBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not save note', description: res.error.message });
      return;
    }
    setNoteDraft('');
    push({ variant: 'success', title: 'Private internal note saved' });
    await refreshDossier(selectedId);
  };

  const handleRetryEmail = async (logId: string) => {
    setRetryingLogId(logId);
    const res = await reportService.retryEmailNotification(logId);
    setRetryingLogId(null);
    if (!res.ok) {
      push({ variant: 'error', title: 'Retry failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Email retry triggered' });
    if (selectedId) await refreshDossier(selectedId);
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'crowdsolve-reports.csv',
      reports.map((r) => ({
        report_code: r.report_code,
        status: r.status,
        reason_category: r.reason_category,
        reason: r.reason,
        target_type: r.target_type,
        reporter_username: r.reporter_username,
        reported_username: r.reported_username,
        moderation_action: r.moderation_action ?? '',
        created_at: r.created_at,
      })),
    );
  };

  const selectedActionMeta = MODERATION_ACTIONS_LIST.find((a) => a.value === actionType);
  const isHighRiskAction = ['perm_suspend', 'temp_suspend', 'remove_content'].includes(actionType);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            <Flag className="h-5 w-5 text-[var(--color-accent-blue)]" aria-hidden="true" />
            Reports &amp; Moderation Management
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            Manual-approval moderation queue with immutable Report IDs, private internal notes, history, and automated email notifications.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadReports()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportCsv} disabled={reports.length === 0}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card padding="md" className="flex flex-col gap-3 rounded-2xl">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Report ID, username, email, or reason..."
              aria-label="Search reports"
              className="pl-9"
            />
          </div>
          <select
            value={reasonFilter}
            onChange={(e) => setReasonFilter(e.target.value)}
            aria-label="Filter by reason"
            className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)]"
          >
            <option value="all">All Reasons</option>
            {REPORT_REASONS_LIST.map((r) => (
              <option key={r.category} value={r.category}>
                {r.label}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2 text-[11px] text-[var(--color-text-primary)]"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="To date"
              className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2 text-[11px] text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_FILTERS.map((f) => (
            <Button
              key={f.key}
              size="sm"
              variant={statusFilter === f.key ? 'primary' : 'secondary'}
              onClick={() => setStatusFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </Card>

      {error && (
        <Card padding="md" className="rounded-2xl border-rose-200 bg-rose-50 text-xs text-rose-700">
          {error}
        </Card>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          title="No reports match this queue"
          description="Submitted community reports matching your search and filter criteria appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {reports.map((r) => {
            const meta = REPORT_STATUS_META[r.status] ?? { label: r.status, tone: 'neutral' as const };
            return (
              <Card key={r.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded-lg bg-[var(--color-bg-ice)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--color-text-primary)]">
                      {r.report_code}
                    </code>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <Badge tone="neutral" className="capitalize">{r.target_type}</Badge>
                    {r.prior_reports_count > 0 && (
                      <Badge tone="rose">{r.prior_reports_count} prior on user</Badge>
                    )}
                    {r.assigned_username && (
                      <Badge tone="info">Assigned: @{r.assigned_username}</Badge>
                    )}
                  </div>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {formatRelativeTime(r.created_at)}
                  </span>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">{r.reason}</p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Reporter: <span className="font-medium">@{r.reporter_username}</span>
                      {' • '}
                      Reported: <span className="font-medium">{r.reported_username ? `@${r.reported_username}` : r.target_type}</span>
                    </p>
                    {r.details && (
                      <p className="line-clamp-2 text-xs text-[var(--color-text-muted)]">{r.details}</p>
                    )}
                  </div>
                  <Button size="sm" variant="primary" onClick={() => void openDossier(r.id)}>
                    Review Details
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Report Detail Dossier Modal */}
      <Dialog
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        title={detail ? `Report ${detail.report.report_code}` : 'Report Details'}
        description={
          detail
            ? `${detail.report.reason} • Submitted ${formatDateTime(detail.report.created_at)}`
            : 'Loading moderation dossier...'
        }
        size="lg"
      >
        {detailLoading || !detail ? (
          <Skeleton className="h-56 rounded-xl" />
        ) : (
          <div className="flex flex-col gap-4">
            {/* Tabs */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-[var(--color-border-subtle)] pb-2.5">
              {(
                [
                  { id: 'decision', label: 'Review & Action', icon: ShieldCheck },
                  { id: 'notes', label: `Internal Notes (${detail.internal_notes.length})`, icon: Lock },
                  { id: 'history', label: `History & Prior (${detail.prior_reports.length})`, icon: History },
                  { id: 'emails', label: `Email Logs (${detail.email_logs.length})`, icon: Mail },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={
                      active
                        ? 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-btn-primary-end)] px-3 py-1.5 text-xs font-semibold text-white'
                        : 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-bg-ice)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {activeTab === 'decision' && (
              <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1 text-xs">
                {/* Target & Accounts */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[var(--color-border-subtle)] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Reporter (Confidential)
                    </p>
                    <p className="mt-1 font-semibold text-[var(--color-text-primary)]">
                      @{detail.reporter.username ?? 'deleted_user'}
                    </p>
                    <p className="text-[var(--color-text-secondary)]">{detail.reporter.email || '—'}</p>
                    <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                      Total reports filed: {detail.reporter.total_reports_filed ?? 0}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--color-border-subtle)] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Reported User
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-text-primary)]">
                        @{detail.reported_user.username || 'N/A'}
                      </span>
                      {detail.reported_user.account_status && (
                        <Badge tone={detail.reported_user.account_status === 'active' ? 'success' : 'rose'}>
                          {detail.reported_user.account_status}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[var(--color-text-secondary)]">{detail.reported_user.email || '—'}</p>
                    <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                      Warnings: {detail.reported_user.warnings_count ?? 0} • Reports received: {detail.reported_user.total_reports_received ?? 0}
                    </p>
                  </div>
                </div>

                {/* Target preview */}
                <div className="rounded-xl bg-[var(--color-bg-ice)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      Reported {detail.report.target_type}: {detail.target_preview.title || detail.report.target_id.slice(0, 8)}
                    </span>
                    {detail.target_preview.href && (
                      <Link
                        to={detail.target_preview.href}
                        className="inline-flex items-center gap-1 font-medium text-[var(--color-accent-blue)] hover:underline"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                  {detail.target_preview.snippet && (
                    <p className="mt-1.5 text-[var(--color-text-secondary)]">{detail.target_preview.snippet}</p>
                  )}
                  {detail.report.details && (
                    <p className="mt-2 border-t border-[var(--color-border-subtle)] pt-2 text-[var(--color-text-primary)]">
                      <strong>Reporter details:</strong> {detail.report.details}
                    </p>
                  )}
                </div>

                {/* Assign & Quick Lifecycle */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border-subtle)] p-3">
                  <UserCheck className="h-4 w-4 text-[var(--color-accent-blue)]" />
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    aria-label="Assign moderator"
                    className="h-9 flex-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2.5 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {moderators.map((m) => (
                      <option key={m.id} value={m.id}>
                        @{m.username} ({m.role})
                      </option>
                    ))}
                  </select>
                  <Button size="sm" variant="secondary" onClick={() => void handleAssign()}>
                    Assign
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={actionBusy}
                    onClick={() => void handleQuickStatus('under_review', 'Marked under review by administrator')}
                  >
                    Mark Under Review
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={actionBusy}
                    onClick={() => void handleQuickStatus('closed', 'Report finalized and closed by administrator')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Close
                  </Button>
                </div>

                {/* Manual Moderation Action Form */}
                <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-subtle)] p-3.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Take Moderation Action (Manual Approval Required)
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-[var(--color-text-secondary)]">Action</span>
                      <select
                        value={actionType}
                        onChange={(e) => handleActionSelect(e.target.value as ModerationActionType)}
                        className="h-9 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2.5 text-xs"
                      >
                        {MODERATION_ACTIONS_LIST.map((a) => (
                          <option key={a.value} value={a.value}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-[var(--color-text-secondary)]">Resulting Status</span>
                      <select
                        value={targetStatus}
                        onChange={(e) =>
                          setTargetStatus(
                            e.target.value as 'under_review' | 'action_taken' | 'no_violation' | 'dismissed' | 'closed',
                          )
                        }
                        className="h-9 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2.5 text-xs"
                      >
                        <option value="under_review">Under Review</option>
                        <option value="action_taken">Action Taken</option>
                        <option value="no_violation">No Violation Found</option>
                        <option value="dismissed">Dismissed</option>
                        <option value="closed">Closed</option>
                      </select>
                    </label>
                  </div>

                  {selectedActionMeta?.needsDuration && (
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      label="Duration (days)"
                      value={String(durationDays)}
                      onChange={(e) => setDurationDays(Number(e.target.value) || 7)}
                    />
                  )}

                  <Input
                    label="Policy / rule violated (optional)"
                    value={policyViolated}
                    onChange={(e) => setPolicyViolated(e.target.value)}
                    placeholder="e.g. Harassment & Respect Policy"
                  />

                  <Textarea
                    label="Action reason (required — logged in audit history)"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    rows={2}
                    placeholder="Explain why this decision is being taken..."
                  />

                  <Textarea
                    label="Reporter-facing summary (optional — NEVER put private admin notes here)"
                    value={publicExplanation}
                    onChange={(e) => setPublicExplanation(e.target.value)}
                    rows={2}
                    placeholder="Brief safe outcome explanation emailed to the reporter..."
                  />

                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant={isHighRiskAction ? 'danger' : 'primary'}
                      loading={actionBusy}
                      onClick={() => {
                        if (actionReason.trim().length < 3) {
                          push({ variant: 'error', title: 'Reason required', description: 'Enter at least 3 characters.' });
                          return;
                        }
                        if (isHighRiskAction) {
                          setConfirmActionOpen(true);
                        } else {
                          void executeDecision();
                        }
                      }}
                    >
                      Apply Moderation Decision
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'notes' && (
              <div className="flex flex-col gap-3">
                <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Private internal notes are strictly hidden from reporters, reported users, and all email notifications.
                </p>
                <form onSubmit={(e) => void handleAddNote(e)} className="flex flex-col gap-2">
                  <Textarea
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    rows={2}
                    placeholder="Add confidential moderation note..."
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={noteBusy} disabled={!noteDraft.trim()}>
                      Save Internal Note
                    </Button>
                  </div>
                </form>
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {detail.internal_notes.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--color-text-muted)]">No internal notes yet.</p>
                  ) : (
                    detail.internal_notes.map((n) => (
                      <div key={n.id} className="rounded-xl border border-[var(--color-border-subtle)] p-2.5 text-xs">
                        <p className="text-[var(--color-text-primary)]">{n.note}</p>
                        <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                          @{n.author_username} • {formatDateTime(n.created_at)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="max-h-[56vh] space-y-4 overflow-y-auto pr-1 text-xs">
                <div>
                  <h3 className="mb-2 font-semibold text-[var(--color-text-primary)]">
                    Previous Reports Against Same User ({detail.prior_reports.length})
                  </h3>
                  {detail.prior_reports.length === 0 ? (
                    <p className="text-[var(--color-text-muted)]">No prior reports recorded against this user.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.prior_reports.map((pr) => (
                        <div key={pr.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] p-2.5">
                          <div>
                            <code className="font-mono font-bold">{pr.report_code}</code> — {pr.reason}
                          </div>
                          <Badge tone="neutral">{pr.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="mb-2 font-semibold text-[var(--color-text-primary)]">
                    Moderation &amp; Status History ({detail.history.length})
                  </h3>
                  <div className="space-y-1.5">
                    {detail.history.map((h) => (
                      <div key={h.id} className="rounded-xl border border-[var(--color-border-subtle)] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--color-text-primary)]">{h.action}</span>
                          <span className="text-[11px] text-[var(--color-text-muted)]">{formatDateTime(h.created_at)}</span>
                        </div>
                        <p className="mt-0.5 text-[var(--color-text-secondary)]">
                          @{h.actor_username}: {h.reason || '—'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'emails' && (
              <div className="max-h-[56vh] space-y-2 overflow-y-auto pr-1 text-xs">
                {detail.email_logs.length === 0 ? (
                  <p className="py-6 text-center text-[var(--color-text-muted)]">No email notifications logged for this report.</p>
                ) : (
                  detail.email_logs.map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] p-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--color-text-primary)]">{log.event_type}</span>
                          <Badge
                            tone={
                              log.status === 'sent'
                                ? 'success'
                                : log.status === 'failed'
                                  ? 'rose'
                                  : log.status === 'skipped'
                                    ? 'neutral'
                                    : 'amber'
                            }
                          >
                            {log.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          To: {log.recipient_email_masked || 'hidden'} • Attempts: {log.attempts}
                        </p>
                        {log.last_error && (
                          <p className="text-[11px] text-rose-600">{log.last_error}</p>
                        )}
                      </div>
                      {(log.status === 'failed' || log.status === 'queued' || log.status === 'skipped') && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={retryingLogId === log.id}
                          onClick={() => void handleRetryEmail(log.id)}
                        >
                          Retry
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmationDialog
        open={confirmActionOpen}
        onCancel={() => setConfirmActionOpen(false)}
        onConfirm={() => void executeDecision()}
        title={`Confirm ${selectedActionMeta?.label ?? 'Moderation Action'}?`}
        description="This action will update the user or content in Supabase immediately, record an immutable audit entry, and send automated notifications."
        confirmLabel="Confirm Action"
        destructive
      />
    </div>
  );
}
