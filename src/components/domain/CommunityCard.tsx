import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Users } from 'lucide-react';
import { getTopicImage } from '@/constants';
import type { FixtureCommunity } from '@/data/fixtures';
import { Button, Card, CategoryBadge } from '@/components/ui';

export function CommunityCard({ community }: { community: FixtureCommunity }) {
  const [joined, setJoined] = useState(false);
  const coverImage = getTopicImage(community.category);

  return (
    <Card
      interactive
      spotlight
      padding="none"
      className="group flex flex-col overflow-hidden rounded-[var(--radius-xl)]"
    >
      <Link to={`/community/${community.id}`} className="relative block aspect-[16/9] overflow-hidden bg-[var(--color-bg-ice)]">
        <img
          src={coverImage}
          alt={community.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/65 via-[#0d1526]/10 to-transparent" />
        <div className="absolute top-3 left-3">
          <CategoryBadge category={community.category} />
        </div>
        <div className="absolute inset-x-4 bottom-3">
          <p className="text-base font-semibold leading-tight text-white drop-shadow-sm">
            {community.name}
          </p>
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {community.description}
        </p>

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
            className="rounded-full"
          >
            {joined ? 'Joined' : 'Join'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
