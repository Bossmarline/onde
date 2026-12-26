import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  Lightbulb,
  MessageSquare,
  Paperclip,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { getTopicImage } from '@/constants';
import type { FixtureProblem } from '@/data/fixtures';
import {
  Avatar,
  BookmarkButton,
  Card,
  CategoryBadge,
  ShareButton,
  StatusBadge,
  Tag,
  VoteButton,
} from '@/components/ui';
import { LIQUID_EASE } from '@/components/common/MotionPrimitives';
import { cn } from '@/lib/utilities';

export function ProblemCard({
  problem,
  variant = 'editorial',
}: {
  problem: FixtureProblem;
  variant?: 'editorial' | 'feature' | 'compact';
}) {
  const [following, setFollowing] = useState(false);
  const coverImage = getTopicImage(problem.category);

  if (variant === 'compact') {
    return (
      <Card
        interactive
        spotlight
        padding="sm"
        className="group flex items-start justify-between gap-4 rounded-[var(--radius-md)]"
      >
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={problem.category} />
            <StatusBadge status={problem.status} />
            <span className="text-[11px] text-[var(--color-text-muted)]">{problem.postedAt}</span>
          </div>
          <Link
            to={`/problem/${problem.id}`}
            className="text-[15px] font-semibold leading-snug text-[var(--color-text-primary)] transition-colors hover:text-[var(--color-accent-blue)]"
          >
            {problem.title}
          </Link>
          <p className="mt-1 line-clamp-1 text-[13px] text-[var(--color-text-secondary)]">
            {problem.summary}
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <VoteButton initialCount={problem.votesCount} />
          <Link
            to={`/problem/${problem.id}`}
            aria-label={`Open ${problem.title}`}
            className="cs-glass-pill inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.3, ease: LIQUID_EASE }}
      className="group"
    >
      <Card
        interactive
        spotlight
        padding="none"
        className={cn(
          'flex flex-col overflow-hidden rounded-[var(--radius-xl)]',
          variant === 'feature' && 'md:grid md:grid-cols-[0.44fr_0.56fr]',
        )}
      >
        {/* Editorial image thumbnail */}
        <Link
          to={`/problem/${problem.id}`}
          className={cn(
            'relative block overflow-hidden bg-[var(--color-bg-ice)]',
            variant === 'feature' ? 'aspect-[16/10] md:aspect-auto md:min-h-[240px]' : 'aspect-[16/7]',
          )}
        >
          <img
            src={coverImage}
            alt={`${problem.category} illustration for ${problem.title}`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/45 via-transparent to-transparent" />
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={problem.category} />
          </div>
          <div className="absolute top-3 right-3">
            <StatusBadge status={problem.status} />
          </div>
        </Link>

        {/* Content Column */}
        <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={problem.authorName} size="sm" />
                <div className="min-w-0 leading-tight">
                  <Link
                    to={`/profile/${problem.authorUsername}`}
                    className="block truncate text-[13.5px] font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                  >
                    {problem.authorName}
                  </Link>
                  <p className="truncate text-xs text-[var(--color-text-muted)]">
                    @{problem.authorUsername} · {problem.postedAt}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={following}
                onClick={() => setFollowing((f) => !f)}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-all cursor-pointer active:scale-95',
                  following
                    ? 'border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]'
                    : 'border-[var(--color-border-subtle)] bg-white/80 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {following ? (
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{following ? 'Following' : 'Follow'}</span>
              </button>
            </div>

            <div>
              <Link
                to={`/problem/${problem.id}`}
                className="text-lg font-semibold leading-snug tracking-[-0.02em] text-[var(--color-text-primary)] transition-colors hover:text-[var(--color-accent-blue)]"
              >
                {problem.title}
              </Link>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {problem.summary}
              </p>
            </div>

            {problem.hasAttachment && problem.attachmentLabel && (
              <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/80 px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
                <Paperclip className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                <span>{problem.attachmentLabel}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {problem.tags.map((tag) => (
                <Tag key={tag} label={tag} />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <VoteButton initialCount={problem.votesCount} />
              <Link
                to={`/problem/${problem.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
              >
                <Lightbulb className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
                <span>{problem.solutionsCount} solutions</span>
              </Link>
              <Link
                to={`/problem/${problem.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{problem.commentsCount}</span>
              </Link>
            </div>

            <div className="flex items-center gap-1">
              <BookmarkButton />
              <ShareButton path={`/problem/${problem.id}`} />
            </div>
          </div>
        </div>
      </Card>
    </motion.article>
  );
}
