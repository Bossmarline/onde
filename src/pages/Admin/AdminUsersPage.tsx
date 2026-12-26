import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  MessageSquareOff,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { adminService, exportRowsToCsv, type AdminUserRow } from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { VerifiedBadge } from '@/components/social';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

const FILTERS = ['all', 'active', 'verified', 'suspended', 'banned', 'deleted'] as const;

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { push } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const [reason, setReason] = useState('');
  const [suspendDays, setSuspendDays] = useState(7);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await adminService.listUsers({ search, filter, limit: 80 });
    if (res.ok) {
      setUsers(res.data);
      setError(null);
    } else {
      setError(res.error.message);
    }
    setLoading(false);
  }, [search, filter]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const runAction = async (
    target: AdminUserRow,
    action:
      | 'verify'
      | 'unverify'
      | 'warn'
      | 'suspend'
      | 'ban'
      | 'unban'
      | 'toggle_post'
      | 'toggle_comment'
      | 'toggle_message'
      | 'edit_profile'
      | 'delete_account',
  ) => {
    if (action === 'delete_account' && target.id === currentUser?.id) {
      push({ variant: 'error', title: 'Blocked', description: 'Cannot delete your own owner account.' });
      return;
    }
    setBusy(true);
    const res = await adminService.userAction({
      targetUserId: target.id,
      action,
      reason: reason.trim() || `Super Admin: ${action}`,
      displayName: action === 'edit_profile' ? editName : undefined,
      bio: action === 'edit_profile' ? editBio : undefined,
      suspendDays,
    });
    setBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Updated @${target.username}`, description: `Action: ${action}` });
    setReason('');
    await load();
    if (action === 'delete_account') setSelected(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">User Management</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Search, inspect, verify, warn, suspend, ban, restrict, or delete accounts.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={users.length === 0}
          onClick={() => exportRowsToCsv('crowdsolve-users.csv', users as unknown as Array<Record<string, unknown>>)}
        >
          Export CSV
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by username, name, or User ID..."
            className="h-9.5 w-full rounded-full border border-[var(--color-border-subtle)] bg-white pl-9 pr-4 text-sm focus:border-[#1D6BFF] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                filter === f ? 'bg-[#1D6BFF] text-white' : 'bg-white text-[var(--color-text-secondary)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : users.length === 0 ? (
        <EmptyState title="No users found" description="Try clearing the search query or filter." />
      ) : (
        <Card padding="none" className="overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[var(--color-border-subtle)] bg-[#F7FAFF] text-xs text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Activity</th>
                  <th className="px-3 py-3 font-semibold">Reputation</th>
                  <th className="px-3 py-3 font-semibold">Joined</th>
                  <th className="px-4 py-3 text-right font-semibold">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F9FBFF]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.display_name} src={u.avatar_url ?? undefined} size="sm" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 font-semibold text-[#0F1E33]">
                            <span className="truncate">{u.display_name}</span>
                            {u.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                          </p>
                          <p className="truncate text-xs text-[var(--color-text-muted)]">
                            @{u.username} • {u.role}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Badge
                        tone={
                          u.account_status === 'banned' || u.account_status === 'deleted'
                            ? 'rose'
                            : u.is_suspended || u.account_status === 'suspended'
                              ? 'amber'
                              : 'success'
                        }
                      >
                        {u.account_status}
                      </Badge>
                      {u.warn_count > 0 && (
                        <span className="ml-1.5 text-[11px] font-medium text-amber-600">
                          {u.warn_count}w
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-[var(--color-text-secondary)]">
                      {u.posts_count}p • {u.solutions_count}s • {u.comments_count}c
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums text-[#1D6BFF]">
                      {u.reputation}
                    </td>
                    <td className="px-3 py-3 text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSelected(u);
                          setEditName(u.display_name);
                          setEditBio(u.bio ?? '');
                        }}
                      >
                        Controls
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Manage @${selected.username}` : 'Manage User'}
        description={selected ? `User ID: ${selected.id}` : undefined}
        className="max-w-xl"
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F4F8FF] p-3 text-center text-xs">
              <div>
                <p className="font-bold text-[#0F1E33]">{selected.followers_count}</p>
                <p className="text-[var(--color-text-muted)]">Followers</p>
              </div>
              <div>
                <p className="font-bold text-[#0F1E33]">{selected.following_count}</p>
                <p className="text-[var(--color-text-muted)]">Following</p>
              </div>
              <div>
                <p className="font-bold text-[#1D6BFF]">{selected.reputation}</p>
                <p className="text-[var(--color-text-muted)]">Reputation</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Display name" value={editName} onChange={(e) => setEditName(e.target.value)} />
              <Input
                label="Suspend days"
                type="number"
                min={1}
                max={365}
                value={String(suspendDays)}
                onChange={(e) => setSuspendDays(Number(e.target.value) || 7)}
              />
            </div>
            <Textarea label="Bio" value={editBio} onChange={(e) => setEditBio(e.target.value)} rows={2} />
            <Input
              label="Action reason (recorded in Audit Log)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Repeated spam violation"
            />

            <div className="flex flex-wrap gap-2">
              <Button size="sm" loading={busy} onClick={() => void runAction(selected, 'edit_profile')}>
                Save Profile
              </Button>
              <Button
                size="sm"
                variant="secondary"
                loading={busy}
                onClick={() => void runAction(selected, selected.is_verified ? 'unverify' : 'verify')}
              >
                <BadgeCheck className="h-3.5 w-3.5" /> {selected.is_verified ? 'Remove Badge' : 'Verify Badge'}
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => void runAction(selected, 'warn')}>
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Warn
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => void runAction(selected, 'toggle_post')}>
                {selected.can_post ? 'Block Posting' : 'Allow Posting'}
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => void runAction(selected, 'toggle_comment')}>
                <MessageSquareOff className="h-3.5 w-3.5" /> {selected.can_comment ? 'Block Comments' : 'Allow Comments'}
              </Button>
              <Button size="sm" variant="secondary" loading={busy} onClick={() => void runAction(selected, 'toggle_message')}>
                {selected.can_message ? 'Block DMs' : 'Allow DMs'}
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[var(--color-border-subtle)] pt-3">
              {selected.account_status === 'banned' || selected.is_suspended ? (
                <Button size="sm" variant="solve" loading={busy} onClick={() => void runAction(selected, 'unban')}>
                  <UserCheck className="h-3.5 w-3.5" /> Restore / Unban
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="secondary" loading={busy} onClick={() => void runAction(selected, 'suspend')}>
                    <UserX className="h-3.5 w-3.5 text-orange-600" /> Suspend ({suspendDays}d)
                  </Button>
                  <Button size="sm" variant="danger" loading={busy} onClick={() => void runAction(selected, 'ban')}>
                    <Ban className="h-3.5 w-3.5" /> Ban Permanently
                  </Button>
                </>
              )}
              {selected.id !== currentUser?.id && (
                <Button size="sm" variant="danger" loading={busy} onClick={() => void runAction(selected, 'delete_account')}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete Account
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 p-2.5 text-[11px] text-amber-800">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Soft-delete deactivates profile &amp; hides all user content. All actions are audited.</span>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
