import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Download, ExternalLink, RotateCcw, Trash2, XCircle } from 'lucide-react';
import {
  adminService,
  exportRowsToCsv,
  reportService,
  type AdminCommentRow,
  type AdminModerationLogRow,
  type AdminProblemRow,
  type AdminReportRow,
  type AdminSolutionRow,
  type AdminUserRow,
} from '@/services';
import { Badge, Button, Card, ConfirmationDialog, EmptyState, Input, Skeleton, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

const REPORT_FILTERS = ['open', 'resolved', 'dismissed', 'all'] as const;

export function AdminReportsPage() {
  const { push } = useToast();
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<(typeof REPORT_FILTERS)[number]>('open');
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await adminService.listReports(100);
    if (res.ok) setReports(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const resolve = async (id: string, status: 'resolved' | 'dismissed') => {
    const res = await reportService.resolveReport({
      reportId: id,
      status,
      note: notes[id] ?? `Marked ${status} by Super Admin`,
    });
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Report ${status}` });
    void load();
  };

  const filtered = reports.filter((r) => statusFilter === 'all' || r.status === statusFilter);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">Reports &amp; Content Moderation</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Review spam, harassment, copyright, fake info, and impersonation reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {REPORT_FILTERS.map((f) => (
            <Button
              key={f}
              size="sm"
              variant={statusFilter === f ? 'primary' : 'secondary'}
              onClick={() => setStatusFilter(f)}
              className="capitalize"
            >
              {f}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No reports in this queue" description="Community moderation reports matching this filter appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((r) => {
            const inspectHref =
              r.target_type === 'problem'
                ? `/problem/${r.target_id}`
                : r.target_type === 'profile'
                  ? '/admin/users'
                  : r.target_type === 'solution'
                    ? '/admin/solutions'
                    : r.target_type === 'comment'
                      ? '/admin/comments'
                      : null;
            return (
              <Card key={r.id} padding="md" className="flex flex-col gap-3 rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={r.status === 'open' ? 'amber' : r.status === 'resolved' ? 'success' : 'neutral'}>
                      {r.status}
                    </Badge>
                    <span className="text-sm font-bold text-[var(--color-text-primary)]">
                      {r.target_type} ({r.target_id.slice(0, 8)})
                    </span>
                    {inspectHref && (
                      <Link
                        to={inspectHref}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
                      >
                        Inspect <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                  <span className="text-xs text-[var(--color-text-muted)]">{formatRelativeTime(r.created_at)}</span>
                </div>
                <p className="text-sm text-[var(--color-text-primary)]">{r.reason}</p>
                {r.details && <p className="text-xs text-[var(--color-text-secondary)]">{r.details}</p>}
                {r.moderator_notes && (
                  <p className="text-xs italic text-[var(--color-text-muted)]">Note: {r.moderator_notes}</p>
                )}
                {r.status === 'open' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={notes[r.id] ?? ''}
                      onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                      placeholder="Moderator note..."
                      className="h-8.5 flex-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                    />
                    <Button size="sm" variant="solve" onClick={() => void resolve(r.id, 'resolved')}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void resolve(r.id, 'dismissed')}>
                      <XCircle className="h-3.5 w-3.5" /> Dismiss
                    </Button>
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

export function AdminReputationPage() {
  const { push } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [history, setHistory] = useState<Array<{ id: string; user_id: string; delta: number; previous_points: number; new_points: number; reason: string; created_at: string }>>([]);
  const [targetId, setTargetId] = useState('');
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [uRes, hRes] = await Promise.all([
      adminService.listUsers({ limit: 50 }),
      adminService.listReputationHistory(40),
    ]);
    if (uRes.ok) {
      setUsers([...uRes.data].sort((a, b) => b.reputation - a.reputation));
    }
    if (hRes.ok) setHistory(hRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId || reason.trim().length < 3) {
      push({ variant: 'error', title: 'Required', description: 'Select a user and enter a reason (3+ chars).' });
      return;
    }
    const res = await adminService.adjustReputation(targetId, delta, reason);
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Reputation updated' });
    setDelta(0);
    setReason('');
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <Award className="h-5 w-5 text-amber-500" /> Reputation &amp; Ranking
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Leaderboard and audited reputation point adjustments with mandatory reason.
        </p>
      </div>

      <Card padding="md" className="rounded-2xl">
        <h2 className="mb-3 text-sm font-bold text-[#0F1E33]">Adjust User Reputation</h2>
        <form onSubmit={(e) => void handleAdjust(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            required
            className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm"
          >
            <option value="">Select user...</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                @{u.username} ({u.reputation} pts)
              </option>
            ))}
          </select>
          <Input
            type="number"
            value={String(delta)}
            onChange={(e) => setDelta(Number(e.target.value) || 0)}
            placeholder="+10 or -20"
            required
          />
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Mandatory reason..."
            required
          />
          <Button type="submit">Apply Adjustment</Button>
        </form>
      </Card>

      {loading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card padding="md" className="rounded-2xl">
            <h2 className="mb-3 text-sm font-bold text-[#0F1E33]">Top Contributors</h2>
            {users.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No contributors yet.</p>
            ) : (
              <div className="divide-y divide-[var(--color-border-subtle)]">
                {users.slice(0, 15).map((u, idx) => (
                  <div key={u.id} className="flex items-center justify-between py-2 text-sm">
                    <span>
                      <strong>#{idx + 1}</strong> @{u.username}
                    </span>
                    <span className="font-bold text-[#1D6BFF]">{u.reputation} pts</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card padding="md" className="rounded-2xl">
            <h2 className="mb-3 text-sm font-bold text-[#0F1E33]">Adjustment History</h2>
            {history.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No manual adjustments yet.</p>
            ) : (
              <div className="divide-y divide-[var(--color-border-subtle)]">
                {history.map((h) => (
                  <div key={h.id} className="py-2 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span className={h.delta >= 0 ? 'text-[#0D8259]' : 'text-rose-600'}>
                        {h.delta >= 0 ? `+${h.delta}` : h.delta} pts ({h.previous_points} → {h.new_points})
                      </span>
                      <span className="text-[var(--color-text-muted)]">{formatRelativeTime(h.created_at)}</span>
                    </div>
                    <p className="mt-0.5 text-[var(--color-text-secondary)]">{h.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

export function AdminTrashPage() {
  const { push } = useToast();
  const [problems, setProblems] = useState<AdminProblemRow[]>([]);
  const [solutions, setSolutions] = useState<AdminSolutionRow[]>([]);
  const [comments, setComments] = useState<AdminCommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [purgeTarget, setPurgeTarget] = useState<{
    type: 'problem' | 'solution' | 'comment';
    id: string;
    label: string;
  } | null>(null);

  const load = useCallback(async () => {
    const [p, s, c] = await Promise.all([
      adminService.listProblems(100),
      adminService.listSolutions(100),
      adminService.listComments(100),
    ]);
    if (p.ok) setProblems(p.data.filter((x) => Boolean(x.deleted_at)));
    if (s.ok) setSolutions(s.data.filter((x) => Boolean(x.deleted_at)));
    if (c.ok) setComments(c.data.filter((x) => Boolean(x.deleted_at)));
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const act = async (type: 'problem' | 'solution' | 'comment', id: string, action: 'restore' | 'purge') => {
    const res = await adminService.manageContent(type, id, action);
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: action === 'restore' ? 'Restored' : 'Permanently deleted' });
    void load();
  };

  const total = problems.length + solutions.length + comments.length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">Trash &amp; Recovery</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Restore soft-deleted posts, solutions, and comments or permanently purge them.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : total === 0 ? (
        <EmptyState icon={<Trash2 className="h-5 w-5" />} title="Trash is empty" description="No soft-deleted content awaiting recovery." />
      ) : (
        <div className="flex flex-col gap-3">
          {problems.map((p) => (
            <Card key={p.id} padding="md" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl">
              <div>
                <Badge tone="rose">Post</Badge>
                <span className="ml-2 text-sm font-semibold text-[var(--color-text-primary)]">{p.title}</span>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="solve" onClick={() => void act('problem', p.id, 'restore')}>
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setPurgeTarget({ type: 'problem', id: p.id, label: p.title })}
                >
                  Purge
                </Button>
              </div>
            </Card>
          ))}
          {solutions.map((s) => (
            <Card key={s.id} padding="md" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl">
              <div>
                <Badge tone="amber">Solution</Badge>
                <span className="ml-2 text-sm font-semibold text-[var(--color-text-primary)]">{s.title}</span>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="solve" onClick={() => void act('solution', s.id, 'restore')}>Restore</Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setPurgeTarget({ type: 'solution', id: s.id, label: s.title })}
                >
                  Purge
                </Button>
              </div>
            </Card>
          ))}
          {comments.map((c) => (
            <Card key={c.id} padding="md" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl">
              <p className="min-w-0 truncate text-sm text-[var(--color-text-primary)]">{c.content}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="solve" onClick={() => void act('comment', c.id, 'restore')}>Restore</Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setPurgeTarget({ type: 'comment', id: c.id, label: c.content.slice(0, 60) })}
                >
                  Purge
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(purgeTarget)}
        onCancel={() => setPurgeTarget(null)}
        onConfirm={() => {
          if (!purgeTarget) return;
          const target = purgeTarget;
          setPurgeTarget(null);
          void act(target.type, target.id, 'purge');
        }}
        title="Permanently Purge Item?"
        description={
          purgeTarget
            ? `This permanently deletes "${purgeTarget.label}" from PostgreSQL and cannot be undone.`
            : ''
        }
        confirmLabel="Purge Forever"
        destructive
      />
    </div>
  );
}

export function AdminModerationPage() {
  const [logs, setLogs] = useState<AdminModerationLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.listModerationLogs(100).then((res) => {
        if (res.ok) setLogs(res.data);
        setLoading(false);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Activity &amp; Audit Logs</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Immutable history of every moderation and Super Admin action.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={logs.length === 0}
          onClick={() => exportRowsToCsv('crowdsolve-audit-logs.csv', logs as unknown as Array<Record<string, unknown>>)}
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : logs.length === 0 ? (
        <EmptyState title="No audit logs yet" description="Admin actions will automatically appear here." />
      ) : (
        <Card padding="none" className="overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[var(--color-border-subtle)] bg-[#F7FAFF] text-xs text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-3 py-3">Target</th>
                  <th className="px-3 py-3">Reason</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-semibold text-[#0F1E33]">{l.action}</td>
                    <td className="px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                      {l.target_type} {l.target_id ? `(${l.target_id.slice(0, 8)})` : ''}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">{l.reason}</td>
                    <td className="px-4 py-2.5 text-right text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(l.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
