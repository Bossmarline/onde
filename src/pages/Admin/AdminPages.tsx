import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Flag,
  LayoutDashboard,
  ShieldAlert,
  Users,
  UsersRound,
} from 'lucide-react';
import type { UserRole } from '@/types';
import {
  adminService,
  problemService,
  reportService,
  type AdminModerationLogRow,
  type AdminOverviewStats,
  type AdminReportRow,
  type AdminUserRow,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  StatusBadge,
  useToast,
} from '@/components/ui';
import { PageReveal } from '@/components/common';

export function AdminOverviewPage() {
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([adminService.getOverviewStats(), adminService.listReports(10)]).then(
      ([sRes, rRes]) => {
        if (!active) return;
        if (!sRes.ok) {
          setError(sRes.error.message);
        } else {
          setStats(sRes.data);
        }
        if (rRes.ok) setReports(rRes.data);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    { label: 'Registered Users', value: stats?.usersCount ?? 0, icon: Users },
    { label: 'Problems', value: stats?.problemsCount ?? 0, icon: AlertCircle },
    { label: 'Open Reports', value: stats?.openReportsCount ?? 0, icon: Flag },
    { label: 'Communities', value: stats?.communitiesCount ?? 0, icon: UsersRound },
  ];

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Badge tone="teal">
            <LayoutDashboard className="h-3 w-3" aria-hidden="true" />
            Protected Admin Console
          </Badge>
          <Badge tone="green">RLS + RBAC Enforced</Badge>
        </div>
        <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
          Platform Governance Overview
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Live counts pulled directly from Supabase PostgreSQL under server-side role verification.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 rounded-[20px]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label} padding="md" className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[var(--color-text-muted)]">{item.label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--color-text-primary)]">
                    {item.value}
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[var(--color-light-blue)] text-[var(--color-royal-blue)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card padding="md" className="flex flex-col gap-3">
        <h2 className="text-sm font-bold text-[var(--color-text-primary)]">Recent Reports Queue</h2>
        {!loading && reports.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">No open reports found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)]">
                  <th className="py-2 pr-4 font-medium">Target</th>
                  <th className="py-2 pr-4 font-medium">Reason</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-medium text-[var(--color-text-primary)]">
                      {r.target_type} ({r.target_id.slice(0, 8)})
                    </td>
                    <td className="py-2.5 pr-4 text-[var(--color-text-secondary)]">{r.reason}</td>
                    <td className="py-2.5">
                      <StatusBadge status={r.status === 'resolved' || r.status === 'dismissed' ? 'completed' : 'reviewing'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PageReveal>
  );
}

export function AdminUsersPage() {
  const { isSuperAdmin, user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listUsers(50);
    if (!res.ok) {
      setError(res.error.message);
    } else {
      setError(null);
      setUsers(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void adminService.listUsers(50).then((res) => {
      if (!active) return;
      if (!res.ok) setError(res.error.message);
      else {
        setError(null);
        setUsers(res.data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    const res = await adminService.assignRole(userId, nextRole, 'Updated via Admin Console');
    if (!res.ok) {
      showToast(res.error.message);
      return;
    }
    showToast(`Role updated to ${nextRole}.`, 'success');
    void load();
  };

  const handleSuspendToggle = async (row: AdminUserRow) => {
    const res = await adminService.setSuspension(
      row.id,
      !row.is_suspended,
      row.is_suspended ? 'Reinstated via Admin Console' : 'Suspended via Admin Console',
    );
    if (!res.ok) {
      showToast(res.error.message);
      return;
    }
    showToast(row.is_suspended ? 'Account reinstated.' : 'Account suspended.', 'success');
    void load();
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
        Users &amp; Role Management
      </h1>
      {error && <Alert tone="error">{error}</Alert>}
      {loading ? (
        <Skeleton className="h-48 rounded-[20px]" />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          title="No users returned"
          description="Verify your Supabase connection and administrator permissions."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 text-xs text-[var(--color-text-muted)]">
                  <th className="px-4 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">
                        {u.display_name}{' '}
                        <span className="font-normal text-[var(--color-text-muted)]">
                          @{u.username}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.is_suspended ? 'rose' : 'green'}>
                          {u.is_suspended ? 'Suspended' : 'Active'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.username}`}
                          disabled={isSelf}
                          defaultValue={u.role === 'member' ? 'user' : u.role}
                          onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                          className="h-8 rounded-[var(--radius-xs)] border border-[var(--color-border-default)] bg-white px-2 text-xs font-medium"
                        >
                          <option value="user">User</option>
                          <option value="moderator">Moderator</option>
                          {isSuperAdmin && <option value="admin">Admin</option>}
                          {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant={u.is_suspended ? 'outline' : 'danger'}
                          disabled={isSelf}
                          onClick={() => void handleSuspendToggle(u)}
                        >
                          {u.is_suspended ? 'Reinstate' : 'Suspend'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageReveal>
  );
}

export function AdminProblemsPage() {
  const [problems, setProblems] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void problemService.listProblems({ limit: 50 }).then((res) => {
      if (!res.ok) setError(res.error.message);
      else setProblems(res.data);
      setLoading(false);
    });
  }, []);

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
        Problem Management
      </h1>
      {error && <Alert tone="error">{error}</Alert>}
      {loading ? (
        <Skeleton className="h-44 rounded-[20px]" />
      ) : problems.length === 0 ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5" aria-hidden="true" />}
          title="No published problems"
          description="Published problems from Supabase will appear here for moderation."
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 text-xs text-[var(--color-text-muted)]">
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {problems.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">
                      {p.title}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="blue">{p.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageReveal>
  );
}

export function AdminReportsPage() {
  const { showToast } = useToast();
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listReports(50);
    if (!res.ok) setError(res.error.message);
    else {
      setError(null);
      setReports(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void adminService.listReports(50).then((res) => {
      if (!active) return;
      if (!res.ok) setError(res.error.message);
      else {
        setError(null);
        setReports(res.data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleResolve = async (reportId: string, status: 'resolved' | 'dismissed') => {
    const res = await reportService.resolveReport({
      reportId,
      status,
      note: `Marked ${status} in Admin Console`,
    });
    if (!res.ok) {
      showToast(res.error.message);
      return;
    }
    showToast(`Report ${status}.`, 'success');
    void load();
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">Reports Queue</h1>
      {error && <Alert tone="error">{error}</Alert>}
      {loading ? (
        <Skeleton className="h-44 rounded-[20px]" />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-5 w-5" aria-hidden="true" />}
          title="No reports to review"
          description="Submitted moderation reports will appear here automatically."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {reports.map((r) => (
            <Card key={r.id} padding="md" className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[var(--color-text-primary)]">
                  {r.target_type} · {r.target_id.slice(0, 8)}
                </p>
                <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">{r.reason}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => void handleResolve(r.id, 'dismissed')}>
                  Dismiss
                </Button>
                <Button size="sm" variant="primary" onClick={() => void handleResolve(r.id, 'resolved')}>
                  Resolve
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageReveal>
  );
}

export function AdminCommunitiesPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
        Communities Governance
      </h1>
      <Alert tone="info">
        Protected community governance view. Connected to Supabase `communities` table policies (`admin` / `super_admin` / `moderator` roles enforced in PostgreSQL RLS).
      </Alert>
    </PageReveal>
  );
}

export function AdminModerationPage() {
  const [logs, setLogs] = useState<AdminModerationLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void adminService.listModerationLogs(50).then((res) => {
      if (!res.ok) setError(res.error.message);
      else setLogs(res.data);
      setLoading(false);
    });
  }, []);

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
        Moderation Audit Logs
      </h1>
      {error && <Alert tone="error">{error}</Alert>}
      {loading ? (
        <Skeleton className="h-44 rounded-[20px]" />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
          title="No moderation logs yet"
          description="All administrative role changes, suspensions, and resolved reports write append-only records here."
        />
      ) : (
        <Card padding="none" className="divide-y divide-[var(--color-border-subtle)] overflow-hidden">
          {logs.map((log) => (
            <div key={log.id} className="flex items-start gap-3 px-5 py-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-amber)]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {log.action} · <span className="text-[var(--color-royal-blue)]">{log.target_type}</span>
                </p>
                {log.reason && (
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{log.reason}</p>
                )}
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  {new Date(log.created_at).toLocaleString()}
                </p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </PageReveal>
  );
}

export function AdminSettingsPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
        Security &amp; System Settings
      </h1>
      <Card padding="lg" className="grid gap-4 sm:grid-cols-2">
        {[
          ['Authentication', 'Supabase Auth (PKCE + Email Verification)'],
          ['Access Control', '4-Tier RBAC via `user_roles` + RLS'],
          ['Storage Buckets', 'avatars (2 MB), challenge-images (5 MB), solution-attachments (5 MB)'],
          ['Security Headers', 'CSP + X-Frame-Options: DENY + nosniff'],
        ].map(([k, v]) => (
          <div
            key={k}
            className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 p-4"
          >
            <p className="text-xs font-medium text-[var(--color-text-muted)]">{k}</p>
            <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)]">{v}</p>
          </div>
        ))}
      </Card>
    </PageReveal>
  );
}
