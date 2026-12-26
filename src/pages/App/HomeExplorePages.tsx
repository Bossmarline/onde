import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Compass,
  Lightbulb,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  EDITORIAL_IMAGES,
  ROUTES,
  TOPIC_COLLECTIONS,
} from '@/constants';
import {
  CATEGORIES,
  FIXTURE_CHALLENGES,
  FIXTURE_COMMUNITIES,
  FIXTURE_DISCUSSIONS,
  FIXTURE_PROBLEMS,
  FIXTURE_SOLUTIONS,
  FIXTURE_USERS,
} from '@/data/fixtures';
import { useAppState } from '@/app/providers/AppStateContext';
import {
  Badge,
  Card,
  CategoryBadge,
  EmptyState,
  SearchBar,
  Tabs,
} from '@/components/ui';
import {
  ChallengeCard,
  CommunityCard,
  ContributorCard,
  ProblemCard,
  SolutionCard,
} from '@/components/domain';
import {
  FixtureNotice,
  MagneticWrap,
  PageReveal,
} from '@/components/common';
import { cn } from '@/lib/utilities';

const FEED_TABS = [
  { value: 'for-you', label: 'For You' },
  { value: 'trending', label: 'Trending' },
  { value: 'latest', label: 'Latest' },
  { value: 'unsolved', label: 'Unsolved' },
  { value: 'following', label: 'Following' },
] as const;

type FeedTab = (typeof FEED_TABS)[number]['value'];

export function HomePage() {
  const [tab, setTab] = useState<FeedTab>('for-you');
  const [query, setQuery] = useState('');

  const filteredProblems = useMemo(() => {
    let list = [...FIXTURE_PROBLEMS];
    if (tab === 'unsolved') {
      list = list.filter((p) => p.status !== 'solved');
    } else if (tab === 'trending') {
      list.sort((a, b) => b.votesCount - a.votesCount);
    } else if (tab === 'following') {
      list = list.slice(0, 3);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [tab, query]);

  return (
    <PageReveal className="mx-auto grid w-full max-w-[1260px] gap-6 xl:grid-cols-[minmax(0,1fr)_316px]">
      <div className="flex min-w-0 flex-col gap-5">
        {/* Editorial Welcome Header Card */}
        <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white shadow-[var(--shadow-sm)]">
          <div className="grid items-center gap-4 sm:grid-cols-[1.15fr_0.85fr]">
            <div className="p-6 sm:p-7">
              <Badge tone="blue" className="mb-3">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Community Feed
              </Badge>
              <h1 className="text-2xl font-semibold tracking-[-0.028em] text-[var(--color-text-primary)] sm:text-[28px]">
                Good to see you.
              </h1>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Catch up on visual problem threads, compare active proposals, or ask something new.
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

        {/* Scrollable Quick Visual Topic Chips */}
        <div className="cs-snap-rail no-scrollbar gap-2 pb-1">
          {TOPIC_COLLECTIONS.slice(0, 8).map((t) => (
            <Link
              key={t.slug}
              to={`/categories/${t.slug}`}
              className="cs-glass-pill group flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-xs font-medium text-[var(--color-text-primary)]"
            >
              <img
                src={t.image}
                alt=""
                aria-hidden="true"
                className="h-6 w-6 rounded-full object-cover"
              />
              <span>{t.name}</span>
            </Link>
          ))}
        </div>

        <FixtureNotice />

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Tabs
            options={FEED_TABS}
            value={tab}
            onChange={setTab}
            ariaLabel="Home feed filter"
            className="min-w-0 max-w-full"
          />
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Filter feed..."
            className="shrink-0 md:w-52"
          />
        </div>

        {/* Varied Post Feed Layouts */}
        {filteredProblems.length === 0 ? (
          <EmptyState
            image={EDITORIAL_IMAGES.heroStudio}
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No matching problems"
            description="Try a different keyword or switch back to the For You tab."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {filteredProblems.map((problem, index) => (
              <ProblemCard
                key={problem.id}
                problem={problem}
                variant={index === 0 ? 'feature' : index === 2 ? 'compact' : 'editorial'}
              />
            ))}
          </div>
        )}
      </div>

      {/* Contextual Floating Glass Right Rail */}
      <aside aria-label="Community highlights" className="hidden flex-col gap-4 xl:flex">
        <Card glass padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <TrendingUp className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Trending Discussions
            </h2>
          </div>
          <div className="flex flex-col gap-2.5">
            {FIXTURE_DISCUSSIONS.slice(0, 3).map((d) => (
              <Link
                key={d.id}
                to={ROUTES.DISCUSSIONS}
                className="group flex flex-col gap-0.5 rounded-[var(--radius-sm)] p-2 transition-colors hover:bg-white/80"
              >
                <span className="line-clamp-2 text-[13px] font-medium leading-snug text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-blue)]">
                  {d.title}
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  {d.topic} · {d.reactions} reactions
                </span>
              </Link>
            ))}
          </div>
        </Card>

        <Card glass padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Featured Communities
            </h2>
            <Link
              to={ROUTES.COMMUNITIES}
              className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
            >
              See all
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {FIXTURE_COMMUNITIES.slice(0, 3).map((c) => (
              <Link
                key={c.id}
                to={`/community/${c.id}`}
                className="flex items-center justify-between rounded-[var(--radius-sm)] p-2 transition-colors hover:bg-white/80"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[var(--color-text-primary)]">
                    {c.name}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {c.membersCount.toLocaleString()} members
                  </p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </Card>

        <Card glass padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Active Contributors
            </h2>
            <Link
              to={ROUTES.LEADERBOARD}
              className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
            >
              View
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {FIXTURE_USERS.slice(0, 3).map((u, idx) => (
              <ContributorCard key={u.id} user={u} rank={idx + 1} />
            ))}
          </div>
        </Card>
      </aside>
    </PageReveal>
  );
}

const EXPLORE_SORTS = [
  { value: 'helpful', label: 'Most Helpful' },
  { value: 'discussed', label: 'Most Discussed' },
  { value: 'unsolved', label: 'Unsolved' },
  { value: 'solved', label: 'Solved' },
] as const;

export function ExplorePage() {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sort, setSort] = useState<(typeof EXPLORE_SORTS)[number]['value']>('helpful');

  const filtered = useMemo(() => {
    let list = [...FIXTURE_PROBLEMS];
    if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category === selectedCategory);
    }
    if (sort === 'unsolved') {
      list = list.filter((p) => p.status !== 'solved');
    } else if (sort === 'solved') {
      list = list.filter((p) => p.status === 'solved');
    } else if (sort === 'discussed') {
      list.sort((a, b) => b.commentsCount - a.commentsCount);
    } else {
      list.sort((a, b) => b.votesCount - a.votesCount);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [query, selectedCategory, sort]);

  return (
    <PageReveal className="mx-auto flex w-full max-w-[1260px] flex-col gap-8">
      {/* Visual Hero Discovery Banner */}
      <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white shadow-[var(--shadow-md)]">
        <div className="grid items-center md:grid-cols-[1.1fr_0.9fr]">
          <div className="p-6 sm:p-8 lg:p-10">
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
              Explore
            </p>
            <h1 className="cs-page-title mt-1.5 text-[var(--color-text-primary)]">
              Discover ideas across every discipline.
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Browse curated visual collections, filter live challenges, and find communities tackling real-world questions.
            </p>
            <div className="mt-5 max-w-md">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Search problems, tags, or topics..."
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

      {/* Image-Based Category Grid */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Visual topic collections
          </h2>
          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {TOPIC_COLLECTIONS.map((topic) => {
            const active = selectedCategory === topic.name;
            return (
              <button
                key={topic.slug}
                type="button"
                onClick={() => setSelectedCategory(active ? 'All' : topic.name)}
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

      <FixtureNotice />

      {/* Filters & Results */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', ...CATEGORIES.slice(0, 6).map((c) => c.name)].map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    active
                      ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue)] text-white shadow-[0_4px_12px_rgba(0,98,245,0.22)]'
                      : 'border-[var(--color-border-subtle)] bg-white/85 text-[var(--color-text-secondary)] hover:bg-white',
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>
          <Tabs
            options={EXPLORE_SORTS}
            value={sort}
            onChange={setSort}
            ariaLabel="Sort discovered problems"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            image={EDITORIAL_IMAGES.urban}
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No problems in this filter"
            description="Select All categories or adjust your search query to explore more discussions."
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filtered.map((problem) => (
              <ProblemCard key={problem.id} problem={problem} />
            ))}
          </div>
        )}
      </section>

      {/* Featured Communities & Active Challenges */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--color-text-primary)]">
              <Users className="h-4.5 w-4.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Featured communities
            </h2>
            <Link to={ROUTES.COMMUNITIES} className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
              View all <ArrowRight className="inline h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIXTURE_COMMUNITIES.slice(0, 2).map((c) => (
              <CommunityCard key={c.id} community={c} />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--color-text-primary)]">
              <Sparkles className="h-4.5 w-4.5 text-[var(--color-accent-green)]" aria-hidden="true" />
              Open challenges
            </h2>
            <Link to={ROUTES.CHALLENGES} className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
              View all <ArrowRight className="inline h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIXTURE_CHALLENGES.slice(0, 2).map((ch) => (
              <ChallengeCard key={ch.id} challenge={ch} />
            ))}
          </div>
        </div>
      </section>
    </PageReveal>
  );
}

const SEARCH_TABS = [
  { value: 'all', label: 'All' },
  { value: 'problems', label: 'Problems' },
  { value: 'solutions', label: 'Solutions' },
  { value: 'communities', label: 'Communities' },
  { value: 'people', label: 'People' },
] as const;

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const initialQ = params.get('q') ?? '';
  const [query, setQuery] = useState(initialQ);
  const [tab, setTab] = useState<(typeof SEARCH_TABS)[number]['value']>('all');
  const { recentSearches, addRecentSearch, clearRecentSearches } = useAppState();

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const problems = FIXTURE_PROBLEMS.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    );
    const solutions = FIXTURE_SOLUTIONS.filter(
      (s) =>
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q),
    );
    const communities = FIXTURE_COMMUNITIES.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q),
    );
    const people = FIXTURE_USERS.filter(
      (u) =>
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.roleTitle.toLowerCase().includes(q),
    );
    return { problems, solutions, communities, people };
  }, [q]);

  const handleApplyTerm = (term: string) => {
    setQuery(term);
    setParams(term ? { q: term } : {});
    if (term.trim()) addRecentSearch(term.trim());
  };

  const totalCount =
    results.problems.length +
    results.solutions.length +
    results.communities.length +
    results.people.length;

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div>
        <h1 className="cs-page-title text-[var(--color-text-primary)]">Search Crowd Solve</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Find problems, step-by-step solutions, communities, and contributors in one place.
        </p>
      </div>

      <Card glass padding="md" className="flex flex-col gap-4">
        <SearchBar
          value={query}
          onChange={(v) => {
            setQuery(v);
            setParams(v ? { q: v } : {});
          }}
          placeholder="Search anything (e.g. rainwater, transit, solar)..."
        />

        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Recent:
            </span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handleApplyTerm(term)}
                className="cs-glass-pill rounded-full px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)] cursor-pointer"
              >
                {term}
              </button>
            ))}
            <button
              type="button"
              onClick={clearRecentSearches}
              className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Clear
            </button>
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs options={SEARCH_TABS} value={tab} onChange={setTab} ariaLabel="Search result categories" />
        <span className="text-xs font-medium text-[var(--color-text-muted)]">
          {totalCount} matches
        </span>
      </div>

      {totalCount === 0 ? (
        <EmptyState
          image={EDITORIAL_IMAGES.design}
          icon={<Search className="h-5 w-5" aria-hidden="true" />}
          title="No matches found"
          description="Try broader keywords or browse our visual topic collections on Explore."
          action={
            <Link
              to={ROUTES.EXPLORE}
              className="cs-btn-primary inline-flex h-9 items-center rounded-full px-4 text-xs font-medium"
            >
              Open Explore
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {(tab === 'all' || tab === 'problems') && results.problems.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Problems ({results.problems.length})
              </h2>
              <div className="flex flex-col gap-3">
                {results.problems.map((p) => (
                  <ProblemCard key={p.id} problem={p} variant="compact" />
                ))}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'solutions') && results.solutions.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
                <Lightbulb className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
                Solutions ({results.solutions.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {results.solutions.map((s) => (
                  <SolutionCard key={s.id} solution={s} />
                ))}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'communities') && results.communities.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Communities ({results.communities.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.communities.map((c) => (
                  <CommunityCard key={c.id} community={c} />
                ))}
              </div>
            </section>
          )}

          {(tab === 'all' || tab === 'people') && results.people.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                People ({results.people.length})
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {results.people.map((u) => (
                  <ContributorCard key={u.id} user={u} />
                ))}
              </div>
            </section>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            {CATEGORIES.slice(0, 6).map((c) => (
              <CategoryBadge key={c.name} category={c.name} />
            ))}
          </div>
        </div>
      )}
    </PageReveal>
  );
}
