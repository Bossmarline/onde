import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Lightbulb,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  EDITORIAL_IMAGES,
  ROUTES,
  TOPIC_COLLECTIONS,
  getTopicImage,
} from '@/constants';
import { envConfig } from '@/lib/supabase';
import {
  categoryService,
  engagementService,
  recommendationService,
  searchService,
  type FeedItem,
  type FeedMode,
  type LeaderboardEntry,
} from '@/services';
import type { CategoryRow } from '@/services/categoryService';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  SearchBar,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { LiveFeedCard } from '@/components/domain';
import { MagneticWrap, PageReveal } from '@/components/common';
import { cn } from '@/lib/utilities';

const FEED_TABS: readonly { value: FeedMode; label: string }[] = [
  { value: 'for_you', label: 'For You' },
  { value: 'following', label: 'Following' },
  { value: 'latest', label: 'Latest' },
  { value: 'trending', label: 'Trending' },
  { value: 'most_helpful', label: 'Most Helpful' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'recommended', label: 'Recommended' },
];

export function HomePage() {
  const configured = envConfig.isSupabaseConfigured;
  const [mode, setMode] = useState<FeedMode>('for_you');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [contributors, setContributors] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void recommendationService.getFeed({ mode, limit: 20 }).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setError(res.error.message);
        setItems([]);
      } else {
        setItems(res.data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [configured, mode]);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void engagementService.listRealContributors(5).then((res) => {
      if (!active) return;
      if (res.ok) setContributors(res.data);
    });
    return () => {
      active = false;
    };
  }, [configured]);

  const visibleItems = query.trim()
    ? items.filter((item) => {
        const q = query.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category_name.toLowerCase().includes(q)
        );
      })
    : items;

  const handleDismiss = (problemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== problemId));
  };

  return (
    <PageReveal className="mx-auto grid w-full max-w-[1260px] gap-6 xl:grid-cols-[minmax(0,1fr)_316px]">
      <div className="flex min-w-0 flex-col gap-5">
        {/* Editorial Welcome Header */}
        <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white shadow-[var(--shadow-sm)]">
          <div className="grid items-center gap-4 sm:grid-cols-[1.15fr_0.85fr]">
            <div className="p-6 sm:p-7">
              <Badge tone="blue" className="mb-3">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Live Feed
              </Badge>
              <h1 className="text-2xl font-semibold tracking-[-0.028em] text-[var(--color-text-primary)] sm:text-[28px]">
                Good to see you.
              </h1>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Discover real questions ranked by relevance, freshness, and helpful community solutions.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <MagneticWrap strength={0.16}>
                  <Link
                    to={ROUTES.PROBLEMS_CREATE}
                    className="cs-btn-primary inline-flex h-9.5 items-center gap-1.5 rounded-full px-4 text-sm font-medium"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Ask the Crowd</span>
                  </Link>
                </MagneticWrap>
                <Link
                  to={ROUTES.EXPLORE}
                  className="cs-glass-pill inline-flex h-9.5 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-[var(--color-text-primary)]"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  <span>Explore Topics</span>
                </Link>
              </div>
            </div>
            <div className="hidden h-full min-h-[210px] overflow-hidden sm:block">
              <img
                src={EDITORIAL_IMAGES.editorialCollab}
                alt="Sunlit collaborative studio table"
                fetchPriority="high"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Feed Mode Tabs + Search */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Tabs
            options={FEED_TABS}
            value={mode}
            onChange={setMode}
            ariaLabel="Feed ranking modes"
            className="min-w-0 max-w-full"
          />
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Filter feed..."
            className="shrink-0 md:w-52"
          />
        </div>

        {error && (
          <Card padding="md" className="border-[var(--color-accent-amber-border)] bg-[var(--color-accent-amber-soft)] text-sm text-[var(--color-accent-amber)]">
            {error}
          </Card>
        )}

        {loading ? (
          <div className="flex flex-col gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-56 rounded-[var(--radius-xl)]" />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <EmptyState
            image={EDITORIAL_IMAGES.heroStudio}
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No posts yet. Be the first to start a discussion."
            description={
              configured
                ? mode === 'following'
                  ? 'Follow contributors to see their latest posts here, or explore all public discussions.'
                  : 'No real posts matched this feed yet. Publish a question or proposal to get the conversation started.'
                : 'Connect Supabase (VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY) to load real posts and rankings.'
            }
            action={
              <Link
                to={ROUTES.PROBLEMS_CREATE}
                className="cs-btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-medium"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Ask the Crowd</span>
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col gap-5">
            {visibleItems.map((item) => (
              <LiveFeedCard key={item.id} item={item} onDismiss={handleDismiss} />
            ))}
          </div>
        )}
      </div>

      {/* Contextual Right Rail (Real Data Only) */}
      <aside aria-label="Community highlights" className="hidden flex-col gap-4 xl:flex">
        <Card glass padding="md" className="flex flex-col gap-3">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
            <TrendingUp className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
            Topic Collections
          </h2>
          <div className="flex flex-col gap-1.5">
            {TOPIC_COLLECTIONS.slice(0, 5).map((t) => (
              <Link
                key={t.slug}
                to={`/categories/${t.slug}`}
                className="flex items-center gap-2.5 rounded-[var(--radius-sm)] p-1.5 transition-colors hover:bg-white/80"
              >
                <img
                  src={t.image}
                  alt=""
                  aria-hidden="true"
                  className="h-8 w-8 rounded-[8px] object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[var(--color-text-primary)]">
                    {t.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--color-text-muted)]">{t.subtitle}</p>
                </div>
              </Link>
            ))}
          </div>
        </Card>

        <Card glass padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <Users className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
              Recent Members
            </h2>
            <Link
              to={ROUTES.LEADERBOARD}
              className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
            >
              View
            </Link>
          </div>
          {contributors.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nothing here yet. Check back later.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {contributors.map((member) => (
                <Link
                  key={member.id}
                  to={`/profile/${member.username}`}
                  className="flex items-center gap-2.5 rounded-[var(--radius-sm)] p-1.5 transition-colors hover:bg-white/80"
                >
                  <Avatar
                    name={member.display_name || member.username}
                    src={member.avatar_url ?? undefined}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--color-text-primary)]">
                      {member.display_name || member.username}
                    </p>
                    <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                      @{member.username}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </aside>
    </PageReveal>
  );
}

const EXPLORE_SORTS: readonly { value: FeedMode; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'trending', label: 'Trending' },
  { value: 'most_helpful', label: 'Most Helpful' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'latest', label: 'Latest' },
];

export function ExplorePage() {
  const configured = envConfig.isSupabaseConfigured;
  const [query, setQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [sort, setSort] = useState<FeedMode>('recommended');
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void categoryService.listActive().then((res) => {
      if (!active) return;
      if (res.ok) setCategories(res.data);
    });
    return () => {
      active = false;
    };
  }, [configured]);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void recommendationService
      .getFeed({ mode: sort, categorySlug: selectedSlug, limit: 24 })
      .then((res) => {
        if (!active) return;
        setItems(res.ok ? res.data : []);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [configured, sort, selectedSlug]);

  const filtered = query.trim()
    ? items.filter((p) => {
        const q = query.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category_name.toLowerCase().includes(q)
        );
      })
    : items;

  return (
    <PageReveal className="mx-auto flex w-full max-w-[1260px] flex-col gap-8">
      <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white shadow-[var(--shadow-md)]">
        <div className="grid items-center md:grid-cols-[1.1fr_0.9fr]">
          <div className="p-6 sm:p-8 lg:p-10">
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
              Explore
            </p>
            <h1 className="cs-page-title mt-1.5 text-[var(--color-text-primary)]">
              Discover real problems &amp; solutions.
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Browse active categories powered by your live database and rank results using real community signals.
            </p>
            <div className="mt-5 max-w-md">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Filter visible discussions..."
              />
            </div>
          </div>
          <div className="hidden aspect-[16/10] overflow-hidden md:block md:h-full md:aspect-auto">
            <img
              src={EDITORIAL_IMAGES.science}
              alt="Optical prisms and research notebooks on a sunlit workbench"
              fetchPriority="high"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Categories
          </h2>
          {selectedSlug && (
            <button
              type="button"
              onClick={() => setSelectedSlug(null)}
              className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {(categories.length > 0
            ? categories.map((c) => ({ slug: c.slug, name: c.name, image: getTopicImage(c.slug) }))
            : TOPIC_COLLECTIONS.map((t) => ({ slug: t.slug, name: t.name, image: t.image }))
          ).map((topic) => {
            const active = selectedSlug === topic.slug;
            return (
              <button
                key={topic.slug}
                type="button"
                onClick={() => setSelectedSlug(active ? null : topic.slug)}
                aria-pressed={active}
                className={cn(
                  'group relative overflow-hidden rounded-[var(--radius-lg)] border text-left transition-all cursor-pointer active:scale-[0.98]',
                  active
                    ? 'border-[var(--color-accent-blue)] ring-2 ring-[var(--color-accent-blue)]/20 shadow-[var(--shadow-md)]'
                    : 'border-white/90 shadow-[var(--shadow-xs)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]',
                )}
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[var(--color-bg-ice)]">
                  <img
                    src={topic.image}
                    alt={topic.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/72 via-[#0d1526]/12 to-transparent" />
                  <span className="absolute bottom-2.5 left-3 text-sm font-semibold text-white">
                    {topic.name}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            options={EXPLORE_SORTS}
            value={sort}
            onChange={setSort}
            ariaLabel="Explore ranking modes"
          />
          <Link
            to={ROUTES.PROBLEMS_CREATE}
            className="cs-btn-primary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ask the Crowd</span>
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-56 rounded-[var(--radius-xl)]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            image={EDITORIAL_IMAGES.urban}
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="Nothing here yet. Check back later."
            description="No posts exist in this category yet. Start the first discussion to help the community."
            action={
              <Link
                to={ROUTES.PROBLEMS_CREATE}
                className="cs-btn-primary inline-flex h-10 items-center rounded-full px-5 text-sm font-medium"
              >
                Ask the Crowd
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filtered.map((item) => (
              <LiveFeedCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>
    </PageReveal>
  );
}

export function SearchPage() {
  const configured = envConfig.isSupabaseConfigured;
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [results, setResults] = useState<Array<{ id: string; title: string; description: string; status: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!configured || !q) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void searchService.searchProblems({ query: q, limit: 25 }).then((res) => {
        if (!active) return;
        setResults(res.ok ? res.data : []);
        setLoading(false);
        setSearched(true);
      });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [configured, query]);

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div>
        <h1 className="cs-page-title text-[var(--color-text-primary)]">Search Crowd Solve</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Full-text database search across published problems and discussions.
        </p>
      </div>

      <Card glass padding="md">
        <SearchBar
          value={query}
          onChange={(v) => {
            setQuery(v);
            setParams(v ? { q: v } : {});
          }}
          placeholder="Search published problems..."
        />
      </Card>

      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-20 rounded-[var(--radius-lg)]" />
          ))}
        </div>
      ) : !query.trim() ? (
        <EmptyState
          image={EDITORIAL_IMAGES.design}
          icon={<Search className="h-5 w-5" aria-hidden="true" />}
          title="Search real community posts"
          description="Type a keyword above to search live problems stored in Supabase."
        />
      ) : searched && results.length === 0 ? (
        <EmptyState
          image={EDITORIAL_IMAGES.design}
          icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
          title="Nothing here yet. Check back later."
          description={`No published problems matched "${query.trim()}".`}
          action={
            <Link
              to={ROUTES.PROBLEMS_CREATE}
              className="cs-btn-primary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium"
            >
              Ask the Crowd <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {results.map((item) => (
            <Card key={item.id} interactive padding="md">
              <Link to={`/problems/${item.id}`} className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]">
                    {item.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                    {item.description}
                  </p>
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    {new Date(item.created_at).toLocaleDateString()}
                  </p>
                </div>
                <Badge tone={item.status === 'solved' ? 'green' : 'blue'} className="shrink-0 capitalize">
                  {item.status.replace('_', ' ')}
                </Badge>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </PageReveal>
  );
}
