import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Copy, Check, Flag, Search, ShieldCheck } from 'lucide-react';
import {
  REPORT_STATUS_META,
  reportService,
  type MyReportRow,
  type ReportStatus,
} from '@/services';
import { Badge, Button, Card, EmptyState, Input, Skeleton, useToast } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTime } from '@/lib/utilities';

const STATUS_FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'action_taken', label: 'Action Taken' },
  { key: 'no_violation', label: 'No Violation Found' },
  { key: 'dismissed', label: 'Dismissed' },
  { key: 'closed', label: 'Closed' },
] as const;

function normalizeStatusTab(status: ReportStatus): string {
  if (status === 'open') return 'submitted';
  if (status === 'reviewing') return 'under_review';
  if (status === 'resolved') return 'action_taken';
  return status;
}

export function MyReportsPage() {
  const { user, loading: authLoading } = useAuth();
  const { push } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get('code') ?? '';

  const [reports, setReports] = useState<MyReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(initialCode);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadReports = useCallback(async (query?: string) => {
    setLoading(true);
    setError(null);
    const res = await reportService.listMyReports(query);
    if (!res.ok) {
      setError(res.error.message);
      setReports([]);
    } else {
      setReports(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    const timer = window.setTimeout(() => void loadReports(initialCode || undefined), 0);
    return () => window.clearTimeout(timer);
  }, [authLoading, user, initialCode, loadReports]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      const statusMatch = statusFilter === 'all' || normalizeStatusTab(r.status) === statusFilter;
      const textMatch =
        !q ||
        r.report_code.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        r.reported_username.toLowerCase().includes(q);
      return statusMatch && textMatch;
    });
  }, [reports, search, statusFilter]);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1600);
    } catch {
      push({ variant: 'error', title: 'Could not copy Report ID' });
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <EmptyState
          title="Sign in to track your reports"
          description="View your submitted reports, Report IDs, and real-time moderation review statuses."
          action={
            <Link to="/login">
              <Button variant="primary" size="sm">Sign In</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            <Flag className="h-5 w-5 text-[var(--color-accent-blue)]" aria-hidden="true" />
            My Reports
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            Track the status of reports you have submitted using your unique Report ID.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-[var(--color-bg-ice)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
          Reviewed manually by moderators
        </div>
      </div>

      {/* Search & Status Filters */}
      <Card padding="md" className="flex flex-col gap-3 rounded-2xl">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => {
                const v = e.target.value;
                setSearch(v);
                if (!v.trim() && searchParams.has('code')) {
                  searchParams.delete('code');
                  setSearchParams(searchParams, { replace: true });
                }
              }}
              placeholder="Search by Report ID (e.g. CS-RPT-...), username, or reason"
              aria-label="Search my reports"
              className="pl-9"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadReports(search.trim() || undefined)}
          >
            Refresh
          </Button>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.key)}
                className={
                  active
                    ? 'shrink-0 cursor-pointer rounded-full bg-[var(--color-btn-primary-end)] px-3.5 py-1.5 text-xs font-semibold text-white'
                    : 'shrink-0 cursor-pointer rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]'
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </Card>

      {error && (
        <Card padding="md" className="rounded-2xl border-rose-200 bg-rose-50 text-xs text-rose-700">
          {error}
        </Card>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : filteredReports.length === 0 ? (
        <EmptyState
          title="No reports found"
          description={
            search.trim() || statusFilter !== 'all'
              ? 'No submitted reports match your search or status filter.'
              : 'When you report a user, post, or comment, your tracking ID and status appear here.'
          }
          action={
            search.trim() || statusFilter !== 'all' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                  void loadReports();
                }}
              >
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredReports.map((report) => {
            const meta = REPORT_STATUS_META[report.status] ?? { label: report.status, tone: 'neutral' as const };
            const isResolved = ['action_taken', 'no_violation', 'resolved', 'dismissed', 'closed'].includes(report.status);
            return (
              <Card key={report.id} padding="md" className="flex flex-col gap-3 rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(report.report_code)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--color-text-primary)] hover:border-[var(--color-accent-blue)]"
                      title="Copy Report ID"
                    >
                      <span>{report.report_code}</span>
                      {copiedCode === report.report_code ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-[var(--color-text-muted)]" />
                      )}
                    </button>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <Badge tone="neutral" className="capitalize">{report.target_type}</Badge>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                    {isResolved ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    )}
                    {formatDateTime(report.created_at)}
                  </span>
                </div>

                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">{report.reason}</p>
                  {report.reported_username && (
                    <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                      Reported account: <span className="font-medium">@{report.reported_username}</span>
                    </p>
                  )}
                  {report.details && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                      {report.details}
                    </p>
                  )}
                </div>

                {report.public_explanation && (
                  <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 p-3 text-xs">
                    <span className="font-semibold text-[var(--color-text-primary)]">Moderation Update: </span>
                    <span className="text-[var(--color-text-secondary)]">{report.public_explanation}</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
