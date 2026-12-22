import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  Compass,
  Handshake,
  Lightbulb,
  MessagesSquare,
  Search,
  Sparkles,
  Users,
  Wrench,
  Leaf,
  Sprout,
  Palette,
  Rocket,
  Coffee,
  GraduationCap,
  Briefcase,
  FlaskConical,
  Cpu,
  CheckCircle2,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { CATEGORIES, FIXTURE_PROBLEMS } from '@/data/fixtures';
import { Badge, Card, CategoryBadge, StatusBadge, Tabs } from '@/components/ui';
import { LIQUID_EASE, ScrollReveal } from '@/components/common';

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: Search,
    title: 'Discover a Problem',
    description:
      'Find clearly scoped real-world challenges across technology, environment, education, and daily life.',
  },
  {
    step: '02',
    icon: Lightbulb,
    title: 'Share Your Knowledge',
    description:
      'Propose practical solutions, references, diagrams, or trade-offs that move the conversation forward.',
  },
  {
    step: '03',
    icon: Handshake,
    title: 'Collaborate with Others',
    description:
      'Discuss approaches in threads, refine drafts together, and form teams around promising ideas.',
  },
  {
    step: '04',
    icon: CheckCircle2,
    title: 'Create a Solution',
    description:
      'Turn accepted answers into shareable playbooks, open projects, and measurable outcomes.',
  },
];

const CATEGORY_ICONS: Record<string, typeof Cpu> = {
  Technology: Cpu,
  Education: GraduationCap,
  Business: Briefcase,
  Science: FlaskConical,
  Engineering: Wrench,
  Environment: Leaf,
  Agriculture: Sprout,
  Design: Palette,
  Startups: Rocket,
  'Daily Life': Coffee,
};

const FEATURES = [
  {
    icon: Lightbulb,
    title: 'Community Solutions',
    description: 'Structured answers with peer comparison and clear accepted-solution markers.',
  },
  {
    icon: Users,
    title: 'Expert Contributions',
    description: 'Practitioners, students, and researchers contribute side by side on equal footing.',
  },
  {
    icon: Handshake,
    title: 'Team Collaboration',
    description: 'Spin promising ideas into shared workspaces with open roles and tracked tasks.',
  },
  {
    icon: Sparkles,
    title: 'Open Challenges',
    description: 'Time-bound problem-solving sprints rallying communities around urgent goals.',
  },
  {
    icon: BookOpen,
    title: 'Knowledge Sharing',
    description: 'Threaded discussions and searchable playbooks that stay accessible to everyone.',
  },
  {
    icon: Award,
    title: 'Recognition System',
    description: 'Fair points and badges celebrating helpfulness and verified problem solving.',
  },
];

export function LandingPage() {
  const [previewTab, setPreviewTab] = useState<'all' | 'solved'>('all');
  const previewProblems =
    previewTab === 'solved'
      ? FIXTURE_PROBLEMS.filter((p) => p.status === 'solved')
      : FIXTURE_PROBLEMS.slice(0, 2);

  return (
    <div className="relative flex flex-col gap-20 sm:gap-28">
      {/* Subtle Ambient Liquid-Light Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-[34rem] overflow-hidden"
      >
        <div className="liquid-orb absolute top-4 left-[8%] h-72 w-72 rounded-full bg-[var(--color-sky-blue)]/32 blur-3xl" />
        <div className="liquid-orb-slow absolute top-14 right-[10%] h-80 w-80 rounded-full bg-[var(--color-soft-green)]/35 blur-3xl" />
        <div className="liquid-orb absolute bottom-4 left-[42%] h-56 w-56 rounded-full bg-[var(--color-light-blue)]/55 blur-3xl" />
      </div>

      {/* SECTION 1 — HERO */}
      <section className="mx-auto flex w-full max-w-5xl flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: LIQUID_EASE }}
          className="flex flex-col items-center"
        >
          <Badge tone="blue" className="mb-5">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Don&apos;t Just Scroll. Solve Something.
          </Badge>

          <h1 className="max-w-3xl text-4xl font-semibold tracking-[-0.035em] text-[var(--color-text-primary)] sm:text-5xl lg:text-[3.75rem] lg:leading-[1.06]">
            Big Problems Deserve{' '}
            <span className="text-[var(--color-accent-blue)]">Collective Thinking.</span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--color-text-secondary)] sm:text-lg">
            Discover problems, share solutions and collaborate with people who want to make a
            difference.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={ROUTES.PROBLEMS}
              className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-5 text-sm font-medium text-white shadow-[var(--shadow-sm)] transition-all hover:bg-[var(--color-accent-blue-hover)] active:scale-[0.98]"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Explore Problems</span>
            </Link>
            <Link
              to={ROUTES.REGISTER}
              className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/90 px-5 text-sm font-medium text-[var(--color-text-primary)] shadow-[var(--shadow-xs)] backdrop-blur-sm transition-all hover:bg-[var(--color-bg-ice)] active:scale-[0.98]"
            >
              <span>Join the Community</span>
              <ArrowRight className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
            </Link>
          </div>
        </motion.div>

        {/* Glass Product Interface Preview */}
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.12, ease: LIQUID_EASE }}
          className="glass-card mt-12 w-full rounded-[var(--radius-xl)] p-4 text-left sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-4">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ffd9d2]" />
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ffe8c2]" />
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#bdeccf]" />
              <span className="ml-2 text-xs font-medium text-[var(--color-text-muted)]">
                CrowdSolve Workspace · Interface Preview (Fixtures)
              </span>
            </div>
            <Tabs
              ariaLabel="Preview feed filter"
              value={previewTab}
              onChange={setPreviewTab}
              options={[
                { value: 'all', label: 'Trending' },
                { value: 'solved', label: 'Solved' },
              ]}
            />
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {previewProblems.map((item) => (
              <Link
                key={item.id}
                to={`/problem/${item.id}`}
                className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/95 p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--color-accent-blue-border)] hover:shadow-[var(--shadow-sm)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CategoryBadge category={item.category} />
                  <StatusBadge status={item.status} />
                </div>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {item.title}
                </p>
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.summary}
                </p>
                <div className="mt-auto flex items-center gap-3 pt-2 text-[11px] font-medium text-[var(--color-text-muted)]">
                  <span>{item.solutionsCount} solutions</span>
                  <span>·</span>
                  <span>{item.commentsCount} comments</span>
                  <span>·</span>
                  <span>{item.votesCount} helpful</span>
                </div>
              </Link>
            ))}
          </div>
        </motion.div>
      </section>

      {/* SECTION 2 — HOW IT WORKS */}
      <ScrollReveal>
        <section aria-labelledby="how-heading" className="flex flex-col gap-8">
          <div className="flex flex-col gap-2 text-center">
            <Badge tone="teal" className="mx-auto">
              How It Works
            </Badge>
            <h2
              id="how-heading"
              className="text-2xl font-semibold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-3xl"
            >
              From observation to working outcome
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.step} interactive padding="md" className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--color-text-muted)]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {item.description}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* SECTION 3 — EXPLORE CATEGORIES */}
      <ScrollReveal>
        <section aria-labelledby="categories-heading" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="categories-heading"
                className="text-2xl font-semibold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-3xl"
              >
                Explore Categories
              </h2>
              <p className="mt-1.5 text-sm text-[var(--color-text-secondary)] sm:text-[15px]">
                Find problems matching your curiosity, craft, or lived experience.
              </p>
            </div>
            <Link
              to={ROUTES.EXPLORE}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-accent-blue)] hover:underline"
            >
              Browse all <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.name] ?? Compass;
              return (
                <Link
                  key={cat.name}
                  to={ROUTES.EXPLORE}
                  className="group flex flex-col gap-2.5 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 shadow-[var(--shadow-xs)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-accent-blue-border)] hover:shadow-[var(--shadow-sm)]"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-bg-ice)] text-[var(--color-accent-blue)] transition-colors group-hover:bg-[var(--color-light-blue)]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {cat.name}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">Explore topic</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* SECTION 4 — FEATURE HIGHLIGHTS */}
      <ScrollReveal>
        <section aria-labelledby="features-heading" className="flex flex-col gap-6">
          <div className="max-w-2xl">
            <h2
              id="features-heading"
              className="text-2xl font-semibold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-3xl"
            >
              Built for calm, high-signal collaboration
            </h2>
            <p className="mt-1.5 text-sm text-[var(--color-text-secondary)] sm:text-[15px]">
              Every workflow is designed to reward clarity and practical outcomes instead of noise.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} padding="md" className="flex flex-col gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] text-[var(--color-accent-blue)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                    {feat.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {feat.description}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* SECTION 5 — COMMUNITY PREVIEW */}
      <ScrollReveal>
        <section aria-labelledby="community-preview-heading" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="community-preview-heading"
                className="text-2xl font-semibold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-3xl"
              >
                Conversations in motion
              </h2>
              <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
                Sample UI preview cards showing how discussions and problem threads appear inside
                CrowdSolve.
              </p>
            </div>
            <Link
              to={ROUTES.DISCUSSIONS}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-accent-blue)] hover:underline"
            >
              Open Discussions <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card interactive padding="md" className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <MessagesSquare
                  className="h-4 w-4 text-[var(--color-accent-blue)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-[var(--color-text-muted)]">
                  Community Process · Preview Fixture
                </span>
              </div>
              <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                What makes a problem statement easy for strangers to solve?
              </h3>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Adding constraints, target users, and &ldquo;what has already been tried&rdquo;
                makes contributed solutions dramatically more practical.
              </p>
              <Link
                to={ROUTES.DISCUSSIONS}
                className="mt-auto text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
              >
                View thread →
              </Link>
            </Card>

            <Card interactive padding="md" className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Lightbulb
                  className="h-4 w-4 text-[var(--color-accent-green)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-[var(--color-text-muted)]">
                  Accessible Design · Preview Fixture
                </span>
              </div>
              <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                Accessible bus stop signage for low-vision commuters on crowded routes
              </h3>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                High-contrast color-banded route blades with raised numerals proposed by community
                contributors.
              </p>
              <Link
                to="/problem/prob-3"
                className="mt-auto text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
              >
                Explore problem & solutions →
              </Link>
            </Card>
          </div>
        </section>
      </ScrollReveal>

      {/* SECTION 6 — CALL TO ACTION */}
      <ScrollReveal>
        <section className="glass-card overflow-hidden rounded-[var(--radius-xl)] p-8 text-center sm:p-12">
          <Badge tone="green" className="mb-4">
            Free &amp; Community-Powered
          </Badge>
          <h2 className="mx-auto max-w-2xl text-2xl font-semibold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-4xl">
            Your Next Idea Could Solve Someone&apos;s Problem.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
            Step into the CrowdSolve workspace, explore real-world challenges, and build solutions
            worth sharing.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={ROUTES.REGISTER}
              className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-6 text-sm font-medium text-white shadow-[var(--shadow-sm)] transition-all hover:bg-[var(--color-accent-blue-hover)] active:scale-[0.98]"
            >
              <span>Join CrowdSolve</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to={ROUTES.HOME}
              className="inline-flex h-11 items-center rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-5 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
            >
              Preview Dashboard
            </Link>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
