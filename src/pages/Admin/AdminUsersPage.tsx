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
import {
  adminService,
  exportRowsToCsv,
  type AdminUserDetails,
  type AdminUserRow,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { VerifiedBadge } from '@/components/social';
import {
  Alert,
  Avatar,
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
import { formatRelativeTime } from '@/lib/utilities';

const FILTERS = ['all', 'active', 'verified', 'suspended', 'banned', 'deleted'] as const;
type ModalTab = 'controls' | 'posts' | 'solutions' | 'comments' | 'history' | 'activity';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { push } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const [modalTab, setModalTab] = useState<ModalTab>('controls');
  const [details, setDetails] = useState<AdminUserDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [suspendDays, setSuspendDays] = useState(7);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingDanger, setPendingDanger] = useState<{
    target: AdminUserRow;
    action: 'ban' | 'delete_account';
  } | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listUsers({ search, filter, limit: 80 });
    if (res.ok) {
      setUsers(res.data);
      setError(null);
      setSelected((prev) => (prev ? (res.data.find((u) => u.id === prev.id) ?? prev) : null));
    } else {
      setError(res.error.message);
    }
    setLoading(false);
  }, [search, filter]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const openUserModal = async (u: AdminUserRow) => {
    setSelected(u);
    setModalTab('controls');
    setEditName(u.display_name);
    setEditBio(u.bio ?? '');
    setDetails(null);
    setDetailsLoading(true);
    const res = await adminService.getUserDetails(u.id);
    if (res.ok) setDetails(res.data);
    setDetailsLoading(false);
  };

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
    if (
      (action === 'suspend' || action === 'ban' || action === 'delete_account') &&
      target.id === currentUser?.id
    ) {
      push({
        variant: 'error',
        title: 'Blocked',
        description: 'Cannot suspend, ban, or delete your own owner account.',
      });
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

  const isOwnerTarget = Boolean(selected && currentUser?.id && selected.id === currentUser.id);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            User Management
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Search, inspect posts/activity/reputation, manually verify, warn, suspend, ban, restrict, or delete accounts.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={users.length === 0}
          onClick={() =>
            exportRowsToCsv('crowdsolve-users.csv', users as unknown as Array<Record<string, unknown>>)
          }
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
            className="h-9.5 w-full rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] pl-9 pr-4 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                filter === f
                  ? 'bg-[var(--color-accent-blue)] text-white'
                  : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]'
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
              <thead className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] text-xs text-[var(--color-text-muted)]">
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
                {users.map((u) => {
                  const lastSeenMs = u.last_seen_at ? Date.parse(u.last_seen_at) : NaN;
                  const isOnline =
                    Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs <= 5 * 60 * 1000;
                  return (
                    <tr key={u.id} className="hover:bg-[var(--color-bg-ice)]/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={u.display_name}
                            src={u.avatar_url ?? undefined}
                            size="sm"
                            online={isOnline ? true : undefined}
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 font-semibold text-[var(--color-text-primary)]">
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
                        <div className="flex flex-wrap items-center gap-1.5">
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
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              isOnline
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                              aria-hidden="true"
                            />
                            {isOnline ? 'Online' : 'Offline'}
                          </span>
                          {u.warn_count > 0 && (
                            <span className="text-[11px] font-medium text-amber-600">
                              {u.warn_count}w
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-[var(--color-text-secondary)]">
                        {u.posts_count}p • {u.solutions_count}s • {u.comments_count}c
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums text-[var(--color-accent-blue)]">
                        {u.reputation}
                      </td>
                    <td className="px-3 py-3 text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => void openUserModal(u)}>
                        Inspect &amp; Manage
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

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Manage @${selected.username}` : 'Manage User'}
        description={selected ? `User ID: ${selected.id}` : undefined}
        className="max-w-2xl"
      >
        {selected && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-4 gap-2 rounded-xl bg-[var(--color-bg-ice)] p-3 text-center text-xs">
              <div>
                <p className="font-bold text-[var(--color-text-primary)]">{selected.followers_count}</p>
                <p className="text-[var(--color-text-muted)]">Followers</p>
              </div>
              <div>
                <p className="font-bold text-[var(--color-text-primary)]">{selected.following_count}</p>
                <p className="text-[var(--color-text-muted)]">Following</p>
              </div>
              <div>
                <p className="font-bold text-[var(--color-accent-blue)]">{selected.reputation}</p>
                <p className="text-[var(--color-text-muted)]">Reputation</p>
              </div>
              <div>
                <p className="font-bold text-[var(--color-text-primary)]">{selected.warn_count}</p>
                <p className="text-[var(--color-text-muted)]">Warnings</p>
              </div>
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  ['controls', 'Controls'],
                  ['posts', `Posts (${selected.posts_count})`],
                  ['solutions', `Solutions (${selected.solutions_count})`],
                  ['comments', `Comments (${selected.comments_count})`],
                  ['history', 'Warnings & Rep'],
                  ['activity', 'Activity'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModalTab(key)}
                  className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold ${
                    modalTab === key
                      ? 'bg-[var(--color-accent-blue)] text-white'
                      : 'bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {modalTab === 'controls' && (
              <div className="flex flex-col gap-4">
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
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {selected.is_verified ? 'Remove Verified Badge' : 'Grant Verified Badge'}
                  </Button>
                  <Button size="sm" variant="secondary" loading={busy} onClick={() => void runAction(selected, 'warn')}>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Warn
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy}
                    onClick={() => void runAction(selected, 'toggle_post')}
                  >
                    {selected.can_post ? 'Block Posting' : 'Allow Posting'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy}
                    onClick={() => void runAction(selected, 'toggle_comment')}
                  >
                    <MessageSquareOff className="h-3.5 w-3.5" />
                    {selected.can_comment ? 'Block Comments' : 'Allow Comments'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy}
                    onClick={() => void runAction(selected, 'toggle_message')}
                  >
                    {selected.can_message ? 'Block DMs' : 'Allow DMs'}
                  </Button>
                </div>

                {!isOwnerTarget && (
                  <div className="flex flex-wrap gap-2 border-t border-[var(--color-border-subtle)] pt-3">
                    {selected.account_status === 'banned' || selected.is_suspended ? (
                      <Button size="sm" variant="solve" loading={busy} onClick={() => void runAction(selected, 'unban')}>
                        <UserCheck className="h-3.5 w-3.5" /> Restore / Unban
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busy}
                          onClick={() => void runAction(selected, 'suspend')}
                        >
                          <UserX className="h-3.5 w-3.5 text-orange-600" /> Suspend ({suspendDays}d)
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busy}
                          onClick={() => setPendingDanger({ target: selected, action: 'ban' })}
                        >
                          <Ban className="h-3.5 w-3.5" /> Ban Permanently
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busy}
                      onClick={() => setPendingDanger({ target: selected, action: 'delete_account' })}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete Account
                    </Button>
                  </div>
                )}

                <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-2.5 text-[11px] text-amber-800">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Verified badges are manual-only and never auto-granted. Private DM contents are never shown to admins. All actions are audited.
                  </span>
                </div>
              </div>
            )}

            {modalTab !== 'controls' && detailsLoading && <Skeleton className="h-36 rounded-xl" />}

            {modalTab === 'posts' && !detailsLoading && (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {(details?.posts ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">No posts published by this user.</p>
                ) : (
                  (details?.posts ?? []).map((p) => (
                    <div key={p.id} className="rounded-xl border border-[var(--color-border-subtle)] p-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--color-text-primary)]">{p.title}</span>
                        <div className="flex gap-1">
                          <Badge tone="neutral">{p.status}</Badge>
                          {p.is_spam && <Badge tone="rose">Spam</Badge>}
                          {p.deleted_at && <Badge tone="rose">Deleted</Badge>}
                        </div>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        {formatRelativeTime(p.created_at)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {modalTab === 'solutions' && !detailsLoading && (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {(details?.solutions ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">No solutions submitted yet.</p>
                ) : (
                  (details?.solutions ?? []).map((s) => (
                    <div key={s.id} className="rounded-xl border border-[var(--color-border-subtle)] p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--color-text-primary)]">{s.title}</span>
                        <span className="font-semibold text-[var(--color-accent-blue)]">{s.votes_score} votes</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        {formatRelativeTime(s.created_at)}
                        {s.deleted_at ? ' • Deleted' : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {modalTab === 'comments' && !detailsLoading && (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {(details?.comments ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">No comments posted yet.</p>
                ) : (
                  (details?.comments ?? []).map((c) => (
                    <div key={c.id} className="rounded-xl border border-[var(--color-border-subtle)] p-2.5 text-xs">
                      <p className="text-[var(--color-text-primary)]">{c.content}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        {formatRelativeTime(c.created_at)}
                        {c.deleted_at ? ' • Deleted' : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {modalTab === 'history' && !detailsLoading && (
              <div className="max-h-72 space-y-3 overflow-y-auto text-xs">
                <div>
                  <p className="mb-1.5 font-semibold text-[var(--color-text-primary)]">Warnings</p>
                  {(details?.warnings ?? []).length === 0 ? (
                    <p className="text-[var(--color-text-muted)]">No warnings issued.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {(details?.warnings ?? []).map((w) => (
                        <div key={w.id} className="rounded-xl bg-amber-50 p-2 text-amber-900">
                          <p>{w.reason}</p>
                          <p className="text-[10px] opacity-75">{formatRelativeTime(w.created_at)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <p className="mb-1.5 font-semibold text-[var(--color-text-primary)]">Reputation Adjustments</p>
                  {(details?.reputation_history ?? []).length === 0 ? (
                    <p className="text-[var(--color-text-muted)]">No manual reputation changes.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {(details?.reputation_history ?? []).map((r) => (
                        <div key={r.id} className="rounded-xl border border-[var(--color-border-subtle)] p-2">
                          <span className={r.delta >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-600'}>
                            {r.delta >= 0 ? `+${r.delta}` : r.delta} pts ({r.previous_points} → {r.new_points})
                          </span>
                          <p className="text-[var(--color-text-secondary)]">{r.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {modalTab === 'activity' && !detailsLoading && (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {(details?.activity_logs ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                    No activity events recorded for this user yet.
                  </p>
                ) : (
                  (details?.activity_logs ?? []).map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] p-2.5 text-xs">
                      <div>
                        <span className="font-semibold text-[var(--color-text-primary)]">{a.event_type}</span>
                        <span className="ml-2 text-[var(--color-text-secondary)]">{a.summary}</span>
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">
                        {formatRelativeTime(a.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmationDialog
        open={Boolean(pendingDanger)}
        onCancel={() => setPendingDanger(null)}
        onConfirm={() => {
          if (!pendingDanger) return;
          const { target, action } = pendingDanger;
          setPendingDanger(null);
          void runAction(target, action);
        }}
        title={pendingDanger?.action === 'ban' ? 'Ban User Permanently?' : 'Soft-Delete User Account?'}
        description={
          pendingDanger?.action === 'ban'
            ? `Permanently ban @${pendingDanger.target.username} and revoke posting, commenting, and messaging access?`
            : `Deactivate @${pendingDanger?.target.username ?? ''} and hide all their posts, solutions, and comments?`
        }
        confirmLabel={pendingDanger?.action === 'ban' ? 'Ban Permanently' : 'Delete Account'}
        destructive
      />
    </div>
  );
}

