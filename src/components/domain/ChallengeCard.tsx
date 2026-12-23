import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Users } from 'lucide-react';
import type { FixtureChallenge } from '@/data/fixtures';
import { CategoryBadge, StatusBadge } from '@/components/ui';

export function ChallengeCard({
  challenge,
  onSelect,
}: {
  challenge: FixtureChallenge;
  onSelect?: (challenge: FixtureChallenge) => void;
}) {
  return (
    <article className="cs-surface flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] p-5 transition-colors duration-150 hover:border-[var(--color-border-default)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CategoryBadge category={challenge.category} />
        <StatusBadge status={challenge.status} />
      </div>

      <div>
        <h3 className="text-[15px] font-semibold leading-snug text-[var(--color-text-primary)]">
          {challenge.title}
        </h3>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Organized by {challenge.organizer}
        </p>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {challenge.shortDescription ?? challenge.description}
        </p>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {challenge.participantsLabel ?? challenge.participants.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {challenge.daysLeftLabel ?? challenge.deadline}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(challenge)}
              className="inline-flex h-8 items-center rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)] cursor-pointer"
            >
              Details
            </button>
          )}
          <Link
            to={`/challenges/${challenge.id}`}
            aria-label={`Open ${challenge.title}`}
            className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--color-bg-ice)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-subtle)]"
          >
            <span>Open</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
