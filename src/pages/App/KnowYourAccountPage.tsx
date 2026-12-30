import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Heart,
  Lightbulb,
  Users,
} from 'lucide-react';
import {
  gamificationService,
  levelFromPoints,
  profileService,
  type FollowUserSummary,
  type ProfileStatsRecord,
  type UserActivityEntry,
  type UserBadgeDetail,
  type UserSolutionSummary,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { ActivityTimeCalendar } from '@/components/social/ActivityTimeCalendar';
import { VerifiedBadge } from '@/components/social';
import { Avatar, Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

export type AccountSection =
  | 'hub'
  | 'stats'
  | 'calendar'
  | 'badges'
  | 'activity'
  | 'solutions'
  | 'connections';

export function KnowYourAccountPage() {
  const { username = '', section: rawSection } = useParams();
  const section: AccountSection =
    rawSection === 'stats' ||
    rawSection === 'calendar' ||
    rawSection === 'badges' ||
    rawSection === 'activity' ||
    rawSection === 'solutions' ||
    rawSection === 'connections'
      ? rawSection
      : 'hub';

  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileStatsRecord | null>(null);
  const [badges, setBadges] = useState<UserBadgeDetail[]>([]);
  const [activity, setActivity] = useState<UserActivityEntry[]>([]);
  const [solutions, setSolutions] = useState<UserSolutionSummary[]>([]);
  const [followers, setFollowers] = useState<FollowUserSummary[]>([]);
  const [following, setFollowing] = useState<FollowUserSummary[]>([]);
  const [connTab, setConnTab] = useState<'followers' | 'following'>('followers');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!username) return;
    let active = true;
    void (async () => {
      setLoading(true);
      const res = await profileService.getByUsername(username);
      if (!active) return;
      if (!res.ok || !res.data) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const p = res.data;
      setProfile(p);

      const [badgeRes, actRes, solRes, folRes, fngRes] = await Promise.all([
        gamificationService.listUserBadges(p.id).catch(() => ({ ok: false as const, data: [] })),
        profileService.listUserActivity(p.id, 40).catch(() => ({ ok: false as const, data: [] })),
        profileService.listUserSolutions(p.id, 40).catch(() => ({ ok: false as const, data: [] })),
        profileService.getFollowersList(p.id, 50).catch(() => ({ ok: false as const, data: [] })),
        profileService.getFollowingList(p.id, 50).catch(() => ({ ok: false as const, data: [] })),
      ]);

      if (!active) return;
      if (badgeRes.ok) setBadges(badgeRes.data);
      if (actRes.ok) setActivity(actRes.data);
      if (solRes.ok) setSolutions(solRes.data);
      if (folRes.ok) setFollowers(folRes.data);
      if (fngRes.ok) setFollowing(fngRes.data);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [username]);

  const base = `/profile/${username}/account`;
  const profileUrl = `/profile/${username}`;

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-3">
        <Skeleton className="h-8 w-44 rounded-full" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (!profile) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Profile not found"
        description="This account could not be loaded."
        action={
          <Link to="/home">
            <Button variant="secondary" size="sm">Back to Home</Button>
          </Link>
        }
      />
    );
  }

  const isOwn = user?.id === profile.id;
  const levelInfo = levelFromPoints(profile.reputation);

  const hubItems = [
    {
      key: 'stats',
      title: 'Stats & Reputation',
      desc: 'Likes, Posts, Following, Followers, Reputation & Level',
      meta: `${profile.reputation} Rep`,
      icon: BarChart3,
      to: `${base}/stats`,
      tone: 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]',
    },
    ...(isOwn
      ? [
          {
            key: 'calendar',
            title: 'Activity Time Calendar',
            desc: 'Box-box heatmap with hours, minutes & seconds per day',
            meta: 'Private',
            icon: CalendarDays,
            to: `${base}/calendar`,
            tone: 'bg-[#E8F7F8] text-[#0F766E]',
          },
        ]
      : []),
    {
      key: 'badges',
      title: 'Badges',
      desc: 'All earned contributor & achievement badges',
      meta: `${badges.length}`,
      icon: Award,
      to: `${base}/badges`,
      tone: 'bg-[#FFF6E5] text-[#B45309]',
    },
    {
      key: 'solutions',
      title: 'Solutions & Accepted',
      desc: 'Submitted solutions and accepted answers',
      meta: `${profile.accepted_count} accepted`,
      icon: CheckCircle2,
      to: `${base}/solutions`,
      tone: 'bg-[#E8F8EF] text-[#15803D]',
    },
    {
      key: 'activity',
      title: 'Recent Activity',
      desc: 'Chronological list of posts, solutions & reposts',
      meta: `${activity.length}`,
      icon: Activity,
      to: `${base}/activity`,
      tone: 'bg-[#EEF2FF] text-[#3730A3]',
    },
    {
      key: 'connections',
      title: 'Following & Followers',
      desc: 'Browse everyone connected to this profile',
      meta: `${profile.followers_count} / ${profile.following_count}`,
      icon: Users,
      to: `${base}/connections`,
      tone: 'bg-[#FFF0F2] text-[#BE123C]',
    },
  ];

  const backTo = section === 'hub' ? profileUrl : base;
  const backLabel = section === 'hub' ? `Back to @${profile.username}` : 'Know Your Account';

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pb-20">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] no-underline hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {backLabel}
        </Link>
        <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
          <Avatar name={profile.display_name} src={profile.avatar_url ?? undefined} size="xs" />
          <span className="font-semibold text-[var(--color-text-primary)]">@{profile.username}</span>
        </div>
      </div>

      {/* HUB: separate cards linking to each dedicated page */}
      {section === 'hub' && (
        <>
          <Card className="rounded-2xl border border-[var(--color-border-subtle)] bg-white p-4">
            <h1 className="text-lg font-bold text-[var(--color-text-primary)]">Know Your Account</h1>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              Open any section below to view its dedicated page.
            </p>
          </Card>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {hubItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  className="group flex items-center gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-white p-3.5 no-underline transition-all hover:border-[var(--color-accent-blue-border)] hover:shadow-sm"
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      item.tone,
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                        {item.title}
                      </p>
                      <span className="shrink-0 text-[11px] font-semibold text-[var(--color-text-muted)]">
                        {item.meta}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--color-text-secondary)]">
                      {item.desc}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] group-hover:translate-x-0.5 group-hover:text-[var(--color-accent-blue)]" />
                </Link>
              );
            })}
          </div>
        </>
      )}

      {/* SEPARATE PAGE: Stats & Reputation */}
      {section === 'stats' && (
        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">Stats & Reputation</h1>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-accent-blue)]">
                {profile.reputation}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Reputation</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-text-primary)]">
                Lv. {levelInfo.level}
              </p>
              <p className="truncate text-xs text-[var(--color-text-muted)]">{levelInfo.title}</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-accent-rose)]">
                {Number(profile.total_likes_received ?? 0)}
              </p>
              <p className="flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                <Heart className="h-3 w-3" /> Likes
              </p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-accent-green)]">
                {profile.accepted_count}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Accepted Solutions</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-text-primary)]">
                {profile.posts_count}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Posts</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-text-primary)]">
                {profile.solutions_count}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Solutions</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-text-primary)]">
                {profile.followers_count}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Followers</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xl font-extrabold tabular-nums text-[var(--color-text-primary)]">
                {profile.following_count}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">Following</p>
            </Card>
          </div>
        </div>
      )}

      {/* SEPARATE PAGE: Activity Time Calendar */}
      {section === 'calendar' && (
        isOwn ? (
          <ActivityTimeCalendar
            title="Activity Time Calendar"
            subtitle="Click any day box to inspect exact hours, minutes, and seconds spent on Crowd Solve."
          />
        ) : (
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title="Private calendar"
            description="Activity time calendars are visible only to the account owner."
          />
        )
      )}

      {/* SEPARATE PAGE: Badges */}
      {section === 'badges' && (
        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
            Badges ({badges.length})
          </h1>
          {badges.length === 0 ? (
            <EmptyState
              icon={<Award className="h-6 w-6" />}
              title="No badges earned yet"
              description="Publish problems, submit helpful solutions, and stay active to earn badges."
            />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {badges.map((badge) => (
                <Card key={badge.id} className="flex items-start gap-3 p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-amber-soft)] text-[var(--color-accent-amber)]">
                    <Award className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--color-text-primary)]">{badge.name}</p>
                    <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                      {badge.description}
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SEPARATE PAGE: Accepted Solutions & Solutions */}
      {section === 'solutions' && (
        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
            Solutions & Accepted ({solutions.length})
          </h1>
          {solutions.length === 0 ? (
            <EmptyState
              icon={<Lightbulb className="h-6 w-6" />}
              title="No solutions submitted yet"
              description="Helpful solutions submitted on problems appear here."
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {solutions.map((s) => (
                <Link
                  key={s.id}
                  to={`/problem/${s.problem_id}`}
                  className="cs-surface rounded-2xl p-4 no-underline transition-shadow hover:shadow-md"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[var(--color-text-muted)]">
                      On <strong className="text-[var(--color-text-primary)]">{s.problem_title}</strong> • {formatRelativeTime(s.created_at)}
                    </p>
                    {s.is_accepted && (
                      <Badge tone="success">
                        <CheckCircle2 className="h-3 w-3" /> Accepted
                      </Badge>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">{s.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">{s.content}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SEPARATE PAGE: Recent Activity */}
      {section === 'activity' && (
        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
            Recent Activity ({activity.length})
          </h1>
          {activity.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-6 w-6" />}
              title="No recent activity"
              description="Posts, solutions, and reposts appear chronologically here."
            />
          ) : (
            <Card className="divide-y divide-[var(--color-border-subtle)] p-0">
              {activity.map((entry) => (
                <Link
                  key={entry.id}
                  to={`/problem/${entry.target_id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm no-underline hover:bg-[var(--color-bg-ice)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Badge
                      tone={entry.type === 'solution' ? 'green' : entry.type === 'repost' ? 'teal' : 'blue'}
                      className="shrink-0 capitalize"
                    >
                      {entry.type}
                    </Badge>
                    <span className="truncate font-medium text-[var(--color-text-primary)]">{entry.title}</span>
                  </span>
                  <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                    {formatRelativeTime(entry.created_at)}
                  </span>
                </Link>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* SEPARATE PAGE: Following & Followers */}
      {section === 'connections' && (
        <div className="flex flex-col gap-3">
          <div className="inline-flex w-fit rounded-full border border-[var(--color-border-subtle)] bg-white p-1">
            <button
              type="button"
              onClick={() => setConnTab('followers')}
              className={cn(
                'cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold',
                connTab === 'followers' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
              )}
            >
              Followers ({followers.length})
            </button>
            <button
              type="button"
              onClick={() => setConnTab('following')}
              className={cn(
                'cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold',
                connTab === 'following' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
              )}
            >
              Following ({following.length})
            </button>
          </div>

          {(() => {
            const list = connTab === 'followers' ? followers : following;
            if (list.length === 0) {
              return (
                <EmptyState
                  icon={<Users className="h-6 w-6" />}
                  title={connTab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
                  description="People connected with this profile will appear here."
                />
              );
            }
            return (
              <Card className="divide-y divide-[var(--color-border-subtle)] p-0">
                {list.map((m) => (
                  <Link
                    key={m.id}
                    to={`/profile/${m.username}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 no-underline hover:bg-[var(--color-bg-ice)]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={m.display_name} src={m.avatar_url ?? undefined} size="sm" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 truncate text-sm font-bold text-[var(--color-text-primary)]">
                          <span className="truncate">{m.display_name}</span>
                          {m.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                        </p>
                        <p className="truncate text-xs text-[var(--color-text-muted)]">@{m.username}</p>
                      </div>
                    </div>
                    {m.is_following && <Badge tone="neutral">Following</Badge>}
                  </Link>
                ))}
              </Card>
            );
          })()}
        </div>
      )}
    </div>
  );
}
