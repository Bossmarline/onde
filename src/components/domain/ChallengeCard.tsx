import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Users } from 'lucide-react';
import { getTopicImage } from '@/constants';
import type { FixtureChallenge } from '@/data/fixtures';
import { Card, CategoryBadge, StatusBadge } from '@/components/ui';

export function ChallengeCard({
  challenge,
  onSelect,
}: {
  challenge: FixtureChallenge;
  onSelect?: (challenge: FixtureChallenge) => void;
}) {
  const coverImage = getTopicImage(challenge.category);

  return (
    <Card
      interactive
      spotlight
      padding="none"
      className="group flex flex-col overflow-hidden rounded-[var(--radius-xl)]"
    >
      <Link to={`/challenges/${challenge.id}`} className="relative block aspect-[16/9] overflow-hidden bg-[var(--color-bg-ice)]">
        <img
          src={coverImage}
          alt={challenge.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/50 via-transparent to-transparent" />
        <div className="absolute top-3 left-3">
          <CategoryBadge category={challenge.category} />
        </div>
        <div className="absolute top-3 right-3">
          <StatusBadge status={challenge.status} />
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="text-base font-semibold leading-snug text-[var(--color-text-primary)]">
            {challenge.title}
          </h3>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Organized by {challenge.organizer}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {challenge.shortDescription ?? challenge.description}
          </p>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-text-muted)]">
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
                className="cs-glass-pill inline-flex h-8 items-center rounded-full px-3 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer"
              >
                Details
              </button>
            )}
            <Link
              to={`/challenges/${challenge.id}`}
              aria-label={`Open ${challenge.title}`}
              className="cs-btn-primary inline-flex h-8 w-8 items-center justify-center rounded-full"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
