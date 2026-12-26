import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ChevronDown, Compass, HelpCircle, ShieldCheck } from 'lucide-react';
import { EDITORIAL_IMAGES, ROUTES, getTopicImage } from '@/constants';
import { CATEGORIES, FIXTURE_PROBLEMS } from '@/data/fixtures';
import { Alert, Badge, Breadcrumbs, Card, EmptyState, SearchBar } from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';
import { ProblemCard } from '@/components/domain';
import { cn } from '@/lib/utilities';

function toSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function CategoriesPage() {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORIES.filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [query]);

  return (
    <PageReveal className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Home', to: ROUTES.LANDING }, { label: 'Categories' }]} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
            Directory
          </p>
          <h1 className="cs-page-title mt-1 text-[var(--color-text-primary)]">Categories</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Explore real-world problem domains backed by visual collections and structured community threads.
          </p>
        </div>
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Filter categories..."
          ariaLabel="Filter categories"
          className="w-full sm:w-64"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((cat) => {
          const slug = toSlug(cat.name);
          const count = FIXTURE_PROBLEMS.filter((p) => p.category === cat.name).length;
          return (
            <Link key={cat.name} to={`/categories/${slug}`} className="group">
              <Card interactive spotlight padding="none" className="flex h-full flex-col overflow-hidden rounded-[var(--radius-xl)]">
                <div className="relative aspect-[16/9] overflow-hidden bg-[var(--color-bg-ice)]">
                  <img
                    src={getTopicImage(cat.name)}
                    alt={cat.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/70 via-[#0d1526]/12 to-transparent" />
                  <span className="absolute bottom-3 left-4 text-lg font-semibold text-white">
                    {cat.name}
                  </span>
                  <span className="absolute top-3 right-3 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-primary)] backdrop-blur-md">
                    {count} threads
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 p-4">
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    Problems, blueprints &amp; discussions in {cat.name}.
                  </p>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--color-accent-blue)]"
                    aria-hidden="true"
                  />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </PageReveal>
  );
}

export function CategoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const matched =
    CATEGORIES.find((c) => toSlug(c.name) === slug) ?? {
      name: (slug ?? 'Category').replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
      count: 0,
      accent: 'blue' as const,
    };

  const problems = FIXTURE_PROBLEMS.filter(
    (p) => toSlug(p.category) === toSlug(matched.name),
  );

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: 'Home', to: ROUTES.LANDING },
          { label: 'Categories', to: ROUTES.CATEGORIES },
          { label: matched.name },
        ]}
      />

      <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 shadow-[var(--shadow-md)]">
        <div className="relative h-52 sm:h-60">
          <img
            src={getTopicImage(matched.name)}
            alt={matched.name}
            fetchPriority="high"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/78 via-[#0d1526]/25 to-transparent" />
          <div className="absolute inset-x-6 bottom-6 text-white">
            <Badge tone="blue" className="mb-2">Category Collection</Badge>
            <h1 className="cs-page-title !text-white">{matched.name}</h1>
            <p className="mt-1 max-w-xl text-sm text-white/85">
              Community-submitted problems and practical solutions scoped to {matched.name}.
            </p>
          </div>
        </div>
      </div>

      <FixtureNotice />

      {problems.length > 0 ? (
        <div className="flex flex-col gap-4">
          {problems.map((p) => (
            <ProblemCard key={p.id} problem={p} variant="feature" />
          ))}
        </div>
      ) : (
        <EmptyState
          image={getTopicImage(matched.name)}
          icon={<Compass className="h-5 w-5" aria-hidden="true" />}
          title={`No preview problems in ${matched.name} yet`}
          description="Be the first to start a discussion or propose a blueprint in this topic."
          action={
            <Link
              to={ROUTES.PROBLEMS_CREATE}
              className="cs-btn-primary inline-flex h-10 items-center rounded-full px-5 text-sm font-medium"
            >
              Ask the Crowd
            </Link>
          }
        />
      )}
    </PageReveal>
  );
}

const FAQ_ITEMS = [
  {
    q: 'Is Crowd Solve free to use?',
    a: 'Yes. Asking questions, sharing solutions, joining communities, and collaborating on open threads are completely free.',
  },
  {
    q: 'How are accepted solutions chosen?',
    a: 'The original problem author reviews proposed solutions and marks the approach that best solves the constraint. Accepted solutions appear clearly at the top.',
  },
  {
    q: 'Does Crowd Solve use AI to generate answers?',
    a: 'No. Every question, proposal, and review on Crowd Solve comes from real people collaborating in the open.',
  },
  {
    q: 'How is the Admin Console protected?',
    a: 'Administrative routes require server-verified role-based access control backed by PostgreSQL Row Level Security. Normal registrations always receive standard User access.',
  },
] as const;

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [query, setQuery] = useState('');

  const items = FAQ_ITEMS.filter(
    (item) =>
      !query.trim() ||
      item.q.toLowerCase().includes(query.toLowerCase()) ||
      item.a.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <Badge tone="blue" className="mb-2">
          <HelpCircle className="h-3 w-3" aria-hidden="true" />
          Help &amp; FAQ
        </Badge>
        <h1 className="cs-page-title text-[var(--color-text-primary)]">Frequently asked questions</h1>
        <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
          Quick answers about publishing problems, solutions, accounts, and safety.
        </p>
      </div>

      <SearchBar value={query} onChange={setQuery} placeholder="Search FAQ..." />

      <div className="flex flex-col gap-2.5">
        {items.map((item, idx) => {
          const open = openIdx === idx;
          return (
            <Card key={item.q} glass padding="none" className="overflow-hidden">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIdx(open ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--color-text-primary)] cursor-pointer"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform duration-200',
                    open && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>
              {open && (
                <div className="border-t border-[var(--color-border-subtle)] px-5 py-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {item.a}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="grid items-center sm:grid-cols-[0.42fr_0.58fr]">
          <img
            src={EDITORIAL_IMAGES.education}
            alt="Calm bright study library"
            loading="lazy"
            className="h-36 w-full object-cover sm:h-full"
          />
          <div className="p-5">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Still looking for help?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Read our community guidelines or post a question directly for other members.
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                to={ROUTES.GUIDELINES}
                className="cs-glass-pill inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium text-[var(--color-text-primary)]"
              >
                Guidelines
              </Link>
              <Link
                to={ROUTES.PROBLEMS_CREATE}
                className="cs-btn-primary inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium"
              >
                Ask the Crowd
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </PageReveal>
  );
}

export function GuidelinesPage() {
  const rules = [
    ['Lead with context', 'Share what you observed, constraints, and what you already tried so answers stay grounded.'],
    ['Critique ideas, not people', 'Disagree constructively with evidence, trade-offs, or clearer alternatives.'],
    ['Cite references', 'Link to real sources, measurements, or photos when proposing a solution.'],
    ['Report abuse early', 'Flag spam, harassment, or unsafe guidance so moderators can review it promptly.'],
  ] as const;

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Badge tone="green" className="w-fit">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Community Standards
        </Badge>
        <h1 className="cs-page-title text-[var(--color-text-primary)]">Community guidelines</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Crowd Solve stays useful when every thread prioritizes clarity, mutual respect, and verifiable thinking.
        </p>
      </div>

      <Alert tone="info">
        Moderators review reported items inside the protected console and record all decisions in append-only moderation logs.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2">
        {rules.map(([title, body], idx) => (
          <Card key={title} glass spotlight padding="md" className="flex flex-col gap-2">
            <span className="font-mono text-xs font-semibold text-[var(--color-accent-blue)]">
              0{idx + 1}
            </span>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title}</h2>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{body}</p>
          </Card>
        ))}
      </div>
    </PageReveal>
  );
}
