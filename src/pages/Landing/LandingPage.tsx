import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Layers,
  Lightbulb,
  MessageSquare,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  EDITORIAL_IMAGES,
  ROUTES,
  TOPIC_COLLECTIONS,
} from '@/constants';
import { envConfig } from '@/lib/supabase';
import { problemService } from '@/services';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui';
import {
  LIQUID_EASE,
  MagneticWrap,
  PageReveal,
  ParallaxImage,
  ScrollReveal,
  SpotlightCard,
} from '@/components/common';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Ask with clarity',
    description:
      'Share real-world context, constraints, photos, and what a useful outcome looks like.',
    icon: MessageSquare,
  },
  {
    step: '02',
    title: 'Compare solutions',
    description:
      'Keep structured proposals separate from discussion threads so trade-offs stay easy to weigh.',
    icon: Lightbulb,
  },
  {
    step: '03',
    title: 'Collaborate in public',
    description:
      'Team up across topic communities, refine ideas with feedback, and share references openly.',
    icon: Users,
  },
  {
    step: '04',
    title: 'Accept what works',
    description:
      'Problem authors mark the verified answer so future readers immediately find the path forward.',
    icon: CheckCircle2,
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
  const [selectedStep, setSelectedStep] = useState(0);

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
    <PageReveal className="flex flex-col gap-16 sm:gap-20">
      {/* 1. Editorial Hero Section */}
      <section className="flex flex-col gap-8 pt-2 sm:pt-6">
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: LIQUID_EASE }}
            className="cs-glass-pill mb-5 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)]"
          >
            <span className="h-2 w-2 rounded-full bg-[var(--color-accent-green)]" aria-hidden="true" />
            <span>Open community problem solving</span>
          </motion.div>

          <h1 className="cs-display-title text-[var(--color-text-primary)]">
            Real problems deserve
            <span className="block bg-gradient-to-r from-[#005ef0] via-[#0284c7] to-[#0d8259] bg-clip-text text-transparent">
              collective clarity.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-[15.5px] leading-relaxed text-[var(--color-text-secondary)] sm:text-[18px]">
            A thoughtfully designed space to publish practical questions, share visual proposals,
            compare solutions side by side, and build lasting outcomes together.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <MagneticWrap strength={0.2}>
              <Link
                to={ROUTES.PROBLEMS_CREATE}
                className="cs-btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-medium"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Ask the Crowd</span>
              </Link>
            </MagneticWrap>

            <MagneticWrap strength={0.16}>
              <Link
                to={ROUTES.SOLUTIONS}
                className="cs-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-medium text-[var(--color-text-primary)]"
              >
                <span>Explore Solutions</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </MagneticWrap>
          </div>
        </div>

        {/* Full-Width Parallax Architectural Hero Frame */}
        <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white p-2 shadow-[var(--shadow-lg)]">
          <div className="relative aspect-[16/9] overflow-hidden rounded-[calc(var(--radius-2xl)-6px)] bg-[var(--color-bg-ice)] sm:aspect-[21/10]">
            <ParallaxImage
              src={EDITORIAL_IMAGES.heroStudio}
              alt="Sunlit architectural studio desk with scale model, sketchbook, and laptop"
              loading="eager"
              fetchPriority="high"
              className="h-full w-full"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1526]/55 via-transparent to-transparent" />

            {/* Floating Translucent Quick Navigation Pills */}
            <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 sm:inset-x-6 sm:bottom-5">
              <div className="cs-floating-glass flex items-center gap-3 rounded-full px-4 py-2 text-xs font-medium text-[var(--color-text-primary)]">
                <Layers className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                <span>Structured threads · Verified answers · Open communities</span>
              </div>
              <Link
                to={ROUTES.EXPLORE}
                className="cs-floating-glass hidden items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-[var(--color-text-primary)] transition-transform hover:scale-[1.03] sm:inline-flex"
              >
                <Compass className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                <span>Browse topics</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Scroll-Snap Visual Topic Collections */}
      <ScrollReveal className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
              Visual Index
            </p>
            <h2 className="cs-page-title mt-1 text-[var(--color-text-primary)]">
              Explore by topic
            </h2>
          </div>
          <Link
            to={ROUTES.EXPLORE}
            className="cs-glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-[var(--color-text-primary)]"
          >
            <span>Open Explore</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div
          className="cs-snap-rail no-scrollbar -mx-4 gap-4 px-4 pb-3 sm:mx-0 sm:px-0"
          role="region"
          aria-label="Topic collections"
        >
          {TOPIC_COLLECTIONS.slice(0, 8).map((topic) => (
            <Link
              key={topic.slug}
              to={`/categories/${topic.slug}`}
              className="group relative flex w-[250px] shrink-0 flex-col overflow-hidden rounded-[var(--radius-xl)] border border-white/90 bg-white shadow-[var(--shadow-sm)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-md)] sm:w-[276px]"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-[var(--color-bg-ice)]">
                <img
                  src={topic.image}
                  alt={topic.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/65 via-[#0d1526]/12 to-transparent" />
                <span className="absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-[var(--color-text-primary)] backdrop-blur-md transition-transform duration-200 group-hover:scale-110">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="absolute bottom-3 left-4 right-14">
                  <h3 className="text-base font-semibold text-white">{topic.name}</h3>
                </div>
              </div>
              <div className="p-4">
                <p className="line-clamp-2 text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                  {topic.subtitle}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </ScrollReveal>

      {/* 3. Live Recent Problems from Supabase */}
      <ScrollReveal className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-green)] uppercase">
              Live Feed
            </p>
            <h2 className="cs-page-title mt-1 text-[var(--color-text-primary)]">
              Recent problems
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {configured
                ? 'Latest published entries loaded directly from Supabase.'
                : 'Preview the feed or connect Supabase to publish live entries.'}
            </p>
          </div>
          <Link
            to={ROUTES.PROBLEMS}
            className="cs-glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-[var(--color-text-primary)]"
          >
            <span>View all problems</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 rounded-[var(--radius-lg)]" />
            ))}
          </div>
        ) : recentProblems.length === 0 ? (
          <EmptyState
            image={EDITORIAL_IMAGES.editorialCollab}
            imageAlt="Collaborative sunlit design table"
            icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
            title={configured ? 'No published problems yet' : 'Database preview ready'}
            description={
              configured
                ? 'Publish the first real-world problem to kick off structured discussions and solutions.'
                : 'Browse the interactive Home Feed, Explore gallery, and Communities workspace while configuring your Supabase connection.'
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  to={ROUTES.HOME}
                  className="cs-glass-pill inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium text-[var(--color-text-primary)]"
                >
                  <span>Open Home Feed</span>
                </Link>
                <Link
                  to={ROUTES.PROBLEMS_CREATE}
                  className="cs-btn-primary inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Ask the Crowd</span>
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {recentProblems.map((problem) => (
              <SpotlightCard key={problem.id} className="rounded-[var(--radius-lg)]">
                <Link
                  to={`/problems/${problem.id}`}
                  className="flex items-center justify-between gap-4 p-5 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-[var(--color-text-primary)]">
                      {problem.title}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                      Published {new Date(problem.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge tone={problem.status === 'solved' ? 'green' : 'blue'} className="shrink-0 capitalize">
                    {problem.status.replace('_', ' ')}
                  </Badge>
                </Link>
              </SpotlightCard>
            ))}
          </div>
        )}
      </ScrollReveal>

      {/* 4. Interactive Editorial Workflow Bento */}
      <ScrollReveal className="grid items-stretch gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
            How it works
          </p>
          <h2 className="cs-page-title text-[var(--color-text-primary)]">
            Designed for depth, not endless scrolling.
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Every conversation flows naturally from a crisp problem brief to comparable solutions
            and an accepted outcome.
          </p>

          <div className="mt-2 flex flex-col gap-2">
            {WORKFLOW_STEPS.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setSelectedStep(idx)}
                  aria-pressed={active}
                  className={`flex items-start gap-3.5 rounded-[var(--radius-lg)] border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? 'cs-floating-glass border-[var(--color-accent-blue-border)] shadow-[var(--shadow-sm)]'
                      : 'border-transparent bg-transparent hover:bg-white/60'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] transition-colors ${
                      active
                        ? 'bg-[var(--color-accent-blue)] text-white shadow-[0_4px_12px_rgba(0,98,245,0.26)]'
                        : 'bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-medium text-[var(--color-text-muted)]">
                        {item.step}
                      </span>
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {item.title}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <Card padding="none" className="overflow-hidden rounded-[var(--radius-2xl)]">
          <div className="relative h-full min-h-[320px]">
            <ParallaxImage
              src={
                [
                  EDITORIAL_IMAGES.editorialCollab,
                  EDITORIAL_IMAGES.science,
                  EDITORIAL_IMAGES.community,
                  EDITORIAL_IMAGES.engineering,
                ][selectedStep] ?? EDITORIAL_IMAGES.editorialCollab
              }
              alt={WORKFLOW_STEPS[selectedStep]?.title ?? 'Crowd Solve workflow'}
              className="h-full w-full"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1526]/70 via-transparent to-transparent" />
            <div className="cs-floating-glass absolute inset-x-4 bottom-4 rounded-[var(--radius-lg)] p-4 sm:inset-x-6 sm:bottom-6 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-accent-blue)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Step {WORKFLOW_STEPS[selectedStep]?.step}</span>
              </div>
              <p className="mt-1 text-base font-semibold text-[var(--color-text-primary)]">
                {WORKFLOW_STEPS[selectedStep]?.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {WORKFLOW_STEPS[selectedStep]?.description}
              </p>
            </div>
          </div>
        </Card>
      </ScrollReveal>

      {/* 5. Closing Translucent Call-to-Action */}
      <ScrollReveal>
        <div className="cs-floating-glass relative overflow-hidden rounded-[var(--radius-2xl)] p-7 sm:p-10">
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="cs-page-title text-[var(--color-text-primary)]">
                Bring your next open problem to the room.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
                Free to join. Sign in with email or Google, explore visual communities, and help turn tough questions into clear plans.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={ROUTES.COMMUNITIES}
                className="cs-glass-pill inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium text-[var(--color-text-primary)]"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Communities</span>
              </Link>
              <MagneticWrap strength={0.2}>
                <Link
                  to={ROUTES.REGISTER}
                  className="cs-btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-medium"
                >
                  <span>Join Crowd Solve</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </MagneticWrap>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </PageReveal>
  );
}
