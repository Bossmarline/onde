import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { envConfig } from '@/lib/supabase';
import { problemService } from '@/services';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui';
import { PageReveal } from '@/components/common';

const TOPIC_AREAS = [
  { name: 'Technology', slug: 'technology', description: 'Systems, infrastructure, and everyday software challenges.' },
  { name: 'Programming', slug: 'programming', description: 'Debugging, architecture, APIs, and code quality.' },
  { name: 'Education', slug: 'education', description: 'Learning tools, curricula, and accessible instruction.' },
  { name: 'Science', slug: 'science', description: 'Research workflows, data literacy, and lab problems.' },
  { name: 'Business', slug: 'business', description: 'Operations, pricing, logistics, and customer workflows.' },
  { name: 'Startups', slug: 'startups', description: 'Early-stage validation, distribution, and product focus.' },
  { name: 'Design', slug: 'design', description: 'Usability, accessibility, information hierarchy, and craft.' },
  { name: 'Productivity', slug: 'productivity', description: 'Focused workflows, documentation, and team coordination.' },
  { name: 'Community', slug: 'community', description: 'Local initiatives, moderation, and public participation.' },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Publish a problem',
    description:
      'Describe a real issue with context, constraints, and what a useful outcome looks like.',
  },
  {
    step: '02',
    title: 'Contribute a solution',
    description:
      'Share practical proposals, references, and step-by-step plans others can evaluate and build on.',
  },
  {
    step: '03',
    title: 'Discuss in the open',
    description:
      'Refine trade-offs in structured comment threads without burying key details.',
  },
  {
    step: '04',
    title: 'Accept what works',
    description:
      'Problem authors mark the accepted solution so future readers find verified answers first.',
  },
] as const;

const PRINCIPLES = [
  {
    icon: Search,
    title: 'Structured discovery',
    description: 'Browse by category, tag, and resolution status instead of an endless feed.',
  },
  {
    icon: MessageSquare,
    title: 'Focused threads',
    description: 'Keep proposals separate from discussion so solutions stay easy to compare.',
  },
  {
    icon: CheckCircle2,
    title: 'Clear outcomes',
    description: 'Every problem tracks whether it is open, in progress, or solved.',
  },
  {
    icon: ShieldCheck,
    title: 'Protected moderation',
    description: 'Role-based access control and row-level security protect community data.',
  },
] as const;

interface LiveProblemRow {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

export function LandingPage() {
  const configured = envConfig.isSupabaseConfigured;
  const [recentProblems, setRecentProblems] = useState<LiveProblemRow[]>([]);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void problemService.listProblems({ limit: 5 }).then((res) => {
      if (!active) return;
      if (res.ok) setRecentProblems(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [configured]);

  return (
    <PageReveal className="flex flex-col gap-12 sm:gap-16">
      {/* 1. Hero Section */}
      <section className="mx-auto flex w-full max-w-3xl flex-col items-start gap-5 pt-4 sm:pt-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-white px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent-blue)]" aria-hidden="true" />
          Community-powered problem solving
        </div>

        <h1 className="text-[2rem] font-semibold leading-[1.15] tracking-[-0.03em] text-[var(--color-text-primary)] sm:text-[2.75rem]">
          Ask a question. Share what you know. Solve problems together.
        </h1>

        <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--color-text-secondary)] sm:text-[17px]">
          CrowdSolve is a free, structured workspace for publishing real-world problems,
          comparing practical solutions, and collaborating on meaningful outcomes.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to={ROUTES.PROBLEMS}
            className="cs-btn-primary inline-flex h-10 items-center gap-2 rounded-[var(--radius-sm)] px-4 text-sm font-medium transition-colors"
          >
            <span>Browse Problems</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to={ROUTES.REGISTER}
            className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
          >
            Create Account
          </Link>
        </div>
      </section>

      {/* 2. Live Recent Problems (Honest Empty State when unconnected or empty) */}
      <section aria-labelledby="recent-problems-heading" className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-3">
          <div>
            <h2
              id="recent-problems-heading"
              className="text-lg font-semibold text-[var(--color-text-primary)]"
            >
              Recent problems
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
              {configured
                ? 'Latest published entries from the database.'
                : 'Connect Supabase to display live community submissions here.'}
            </p>
          </div>
          <Link
            to={ROUTES.PROBLEMS_CREATE}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-white px-3 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Post problem</span>
          </Link>
        </div>

        {loading ? (
          <div className="flex flex-col gap-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-[var(--radius-md)]" />
            ))}
          </div>
        ) : recentProblems.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="h-5 w-5" aria-hidden="true" />}
            title={configured ? 'No published problems yet' : 'Live database not connected yet'}
            description={
              configured
                ? 'Be the first to publish a real-world problem and invite solutions from the community.'
                : 'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to load live problems, solutions, and discussions.'
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link
                  to={ROUTES.EXPLORE}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-ice)]"
                >
                  Explore interface
                </Link>
                <Link
                  to={ROUTES.PROBLEMS_CREATE}
                  className="cs-btn-primary inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-3.5 text-xs font-medium"
                >
                  Draft a problem
                </Link>
              </div>
            }
          />
        ) : (
          <Card padding="none" className="divide-y divide-[var(--color-border-subtle)] overflow-hidden">
            {recentProblems.map((problem) => (
              <Link
                key={problem.id}
                to={`/problems/${problem.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--color-bg-canvas)]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                    {problem.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                    {new Date(problem.created_at).toLocaleDateString()}
                  </p>
                </div>
                <Badge tone={problem.status === 'solved' ? 'green' : 'blue'} className="capitalize">
                  {problem.status.replace('_', ' ')}
                </Badge>
              </Link>
            ))}
          </Card>
        )}
      </section>

      {/* 3. How It Works */}
      <section aria-labelledby="how-it-works-heading" className="flex flex-col gap-5">
        <div className="border-b border-[var(--color-border-subtle)] pb-3">
          <h2
            id="how-it-works-heading"
            className="text-lg font-semibold text-[var(--color-text-primary)]"
          >
            How it works
          </h2>
          <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
            A clear workflow from initial question to accepted solution.
          </p>
        </div>

        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => (
            <li key={item.step} className="flex flex-col gap-2">
              <span className="font-mono text-xs font-medium text-[var(--color-text-muted)]">
                {item.step}
              </span>
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                {item.title}
              </h3>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {item.description}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Categories Index */}
      <section aria-labelledby="categories-heading" className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-3">
          <div>
            <h2
              id="categories-heading"
              className="text-lg font-semibold text-[var(--color-text-primary)]"
            >
              Topic areas
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
              Organized subjects ready for community problems and proposals.
            </p>
          </div>
          <Link
            to={ROUTES.CATEGORIES}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
          >
            All categories
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {TOPIC_AREAS.map((category) => (
            <Link
              key={category.slug}
              to={`/categories/${category.slug}`}
              className="cs-surface flex flex-col gap-1 rounded-[var(--radius-md)] p-4 transition-colors hover:bg-[var(--color-bg-ice)]/60"
            >
              <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                {category.name}
              </span>
              <span className="line-clamp-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {category.description}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Principles Grid */}
      <section
        aria-labelledby="principles-heading"
        className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-white p-6 sm:p-8"
      >
        <h2
          id="principles-heading"
          className="mb-6 text-lg font-semibold text-[var(--color-text-primary)]"
        >
          Built for clarity and trust
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PRINCIPLES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex flex-col gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-bg-ice)] text-[var(--color-text-primary)]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Simple Closing CTA */}
      <section className="flex flex-col items-start justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-8 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Ready to contribute?
          </h2>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            Join with email or Google to publish problems and propose solutions.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to={ROUTES.COMMUNITIES}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3.5 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-ice)]"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Communities</span>
          </Link>
          <Link
            to={ROUTES.REGISTER}
            className="cs-btn-primary inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-4 text-sm font-medium"
          >
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </PageReveal>
  );
}
