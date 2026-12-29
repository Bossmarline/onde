import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, CheckCircle2, Lightbulb, MessageSquarePlus, Plus, RefreshCw } from 'lucide-react';
import {
  FEATURE_REQUEST_CATEGORIES,
  FEATURE_STATUS_META,
  featureRequestService,
  type FeatureRequestCategory,
  type FeatureRequestItem,
  type FeatureRequestStatus,
} from '@/services';
import { Badge, Button, Card, Dialog, EmptyState, Input, Skeleton, Textarea, useToast } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { cn, formatRelativeTime } from '@/lib/utilities';

const STATUS_TABS: Array<{ key: 'all' | FeatureRequestStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'planned', label: 'Planned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'shipped', label: 'Shipped' },
];

export function FeatureRequestsPage() {
  const { user } = useAuth();
  const { push } = useToast();

  const [items, setItems] = useState<FeatureRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<'top' | 'newest'>('top');
  const [statusFilter, setStatusFilter] = useState<'all' | FeatureRequestStatus>('all');
  const [votingId, setVotingId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<FeatureRequestCategory>('ui_ux');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await featureRequestService.list(sort);
    if (!res.ok) {
      setError(res.error.message);
      setItems([]);
    } else {
      setItems(res.data);
    }
    setLoading(false);
  }, [sort]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const filtered = useMemo(() => {
    return items.filter((it) => statusFilter === 'all' || it.status === statusFilter);
  }, [items, statusFilter]);

  const handleToggleVote = async (item: FeatureRequestItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to upvote feature ideas.' });
      return;
    }
    setVotingId(item.id);
    const res = await featureRequestService.toggleVote(item.id);
    setVotingId(null);
    if (!res.ok) {
      push({ variant: 'error', title: 'Vote failed', description: res.error.message });
      return;
    }
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, voted_by_me: res.data.voted, votes_count: res.data.votes_count } : x,
      ),
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to recommend a feature.' });
      return;
    }
    setSubmitting(true);
    const res = await featureRequestService.create({ title, description, category });
    setSubmitting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Submission failed', description: res.error.message });
      return;
    }
    setTitle('');
    setDescription('');
    setCategory('ui_ux');
    setCreateOpen(false);
    push({ variant: 'success', title: 'Feature idea submitted!', description: 'Thank you for helping improve CrowdSolve.' });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
            Feature Requests &amp; Ideas
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            Recommend new features for CrowdSolve and upvote ideas from the community.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </Button>
          {user ? (
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Recommend Feature
            </Button>
          ) : (
            <Link to="/login">
              <Button variant="primary" size="sm">Sign in to Suggest</Button>
            </Link>
          )}
        </div>
      </div>

      {/* Filters & Sort */}
      <Card padding="md" className="flex flex-col gap-3 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={statusFilter === t.key}
                onClick={() => setStatusFilter(t.key)}
                className={cn(
                  'shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  statusFilter === t.key
                    ? 'bg-[var(--color-btn-primary-end)] text-white'
                    : 'border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Button size="sm" variant={sort === 'top' ? 'primary' : 'secondary'} onClick={() => setSort('top')}>
              Top Voted
            </Button>
            <Button size="sm" variant={sort === 'newest' ? 'primary' : 'secondary'} onClick={() => setSort('newest')}>
              Newest
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <Card padding="md" className="rounded-2xl border-rose-200 bg-rose-50 text-xs text-rose-700">
          {error}
        </Card>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<MessageSquarePlus className="h-6 w-6" />}
          title="No feature requests yet"
          description="Be the first to recommend a feature or improvement for CrowdSolve!"
          action={
            user ? (
              <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                Suggest First Feature
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((item) => {
            const statusMeta = FEATURE_STATUS_META[item.status] ?? { label: item.status, tone: 'neutral' as const };
            const catLabel =
              FEATURE_REQUEST_CATEGORIES.find((c) => c.value === item.category)?.label ?? item.category;
            return (
              <Card key={item.id} padding="md" className="flex items-start gap-3.5 rounded-2xl">
                <button
                  type="button"
                  disabled={votingId === item.id}
                  onClick={() => void handleToggleVote(item)}
                  aria-pressed={item.voted_by_me}
                  aria-label={`Upvote ${item.title}`}
                  className={cn(
                    'flex min-w-[54px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-colors',
                    item.voted_by_me
                      ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                  )}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  <span className="mt-0.5 text-sm font-bold tabular-nums">{item.votes_count}</span>
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[var(--color-text-primary)]">{item.title}</h2>
                    <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                    <Badge tone="neutral">{catLabel}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">{item.description}</p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Suggested by @{item.author_username} • {formatRelativeTime(item.created_at)}
                  </p>
                  {item.admin_response && (
                    <div className="mt-2 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      <div>
                        <span className="font-semibold">Team Response: </span>
                        {item.admin_response}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Recommend a Feature"
        description="Tell us what would make CrowdSolve even better for you."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3.5">
          <Input
            label="Feature title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Dark mode schedule or draft folders"
            maxLength={140}
            required
          />
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-[var(--color-text-secondary)]">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FeatureRequestCategory)}
              className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)]"
            >
              {FEATURE_REQUEST_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <Textarea
            label="Why would this help?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="Describe your idea and how you would use it..."
            required
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={submitting}>
              Submit Idea
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
