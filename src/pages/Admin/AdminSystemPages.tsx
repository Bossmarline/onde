import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  HardDrive,
  LifeBuoy,
  Lock,
  Settings,
  Sliders,
  UserCog,
} from 'lucide-react';
import type { UserRole } from '@/types';
import {
  adminService,
  exportRowsToCsv,
  getPublicMediaUrl,
  type AdminDashboardStats,
  type AdminMediaRow,
  type AdminPlatformSettings,
  type AdminSupportTicketRow,
  type AdminSystemHealth,
  type AdminUserRow,
} from '@/services';
import { Alert, Badge, Button, Card, EmptyState, Input, Skeleton, Textarea, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

export function AdminMediaPage() {
  const [rows, setRows] = useState<AdminMediaRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.listMedia(60).then((res) => {
        if (res.ok) setRows(res.data);
        setLoading(false);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const totalMb = (rows.reduce((s, r) => s + Number(r.size_bytes ?? 0), 0) / (1024 * 1024)).toFixed(2);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <HardDrive className="h-5 w-5 text-[#1D6BFF]" /> Media &amp; Storage
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          {rows.length} uploaded assets • {totalMb} MB tracked in Supabase Storage.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState title="No media uploaded yet" description="Images and videos uploaded via posts appear here." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((m) => {
            const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
            return (
              <Card key={m.id} padding="sm" className="overflow-hidden rounded-2xl">
                {url && m.media_type === 'image' ? (
                  <img src={url} alt="" className="h-32 w-full rounded-xl object-cover" />
                ) : (
                  <div className="flex h-32 items-center justify-center rounded-xl bg-[#EEF4FF] text-xs font-semibold text-[#1D6BFF]">
                    {m.media_type.toUpperCase()}
                  </div>
                )}
                <p className="mt-2 truncate text-xs font-semibold text-[#0F1E33]">{m.storage_path.split('/').pop()}</p>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {(m.size_bytes / 1024).toFixed(1)} KB • {m.mime_type}
                </p>
              </Card>
            );
          })}
        </div>
      )}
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
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <BarChart3 className="h-5 w-5 text-[#1D6BFF]" /> Analytics &amp; Insights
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
            <p className="mt-1 text-2xl font-bold text-[#0F1E33]">{stats?.active_users ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Online (5m)</p>
            <p className="mt-1 text-2xl font-bold text-[#0D8259]">{stats?.online_users ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Unanswered</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats?.unanswered_problems ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Avg Solutions/Post</p>
            <p className="mt-1 text-2xl font-bold text-[#1D6BFF]">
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
  const { push } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await adminService.listUsers({ limit: 80 });
    if (res.ok) setUsers(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const setRole = async (id: string, role: UserRole) => {
    const res = await adminService.assignRole(id, role, 'Updated by owner Super Admin');
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Assigned ${role}` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <UserCog className="h-5 w-5 text-[#1D6BFF]" /> Admin &amp; Moderator Management
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Console entry stays locked exclusively to <strong>ekanshtwr@gmail.com</strong> (`is_owner_super_admin()`).
        </p>
      </div>
      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : (
        <Card padding="none" className="overflow-hidden rounded-2xl">
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <span className="font-semibold text-[#0F1E33]">@{u.username}</span>
                  <span className="ml-2 text-xs text-[var(--color-text-muted)]">{u.display_name}</span>
                </div>
                <select
                  value={u.role}
                  onChange={(e) => void setRole(u.id, e.target.value as UserRole)}
                  className="h-8.5 rounded-full border border-[var(--color-border-subtle)] bg-white px-3 text-xs font-semibold"
                >
                  <option value="user">user</option>
                  <option value="moderator">moderator</option>
                  <option value="admin">admin</option>
                  <option value="super_admin">super_admin</option>
                </select>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export function AdminSecurityPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Lock className="h-5 w-5 text-[#1D6BFF]" /> Security Center
      </h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card padding="md" className="rounded-2xl">
          <Badge tone="success">Active</Badge>
          <h2 className="mt-2 text-sm font-bold text-[#0F1E33]">Owner-Only Route &amp; RPC Guard</h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Both React <code>AdminRoute</code> and PostgreSQL <code>is_owner_super_admin()</code> strictly verify <code>ekanshtwr@gmail.com</code> + <code>super_admin</code> role.
          </p>
        </Card>
        <Card padding="md" className="rounded-2xl">
          <Badge tone="success">Active</Badge>
          <h2 className="mt-2 text-sm font-bold text-[#0F1E33]">RLS &amp; Zero Secret Exposure</h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            All 40+ tables enforce Row Level Security. Zero privileged server keys exist in frontend bundles.
          </p>
        </Card>
      </div>
    </div>
  );
}

export function AdminSupportPage() {
  const { push } = useToast();
  const [tickets, setTickets] = useState<AdminSupportTicketRow[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await adminService.listSupportTickets();
    if (res.ok) setTickets(res.data);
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

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <LifeBuoy className="h-5 w-5 text-[#1D6BFF]" /> Support &amp; Feedback
      </h1>
      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : tickets.length === 0 ? (
        <EmptyState title="No support tickets yet" description="User feedback, bugs, and support requests appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {tickets.map((t) => (
            <Card key={t.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#0F1E33]">{t.subject}</p>
                <Badge tone={t.status === 'resolved' ? 'success' : 'amber'}>{t.status}</Badge>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">{t.message}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  value={replies[t.id] ?? t.admin_reply ?? ''}
                  onChange={(e) => setReplies((p) => ({ ...p, [t.id]: e.target.value }))}
                  placeholder="Write admin reply..."
                  className="h-8.5 flex-1 rounded-full border border-[var(--color-border-subtle)] bg-white px-3 text-xs"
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
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getSystemHealth().then((res) => {
        if (res.ok) setHealth(res.data);
        else setError(res.error.message);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Activity className="h-5 w-5 text-[#0D8259]" /> Database &amp; System Health
      </h1>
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
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0F1E33]">{String(count)}</p>
              </Card>
            ))}
          </div>
        </>
      )}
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
    { key: 'uploads_enabled', label: 'Global Media Uploads', desc: 'Allow image and video uploads.' },
    { key: 'maintenance_mode', label: 'Maintenance Mode', desc: 'Display maintenance banner across app.' },
    { key: 'read_only_mode', label: 'Read-Only Mode', desc: 'Pause write interactions temporarily.' },
    { key: 'emergency_lockdown', label: 'Emergency Lockdown', desc: 'Lock platform writes immediately.' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Sliders className="h-5 w-5 text-[#1D6BFF]" /> Advanced Platform Controls
      </h1>
      {!settings ? (
        <Alert variant="warning">Run Migration 008 to activate live platform controls.</Alert>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {toggles.map((t) => {
            const active = Boolean(settings[t.key]);
            return (
              <Card key={String(t.key)} padding="md" className="flex items-center justify-between gap-3 rounded-2xl">
                <div>
                  <p className="text-sm font-bold text-[#0F1E33]">{t.label}</p>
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
    const res = await adminService.updatePlatformSettings({
      site_name: settings.site_name,
      site_description: settings.site_description,
      contact_email: settings.contact_email,
      seo_title: settings.seo_title,
      seo_description: settings.seo_description,
      max_upload_mb: settings.max_upload_mb,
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
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Settings className="h-5 w-5 text-[#1D6BFF]" /> Platform Settings
      </h1>
      {!settings ? (
        <Alert variant="warning">Run Migration 008 to enable editable platform settings.</Alert>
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
                label="Max Upload Size (MB)"
                type="number"
                min={1}
                max={200}
                value={String(settings.max_upload_mb)}
                onChange={(e) => setSettings({ ...settings, max_upload_mb: Number(e.target.value) || 50 })}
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
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Communities</h1>
      <EmptyState title="No communities created yet" description="Use Categories to organize live topics right now." />
    </div>
  );
}
