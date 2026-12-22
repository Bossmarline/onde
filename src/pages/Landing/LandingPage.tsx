import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Globe,
  Lightbulb,
  Play,
  Trophy,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { FIXTURE_CHALLENGES, FIXTURE_USERS } from '@/data/fixtures';
import { Dialog } from '@/components/ui';
import { LIQUID_EASE } from '@/components/common';
import { cn } from '@/lib/utilities';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover a Challenge',
    text: 'Browse open community challenges and real-world problems across environment, tech, education, and civic life.',
  },
  {
    step: '02',
    title: 'Share Your Idea',
    text: 'Post actionable solutions, sketches, cost breakdowns, or references so anyone can build on your thinking.',
  },
  {
    step: '03',
    title: 'Collaborate & Refine',
    text: 'Discuss trade-offs in threads, team up with complementary builders, and polish high-impact approaches.',
  },
  {
    step: '04',
    title: 'Earn Recognition',
    text: 'Problem owners accept winning solutions while contributors rise on the transparent community leaderboard.',
  },
];

const IMPACT_STATS = [
  {
    label: 'Ideas',
    value: '1.2K+',
    icon: Lightbulb,
    iconBg: 'from-[#fde047] via-[#facc15] to-[#f59e0b]',
    iconColor: 'text-white',
    glow: 'shadow-[0_6px_16px_rgba(245,158,11,0.34)]',
  },
  {
    label: 'Participants',
    value: '85K+',
    icon: Users,
    iconBg: 'from-[#60a5fa] via-[#2563eb] to-[#1d4ed8]',
    iconColor: 'text-white',
    glow: 'shadow-[0_6px_16px_rgba(37,99,235,0.34)]',
  },
  {
    label: 'Solutions',
    value: '25K+',
    icon: Trophy,
    iconBg: 'from-[#fcd34d] via-[#f59e0b] to-[#d97706]',
    iconColor: 'text-white',
    glow: 'shadow-[0_6px_16px_rgba(217,119,6,0.32)]',
  },
  {
    label: 'Countries',
    value: '150+',
    icon: Globe,
    iconBg: 'from-[#60a5fa] via-[#2563eb] to-[#1e40af]',
    iconColor: 'text-white',
    glow: 'shadow-[0_6px_16px_rgba(37,99,235,0.32)]',
  },
];

const MEDAL_STYLES = [
  { badge: 'bg-gradient-to-b from-[#ffe066] to-[#e0a919] text-[#533500]', ring: 'from-[#fde68a]/90 via-white to-[#dbeafe]' },
  { badge: 'bg-gradient-to-b from-[#e2e8f0] to-[#94a3b8] text-[#1e293b]', ring: 'from-[#e2e8f0] via-white to-[#dbeafe]' },
  { badge: 'bg-gradient-to-b from-[#f0a268] to-[#b85a1c] text-white', ring: 'from-[#fed7aa]/90 via-white to-[#dbeafe]' },
];

export function LandingPage() {
  const [slide, setSlide] = useState(0);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const featuredChallenges = FIXTURE_CHALLENGES.filter((c) => c.featured);
  const pageCount = 4;
  const visiblePair = [
    featuredChallenges[slide % featuredChallenges.length],
    featuredChallenges[(slide + 1) % featuredChallenges.length],
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const topThree = FIXTURE_USERS.slice(0, 3);

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {/* 1. HERO GLASS PANEL */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: LIQUID_EASE }}
        className="sky-panel relative overflow-hidden rounded-[26px] p-5 sm:rounded-[30px] sm:p-8 lg:p-10"
      >
        {/* Ambient luminous sky highlight inside hero */}
        <div
          aria-hidden="true"
          className="liquid-orb pointer-events-none absolute -top-12 -right-8 h-64 w-64 rounded-full bg-white/65 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="liquid-orb-slow pointer-events-none absolute bottom-0 left-1/3 h-48 w-48 rounded-full bg-[#b9d9ff]/45 blur-3xl"
        />

        <div className="relative z-10 grid items-center gap-6 md:grid-cols-[1.08fr_0.92fr]">
          {/* Left Copy Column */}
          <div className="flex flex-col items-start">
            <div className="sky-pill mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] sm:text-[13px]">
              <span aria-hidden="true">✨</span>
              <span>Welcome to Crowd Solve</span>
              <span aria-hidden="true">👋</span>
            </div>

            <h1 className="text-[2.15rem] font-extrabold leading-[1.06] tracking-[-0.032em] text-[var(--color-text-primary)] sm:text-[2.85rem] lg:text-[3.2rem]">
              Solve Problems.
              <br />
              Build Solutions.
              <br />
              <span className="relative inline-block text-[var(--color-royal-blue)]">
                Together.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 210 14"
                  className="absolute -bottom-1.5 left-0 h-3 w-full text-[var(--color-royal-blue)]"
                  fill="none"
                >
                  <path
                    d="M3 10.5C58 2.8 142 2.2 207 9.5"
                    stroke="currentColor"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-4 max-w-md text-[15px] leading-relaxed font-medium text-[var(--color-text-secondary)] sm:text-[16px]">
              A next-gen platform where ideas meet people, and people turn ideas into reality.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to={ROUTES.CHALLENGES}
                className="sky-btn-primary inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-[52px] sm:px-7 sm:text-[15px]"
              >
                <span>Explore Challenges</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              </Link>

              <button
                type="button"
                onClick={() => setVideoModalOpen(true)}
                className="sky-pill inline-flex h-12 items-center gap-2.5 rounded-full pr-5 pl-2 text-left transition-transform hover:scale-[1.02] active:scale-[0.98] sm:h-[52px] cursor-pointer"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e0eeff] text-[var(--color-royal-blue)] shadow-inner">
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                </span>
                <span className="flex flex-col leading-[1.15]">
                  <span className="text-[11px] font-bold text-[var(--color-text-primary)]">
                    Watch
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--color-text-secondary)]">
                    How It Works
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Right 3D Lightbulb Hero Visual */}
          <div className="relative mx-auto flex w-full max-w-[360px] items-center justify-center md:max-w-none">
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
              className="relative w-full overflow-hidden rounded-[24px] shadow-[0_18px_40px_rgba(26,99,255,0.16)] ring-2 ring-white/80"
            >
              <img
                src="/images/hero-lightbulb.webp"
                alt="Translucent glass lightbulb holding three collaborating figures above a glowing pedestal"
                className="aspect-square w-full object-cover"
              />
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* 2. TRENDING CHALLENGES PANEL */}
      <section aria-labelledby="trending-heading" className="sky-panel rounded-[26px] p-4 sm:rounded-[28px] sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="trending-heading"
            className="flex items-center gap-2 text-lg font-extrabold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-[22px]"
          >
            <span aria-hidden="true" className="text-xl sm:text-2xl">
              🔥
            </span>
            <span>Trending Challenges</span>
          </h2>
          <Link
            to={ROUTES.CHALLENGES}
            className="sky-pill inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-[var(--color-royal-blue)] transition-transform hover:scale-[1.03] sm:text-[13px]"
          >
            <span>View All</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
          </Link>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={slide}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.24, ease: LIQUID_EASE }}
            className="grid gap-3.5 sm:grid-cols-2"
          >
            {visiblePair.map((challenge) => (
              <article
                key={challenge.id}
                className="sky-inner-card flex flex-col justify-between gap-3 rounded-[20px] p-3 transition-transform hover:-translate-y-0.5 sm:p-3.5"
              >
                <div className="grid grid-cols-[110px_minmax(0,1fr)] items-stretch gap-3 sm:grid-cols-[128px_minmax(0,1fr)]">
                  <div className="relative overflow-hidden rounded-[14px] bg-[#dbeafe] ring-1 ring-white/90">
                    <img
                      src={challenge.imageUrl ?? '/images/challenge-green-planet.webp'}
                      alt={challenge.title}
                      className="h-full min-h-[112px] w-full object-cover"
                    />
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <div className="mb-1.5 flex justify-end">
                      <span className="inline-flex items-center rounded-full bg-[var(--color-royal-blue)] px-3 py-0.5 text-[11px] font-bold text-white shadow-[0_3px_10px_rgba(26,99,255,0.28)]">
                        Open
                      </span>
                    </div>
                    <h3 className="text-[15px] font-extrabold leading-snug text-[var(--color-text-primary)] sm:text-[17px]">
                      {challenge.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed font-medium text-[var(--color-text-secondary)] sm:text-[13px]">
                      {challenge.shortDescription ?? challenge.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[var(--color-text-primary)]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" aria-hidden="true" />
                      {challenge.participantsLabel ?? challenge.participants}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" aria-hidden="true" />
                      {challenge.daysLeftLabel ?? challenge.deadline}
                    </span>
                  </div>
                  <Link
                    to={`/challenges/${challenge.id}`}
                    aria-label={`Open ${challenge.title}`}
                    className="sky-btn-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105"
                  >
                    <ArrowRight className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </motion.div>
        </AnimatePresence>

        {/* Interactive 4-dot carousel pagination */}
        <div className="mt-4 flex items-center justify-center gap-2" role="tablist" aria-label="Trending challenges slides">
          {Array.from({ length: pageCount }).map((_, idx) => {
            const active = idx === slide;
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Show challenges slide ${idx + 1}`}
                onClick={() => setSlide(idx)}
                className={cn(
                  'h-2.5 rounded-full transition-all duration-200 cursor-pointer',
                  active
                    ? 'w-7 bg-[var(--color-royal-blue)] shadow-[0_2px_8px_rgba(26,99,255,0.4)]'
                    : 'w-2.5 bg-white/90 hover:bg-[var(--color-sky-blue)]',
                )}
              />
            );
          })}
        </div>
      </section>

      {/* 3. IMPACT STATS RIBBON */}
      <section aria-label="Community highlights" className="sky-panel rounded-[22px] px-3 py-4 sm:px-6 sm:py-5">
        <dl className="grid grid-cols-2 gap-y-4 sm:grid-cols-4 sm:divide-x sm:divide-[var(--color-border-subtle)]">
          {IMPACT_STATS.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex items-center justify-center gap-2.5 px-2 sm:gap-3"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br sm:h-11 sm:w-11',
                    stat.iconBg,
                    stat.glow,
                  )}
                >
                  <Icon className={cn('h-5 w-5', stat.iconColor)} strokeWidth={2.2} />
                </span>
                <div className="flex flex-col leading-tight">
                  <dd className="text-lg font-extrabold tracking-[-0.02em] text-[var(--color-text-primary)] sm:text-[22px]">
                    {stat.value}
                  </dd>
                  <dt className="text-xs font-medium text-[var(--color-text-secondary)]">
                    {stat.label}
                  </dt>
                </div>
              </div>
            );
          })}
        </dl>
      </section>

      {/* 4. TOP CONTRIBUTORS PANEL */}
      <section aria-labelledby="contributors-heading" className="sky-panel rounded-[26px] p-4 sm:rounded-[28px] sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2
            id="contributors-heading"
            className="flex items-center gap-1.5 whitespace-nowrap text-[16px] font-extrabold tracking-[-0.025em] text-[var(--color-text-primary)] sm:gap-2 sm:text-[22px]"
          >
            <span aria-hidden="true" className="text-lg sm:text-2xl">
              👑
            </span>
            <span>Top Contributors</span>
          </h2>
          <Link
            to={ROUTES.LEADERBOARD}
            className="sky-pill inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[11px] font-bold text-[var(--color-royal-blue)] transition-transform hover:scale-[1.03] sm:h-9 sm:gap-1.5 sm:px-4 sm:text-[13px]"
          >
            <span>View Leaderboard</span>
            <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[var(--color-border-subtle)]">
          {topThree.map((user, idx) => {
            const medal = MEDAL_STYLES[idx] ?? MEDAL_STYLES[0];
            return (
              <Link
                key={user.id}
                to={`/profile/${user.username}`}
                className="group flex flex-col items-center px-2 py-1 text-center transition-transform hover:-translate-y-0.5 sm:px-4"
              >
                <div className="relative">
                  <div
                    className={cn(
                      'rounded-full bg-gradient-to-br p-1 shadow-[0_8px_20px_rgba(24,82,186,0.12)]',
                      medal?.ring,
                    )}
                  >
                    <img
                      src={user.avatarUrl ?? '/images/avatar-techmind.webp'}
                      alt={user.displayName}
                      className="h-16 w-16 rounded-full object-cover ring-2 ring-white sm:h-20 sm:w-20"
                    />
                  </div>
                  <span
                    aria-label={`Rank ${idx + 1}`}
                    className={cn(
                      'absolute right-0 bottom-0 flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ring-2 ring-white shadow-sm sm:h-7 sm:w-7 sm:text-[13px]',
                      medal?.badge,
                    )}
                  >
                    {idx + 1}
                  </span>
                </div>
                <p className="mt-2.5 truncate max-w-full text-xs font-extrabold text-[var(--color-text-primary)] group-hover:text-[var(--color-royal-blue)] sm:text-[15px]">
                  {user.displayName}
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-[var(--color-text-secondary)] sm:text-[13px]">
                  {user.points.toLocaleString()} pts
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. BOTTOM ROCKET CTA BANNER */}
      <section className="relative overflow-hidden rounded-[24px] border-[1.5px] border-white/95 bg-gradient-to-r from-[#cfe4ff] via-[#e2efff] to-[#c7dfff] shadow-[0_12px_32px_rgba(24,82,186,0.13)]">
        <div className="relative z-10 flex flex-col items-start justify-between gap-4 p-4 sm:flex-row sm:items-center sm:px-6 sm:py-4">
          <div className="flex items-center gap-3.5 sm:gap-5">
            <img
              src="/images/banner-rocket.webp"
              alt="Blue and white rocket launching through clouds"
              className="h-16 w-20 shrink-0 rounded-[14px] object-cover ring-2 ring-white/80 shadow-[0_6px_16px_rgba(24,82,186,0.18)] sm:h-20 sm:w-28"
            />
            <div>
              <h2 className="text-base font-extrabold tracking-[-0.02em] text-[var(--color-text-primary)] sm:text-xl">
                Share Ideas. Build the Future.
              </h2>
              <p className="mt-0.5 text-xs font-medium text-[var(--color-text-secondary)] sm:text-sm">
                Be a part of something bigger!
              </p>
            </div>
          </div>

          <Link
            to={ROUTES.PROBLEMS_CREATE}
            className="sky-btn-primary inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-transform hover:scale-[1.03] active:scale-[0.98] sm:h-12 sm:px-6"
          >
            <span>Create Challenge</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* How It Works Native Accessible Modal */}
      <Dialog
        open={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
        title="How Crowd Solve Works"
        description="Four simple steps to turn collective ideas into real solutions."
        className="max-w-lg"
      >
        <ol className="flex flex-col gap-3">
          {HOW_IT_WORKS.map((item) => (
            <li
              key={item.step}
              className="sky-inner-card flex items-start gap-3 rounded-[14px] p-3.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-royal-blue)] text-xs font-extrabold text-white">
                {item.step}
              </span>
              <div>
                <p className="text-sm font-bold text-[var(--color-text-primary)]">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex justify-end gap-2">
          <Link
            to={ROUTES.CHALLENGES}
            onClick={() => setVideoModalOpen(false)}
            className="sky-btn-primary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold"
          >
            Explore Challenges <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </Dialog>
    </div>
  );
}
