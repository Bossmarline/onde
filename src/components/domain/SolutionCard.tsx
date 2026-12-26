import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ExternalLink, MessageSquare } from 'lucide-react';
import type { FixtureSolution } from '@/data/fixtures';
import { Avatar, Badge, Card, VoteButton } from '@/components/ui';
import { cn } from '@/lib/utilities';

export function SolutionCard({ solution }: { solution: FixtureSolution }) {
  return (
    <Card
      interactive
      spotlight
      padding="md"
      className={cn(
        'flex flex-col gap-4 rounded-[var(--radius-xl)]',
        solution.isAccepted &&
          'border-[var(--color-accent-green-border)] bg-gradient-to-b from-[#f1fcf7]/95 to-white/90',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Avatar name={solution.authorName} size="sm" />
          <div className="leading-tight">
            <Link
              to={`/profile/${solution.authorUsername}`}
              className="text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
            >
              {solution.authorName}
            </Link>
            <p className="text-xs text-[var(--color-text-muted)]">{solution.submittedAt}</p>
          </div>
        </div>
        {solution.isAccepted && (
          <Badge tone="green">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Accepted Solution
          </Badge>
        )}
      </div>

      <div>
        <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.018em] text-[var(--color-text-primary)]">
          {solution.title}
        </h3>
        <Link
          to={`/problem/${solution.problemId}`}
          className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          <span>For: {solution.problemTitle}</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </Link>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {solution.summary}
        </p>
      </div>

      {solution.references.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
          <span className="font-medium">References:</span>
          {solution.references.map((ref) => (
            <span
              key={ref}
              className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/80 px-2.5 py-0.5 text-[var(--color-text-secondary)]"
            >
              {ref}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3">
        <div className="flex items-center gap-2">
          <VoteButton initialCount={solution.votesCount} />
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-xs text-[var(--color-text-secondary)]">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            {solution.commentsCount}
          </span>
        </div>
        <Link
          to={`/problem/${solution.problemId}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          <span>Compare solutions</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
