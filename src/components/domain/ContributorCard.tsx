import { Link } from 'react-router-dom';
import type { FixtureUser } from '@/data/fixtures';
import { Avatar, Badge } from '@/components/ui';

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
      className="sky-inner-card flex items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--color-accent-blue-border)]"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {rank !== undefined && (
          <span className="w-5 shrink-0 text-center text-xs font-extrabold text-[var(--color-royal-blue)]">
            {rank}
          </span>
        )}
        <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">
            {user.displayName}
          </p>
          <p className="truncate text-xs text-[var(--color-text-muted)]">{user.roleTitle}</p>
        </div>
      </div>
      <Badge tone="blue" className="shrink-0 font-bold">
        {user.points.toLocaleString()} pts
      </Badge>
    </Link>
  );
}
