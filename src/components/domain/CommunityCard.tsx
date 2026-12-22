import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Users } from 'lucide-react';
import type { FixtureCommunity } from '@/data/fixtures';
import { Button, Card, CategoryBadge } from '@/components/ui';
import { cn } from '@/lib/utilities';

const accentStrip: Record<FixtureCommunity['accent'], string> = {
  blue: 'from-[#dceeff] via-[#eff7ff] to-[#fafcff]',
  green: 'from-[#d7f5e5] via-[#eefbf4] to-[#fafcff]',
  cream: 'from-[#fff4e5] via-[#fffaf2] to-[#fafcff]',
  coral: 'from-[#ffe4de] via-[#fff5f3] to-[#fafcff]',
};

export function CommunityCard({ community }: { community: FixtureCommunity }) {
  const [joined, setJoined] = useState(false);

  return (
    <Card interactive padding="none" className="flex flex-col overflow-hidden">
      <div
        className={cn(
          'flex h-24 items-end justify-between bg-gradient-to-br p-4',
          accentStrip[community.accent],
        )}
      >
        <CategoryBadge category={community.category} />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <Link
            to={`/community/${community.id}`}
            className="text-base font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
          >
            {community.name}
          </Link>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {community.description}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3.5">
          <div className="flex items-center gap-3 text-xs text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {community.membersCount.toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
              {community.activeThreads} active
            </span>
          </div>
          <Button
            size="sm"
            variant={joined ? 'secondary' : 'primary'}
            aria-pressed={joined}
            onClick={() => setJoined((j) => !j)}
          >
            {joined ? 'Joined' : 'Join'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
