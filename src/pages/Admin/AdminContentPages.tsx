import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  Lock,
  Pin,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  adminService,
  type AdminCommentRow,
  type AdminProblemRow,
  type AdminSolutionRow,
} from '@/services';
import { Alert, Badge, Button, Card, ConfirmationDialog, EmptyState, Skeleton, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

export function AdminProblemsPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<AdminProblemRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listProblems(80);
    if (res.ok) {
      setRows(res.data);
      setError(null);
    } else setError(res.error.message);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const act = async (id: string, action: string) => {
    const res = await adminService.manageContent('problem', id, action);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Post ${action} updated` });
    void load();
  };

  const filtered = rows.filter(
    (r) => !query.trim() || r.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">Posts &amp; Problems</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Pin, feature, lock comments, disable solutions, solve/unsolve, flag spam, delete or restore.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search posts..."
          className="h-9.5 w-full rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] pl-9 pr-4 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
        />
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <Skeleton className="h-52 rounded-2xl" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No posts found" description="Real posts published by users appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((p) => (
            <Card key={p.id} padding="md" className="flex flex-col gap-3 rounded-2xl">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-sm font-bold text-[var(--color-text-primary)]">{p.title}</h2>
                    {p.is_pinned && <Badge tone="info">Pinned</Badge>}
                    {p.is_featured && <Badge tone="amber">Featured</Badge>}
                    {p.comments_locked && <Badge tone="neutral">Comments Locked</Badge>}
                    {p.solutions_disabled && <Badge tone="neutral">Solutions Disabled</Badge>}
                    {p.is_spam && <Badge tone="rose">Spam</Badge>}
                    {p.deleted_at && <Badge tone="rose">Deleted</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">{p.description}</p>
                  <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                    Status: {p.status} • {p.solutions_count} solutions • {p.comments_count} comments • {formatRelativeTime(p.created_at)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void act(p.id, 'pin')}>
                  <Pin className="h-3.5 w-3.5" /> {p.is_pinned ? 'Unpin' : 'Pin'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void act(p.id, 'feature')}>
                  <Star className="h-3.5 w-3.5" /> {p.is_featured ? 'Unfeature' : 'Feature'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void act(p.id, 'lock_comments')}>
                  <Lock className="h-3.5 w-3.5" /> {p.comments_locked ? 'Unlock Comments' : 'Lock Comments'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void act(p.id, 'disable_solutions')}>
                  {p.solutions_disabled ? 'Enable Solutions' : 'Disable Solutions'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void act(p.id, p.status === 'solved' ? 'mark_open' : 'mark_solved')}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> {p.status === 'solved' ? 'Unsolve' : 'Mark Solved'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void act(p.id, 'mark_spam')}>
                  <Flag className="h-3.5 w-3.5" /> {p.is_spam ? 'Clear Spam' : 'Spam'}
                </Button>
                {p.deleted_at ? (
                  <Button size="sm" variant="solve" onClick={() => void act(p.id, 'restore')}>
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => setDeleteId(p.id)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteId)}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteId) return;
          const id = deleteId;
          setDeleteId(null);
          void act(id, 'delete');
        }}
        title="Move Post to Trash?"
        description="Soft-deletes this post so it is hidden from public feeds. You can restore it later from Trash."
        confirmLabel="Move to Trash"
        destructive
      />
    </div>
  );
}

export function AdminSolutionsPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<AdminSolutionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listSolutions(80);
    if (res.ok) setRows(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const act = async (id: string, action: string) => {
    const res = await adminService.manageContent('solution', id, action);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Solution ${action} updated` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">Solutions Management</h1>
      {loading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState title="No solutions yet" description="Submitted community solutions appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((s) => (
            <Card key={s.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--color-text-primary)]">{s.title}</h2>
                {s.is_pinned && <Badge tone="info">Pinned</Badge>}
                {s.is_featured && <Badge tone="amber">Featured</Badge>}
                {s.is_spam && <Badge tone="rose">Spam</Badge>}
                {s.deleted_at && <Badge tone="rose">Deleted</Badge>}
              </div>
              <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">{s.content}</p>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void act(s.id, 'pin')}>Pin</Button>
                <Button size="sm" variant="secondary" onClick={() => void act(s.id, 'feature')}>Feature</Button>
                <Button size="sm" variant="secondary" onClick={() => void act(s.id, 'mark_spam')}>Spam</Button>
                {s.deleted_at ? (
                  <Button size="sm" variant="solve" onClick={() => void act(s.id, 'restore')}>Restore</Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => setDeleteId(s.id)}>Delete</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteId)}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteId) return;
          const id = deleteId;
          setDeleteId(null);
          void act(id, 'delete');
        }}
        title="Move Solution to Trash?"
        description="Soft-deletes this solution from public view. You can restore it from Trash."
        confirmLabel="Move to Trash"
        destructive
      />
    </div>
  );
}

export function AdminCommentsPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<AdminCommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await adminService.listComments(80);
    if (res.ok) setRows(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const act = async (id: string, action: string) => {
    const res = await adminService.manageContent('comment', id, action);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Comment ${action} updated` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">Comments Management</h1>
      {loading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : rows.length === 0 ? (
        <EmptyState title="No comments yet" description="Real community comments appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((c) => (
            <Card key={c.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                <span>Author ID: {c.author_id.slice(0, 8)} • {formatRelativeTime(c.created_at)}</span>
                <div className="flex gap-1">
                  {c.is_pinned && <Badge tone="info">Pinned</Badge>}
                  {c.is_spam && <Badge tone="rose">Spam</Badge>}
                  {c.deleted_at && <Badge tone="rose">Deleted</Badge>}
                </div>
              </div>
              <p className="text-sm text-[var(--color-text-primary)]">{c.content}</p>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void act(c.id, 'pin')}>Pin</Button>
                <Button size="sm" variant="secondary" onClick={() => void act(c.id, 'mark_spam')}>Spam</Button>
                {c.deleted_at ? (
                  <Button size="sm" variant="solve" onClick={() => void act(c.id, 'restore')}>Restore</Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => setDeleteId(c.id)}>Delete</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteId)}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteId) return;
          const id = deleteId;
          setDeleteId(null);
          void act(id, 'delete');
        }}
        title="Move Comment to Trash?"
        description="Soft-deletes this comment from public threads. You can restore it from Trash."
        confirmLabel="Move to Trash"
        destructive
      />
    </div>
  );
}

