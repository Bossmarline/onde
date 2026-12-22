import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Flame, Plus, Sparkles, Trophy } from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  CATEGORIES,
  FIXTURE_CHALLENGES,
  FIXTURE_COMMUNITIES,
  FIXTURE_DISCUSSIONS,
  FIXTURE_PROBLEMS,
  FIXTURE_SOLUTIONS,
  FIXTURE_USERS,
} from '@/data/fixtures';
import { Badge, Card, EmptyState, SearchBar, Tabs } from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';
import {
  CommunityCard,
  ContributorCard,
  ProblemCard,
  SolutionCard,
} from '@/components/domain';

type HomeFeedTab = 'for_you' | 'trending' | 'latest' | 'unsolved' | 'following';

export function HomePage() {
  const [tab, setTab] = useState<HomeFeedTab>('for_you');
  const [query, setQuery] = useState('');

  const filteredProblems = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...FIXTURE_PROBLEMS];

    if (tab === 'trending') {
      list.sort((a, b) => b.votesCount - a.votesCount);
    } else if (tab === 'unsolved') {
      list = list.filter((p) => p.status !== 'solved');
    } else if (tab === 'following') {
      list = list.slice(0, 2);
    }

    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [tab, query]);

  return (
    <PageReveal className="mx-auto grid w-full max-w-[1280px] gap-6 xl:grid-cols-[minmax(0,1fr)_312px]">
      <div className="flex min-w-0 flex-col gap-5">
        {/* Welcome Banner */}
        <Card padding="md" className="glass-card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-[var(--color-text-primary)] sm:text-2xl">
              Welcome to CrowdSolve
            </h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Discover ideas. Share knowledge. Solve problems together.
            </p>
          </div>
          <Link
            to={ROUTES.CREATE_PROBLEM}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white shadow-[var(--shadow-xs)] transition-all hover:bg-[var(--color-accent-blue-hover)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Problem</span>
          </Link>
        </Card>

        <FixtureNotice />

        <div className="flex flex-col gap-3">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Filter feed by keyword, category, or tag..."
            ariaLabel="Filter home feed"
          />
          <Tabs
            ariaLabel="Home feed filter"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'for_you', label: 'For You' },
              { value: 'trending', label: 'Trending' },
              { value: 'latest', label: 'Latest' },
              { value: 'unsolved', label: 'Unsolved' },
              { value: 'following', label: 'Following' },
            ]}
          />
        </div>

        {filteredProblems.length > 0 ? (
          <div className="flex flex-col gap-4">
            {filteredProblems.map((problem) => (
              <ProblemCard key={problem.id} problem={problem} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No matching problems"
            description="Try a different keyword or switch back to another feed tab."
          />
        )}
      </div>

      {/* Optional Right Panel (Desktop XL) */}
      <aside aria-label="Community highlights" className="hidden flex-col gap-5 xl:flex">
        <Card padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <Flame className="h-4 w-4 text-[var(--color-accent-amber)]" aria-hidden="true" />
              Trending Problems
            </h2>
            <Link to={ROUTES.PROBLEMS} className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
              All
            </Link>
          </div>
          <ul className="flex flex-col gap-2.5">
            {FIXTURE_PROBLEMS.slice(0, 3).map((p) => (
              <li key={p.id}>
                <Link
                  to={`/problem/${p.id}`}
                  className="block rounded-[var(--radius-sm)] p-2 transition-colors hover:bg-[var(--color-bg-ice)]"
                >
                  <p className="line-clamp-2 text-xs font-medium leading-snug text-[var(--color-text-primary)]">
                    {p.title}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                    {p.votesCount} helpful · {p.solutionsCount} solutions
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Active Challenges
            </h2>
            <Link to={ROUTES.CHALLENGES} className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
              View
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {FIXTURE_CHALLENGES.filter((c) => c.status === 'active').map((c) => (
              <Link
                key={c.id}
                to={ROUTES.CHALLENGES}
                className="rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/65 p-3 transition-colors hover:border-[var(--color-accent-blue-border)]"
              >
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">{c.title}</p>
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  Ends {c.deadline} · {c.participants} joined
                </p>
              </Link>
            ))}
          </div>
        </Card>

        <Card padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <Trophy className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
              Top Contributors
            </h2>
            <Link to={ROUTES.LEADERBOARD} className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
              Ranks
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

export function ExplorePage() {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'solved'>('all');

  const problems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FIXTURE_PROBLEMS.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (statusFilter === 'open' && p.status === 'solved') return false;
      if (statusFilter === 'solved' && p.status !== 'solved') return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory, statusFilter]);

  return (
    <PageReveal className="mx-auto flex w-full max-w-[1160px] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)] sm:text-3xl">
          Explore CrowdSolve
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Discover problems, solutions, communities, and contributors across real-world domains.
        </p>
      </div>

      <FixtureNotice />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex-1">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Search problems, solutions, categories..."
            ariaLabel="Explore search"
          />
        </div>
        <Tabs
          ariaLabel="Status filter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Status' },
            { value: 'open', label: 'Unsolved' },
            { value: 'solved', label: 'Solved' },
          ]}
        />
      </div>

      {/* Category Filter Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {['All', ...CATEGORIES.map((c) => c.name)].map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-[var(--radius-full)] border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Recommended Problems ({problems.length})
          </h2>
          <Link to={ROUTES.PROBLEMS} className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
            View directory <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        {problems.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {problems.map((p) => (
              <ProblemCard key={p.id} problem={p} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No problems match your filters"
            description="Try selecting All categories or clearing the search field."
          />
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Featured Communities
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FIXTURE_COMMUNITIES.slice(0, 3).map((c) => (
            <CommunityCard key={c.id} community={c} />
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card padding="md" className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Trending Discussions
          </h2>
          {FIXTURE_DISCUSSIONS.map((d) => (
            <Link
              key={d.id}
              to={ROUTES.DISCUSSIONS}
              className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3 transition-colors hover:border-[var(--color-accent-blue-border)]"
            >
              <Badge tone="blue" className="mb-1.5">
                {d.topic}
              </Badge>
              <p className="text-sm font-medium text-[var(--color-text-primary)]">{d.title}</p>
            </Link>
          ))}
        </Card>
        <Card padding="md" className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Discover Contributors
          </h2>
          <div className="flex flex-col gap-2">
            {FIXTURE_USERS.map((u, idx) => (
              <ContributorCard key={u.id} user={u} rank={idx + 1} />
            ))}
          </div>
        </Card>
      </section>
    </PageReveal>
  );
}

export function SearchPage() {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'problems' | 'solutions' | 'communities'>('problems');

  const q = query.trim().toLowerCase();
  const matchedProblems = FIXTURE_PROBLEMS.filter(
    (p) => !q || p.title.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q),
  );
  const matchedSolutions = FIXTURE_SOLUTIONS.filter(
    (s) => !q || s.title.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q),
  );
  const matchedCommunities = FIXTURE_COMMUNITIES.filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
  );

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Search</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Unified search interface across local preview fixtures. PostgreSQL full-text search
          connects in a future backend phase.
        </p>
      </div>
      <SearchBar value={query} onChange={setQuery} ariaLabel="Unified search" />
      <Tabs
        ariaLabel="Search scope"
        value={scope}
        onChange={setScope}
        options={[
          { value: 'problems', label: 'Problems', count: matchedProblems.length },
          { value: 'solutions', label: 'Solutions', count: matchedSolutions.length },
          { value: 'communities', label: 'Communities', count: matchedCommunities.length },
        ]}
      />
      <div className="flex flex-col gap-4">
        {scope === 'problems' && matchedProblems.map((p) => <ProblemCard key={p.id} problem={p} />)}
        {scope === 'solutions' && matchedSolutions.map((s) => <SolutionCard key={s.id} solution={s} />)}
        {scope === 'communities' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {matchedCommunities.map((c) => (
              <CommunityCard key={c.id} community={c} />
            ))}
          </div>
        )}
      </div>
    </PageReveal>
  );
}
