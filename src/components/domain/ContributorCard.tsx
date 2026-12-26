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
      className="cs-surface flex items-center justify-between gap-3 rounded-[var(--radius-md)] px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-px hover:border-[var(--color-border-default)] hover:shadow-[var(--shadow-sm)]"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {rank !== undefined && (
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg-ice)] font-mono text-[11px] font-semibold text-[var(--color-text-secondary)]">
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
      <span className="shrink-0 rounded-full bg-[var(--color-accent-blue-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-accent-blue)]">
        {user.points.toLocaleString()} pts
      </span>
    </Link>
  );
}
