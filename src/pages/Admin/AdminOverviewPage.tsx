import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Ban,
  Flag,
  Heart,
  Image as ImageIcon,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
} from 'lucide-react';
import { adminService, type AdminActivityLogRow, type AdminDashboardStats } from '@/services';
import { Alert, Badge, Button, Card, Skeleton } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

function MiniBarChart({
  data,
  valueKey,
  color,
  label,
}: {
  data: Array<Record<string, unknown>>;
  valueKey: string;
  color: string;
  label: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => Number(d[valueKey] ?? 0)));
  if (data.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)]">
        No {label.toLowerCase()} data recorded for this period yet.
      </div>
    );
  }
  return (
    <div className="flex h-36 items-end gap-1 pt-4" role="img" aria-label={label}>
      {data.map((d, idx) => {
        const val = Number(d[valueKey] ?? 0);
        const pct = Math.max(4, Math.round((val / maxVal) * 100));
        return (
          <div key={String(d.day ?? idx)} className="group flex flex-1 flex-col items-center gap-1">
            <span className="text-[10px] font-semibold text-[var(--color-text-muted)] opacity-0 transition-opacity group-hover:opacity-100">
              {val}
            </span>
            <div
              className="w-full rounded-t-md transition-all"
              style={{ height: `${pct}%`, backgroundColor: color }}
              title={`${String(d.day ?? '')}: ${val}`}
            />
          </div>
        );
      })}
    </div>
  );
}

export function AdminOverviewPage() {
  const [days, setDays] = useState(14);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [activities, setActivities] = useState<AdminActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [sRes, aRes] = await Promise.all([
      adminService.getDashboardStats(days),
      adminService.listActivityLogs(12),
    ]);
    if (sRes.ok) {
      setStats(sRes.data);
      setError(null);
    } else {
      setError(sRes.error.message);
    }
    if (aRes.ok) setActivities(aRes.data);
    setLoading(false);
  }, [days]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const kpis = [
    { label: 'Total Users', value: stats?.total_users ?? 0, icon: Users, tone: 'text-[#1D6BFF]' },
    { label: 'Active (30d)', value: stats?.active_users ?? 0, icon: UserCheck, tone: 'text-[#0D8259]' },
    { label: 'Online Now (5m)', value: stats?.online_users ?? 0, icon: Activity, tone: 'text-emerald-600' },
    { label: 'New Today', value: stats?.new_users_today ?? 0, icon: UserPlus, tone: 'text-sky-600' },
    { label: 'Total Posts', value: stats?.total_posts ?? 0, icon: Sparkles, tone: 'text-[#1D6BFF]' },
    { label: 'Problems', value: stats?.total_problems ?? 0, icon: AlertCircle, tone: 'text-blue-600' },
    { label: 'Solutions', value: stats?.total_solutions ?? 0, icon: Lightbulb, tone: 'text-amber-600' },
    { label: 'Comments', value: stats?.total_comments ?? 0, icon: MessageSquare, tone: 'text-indigo-600' },
    { label: 'Total Likes', value: stats?.total_likes ?? 0, icon: Heart, tone: 'text-rose-500' },
    { label: 'Followers Links', value: stats?.total_followers ?? 0, icon: UsersRound, tone: 'text-teal-600' },
    { label: 'Total Reports', value: stats?.total_reports ?? 0, icon: Flag, tone: 'text-amber-600' },
    { label: 'Pending Reports', value: stats?.pending_reports ?? 0, icon: ShieldAlert, tone: 'text-rose-600' },
    { label: 'Suspended Users', value: stats?.suspended_users ?? 0, icon: ShieldAlert, tone: 'text-orange-600' },
    { label: 'Banned Users', value: stats?.banned_users ?? 0, icon: Ban, tone: 'text-rose-700' },
    { label: 'Media Files', value: stats?.total_media ?? 0, icon: ImageIcon, tone: 'text-sky-600' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <Badge tone="info">Owner Super Admin</Badge>
            <Badge tone="success">Live PostgreSQL</Badge>
          </div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
            Dashboard &amp; Overview
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Real-time platform metrics pulled directly from Supabase — zero demo data.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {[7, 14, 30].map((d) => (
            <Button
              key={d}
              size="sm"
              variant={days === d ? 'primary' : 'secondary'}
              onClick={() => setDays(d)}
            >
              {d}d
            </Button>
          ))}
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {kpis.map((k) => {
              const Icon = k.icon;
              return (
                <Card key={k.label} padding="md" className="flex flex-col justify-between gap-2 rounded-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-medium text-[var(--color-text-muted)]">{k.label}</span>
                    <Icon className={`h-4 w-4 ${k.tone}`} />
                  </div>
                  <p className="text-2xl font-bold tabular-nums text-[#0F1E33]">{k.value}</p>
                </Card>
              );
            })}
          </div>

          {/* Period breakdown */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs font-medium text-[var(--color-text-muted)]">Posts (Last 24h)</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#0F1E33]">{stats?.daily_posts ?? 0}</p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs font-medium text-[var(--color-text-muted)]">Posts (Last 7 days)</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#0F1E33]">{stats?.weekly_posts ?? 0}</p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs font-medium text-[var(--color-text-muted)]">Posts (Last 30 days)</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#0F1E33]">{stats?.monthly_posts ?? 0}</p>
            </Card>
          </div>

          {/* Real Growth & Activity Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card padding="md" className="rounded-2xl">
              <h2 className="text-sm font-bold text-[#0F1E33]">User Growth ({days}d)</h2>
              <MiniBarChart
                data={(stats?.user_growth_series ?? []) as Array<Record<string, unknown>>}
                valueKey="count"
                color="#1D6BFF"
                label="User growth"
              />
            </Card>
            <Card padding="md" className="rounded-2xl">
              <h2 className="text-sm font-bold text-[#0F1E33]">Platform Posts Activity ({days}d)</h2>
              <MiniBarChart
                data={(stats?.activity_series ?? []) as Array<Record<string, unknown>>}
                valueKey="posts"
                color="#0D8259"
                label="Posts activity"
              />
            </Card>
          </div>

          {/* Recent Activity */}
          <Card padding="md" className="rounded-2xl">
            <h2 className="mb-3 text-sm font-bold text-[#0F1E33]">Recent Platform Activities</h2>
            {activities.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">No activity events recorded yet.</p>
            ) : (
              <div className="divide-y divide-[var(--color-border-subtle)]">
                {activities.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#0F1E33]">{a.event_type}</span>
                      <span className="ml-2 text-[var(--color-text-secondary)]">{a.summary}</span>
                    </div>
                    <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(a.created_at)}
                    </span>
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
