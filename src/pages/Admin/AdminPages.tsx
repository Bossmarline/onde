import {
  AlertCircle,
  Flag,
  LayoutDashboard,
  ShieldAlert,
  Users,
  UsersRound,
} from 'lucide-react';
import {
  FIXTURE_ADMIN_REPORTS,
  FIXTURE_COMMUNITIES,
  FIXTURE_MODERATION_LOGS,
  FIXTURE_PROBLEMS,
  FIXTURE_USERS,
} from '@/data/fixtures';
import { Badge, Button, Card, StatusBadge, useToast } from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';

export function AdminOverviewPage() {
  const stats = [
    { label: 'Preview Users', value: FIXTURE_USERS.length, icon: Users },
    { label: 'Preview Problems', value: FIXTURE_PROBLEMS.length, icon: AlertCircle },
    {
      label: 'Open Reports',
      value: FIXTURE_ADMIN_REPORTS.filter((r) => r.status === 'open').length,
      icon: Flag,
    },
    { label: 'Communities', value: FIXTURE_COMMUNITIES.length, icon: UsersRound },
  ];

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Badge tone="teal">
            <LayoutDashboard className="h-3 w-3" aria-hidden="true" />
            Admin Overview
          </Badge>
          <Badge tone="neutral">UI Shell · RBAC Pending</Badge>
        </div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
          Platform Governance Overview
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Server-side RBAC and PostgreSQL RLS will enforce access control in the backend phase.
        </p>
      </div>

      <FixtureNotice label="Admin metrics below reflect local preview fixtures only — not live platform usage." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} padding="md" className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--color-text-muted)]">{item.label}</p>
                <p className="mt-1 text-2xl font-semibold text-[var(--color-text-primary)]">
                  {item.value}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-ice)] text-[var(--color-accent-blue)]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </Card>
          );
        })}
      </div>

      <Card padding="md" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Recent Reports Queue (Fixture)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)]">
                <th className="py-2 pr-4 font-medium">Target</th>
                <th className="py-2 pr-4 font-medium">Reason</th>
                <th className="py-2 pr-4 font-medium">Reporter</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {FIXTURE_ADMIN_REPORTS.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 font-medium text-[var(--color-text-primary)]">
                    {r.target}
                  </td>
                  <td className="py-2.5 pr-4 text-[var(--color-text-secondary)]">{r.reason}</td>
                  <td className="py-2.5 pr-4 text-[var(--color-text-muted)]">@{r.reporter}</td>
                  <td className="py-2.5">
                    <StatusBadge status={r.status === 'resolved' ? 'completed' : r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageReveal>
  );
}

export function AdminUsersPage() {
  const { showToast } = useToast();
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">User Management</h1>
      <FixtureNotice />
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 text-xs text-[var(--color-text-muted)]">
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Contributions</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {FIXTURE_USERS.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">
                    {u.displayName}{' '}
                    <span className="font-normal text-[var(--color-text-muted)]">@{u.username}</span>
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">{u.location}</td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">{u.contributions}</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        showToast('Role management requires verified admin RBAC in backend phase.')
                      }
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageReveal>
  );
}

export function AdminProblemsPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
        Problem Management
      </h1>
      <FixtureNotice />
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 text-xs text-[var(--color-text-muted)]">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Author</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {FIXTURE_PROBLEMS.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">
                    {p.title}
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">{p.category}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-[var(--color-text-muted)]">@{p.authorUsername}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageReveal>
  );
}

export function AdminReportsPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Reports Queue</h1>
      <FixtureNotice />
      <div className="flex flex-col gap-3">
        {FIXTURE_ADMIN_REPORTS.map((r) => (
          <Card key={r.id} padding="md" className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">{r.target}</p>
              <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">{r.reason}</p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Reported by @{r.reporter} · {r.time}
              </p>
            </div>
            <StatusBadge status={r.status === 'resolved' ? 'completed' : r.status} />
          </Card>
        ))}
      </div>
    </PageReveal>
  );
}

export function AdminCommunitiesPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
        Communities Governance
      </h1>
      <FixtureNotice />
      <div className="grid gap-4 sm:grid-cols-2">
        {FIXTURE_COMMUNITIES.map((c) => (
          <Card key={c.id} padding="md" className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{c.name}</h2>
              <Badge tone="blue">{c.category}</Badge>
            </div>
            <p className="text-sm text-[var(--color-text-secondary)]">{c.description}</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {c.membersCount.toLocaleString()} members · {c.activeThreads} active threads
            </p>
          </Card>
        ))}
      </div>
    </PageReveal>
  );
}

export function AdminModerationPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Moderation Logs</h1>
      <FixtureNotice label="Immutable append-only audit log preview. Live writes are restricted to SECURITY DEFINER functions in Supabase." />
      <Card padding="none" className="divide-y divide-[var(--color-border-subtle)] overflow-hidden">
        {FIXTURE_MODERATION_LOGS.map((log) => (
          <div key={log.id} className="flex items-start gap-3 px-5 py-4">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-amber)]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                {log.action} · <span className="text-[var(--color-accent-blue)]">{log.target}</span>
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{log.reason}</p>
              <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                {log.actor} · {log.time}
              </p>
            </div>
          </div>
        ))}
      </Card>
    </PageReveal>
  );
}

export function AdminSettingsPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">System Settings</h1>
      <FixtureNotice label="Platform configuration parameters remain read-only until admin RBAC is implemented." />
      <Card padding="lg" className="grid gap-4 sm:grid-cols-2">
        {[
          ['Auth Flow', 'Supabase PKCE + Email Verification'],
          ['Max Avatar Size', '2 MB (JPEG / PNG / WebP)'],
          ['Max Attachment Size', '5 MB (Strict MIME Allowlist)'],
          ['Security Policy', 'CSP + X-Frame-Options: DENY'],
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
