import { Calendar, Users } from 'lucide-react';
import type { FixtureChallenge } from '@/data/fixtures';
import { Button, Card, CategoryBadge, StatusBadge } from '@/components/ui';

export function ChallengeCard({
  challenge,
  onSelect,
}: {
  challenge: FixtureChallenge;
  onSelect?: (challenge: FixtureChallenge) => void;
}) {
  return (
    <Card interactive padding="md" className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CategoryBadge category={challenge.category} />
        <StatusBadge status={challenge.status} />
      </div>

      <div>
        <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
          {challenge.title}
        </h3>
        <p className="mt-1 text-xs font-medium text-[var(--color-text-muted)]">
          Organized by {challenge.organizer}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {challenge.description}
        </p>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {challenge.deadline}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {challenge.participants} participants
          </span>
        </div>
        <Button size="sm" variant="outline" onClick={() => onSelect?.(challenge)}>
          View Challenge
        </Button>
      </div>
    </Card>
  );
}
