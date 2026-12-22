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
    <article className="sky-inner-card flex flex-col justify-between gap-3.5 rounded-[22px] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
      {challenge.imageUrl && (
        <div className="relative h-36 w-full overflow-hidden rounded-[16px] bg-[#dbeafe] ring-1 ring-white/90">
          <img
            src={challenge.imageUrl}
            alt={challenge.title}
            className="h-full w-full object-cover"
          />
          <span className="absolute top-2.5 right-2.5 inline-flex items-center rounded-full bg-[var(--color-royal-blue)] px-3 py-0.5 text-[11px] font-bold text-white shadow-[0_3px_10px_rgba(26,99,255,0.28)]">
            {challenge.status === 'active' ? 'Open' : challenge.status}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <CategoryBadge category={challenge.category} />
        {!challenge.imageUrl && <StatusBadge status={challenge.status} />}
      </div>

      <div>
        <h3 className="text-base font-extrabold text-[var(--color-text-primary)]">
          {challenge.title}
        </h3>
        <p className="mt-1 text-xs font-medium text-[var(--color-text-muted)]">
          Organized by {challenge.organizer}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {challenge.shortDescription ?? challenge.description}
        </p>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3">
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[var(--color-text-primary)]">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" aria-hidden="true" />
            {challenge.participantsLabel ?? challenge.participants.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" aria-hidden="true" />
            {challenge.daysLeftLabel ?? challenge.deadline}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(challenge)}
              className="sky-pill inline-flex h-8 items-center rounded-full px-3 text-xs font-bold text-[var(--color-royal-blue)] cursor-pointer"
            >
              Details
            </button>
          )}
          <Link
            to={`/challenges/${challenge.id}`}
            aria-label={`Open ${challenge.title}`}
            className="sky-btn-primary inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-105"
          >
            <ArrowRight className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
