import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lightbulb, MessageSquare, Paperclip, UserPlus, UserCheck } from 'lucide-react';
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

export function ProblemCard({ problem }: { problem: FixtureProblem }) {
  const [following, setFollowing] = useState(false);

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: LIQUID_EASE }}
    >
      <Card interactive padding="md" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Avatar name={problem.authorName} size="sm" />
            <div className="min-w-0 leading-tight">
              <Link
                to={`/profile/${problem.authorUsername}`}
                className="text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
              >
                {problem.authorName}
              </Link>
              <p className="text-xs text-[var(--color-text-muted)]">
                @{problem.authorUsername} · {problem.postedAt}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={problem.category} />
            <StatusBadge status={problem.status} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Link
            to={`/problem/${problem.id}`}
            className="text-base font-semibold leading-snug text-[var(--color-text-primary)] transition-colors hover:text-[var(--color-accent-blue)] sm:text-[17px]"
          >
            {problem.title}
          </Link>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {problem.summary}
          </p>
        </div>

        {problem.hasAttachment && problem.attachmentLabel && (
          <div className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
            <Paperclip className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
            <span>{problem.attachmentLabel}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {problem.tags.map((tag) => (
            <Tag key={tag} label={tag} />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <VoteButton initialCount={problem.votesCount} />
            <Link
              to={`/problem/${problem.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
              <span>{problem.solutionsCount} solutions</span>
            </Link>
            <Link
              to={`/problem/${problem.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{problem.commentsCount}</span>
            </Link>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-pressed={following}
              onClick={() => setFollowing((f) => !f)}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium transition-colors cursor-pointer',
                following
                  ? 'bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
              )}
            >
              {following ? (
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{following ? 'Following' : 'Follow'}</span>
            </button>
            <BookmarkButton />
            <ShareButton path={`/problem/${problem.id}`} />
          </div>
        </div>
      </Card>
    </motion.article>
  );
}
