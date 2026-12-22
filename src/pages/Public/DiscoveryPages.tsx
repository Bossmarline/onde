import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Compass,
  HelpCircle,
  ShieldCheck,
} from 'lucide-react';
import { ROUTES } from '@/constants';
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
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Home', to: ROUTES.LANDING }, { label: 'Categories' }]} />
      <div>
        <h1 className="text-3xl font-semibold text-[var(--color-text-primary)]">Categories</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Browse data-driven problem domains across CrowdSolve. Select any category to explore
          related challenges and proposed solutions.
        </p>
      </div>

      <div className="max-w-md">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Filter categories..."
          ariaLabel="Filter categories"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((cat) => {
          const slug = toSlug(cat.name);
          const count = FIXTURE_PROBLEMS.filter((p) => p.category === cat.name).length;
          return (
            <Link key={cat.name} to={`/categories/${slug}`} className="group">
              <Card interactive padding="md" className="flex h-full flex-col gap-3">
                <div className="flex items-center justify-between">
                  <Badge tone={cat.accent === 'green' ? 'green' : cat.accent === 'cream' ? 'amber' : cat.accent === 'coral' ? 'rose' : 'blue'}>
                    {cat.name}
                  </Badge>
                  <ArrowRight
                    className="h-4 w-4 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-accent-blue)]"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Explore real-world problems, solutions, and discussions in {cat.name}.
                </p>
                <p className="mt-auto text-xs font-medium text-[var(--color-text-muted)]">
                  {count} preview {count === 1 ? 'problem' : 'problems'}
                </p>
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
      <div>
        <Badge tone="blue" className="mb-2">
          Category
        </Badge>
        <h1 className="text-3xl font-semibold text-[var(--color-text-primary)]">{matched.name}</h1>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          Community-submitted problems and practical solutions scoped to {matched.name}.
        </p>
      </div>
      <FixtureNotice />
      {problems.length > 0 ? (
        <div className="flex flex-col gap-4">
          {problems.map((p) => (
            <ProblemCard key={p.id} problem={p} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Compass className="h-5 w-5" aria-hidden="true" />}
          title={`No preview problems in ${matched.name} yet`}
          description="Live community submissions will populate this category once Stage 04 backend integration is active."
        />
      )}
    </PageReveal>
  );
}

const FAQ_ITEMS = [
  {
    q: 'Is CrowdSolve free to use?',
    a: 'Yes. CrowdSolve is designed to stay free for community members, students, researchers, and builders.',
  },
  {
    q: 'Does CrowdSolve use AI APIs to generate solutions?',
    a: 'No. Every problem statement, discussion, and solution comes from real human contributors. CrowdSolve intentionally avoids AI APIs.',
  },
  {
    q: 'Why do pages currently show a preview fixture notice?',
    a: 'Stage 03 focuses exclusively on the frontend UI, navigation, validation, and user experience. Real database persistence and authentication connect in Stage 04 via Supabase.',
  },
  {
    q: 'What makes a great problem statement?',
    a: 'Include clear context, who is affected, real constraints (cost, time, location), what has already been tried, and what a good outcome looks like.',
  },
  {
    q: 'How will moderation and reporting work?',
    a: 'Community members will be able to report spam or abusive content directly. All moderation actions will be tracked in an immutable audit log once the backend is connected.',
  },
];

export function FaqPage() {
  const [query, setQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const items = FAQ_ITEMS.filter(
    (item) =>
      !query.trim() ||
      item.q.toLowerCase().includes(query.toLowerCase()) ||
      item.a.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Breadcrumbs items={[{ label: 'Home', to: ROUTES.LANDING }, { label: 'FAQ' }]} />
      <div>
        <h1 className="text-3xl font-semibold text-[var(--color-text-primary)]">
          Frequently Asked Questions
        </h1>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          Clear answers about CrowdSolve&apos;s mission, roadmap, and community approach.
        </p>
      </div>

      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder="Search FAQ..."
        ariaLabel="Search frequently asked questions"
      />

      {items.length > 0 ? (
        <Card padding="none" className="divide-y divide-[var(--color-border-subtle)] overflow-hidden">
          {items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]/60 cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform',
                      isOpen && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="px-5 pb-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </Card>
      ) : (
        <EmptyState
          icon={<HelpCircle className="h-5 w-5" aria-hidden="true" />}
          title="No matching FAQ items"
          description="Try another keyword or clear your search."
        />
      )}
    </PageReveal>
  );
}

const GUIDELINES = [
  {
    title: 'Lead with clarity and context',
    body: 'Describe the real-world problem carefully, including constraints, affected people, and what has already been attempted.',
  },
  {
    title: 'Be constructive and respectful',
    body: 'Critique ideas and trade-offs thoughtfully — never attack individuals, backgrounds, or experience levels.',
  },
  {
    title: 'Share verifiable references',
    body: 'When citing costs, standards, or public data, include sources so others can verify and build upon your work.',
  },
  {
    title: 'No spam, self-promotion, or misleading claims',
    body: 'Focus on genuinely helpful solutions rather than promotional links or unverified hype.',
  },
  {
    title: 'Protect privacy and safety',
    body: 'Never publish private personal information, credentials, or sensitive documents in public problems or comments.',
  },
];

export function GuidelinesPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Breadcrumbs
        items={[{ label: 'Home', to: ROUTES.LANDING }, { label: 'Community Guidelines' }]}
      />
      <div>
        <h1 className="text-3xl font-semibold text-[var(--color-text-primary)]">
          Community Guidelines
        </h1>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          Shared norms keeping CrowdSolve welcoming, practical, and trustworthy.
        </p>
      </div>

      <Alert tone="info" title="Draft community policy">
        These guidelines outline expected participation norms. Reporting and enforcement workflows
        connect in future backend stages.
      </Alert>

      <div className="flex flex-col gap-3">
        {GUIDELINES.map((g, idx) => (
          <Card key={g.title} padding="md" className="flex items-start gap-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                {idx + 1}. {g.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {g.body}
              </p>
            </div>
          </Card>
        ))}
      </div>
    </PageReveal>
  );
}
