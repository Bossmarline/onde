import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  Handshake,
  Lock,
  MessageCircle,
  MessagesSquare,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trophy,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  categoryService,
  challengeService,
  communityService,
  maskAnonymousFeedItem,
  problemService,
  recommendationService,
  type ChallengeRecord,
  type CommunityMemberProfile,
  type CommunitySummary,
  type FeedItem,
  type ProblemRow,
} from '@/services';
import type { CategoryRow } from '@/services/categoryService';
import { useAuth } from '@/hooks/useAuth';
import { AnimatedCounter, PageReveal } from '@/components/common';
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
  Tabs,
  Textarea,
  Toggle,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

function toSlugPreview(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function statusTone(status: string): 'green' | 'blue' | 'amber' | 'neutral' {
  if (status === 'solved' || status === 'active' || status === 'open') {
    return status === 'solved' ? 'green' : 'blue';
  }
  if (status === 'upcoming' || status === 'in_progress') return 'amber';
  return 'neutral';
}

function formatDeadline(iso: string | null): string {
  if (!iso) return 'Open-ended';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Open-ended';
  const diffDays = Math.ceil((ts - Date.now()) / 86_400_000);
  const formatted = new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (diffDays < 0) return `Ended ${formatted}`;
  if (diffDays === 0) return `Ends today (${formatted})`;
  if (diffDays <= 14) return `${diffDays}d left · ${formatted}`;
  return `Due ${formatted}`;
}

export function CommunitiesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();

  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);

  const fetchCommunities = useCallback(async (q: string, catId: string) => {
    setLoading(true);
    setError(null);
    const res = await communityService.listCommunities({
      search: q.trim() || undefined,
      categoryId: catId || undefined,
      limit: 60,
    });
    if (res.ok) {
      setCommunities(res.data);
    } else {
      setError(res.error.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void categoryService.listActive().then((res) => {
      if (active && res.ok) setCategories(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCommunities(search, categoryId);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, categoryId, fetchCommunities]);

  const handleToggleMembership = async (community: CommunitySummary) => {
    if (!user) {
      push({
        variant: 'info',
        title: 'Sign in required',
        description: 'Log in to join or leave communities.',
      });
      return;
    }
    if (community.my_role === 'owner') {
      push({
        variant: 'info',
        title: 'You own this community',
        description: 'Community owners remain members.',
      });
      return;
    }

    setBusyId(community.id);
    const joining = !community.is_member;
    const res = joining
      ? await communityService.joinCommunity(community.id)
      : await communityService.leaveCommunity(community.id);
    setBusyId(null);

    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }

    setCommunities((prev) =>
      prev.map((c) =>
        c.id === community.id
          ? {
              ...c,
              is_member: joining,
              my_role: joining ? 'member' : null,
              members_count: Math.max(0, c.members_count + (joining ? 1 : -1)),
            }
          : c,
      ),
    );
    push({
      variant: 'success',
      title: joining ? `Joined ${community.name}` : `Left ${community.name}`,
    });
  };

  const resetCreateForm = () => {
    setName('');
    setSlug('');
    setSlugTouched(false);
    setDescription('');
    setRules('');
    setNewCategoryId('');
    setIsPrivate(false);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      push({ variant: 'info', title: 'Sign in required', description: 'Log in to create a community.' });
      return;
    }
    setCreating(true);
    const res = await communityService.createCommunity({
      name: name.trim(),
      slug: (slugTouched ? slug : toSlugPreview(name)).trim() || undefined,
      description: description.trim(),
      rules: rules.trim(),
      categoryId: newCategoryId || null,
      isPrivate,
    });
    setCreating(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Could not create community', description: res.error.message });
      return;
    }

    push({ variant: 'success', title: 'Community created', description: `${res.data.name} is live.` });
    setCreateOpen(false);
    resetCreateForm();
    navigate(`/communities/${res.data.slug}`);
  };

  const effectiveSlug = slugTouched ? slug : toSlugPreview(name);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="cs-page-title text-[var(--color-text-primary)]">Communities</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Topic-focused groups for collaborative problem solving and shared knowledge.
          </p>
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => {
            if (!user) {
              push({
                variant: 'info',
                title: 'Sign in to create a community',
                description: 'Create an account or log in to start a group.',
              });
              navigate(ROUTES.LOGIN);
              return;
            }
            setCreateOpen(true);
          }}
        >
          Create Community
        </Button>
      </div>

      {/* Search & Category Filters */}
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search communities by name, slug, or topic..."
            aria-label="Search communities"
            className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-2 pl-10 pr-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
          />
        </div>

        {categories.length > 0 && (
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategoryId('')}
              className={cn(
                'min-h-9 shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                categoryId === ''
                  ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              All Topics
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={cn(
                  'min-h-9 shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  categoryId === cat.id
                    ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : communities.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={search || categoryId ? 'No matching communities' : 'No communities created yet'}
          description={
            search || categoryId
              ? 'Try clearing your filters or create the first community for this topic.'
              : 'Launch the first topic community to organize discussions and solutions.'
          }
          action={
            user ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Create Community
              </Button>
            ) : (
              <Link to={ROUTES.CATEGORIES}>
                <Button variant="secondary">Browse Topics</Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {communities.map((community) => (
            <Card key={community.id} interactive className="flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    to={`/communities/${community.slug}`}
                    className="flex min-w-0 items-center gap-3 no-underline"
                  >
                    <Avatar
                      name={community.name}
                      src={community.avatar_url ?? undefined}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-[var(--color-text-primary)]">
                        {community.name}
                      </h2>
                      <p className="truncate text-xs text-[var(--color-text-muted)]">
                        c/{community.slug}
                      </p>
                    </div>
                  </Link>
                  <Button
                    size="sm"
                    variant={community.is_member ? 'secondary' : 'primary'}
                    loading={busyId === community.id}
                    onClick={() => void handleToggleMembership(community)}
                  >
                    {community.my_role === 'owner'
                      ? 'Owner'
                      : community.is_member
                        ? 'Joined'
                        : 'Join'}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {community.category_name && (
                    <Badge tone="blue">{community.category_name}</Badge>
                  )}
                  <Badge tone={community.is_private ? 'amber' : 'neutral'}>
                    {community.is_private && <Lock className="h-3 w-3" aria-hidden="true" />}
                    {community.is_private ? 'Private' : 'Public'}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-muted)]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <AnimatedCounter value={community.members_count} /> members
                  </span>
                </div>

                <p className="line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                  {community.description || 'No description added yet.'}
                </p>

                {community.rules && (
                  <p className="line-clamp-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
                    <strong className="font-semibold text-[var(--color-text-primary)]">Rules:</strong>{' '}
                    {community.rules}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3">
                <span className="text-xs text-[var(--color-text-muted)]">
                  Created {formatRelativeTime(community.created_at)}
                </span>
                <Link
                  to={`/communities/${community.slug}`}
                  className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
                >
                  Open community →
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a Community"
        description="Start a focused space for real problems, guidelines, and member collaboration."
        size="md"
      >
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4">
          <Input
            label="Community name"
            placeholder="e.g. Web Performance India"
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={3}
            maxLength={80}
            required
          />
          <Input
            label="URL slug"
            placeholder="web-performance-india"
            value={effectiveSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            hint={`Public URL: /communities/${effectiveSlug || 'your-slug'}`}
            maxLength={60}
          />
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="community-category"
              className="text-sm font-medium text-[var(--color-text-primary)]"
            >
              Topic category
            </label>
            <select
              id="community-category"
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
              className="min-h-11 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
            >
              <option value="">General / Unassigned</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <Textarea
            label="Description"
            placeholder="Explain what members solve and share in this community."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={600}
          />
          <Textarea
            label="Community rules"
            placeholder="1. Be constructive. 2. Share reproducible context. 3. Cite sources."
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            rows={3}
            maxLength={1500}
          />
          <Toggle
            label="Private community"
            description="Only members can view and participate in private community posts."
            checked={isPrivate}
            onChange={setIsPrivate}
          />
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create Community
            </Button>
          </div>
        </form>
      </Dialog>
    </PageReveal>
  );
}

export function CommunityDetailPage() {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const { user } = useAuth();
  const { push } = useToast();
  const identifier = slug ?? id ?? '';

  const [community, setCommunity] = useState<CommunitySummary | null>(null);
  const [problems, setProblems] = useState<ProblemRow[]>([]);
  const [members, setMembers] = useState<CommunityMemberProfile[]>([]);
  const [tab, setTab] = useState<'feed' | 'rules' | 'members'>('feed');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [membershipBusy, setMembershipBusy] = useState(false);

  useEffect(() => {
    if (!identifier) return;
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      const res = await communityService.getBySlugOrId(identifier);
      if (!active) return;
      if (!res.ok) {
        setError(res.error.message);
        setCommunity(null);
        setLoading(false);
        return;
      }
      setCommunity(res.data);
      if (res.data) {
        const [probsRes, memsRes] = await Promise.all([
          problemService.listProblems({ communityId: res.data.id, limit: 40 }),
          communityService.listMembers(res.data.id, 60),
        ]);
        if (!active) return;
        if (probsRes.ok) setProblems(probsRes.data);
        if (memsRes.ok) setMembers(memsRes.data);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [identifier]);

  const handleToggleJoin = async () => {
    if (!community) return;
    if (!user) {
      push({ variant: 'info', title: 'Sign in required', description: 'Log in to join this community.' });
      return;
    }
    if (community.my_role === 'owner') return;

    setMembershipBusy(true);
    const joining = !community.is_member;
    const res = joining
      ? await communityService.joinCommunity(community.id)
      : await communityService.leaveCommunity(community.id);
    setMembershipBusy(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setCommunity((prev) =>
      prev
        ? {
            ...prev,
            is_member: joining,
            my_role: joining ? 'member' : null,
            members_count: Math.max(0, prev.members_count + (joining ? 1 : -1)),
          }
        : prev,
    );
    const refreshedMembers = await communityService.listMembers(community.id, 60);
    if (refreshedMembers.ok) setMembers(refreshedMembers.data);
    push({ variant: 'success', title: joining ? 'Welcome to the community' : 'Left community' });
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-48 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-12 w-72 rounded-[var(--radius-md)]" />
        <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert tone="warning">{error}</Alert>
    );
  }

  if (!community) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Community not found"
        description="This community does not exist or may be private."
        action={
          <Link to={ROUTES.COMMUNITIES}>
            <Button>Browse Communities</Button>
          </Link>
        }
      />
    );
  }

  return (
    <PageReveal className="flex flex-col gap-5">
      <section className="cs-surface overflow-hidden rounded-[var(--radius-xl)]">
        <div
          className="h-28 w-full bg-[var(--color-bg-ice)] bg-cover bg-center sm:h-36"
          style={
            community.cover_url
              ? { backgroundImage: `url(${community.cover_url})` }
              : {
                  backgroundImage:
                    'linear-gradient(125deg, var(--color-accent-blue-soft), var(--color-bg-ice), var(--color-accent-green-soft))',
                }
          }
          aria-hidden="true"
        />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar
                name={community.name}
                src={community.avatar_url ?? undefined}
                size="xl"
                className="-mt-12 border-4 border-[var(--color-bg-surface)] shadow-[var(--shadow-sm)]"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-[22px] font-bold text-[var(--color-text-primary)] sm:text-[26px]">
                    {community.name}
                  </h1>
                  <Badge tone={community.is_private ? 'amber' : 'neutral'}>
                    {community.is_private && <Lock className="h-3 w-3" aria-hidden="true" />}
                    {community.is_private ? 'Private' : 'Public'}
                  </Badge>
                  {community.category_name && <Badge tone="blue">{community.category_name}</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  c/{community.slug} · <AnimatedCounter value={community.members_count} /> members
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={community.is_member ? 'secondary' : 'primary'}
                loading={membershipBusy}
                disabled={community.my_role === 'owner'}
                onClick={() => void handleToggleJoin()}
              >
                {community.my_role === 'owner'
                  ? 'Owner'
                  : community.is_member
                    ? 'Leave'
                    : 'Join Community'}
              </Button>
              <Link to={`${ROUTES.PROBLEMS_CREATE}?community=${encodeURIComponent(community.id)}`}>
                <Button size="sm" variant="outline" leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
                  Post in Community
                </Button>
              </Link>
            </div>
          </div>

          {community.description && (
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {community.description}
            </p>
          )}
        </div>
      </section>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="Community sections"
        items={[
          { value: 'feed', label: 'Feed', count: problems.length },
          { value: 'rules', label: 'Rules' },
          { value: 'members', label: 'Members', count: members.length },
        ]}
      />

      {tab === 'feed' && (
        problems.length === 0 ? (
          <EmptyState
            icon={<MessagesSquare className="h-6 w-6" />}
            title="No posts in this community yet"
            description="Publish the first problem or question to start the discussion."
            action={
              <Link to={`${ROUTES.PROBLEMS_CREATE}?community=${encodeURIComponent(community.id)}`}>
                <Button>Post in Community</Button>
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {problems.map((p) => (
              <Link
                key={p.id}
                to={`/problem/${p.id}`}
                className="cs-surface cs-card-interactive block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                    {p.bounty_points > 0 && (
                      <Badge tone="amber">{p.bounty_points} pts bounty</Badge>
                    )}
                    {p.is_anonymous && <Badge tone="neutral">Anonymous</Badge>}
                  </div>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {formatRelativeTime(p.created_at)}
                  </span>
                </div>
                <h2 className="mt-2 text-base font-bold text-[var(--color-text-primary)]">
                  {p.title}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                  {p.description}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /> {p.votes_score}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {p.solutions_count} solutions
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> {p.comments_count} comments
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )
      )}

      {tab === 'rules' && (
        community.rules.trim() ? (
          <Card>
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
              Community Guidelines
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {community.rules}
            </p>
          </Card>
        ) : (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="No custom rules set"
            description="Follow CrowdSolve platform guidelines: keep feedback respectful, verifiable, and constructive."
            action={
              <Link to={ROUTES.GUIDELINES}>
                <Button variant="secondary">Read Platform Guidelines</Button>
              </Link>
            }
          />
        )
      )}

      {tab === 'members' && (
        members.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No members visible"
            description="Members who join this community will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {members.map((m) => (
              <Link
                key={m.user_id}
                to={`/profile/${m.username}`}
                className="cs-surface flex items-center justify-between gap-3 rounded-[var(--radius-lg)] p-3.5 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={m.display_name} src={m.avatar_url ?? undefined} size="md" />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate text-sm font-bold text-[var(--color-text-primary)]">
                      <span className="truncate">{m.display_name}</span>
                      {m.is_verified && <VerifiedBadge className="h-4 w-4 shrink-0" />}
                    </p>
                    <p className="truncate text-xs text-[var(--color-text-muted)]">
                      @{m.username} · Joined {formatRelativeTime(m.joined_at)}
                    </p>
                  </div>
                </div>
                <Badge tone={m.role === 'owner' ? 'amber' : m.role === 'moderator' ? 'teal' : 'neutral'}>
                  {m.role}
                </Badge>
              </Link>
            ))}
          </div>
        )
      )}
    </PageReveal>
  );
}

export function DiscussionsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [categorySlug, setCategorySlug] = useState('all');
  const [sortBy, setSortBy] = useState<'trending' | 'comments' | 'latest'>('trending');

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      const res = await recommendationService.getFeed({ mode: 'trending', limit: 40 });
      if (!active) return;
      if (res.ok) {
        setItems(res.data.map((i) => maskAnonymousFeedItem(i, user?.id)));
      } else {
        setError(res.error.message);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      map.set(item.category_slug, item.category_name);
    }
    return Array.from(map.entries());
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (categorySlug !== 'all' && item.category_slug !== categorySlug) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category_name.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'comments') {
      return [...list].sort((a, b) => b.comments_count - a.comments_count);
    }
    if (sortBy === 'latest') {
      return [...list].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    }
    return list;
  }, [items, query, categorySlug, sortBy]);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[var(--color-text-primary)]">Discussions</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Active community threads ranked by live engagement and comment counts.
          </p>
        </div>
        <Link to={ROUTES.PROBLEMS_CREATE}>
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
            Start Thread
          </Button>
        </Link>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter discussions..."
              aria-label="Filter discussions"
              className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-2 pl-10 pr-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'trending' | 'comments' | 'latest')}
            aria-label="Sort discussions"
            className="min-h-11 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
          >
            <option value="trending">Trending</option>
            <option value="comments">Most Commented</option>
            <option value="latest">Latest</option>
          </select>
        </div>

        {categories.length > 1 && (
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategorySlug('all')}
              className={cn(
                'min-h-9 shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                categorySlug === 'all'
                  ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              All
            </button>
            {categories.map(([catSlug, catName]) => (
              <button
                key={catSlug}
                type="button"
                onClick={() => setCategorySlug(catSlug)}
                className={cn(
                  'min-h-9 shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  categorySlug === catSlug
                    ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                )}
              >
                {catName}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare className="h-6 w-6" />}
          title="No active discussions found"
          description="Publish a problem or adjust your filters to join community threads."
          action={
            <Link to={ROUTES.HOME}>
              <Button>Open Feed</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((item) => (
            <Link
              key={item.id}
              to={`/problem/${item.id}`}
              className="cs-surface cs-card-interactive block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">{item.category_name}</Badge>
                  <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                  {(item.bounty_points ?? 0) > 0 && (
                    <Badge tone="amber">{item.bounty_points} pts bounty</Badge>
                  )}
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {formatRelativeTime(item.created_at)}
                </span>
              </div>
              <h2 className="mt-2 text-base font-bold text-[var(--color-text-primary)]">
                {item.title}
              </h2>
              <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                {item.description}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                <span>by {item.is_anonymous ? 'Anonymous' : item.author_display_name}</span>
                <div className="flex flex-wrap items-center gap-3.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-accent-blue)]">
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.comments_count} comments
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.solutions_count} solutions
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.likes_count}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageReveal>
  );
}

export function ChallengesPage() {
  const [challenges, setChallenges] = useState<ChallengeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void challengeService.listPublic(40).then((res) => {
      if (!active) return;
      if (res.ok) setChallenges(res.data);
      else setError(res.error.message);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div>
        <h1 className="cs-page-title flex items-center gap-2 text-[var(--color-text-primary)]">
          <Trophy className="h-6 w-6 text-[var(--color-accent-amber)]" aria-hidden="true" />
          Challenges
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Real community problem-solving challenges published in the database.
        </p>
      </div>

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : challenges.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No active challenges right now"
          description="Published challenges will appear here automatically."
          action={
            <Link to={ROUTES.COLLABORATE}>
              <Button variant="secondary">Explore Open Problems</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {challenges.map((c) => (
            <Link
              key={c.id}
              to={`/challenges/${c.id}`}
              className="cs-surface cs-card-interactive flex flex-col overflow-hidden rounded-[var(--radius-xl)] no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
            >
              {c.image_url ? (
                <img
                  src={c.image_url}
                  alt={c.title}
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover"
                />
              ) : (
                <div
                  className="flex aspect-[16/6] w-full items-center justify-center border-b border-[var(--color-border-subtle)] bg-[var(--color-accent-amber-soft)]"
                  aria-hidden="true"
                >
                  <Trophy className="h-8 w-8 text-[var(--color-accent-amber)]" />
                </div>
              )}
              <div className="flex flex-1 flex-col gap-2.5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={statusTone(c.status)} className="capitalize">
                    {c.status}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {c.participants_count} joined
                  </span>
                </div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">{c.title}</h2>
                <p className="line-clamp-2 flex-1 text-sm text-[var(--color-text-secondary)]">
                  {c.short_description || c.description}
                </p>
                <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatDeadline(c.deadline_at)}
                  </span>
                  <span className="font-semibold text-[var(--color-accent-blue)]">View →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageReveal>
  );
}

export function CollaboratePage() {
  const [problems, setProblems] = useState<ProblemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'bounty' | 'unsolved'>('all');

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      const res = await problemService.listProblems({ status: 'open', limit: 50 });
      if (!active) return;
      if (res.ok) setProblems(res.data);
      else setError(res.error.message);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const visible = useMemo(() => {
    if (filter === 'bounty') {
      return [...problems]
        .filter((p) => p.bounty_points > 0)
        .sort((a, b) => b.bounty_points - a.bounty_points);
    }
    if (filter === 'unsolved') {
      return problems.filter((p) => p.solutions_count === 0);
    }
    return [...problems].sort(
      (a, b) => b.bounty_points - a.bounty_points || Date.parse(b.created_at) - Date.parse(a.created_at),
    );
  }, [problems, filter]);

  const bountyCount = problems.filter((p) => p.bounty_points > 0).length;
  const unsolvedCount = problems.filter((p) => p.solutions_count === 0).length;

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title flex items-center gap-2 text-[var(--color-text-primary)]">
            <Handshake className="h-6 w-6 text-[var(--color-accent-green)]" aria-hidden="true" />
            Collaborate
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Open problems seeking solutions, feedback, and reputation bounty contributors.
          </p>
        </div>
        <Link to={ROUTES.PROBLEMS_CREATE}>
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
            Post Open Problem
          </Button>
        </Link>
      </div>

      <Tabs
        value={filter}
        onChange={setFilter}
        ariaLabel="Collaboration filters"
        items={[
          { value: 'all', label: 'All Open', count: problems.length },
          { value: 'bounty', label: 'With Bounty', count: bountyCount },
          { value: 'unsolved', label: 'Needs First Solution', count: unsolvedCount },
        ]}
      />

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-6 w-6" />}
          title={
            filter === 'bounty'
              ? 'No open bounty problems right now'
              : filter === 'unsolved'
                ? 'Every open problem has at least one solution'
                : 'No open problems right now'
          }
          description="Share a problem with the community or offer a reputation bounty to attract collaborators."
          action={
            <Link to={ROUTES.PROBLEMS_CREATE}>
              <Button>Share a Problem</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((p) => (
            <Link
              key={p.id}
              to={`/problem/${p.id}`}
              className="cs-surface cs-card-interactive block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">Open</Badge>
                  {p.bounty_points > 0 && (
                    <Badge tone="amber">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {p.bounty_points} pts bounty
                    </Badge>
                  )}
                  {p.solutions_count === 0 && (
                    <Badge tone="teal">Needs first solution</Badge>
                  )}
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {formatRelativeTime(p.created_at)}
                </span>
              </div>
              <h2 className="mt-2 text-base font-bold text-[var(--color-text-primary)]">{p.title}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                {p.description}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                <div className="flex items-center gap-4">
                  <span>{p.solutions_count} solutions</span>
                  <span>{p.comments_count} comments</span>
                </div>
                <span className="font-semibold text-[var(--color-accent-green)]">
                  Contribute solution →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageReveal>
  );
}

export function ProjectsPage() {
  const [solved, setSolved] = useState<ProblemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void problemService.listProblems({ status: 'solved', limit: 24 }).then((res) => {
      if (!active) return;
      if (res.ok) setSolved(res.data);
      else setError(res.error.message);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title flex items-center gap-2 text-[var(--color-text-primary)]">
            <FolderKanban className="h-6 w-6 text-[var(--color-accent-teal)]" aria-hidden="true" />
            Collaborative Showcases
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Real solved problems with accepted solutions built together by the community.
          </p>
        </div>
        <Link to={ROUTES.KNOWLEDGE}>
          <Button variant="secondary" size="sm">
            Knowledge Library
          </Button>
        </Link>
      </div>

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : solved.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No solved showcases yet"
          description="Whenever a community problem receives an accepted solution, it appears here as a real collaborative showcase."
          action={
            <Link to={ROUTES.PROBLEMS_CREATE}>
              <Button>Share a Problem</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {solved.map((item) => (
            <Link
              key={item.id}
              to={`/problem/${item.id}`}
              className="cs-surface cs-card-interactive flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] p-5 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="green">
                    <Award className="h-3 w-3" aria-hidden="true" /> Solved
                  </Badge>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {formatRelativeTime(item.updated_at)}
                  </span>
                </div>
                <h2 className="mt-2 text-base font-bold text-[var(--color-text-primary)]">
                  {item.title}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                  {item.description}
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-muted)]">
                <span>
                  {item.solutions_count} solutions · {item.comments_count} comments
                </span>
                <span className="font-semibold text-[var(--color-accent-blue)]">Inspect →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageReveal>
  );
}
