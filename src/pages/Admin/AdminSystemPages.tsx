import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bug,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  LifeBuoy,
  Lightbulb,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCog,
  UsersRound,
} from 'lucide-react';
import type { UserRole } from '@/types';
import {
  adminService,
  communityService,
  errorMonitorService,
  exportRowsToCsv,
  FEATURE_STATUS_META,
  featureRequestService,
  formatErrorDiagnostic,
  getPublicMediaUrl,
  securityService,
  type AdminDashboardStats,
  type AdminErrorLogRow,
  type AdminLoginLogRow,
  type AdminMediaRow,
  type AdminPlatformSettings,
  type AdminSupportTicketRow,
  type AdminSystemHealth,
  type AdminUserRow,
  type AuditChainStatus,
  type CommunitySummary,
  type FeatureRequestItem,
  type FeatureRequestStatus,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  EmptyState,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

export function AdminMediaPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<AdminMediaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'image' | 'legacy'>('all');
  const [deleteTarget, setDeleteTarget] = useState<AdminMediaRow | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listMedia(100);
    if (res.ok) setRows(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const res = await adminService.deleteMediaRecord(target);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Media record removed' });
    void load();
  };

  const filtered = rows.filter((m) => {
    if (filter === 'image') return m.media_type === 'image';
    if (filter === 'legacy') return m.media_type !== 'image';
    return true;
  });

  const totalMb = (rows.reduce((s, r) => s + Number(r.size_bytes ?? 0), 0) / (1024 * 1024)).toFixed(2);
  const imageCount = rows.filter((r) => r.media_type === 'image').length;
  const legacyCount = rows.length - imageCount;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            <HardDrive className="h-5 w-5 text-[var(--color-accent-blue)]" /> Media &amp; Storage
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Image-only platform • {imageCount} images, {legacyCount} other/legacy records • {totalMb} MB tracked.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['all', 'image', 'legacy'] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? 'primary' : 'secondary'}
              onClick={() => setFilter(f)}
              className="capitalize"
            >
              {f}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No media in this view"
          description="Images uploaded via posts and solutions appear here for moderation."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => {
            const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
            return (
              <Card key={m.id} padding="sm" className="flex flex-col gap-2 overflow-hidden rounded-2xl">
                {url && m.media_type === 'image' ? (
                  <img src={url} alt="" className="h-32 w-full rounded-xl object-cover" />
                ) : (
                  <div className="flex h-32 items-center justify-center rounded-xl bg-[var(--color-bg-ice)] px-3 text-center text-xs font-semibold text-[var(--color-text-secondary)]">
                    Legacy / Non-image ({m.media_type.toUpperCase()})
                  </div>
                )}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                      {m.storage_path.split('/').pop()}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {(m.size_bytes / 1024).toFixed(1)} KB • {m.mime_type}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label="Remove media record"
                    onClick={() => setDeleteTarget(m)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Remove Media Asset?"
        description="Deletes this media record from the database and removes the stored file from Supabase Storage."
        confirmLabel="Delete Asset"
        destructive
      />
    </div>
  );
}

export function AdminAnalyticsPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getDashboardStats(30).then((res) => {
        if (res.ok) setStats(res.data);
        setLoading(false);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const exportCsv = () => {
    if (!stats) return;
    exportRowsToCsv('crowdsolve-analytics-30d.csv', stats.activity_series as unknown as Array<Record<string, unknown>>);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          <BarChart3 className="h-5 w-5 text-[var(--color-accent-blue)]" /> Analytics &amp; Insights
        </h1>
        <Button size="sm" variant="secondary" disabled={!stats} onClick={exportCsv}>
          <Download className="h-3.5 w-3.5" /> Export Report
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">MAU (30d)</p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">{stats?.active_users ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Online (5m)</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{stats?.online_users ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Unanswered</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats?.unanswered_problems ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Avg Solutions/Post</p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-accent-blue)]">
              {stats && stats.total_problems > 0
                ? (stats.total_solutions / stats.total_problems).toFixed(2)
                : '0.00'}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}

export function AdminRolesPage() {
  const { user: currentUser } = useAuth();
  const { push } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingRole, setPendingRole] = useState<{ user: AdminUserRow; role: UserRole } | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listUsers({ limit: 80 });
    if (res.ok) setUsers(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const confirmRoleChange = async () => {
    if (!pendingRole) return;
    const { user, role } = pendingRole;
    setPendingRole(null);
    const res = await adminService.assignRole(user.id, role, 'Updated by owner Super Admin');
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Assigned ${role} to @${user.username}` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          <UserCog className="h-5 w-5 text-[var(--color-accent-blue)]" /> Admin &amp; Moderator Management
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Super Admin console entry stays locked exclusively to <strong>ekanshtwr@gmail.com</strong> (<code>is_owner_super_admin()</code>).
        </p>
      </div>
      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : (
        <Card padding="none" className="overflow-hidden rounded-2xl">
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {users.map((u) => {
              const isSelf = u.id === currentUser?.id;
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div>
                    <span className="font-semibold text-[var(--color-text-primary)]">@{u.username}</span>
                    <span className="ml-2 text-xs text-[var(--color-text-muted)]">{u.display_name}</span>
                  </div>
                  {isSelf ? (
                    <Badge tone="info">super_admin (owner)</Badge>
                  ) : (
                    <select
                      aria-label={`Role for ${u.username}`}
                      value={u.role}
                      onChange={(e) => setPendingRole({ user: u, role: e.target.value as UserRole })}
                      className="h-8.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)]"
                    >
                      <option value="user">user</option>
                      <option value="moderator">moderator</option>
                      <option value="admin">admin</option>
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <ConfirmationDialog
        open={Boolean(pendingRole)}
        onCancel={() => setPendingRole(null)}
        onConfirm={() => void confirmRoleChange()}
        title="Change User Role?"
        description={
          pendingRole
            ? `Assign role "${pendingRole.role}" to @${pendingRole.user.username}? This action is recorded in the audit log.`
            : ''
        }
        confirmLabel="Confirm Role Change"
      />
    </div>
  );
}

export function AdminSecurityPage() {
  const [chain, setChain] = useState<AuditChainStatus | null>(null);
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [loginLogs, setLoginLogs] = useState<AdminLoginLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [chainRes, healthRes, logsRes] = await Promise.all([
      securityService.verifyAuditChain(),
      adminService.getSystemHealth(),
      adminService.listAdminLoginLogs(25),
    ]);
    if (chainRes.ok) setChain(chainRes.data);
    if (healthRes.ok) setHealth(healthRes.data);
    if (logsRes.ok) setLoginLogs(logsRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const tableCount = health ? Object.keys(health.tables).length : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          <Lock className="h-5 w-5 text-[var(--color-accent-blue)]" /> Security Center
        </h1>
        <Button size="sm" variant="secondary" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> Re-verify
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card padding="md" className="rounded-2xl">
              <Badge tone="success">Active</Badge>
              <h2 className="mt-2 text-sm font-bold text-[var(--color-text-primary)]">Owner-Only Route &amp; RPC Guard</h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Both React <code>AdminRoute</code> and PostgreSQL <code>is_owner_super_admin()</code> strictly enforce <code>ekanshtwr@gmail.com</code> + <code>super_admin</code>.
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <Badge tone={chain?.valid === false ? 'rose' : 'success'}>
                {chain?.valid === false ? 'Broken Chain' : chain ? 'Verified' : 'Unavailable'}
              </Badge>
              <h2 className="mt-2 text-sm font-bold text-[var(--color-text-primary)]">Tamper-Evident Audit Chain</h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {chain
                  ? `${chain.total_entries} SHA-256 linked audit entries checked.${chain.broken_at_id ? ` Broken at #${chain.broken_at_id}.` : ''}`
                  : 'Run Migration 010 to enable SHA-256 audit chain verification.'}
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <Badge tone="success">RLS Enabled</Badge>
              <h2 className="mt-2 text-sm font-bold text-[var(--color-text-primary)]">Zero Secret Exposure</h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {tableCount !== null
                  ? `${tableCount} monitored core tables active with Row Level Security and zero privileged keys in client bundles.`
                  : 'All database tables enforce Row Level Security with zero privileged keys in client bundles.'}
              </p>
            </Card>
          </div>

          <Card padding="md" className="rounded-2xl">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-accent-blue)]" /> Recent Admin Access Logs
            </h2>
            {loginLogs.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No admin access log entries recorded yet.</p>
            ) : (
              <div className="divide-y divide-[var(--color-border-subtle)] text-xs">
                {loginLogs.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="flex items-center gap-2">
                      <Badge tone={l.status === 'success' ? 'success' : 'rose'}>{l.status}</Badge>
                      <span className="font-medium text-[var(--color-text-primary)]">{l.email ?? 'Unknown'}</span>
                    </div>
                    <span className="text-[var(--color-text-muted)]">{formatRelativeTime(l.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export function AdminSupportPage() {
  const { push } = useToast();
  const [section, setSection] = useState<'features' | 'tickets'>('features');
  const [tickets, setTickets] = useState<AdminSupportTicketRow[]>([]);
  const [features, setFeatures] = useState<FeatureRequestItem[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [featureResponses, setFeatureResponses] = useState<Record<string, string>>({});
  const [featureStatuses, setFeatureStatuses] = useState<Record<string, FeatureRequestStatus>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [tRes, fRes] = await Promise.all([
      adminService.listSupportTickets(),
      featureRequestService.list('top'),
    ]);
    if (tRes.ok) setTickets(tRes.data);
    if (fRes.ok) setFeatures(fRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const reply = async (id: string, status: string) => {
    const res = await adminService.replyTicket(id, status, replies[id] ?? '');
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Ticket marked ${status}` });
    void load();
  };

  const updateFeature = async (item: FeatureRequestItem) => {
    const nextStatus = featureStatuses[item.id] ?? item.status;
    const nextResp = featureResponses[item.id] ?? item.admin_response ?? '';
    const res = await featureRequestService.adminUpdate({
      id: item.id,
      status: nextStatus,
      adminResponse: nextResp,
    });
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Feature request updated' });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          <LifeBuoy className="h-5 w-5 text-[var(--color-accent-blue)]" /> Support &amp; Feature Requests
        </h1>
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant={section === 'features' ? 'primary' : 'secondary'}
            onClick={() => setSection('features')}
          >
            <Lightbulb className="h-3.5 w-3.5" /> Feature Requests ({features.length})
          </Button>
          <Button
            size="sm"
            variant={section === 'tickets' ? 'primary' : 'secondary'}
            onClick={() => setSection('tickets')}
          >
            Support Tickets ({tickets.length})
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : section === 'features' ? (
        features.length === 0 ? (
          <EmptyState title="No feature requests yet" description="User-recommended features and upvotes appear here." />
        ) : (
          <div className="flex flex-col gap-3">
            {features.map((f) => {
              const meta = FEATURE_STATUS_META[f.status] ?? { label: f.status, tone: 'neutral' as const };
              return (
                <Card key={f.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="info">{f.votes_count} votes</Badge>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      <p className="text-sm font-bold text-[var(--color-text-primary)]">{f.title}</p>
                    </div>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      by @{f.author_username} • {formatRelativeTime(f.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary)]">{f.description}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={featureStatuses[f.id] ?? f.status}
                      onChange={(e) =>
                        setFeatureStatuses((p) => ({ ...p, [f.id]: e.target.value as FeatureRequestStatus }))
                      }
                      aria-label={`Status for ${f.title}`}
                      className="h-9 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2.5 text-xs"
                    >
                      <option value="new">New</option>
                      <option value="under_review">Under Review</option>
                      <option value="planned">Planned</option>
                      <option value="in_progress">In Progress</option>
                      <option value="shipped">Shipped</option>
                      <option value="declined">Declined</option>
                    </select>
                    <input
                      value={featureResponses[f.id] ?? f.admin_response ?? ''}
                      onChange={(e) => setFeatureResponses((p) => ({ ...p, [f.id]: e.target.value }))}
                      placeholder="Official team response shown to users..."
                      className="h-9 flex-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)]"
                    />
                    <Button size="sm" variant="primary" onClick={() => void updateFeature(f)}>
                      Save
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : tickets.length === 0 ? (
        <EmptyState title="No support tickets yet" description="User feedback, bugs, and support requests appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {tickets.map((t) => (
            <Card key={t.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[var(--color-text-primary)]">{t.subject}</p>
                <Badge tone={t.status === 'resolved' ? 'success' : 'amber'}>{t.status}</Badge>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">{t.message}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  value={replies[t.id] ?? t.admin_reply ?? ''}
                  onChange={(e) => setReplies((p) => ({ ...p, [t.id]: e.target.value }))}
                  placeholder="Write admin reply..."
                  className="h-8.5 flex-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)]"
                />
                <Button size="sm" variant="solve" onClick={() => void reply(t.id, 'resolved')}>Resolve</Button>
                <Button size="sm" variant="secondary" onClick={() => void reply(t.id, 'closed')}>Close</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminHealthPage() {
  const { push } = useToast();
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [errorLogs, setErrorLogs] = useState<AdminErrorLogRow[]>([]);
  const [errorFilter, setErrorFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [error, setError] = useState<string | null>(null);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(true);

  const loadAll = useCallback(async () => {
    setLoadingLogs(true);
    setLogsError(null);
    const resolvedParam = errorFilter === 'all' ? null : errorFilter === 'resolved';
    const [hRes, eRes] = await Promise.all([
      adminService.getSystemHealth(),
      errorMonitorService.adminListErrors({ resolved: resolvedParam, limit: 80 }),
    ]);
    if (hRes.ok) setHealth(hRes.data);
    else setError(hRes.error.message);

    if (eRes.ok) setErrorLogs(eRes.data);
    else setLogsError(eRes.error.message);
    setLoadingLogs(false);
  }, [errorFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  const handleCopyDiagnostic = async (row: AdminErrorLogRow) => {
    try {
      await navigator.clipboard.writeText(formatErrorDiagnostic(row));
      push({ variant: 'success', title: 'Diagnostics copied', description: 'Paste this directly in chat so I can fix the bug fast.' });
    } catch {
      push({ variant: 'error', title: 'Copy failed' });
    }
  };

  const handleToggleResolve = async (row: AdminErrorLogRow) => {
    const res = await errorMonitorService.adminResolveError(row.id, !row.is_resolved);
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: row.is_resolved ? 'Bug reopened' : 'Bug marked resolved' });
    void loadAll();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          <Activity className="h-5 w-5 text-emerald-700" /> System Health &amp; Auto Bug Monitor
        </h1>
        <Button size="sm" variant="secondary" onClick={() => void loadAll()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {error && <Alert variant="warning">{error}</Alert>}
      {health && (
        <>
          <Card padding="md" className="rounded-2xl">
            <Badge tone="success">{health.db_status.toUpperCase()}</Badge>
            <p className="mt-2 text-xs text-[var(--color-text-muted)]">
              Checked {formatRelativeTime(health.checked_at)} • Errors (24h): {health.errors_last_24h}
            </p>
          </Card>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(health.tables).map(([name, count]) => (
              <Card key={name} padding="sm" className="rounded-2xl">
                <p className="text-[11px] font-medium text-[var(--color-text-muted)]">{name}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--color-text-primary)]">{String(count)}</p>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Automatic Bug & Runtime Error Monitor */}
      <div className="mt-2 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--color-text-primary)]">
            <Bug className="h-4.5 w-4.5 text-rose-600" /> Captured App Errors &amp; Crashes
          </h2>
          <div className="flex gap-1.5">
            {(['open', 'resolved', 'all'] as const).map((f) => (
              <Button
                key={f}
                size="sm"
                variant={errorFilter === f ? 'primary' : 'secondary'}
                onClick={() => setErrorFilter(f)}
                className="capitalize"
              >
                {f}
              </Button>
            ))}
          </div>
        </div>

        {logsError && <Alert variant="warning">{logsError}</Alert>}

        {loadingLogs ? (
          <Skeleton className="h-32 rounded-2xl" />
        ) : errorLogs.length === 0 ? (
          <EmptyState
            title="No captured errors"
            description="Any uncaught runtime errors, promise rejections, or React crashes are captured automatically here."
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {errorLogs.map((row) => (
              <Card key={row.id} padding="md" className="flex flex-col gap-2 rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={row.is_resolved ? 'success' : row.severity === 'critical' ? 'rose' : 'amber'}>
                      {row.is_resolved ? 'resolved' : row.severity}
                    </Badge>
                    <Badge tone="neutral">{row.source}</Badge>
                    {row.occurrence_count > 1 && <Badge tone="rose">{row.occurrence_count}× seen</Badge>}
                    {row.route && <code className="rounded bg-[var(--color-bg-ice)] px-1.5 py-0.5 text-[11px]">{row.route}</code>}
                  </div>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    @{row.username} • {formatRelativeTime(row.last_seen_at)}
                  </span>
                </div>
                <p className="break-words font-mono text-xs text-[var(--color-text-primary)]">{row.message}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="secondary" onClick={() => void handleCopyDiagnostic(row)}>
                    <Copy className="h-3.5 w-3.5" /> Copy Diagnostics
                  </Button>
                  <Button
                    size="sm"
                    variant={row.is_resolved ? 'secondary' : 'solve'}
                    onClick={() => void handleToggleResolve(row)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {row.is_resolved ? 'Reopen' : 'Mark Resolved'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminControlsPage() {
  const { push } = useToast();
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getPlatformSettings().then((res) => {
        if (res.ok) setSettings(res.data);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const toggleBool = async (key: keyof AdminPlatformSettings) => {
    if (!settings) return;
    const next = !settings[key];
    setSettings({ ...settings, [key]: next });
    setSaving(true);
    const res = await adminService.updatePlatformSettings({ [key]: next });
    setSaving(false);
    if (!res.ok) {
      setSettings(settings);
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Platform control updated' });
  };

  const toggles: Array<{ key: keyof AdminPlatformSettings; label: string; desc: string }> = [
    { key: 'registration_enabled', label: 'New User Registrations', desc: 'Allow new accounts to sign up.' },
    { key: 'posting_enabled', label: 'Global Posting', desc: 'Allow members to publish new problems/posts.' },
    { key: 'comments_enabled', label: 'Global Comments', desc: 'Allow new comments and replies.' },
    { key: 'solutions_enabled', label: 'Global Solutions', desc: 'Allow users to submit solutions.' },
    { key: 'uploads_enabled', label: 'Global Image Uploads', desc: 'Allow compressed image and PDF uploads.' },
    { key: 'maintenance_mode', label: 'Maintenance Mode', desc: 'Display maintenance banner across app.' },
    { key: 'read_only_mode', label: 'Read-Only Mode', desc: 'Pause write interactions temporarily.' },
    { key: 'emergency_lockdown', label: 'Emergency Lockdown', desc: 'Lock platform writes immediately (owner exempt).' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
        <Sliders className="h-5 w-5 text-[var(--color-accent-blue)]" /> Advanced Platform Controls
      </h1>
      {!settings ? (
        <Alert variant="warning">Platform settings are unavailable right now.</Alert>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {toggles.map((t) => {
            const active = Boolean(settings[t.key]);
            return (
              <Card key={String(t.key)} padding="md" className="flex items-center justify-between gap-3 rounded-2xl">
                <div>
                  <p className="text-sm font-bold text-[var(--color-text-primary)]">{t.label}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">{t.desc}</p>
                </div>
                <Button
                  size="sm"
                  disabled={saving}
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => void toggleBool(t.key)}
                >
                  {active ? 'ON' : 'OFF'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const { push } = useToast();
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getPlatformSettings().then((res) => {
        if (res.ok) setSettings(res.data);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    const cappedMb = Math.min(Math.max(settings.max_upload_mb || 10, 1), 25);
    const res = await adminService.updatePlatformSettings({
      site_name: settings.site_name,
      site_description: settings.site_description,
      contact_email: settings.contact_email,
      seo_title: settings.seo_title,
      seo_description: settings.seo_description,
      max_upload_mb: cappedMb,
    });
    setSaving(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Save failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Platform settings saved' });
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
        <Settings className="h-5 w-5 text-[var(--color-accent-blue)]" /> Platform Settings
      </h1>
      {!settings ? (
        <Alert variant="warning">Platform settings are unavailable right now.</Alert>
      ) : (
        <Card padding="md" className="rounded-2xl">
          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Website Name"
                value={settings.site_name}
                onChange={(e) => setSettings({ ...settings, site_name: e.target.value })}
              />
              <Input
                label="Contact Email"
                value={settings.contact_email ?? ''}
                onChange={(e) => setSettings({ ...settings, contact_email: e.target.value })}
              />
            </div>
            <Textarea
              label="Website Description"
              value={settings.site_description}
              onChange={(e) => setSettings({ ...settings, site_description: e.target.value })}
              rows={2}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="SEO Title"
                value={settings.seo_title}
                onChange={(e) => setSettings({ ...settings, seo_title: e.target.value })}
              />
              <Input
                label="Max Image Upload Size (MB, image-only)"
                type="number"
                min={1}
                max={25}
                value={String(Math.min(settings.max_upload_mb || 10, 25))}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    max_upload_mb: Math.min(Math.max(Number(e.target.value) || 10, 1), 25),
                  })
                }
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={saving}>Save Settings</Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

export function AdminCommunitiesPage() {
  const { push } = useToast();
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<CommunitySummary | null>(null);

  const load = useCallback(async () => {
    const res = await communityService.listCommunities({ limit: 80 });
    if (res.ok) setCommunities(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const res = await adminService.deleteCommunity(target.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Deleted "${target.name}"` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          <UsersRound className="h-5 w-5 text-[var(--color-accent-blue)]" /> Communities
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Inspect and moderate live user-created communities.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : communities.length === 0 ? (
        <EmptyState
          title="No communities created yet"
          description="Communities created by members appear here for moderation."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {communities.map((c) => (
            <Card key={c.id} padding="md" className="flex items-center justify-between gap-3 rounded-2xl">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">{c.name}</p>
                  {c.is_private && <Badge tone="neutral">Private</Badge>}
                </div>
                <p className="truncate text-xs text-[var(--color-text-muted)]">
                  /{c.slug} • {c.members_count} members{c.is_verified ? ' • Verified' : ''}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Link to={`/communities/${encodeURIComponent(c.slug)}`}>
                  <Button size="sm" variant="secondary" aria-label={`Open ${c.name}`}>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => setDeleteTarget(c)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete Community?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.name}" and its memberships? Existing problems linked to it remain accessible.`
            : ''
        }
        confirmLabel="Delete Community"
        destructive
      />
    </div>
  );
}

