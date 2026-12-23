import { Link } from 'react-router-dom';
import type { FixtureUser } from '@/data/fixtures';
import { Avatar } from '@/components/ui';

export function ContributorCard({
  user,
  rank,
}: {
  user: FixtureUser;
  rank?: number;
}) {
  return (
    <Link
      to={`/profile/${user.username}`}
      className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-white px-3.5 py-2.5 transition-colors hover:bg-[var(--color-bg-canvas)]"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {rank !== undefined && (
          <span className="w-5 shrink-0 text-center font-mono text-xs font-medium text-[var(--color-text-muted)]">
            {rank}
          </span>
        )}
        <Avatar name={user.displayName} size="sm" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
            {user.displayName}
          </p>
          <p className="truncate text-xs text-[var(--color-text-muted)]">{user.roleTitle}</p>
        </div>
      </div>
      <span className="shrink-0 font-mono text-xs font-medium text-[var(--color-text-secondary)]">
        {user.points.toLocaleString()} pts
      </span>
    </Link>
  );
}
