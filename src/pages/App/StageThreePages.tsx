import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Award,
  BookOpen,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Flame,
  FolderPlus,
  Heart,
  History,
  LayoutDashboard,
  Lightbulb,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { getSupabaseClient } from '@/lib/supabase';
import {
  categoryService,
  challengeService,
  collectionService,
  engagementService,
  gamificationService,
  levelFromPoints,
  problemService,
  profileService,
  recommendationService,
  savedService,
  solutionService,
  tagService,
  type ActivitySeriesPoint,
  type ChallengeRecord,
  type CollectionItemDetail,
  type CollectionWithCount,
  type FeedItem,
  type PopularSolutionSummary,
  type ProblemLinkItem,
  type ProblemRow,
  type RecentlyViewedItem,
  type UserActivityEntry,
  type UserBadgeDetail,
  type UserDashboardStats,
  type UserSolutionSummary,
} from '@/services';
import type { CategoryRow } from '@/services/categoryService';
import type { ProblemVisibilityDb } from '@/types/database';
import { useAuth } from '@/hooks/useAuth';
import { useTranslation } from '@/lib/i18n';
import { formatDateByLocale, formatNumberByLocale } from '@/lib/i18n/localeFormat';
import { estimateReadingMinutes } from '@/lib/readingTime';
import { canEditPost, getRemainingEditLabel } from '@/lib/postTypeMeta';
import { AnimatedCounter, PageReveal } from '@/components/common';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';
import { SettingsPage } from './AccountPages';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function ActivityChart({
  series,
  periodLabel,
}: {
  series: ActivitySeriesPoint[];
  periodLabel: string;
}) {
  const totals = series.map((pt) => pt.posts + pt.solutions + pt.comments + pt.likes);
  const maxVal = Math.max(1, ...totals);
  const hasAny = totals.some((t) => t > 0);

  if (series.length === 0 || !hasAny) {
    return (
      <div className="flex min-h-44 flex-col items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-4 py-8 text-center">
        <Activity className="h-6 w-6 text-[var(--color-text-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-[var(--color-text-primary)]">
          No {periodLabel.toLowerCase()} activity recorded yet
        </p>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
          Publish a problem, submit a solution, or comment to build your activity chart.
        </p>
      </div>
    );
  }

  const width = 640;
  const height = 210;
  const padLeft = 30;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotW = plotW / Math.max(series.length, 1);
  const barW = Math.max(6, Math.min(28, slotW * 0.62));
  const labelStep = Math.max(1, Math.ceil(series.length / 8));

  const areaPoints = series
    .map((pt, i) => {
      const x = padLeft + i * slotW + slotW / 2;
      const total = pt.posts + pt.solutions + pt.comments + pt.likes;
      const y = padTop + plotH - (total / maxVal) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const firstX = (padLeft + slotW / 2).toFixed(1);
  const lastX = (padLeft + (series.length - 1) * slotW + slotW / 2).toFixed(1);
  const baseY = (padTop + plotH).toFixed(1);

  return (
    <div className="flex flex-col gap-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full min-w-[300px]"
          role="img"
          aria-label={`${periodLabel} activity chart showing posts, solutions, comments, and likes`}
        >
          <title>{periodLabel} activity chart</title>
          {[0, 0.5, 1].map((frac) => {
            const y = padTop + plotH - frac * plotH;
            const tick = Math.round(frac * maxVal);
            return (
              <g key={frac}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--color-border-subtle)"
                  strokeDasharray={frac === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--color-text-muted)"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          <polygon
            points={`${firstX},${baseY} ${areaPoints} ${lastX},${baseY}`}
            fill="var(--color-accent-blue-soft)"
            opacity="0.7"
          />
          <polyline
            points={areaPoints}
            fill="none"
            stroke="var(--color-accent-blue)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {series.map((pt, i) => {
            const xCenter = padLeft + i * slotW + slotW / 2;
            const xBar = xCenter - barW / 2;
            let currentTop = padTop + plotH;

            const segments = [
              { val: pt.posts, fill: 'var(--color-accent-blue)', key: 'posts' },
              { val: pt.solutions, fill: 'var(--color-accent-green)', key: 'solutions' },
              { val: pt.comments, fill: 'var(--color-accent-teal)', key: 'comments' },
              { val: pt.likes, fill: 'var(--color-accent-amber)', key: 'likes' },
            ];

            const shortDay = pt.day.length >= 10 ? pt.day.slice(5) : pt.day;

            return (
              <g key={pt.day}>
                {segments.map((seg) => {
                  if (seg.val <= 0) return null;
                  const segH = Math.max(2, (seg.val / maxVal) * plotH);
                  currentTop -= segH;
                  return (
                    <rect
                      key={seg.key}
                      x={xBar}
                      y={currentTop}
                      width={barW}
                      height={segH}
                      rx="3"
                      fill={seg.fill}
                      opacity="0.88"
                    >
                      <title>{`${pt.day}: ${seg.val} ${seg.key}`}</title>
                    </rect>
                  );
                })}
                {i % labelStep === 0 && (
                  <text
                    x={xCenter}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--color-text-muted)"
                  >
                    {shortDay}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-accent-blue)]" aria-hidden="true" />
          Posts
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-accent-green)]" aria-hidden="true" />
          Solutions
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-accent-teal)]" aria-hidden="true" />
          Comments
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-accent-amber)]" aria-hidden="true" />
          Likes
        </span>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user, profile } = useAuth();
  const { locale } = useTranslation();
  const [stats, setStats] = useState<UserDashboardStats | null>(null);
  const [badges, setBadges] = useState<UserBadgeDetail[]>([]);
  const [myProblems, setMyProblems] = useState<ProblemRow[]>([]);
  const [recentActivity, setRecentActivity] = useState<UserActivityEntry[]>([]);
  const [chartPeriod, setChartPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [loading, setLoading] = useState(true);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      setLoading(true);
      setMigrationNotice(null);
      const [statsRes, badgesRes, probsRes, actRes] = await Promise.all([
        gamificationService.getDashboardStats(),
        gamificationService.listUserBadges(user.id),
        problemService.listMyProblems(true),
        profileService.listUserActivity(user.id, 12),
      ]);
      if (!active) return;

      if (statsRes.ok) {
        setStats(statsRes.data);
      } else {
        setStats(null);
        setMigrationNotice(statsRes.error.message);
      }
      if (badgesRes.ok) setBadges(badgesRes.data);
      if (probsRes.ok) setMyProblems(probsRes.data);
      if (actRes.ok) setRecentActivity(actRes.data);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) {
    return (
      <EmptyState
        icon={<LayoutDashboard className="h-6 w-6" />}
        title="Sign in to view your dashboard"
        description="Track your real problems, solutions, reputation, streaks, and activity trends."
        action={
          <Link to={ROUTES.LOGIN}>
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  const reputation = stats?.reputation ?? 0;
  const levelInfo = levelFromPoints(reputation);
  const kpis = [
    { label: 'Problems Posted', value: stats?.posts_count ?? myProblems.filter((p) => p.status !== 'draft').length, icon: FileText, tone: 'text-[var(--color-accent-blue)]' },
    { label: 'Solutions Given', value: stats?.solutions_count ?? 0, icon: Lightbulb, tone: 'text-[var(--color-accent-teal)]' },
    { label: 'Accepted Solutions', value: stats?.accepted_solutions_count ?? 0, icon: CheckCircle2, tone: 'text-[var(--color-accent-green)]' },
    { label: 'Likes Received', value: stats?.likes_received ?? 0, icon: Heart, tone: 'text-[var(--color-accent-rose)]' },
    { label: 'Comments Received', value: stats?.comments_count ?? 0, icon: MessageCircle, tone: 'text-[var(--color-accent-blue)]' },
    { label: 'Followers', value: stats?.followers_count ?? 0, icon: Users, tone: 'text-[var(--color-accent-teal)]' },
    { label: 'Reputation', value: reputation, icon: Trophy, tone: 'text-[var(--color-accent-amber)]' },
    { label: 'Saved Items', value: stats?.saves_count ?? 0, icon: Bookmark, tone: 'text-[var(--color-text-secondary)]' },
  ];

  const activeSeries = chartPeriod === 'weekly' ? (stats?.weekly_series ?? []) : (stats?.monthly_series ?? []);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="cs-page-title text-[var(--color-text-primary)]">
            Dashboard{profile?.display_name ? ` · ${profile.display_name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Live personal analytics calculated strictly from your real database records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={ROUTES.PROBLEMS_CREATE}>
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
              Create Post
            </Button>
          </Link>
          <Link to={ROUTES.SAVED}>
            <Button size="sm" variant="secondary">Saved Hub</Button>
          </Link>
          <Link to={ROUTES.DRAFTS}>
            <Button size="sm" variant="secondary">Drafts</Button>
          </Link>
          <Link to={ROUTES.SETTINGS}>
            <Button size="sm" variant="outline" leftIcon={<Settings className="h-4 w-4" aria-hidden="true" />}>
              Settings
            </Button>
          </Link>
        </div>
      </div>

      {migrationNotice && <Alert tone="warning">{migrationNotice}</Alert>}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Skeleton className="h-24 rounded-[var(--radius-lg)]" />
          <Skeleton className="h-24 rounded-[var(--radius-lg)]" />
          <Skeleton className="h-24 rounded-[var(--radius-lg)]" />
          <Skeleton className="h-24 rounded-[var(--radius-lg)]" />
        </div>
      ) : (
        <>
          {/* Level & Streak Hero Strip */}
          <Card className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="blue">Level {levelInfo.level}</Badge>
                  <span className="text-sm font-bold text-[var(--color-text-primary)]">
                    {levelInfo.title}
                  </span>
                </div>
                <span className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">
                  {reputation} / {levelInfo.nextThreshold} pts ({levelInfo.progressPct}%)
                </span>
              </div>
              <div
                className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-ice)]"
                role="progressbar"
                aria-valuenow={levelInfo.progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Level ${levelInfo.level} progress`}
              >
                <div
                  className="h-full rounded-full bg-[var(--color-accent-blue)] transition-[width] duration-300"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--color-text-muted)]">
                <span>{stats?.badges_count ?? badges.length} badges earned</span>
                <span>{stats?.unread_notifications ?? 0} unread alerts</span>
                <span>{stats?.unread_messages ?? 0} unread messages</span>
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-[var(--color-border-subtle)] pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent-amber-soft)] text-[var(--color-accent-amber)]">
                <Flame className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
                  <AnimatedCounter value={stats?.current_streak ?? 0} />d
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Current streak · Best {stats?.longest_streak ?? 0}d
                </p>
              </div>
            </div>
          </Card>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map(({ label, value, icon: Icon, tone }) => (
              <Card key={label} padding="sm" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--color-text-secondary)]">{label}</span>
                  <Icon className={cn('h-4 w-4 shrink-0', tone)} aria-hidden="true" />
                </div>
                <p
                  className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]"
                  title={formatNumberByLocale(value, locale)}
                >
                  <AnimatedCounter value={value} />
                </p>
              </Card>
            ))}
          </div>

          {/* Weekly & Monthly Activity Chart */}
          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">Activity Overview</h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Daily breakdown of your posts, solutions, comments, and likes received.
                </p>
              </div>
              <Tabs
                value={chartPeriod}
                onChange={setChartPeriod}
                ariaLabel="Activity chart period"
                items={[
                  { value: 'weekly', label: 'Weekly' },
                  { value: 'monthly', label: 'Monthly' },
                ]}
              />
            </div>
            <ActivityChart
              series={activeSeries}
              periodLabel={chartPeriod === 'weekly' ? 'Weekly' : 'Monthly'}
            />
          </Card>

          {/* Earned Badges */}
          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                <Award className="h-4 w-4 text-[var(--color-accent-amber)]" aria-hidden="true" />
                Earned Badges
              </h2>
              <Link
                to={ROUTES.LEADERBOARD}
                className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
              >
                Leaderboard →
              </Link>
            </div>
            {badges.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">
                No badges earned yet. Submit helpful solutions and keep a streak to unlock achievements.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {badges.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-amber-soft)] text-[var(--color-accent-amber)]">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                        {b.name}
                      </p>
                      <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                        {b.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Post Performance Table & Recent Activity */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="flex flex-col gap-3 lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  Post Performance
                </h2>
                <Link
                  to={`${ROUTES.SAVED}?tab=my_problems`}
                  className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
                >
                  Manage all →
                </Link>
              </div>
              {myProblems.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--color-text-secondary)]">
                  You have not created any posts yet.
                </p>
              ) : (
                <div className="-mx-2 overflow-x-auto px-2">
                  <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--color-border-subtle)] text-xs font-semibold text-[var(--color-text-muted)]">
                        <th className="py-2 pr-3">Title</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3 text-right">Score</th>
                        <th className="py-2 pr-3 text-right">Solutions</th>
                        <th className="py-2 pr-3 text-right">Comments</th>
                        <th className="py-2 text-right">Updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-subtle)]">
                      {myProblems.slice(0, 10).map((p) => (
                        <tr key={p.id}>
                          <td className="max-w-[220px] py-2.5 pr-3">
                            <Link
                              to={p.status === 'draft' ? `/problems/${p.id}/edit` : `/problem/${p.id}`}
                              className="line-clamp-1 font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                            >
                              {p.title}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              tone={
                                p.status === 'solved'
                                  ? 'green'
                                  : p.status === 'draft'
                                    ? 'amber'
                                    : 'blue'
                              }
                            >
                              {p.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                            {formatNumberByLocale(p.votes_score, locale)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                            {formatNumberByLocale(p.solutions_count, locale)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                            {formatNumberByLocale(p.comments_count, locale)}
                          </td>
                          <td className="py-2.5 text-right text-xs whitespace-nowrap text-[var(--color-text-muted)]">
                            <time dateTime={p.updated_at}>
                              {formatDateByLocale(p.updated_at, { locale, style: 'medium' })}
                            </time>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="flex flex-col gap-3">
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Recent Activity
              </h2>
              {recentActivity.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--color-text-secondary)]">
                  Your recent posts, solutions, and reposts will appear here.
                </p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {recentActivity.map((entry) => (
                    <li key={entry.id}>
                      <Link
                        to={`/problem/${entry.target_id}`}
                        className="flex flex-col gap-0.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3 py-2 no-underline transition-colors hover:bg-[var(--color-bg-ice)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={entry.type === 'solution' ? 'green' : entry.type === 'repost' ? 'teal' : 'blue'}>
                            {entry.type}
                          </Badge>
                          <time
                            dateTime={entry.created_at}
                            title={formatDateByLocale(entry.created_at, { locale, style: 'datetime' })}
                            className="text-[11px] text-[var(--color-text-muted)]"
                          >
                            {formatDateByLocale(entry.created_at, { locale, style: 'medium' })}
                          </time>
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs font-semibold text-[var(--color-text-primary)]">
                          {entry.title}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </PageReveal>
  );
}

export type SavedHubTab =
  | 'saved_posts'
  | 'saved_solutions'
  | 'collections'
  | 'my_problems'
  | 'my_solutions'
  | 'my_comments'
  | 'liked_posts'
  | 'recently_viewed'
  | 'drafts'
  | 'following_activity';

const VALID_SAVED_TABS: readonly SavedHubTab[] = [
  'saved_posts',
  'saved_solutions',
  'collections',
  'my_problems',
  'my_solutions',
  'my_comments',
  'liked_posts',
  'recently_viewed',
  'drafts',
  'following_activity',
];

function isSavedHubTab(value: string | null | undefined): value is SavedHubTab {
  return Boolean(value && VALID_SAVED_TABS.includes(value as SavedHubTab));
}

interface EnrichedSavedPost {
  problem_id: string;
  created_at: string;
  title: string;
  status: string;
}

interface EnrichedSavedSolution {
  solution_id: string;
  problem_id: string | null;
  created_at: string;
  title: string;
  content: string;
}

interface MyCommentEntry {
  id: string;
  content: string;
  created_at: string;
  problem_id: string | null;
  solution_id: string | null;
  target_title: string;
}

interface LikedPostEntry {
  problem_id: string;
  created_at: string;
  title: string;
  status: string;
}

export function SavedItemsPage({ initialTab }: { initialTab?: SavedHubTab }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('tab');

  const resolvedTab: SavedHubTab = isSavedHubTab(queryTab)
    ? queryTab
    : (initialTab ?? 'saved_posts');

  const [tab, setTab] = useState<SavedHubTab>(resolvedTab);
  const [syncedInitial, setSyncedInitial] = useState<SavedHubTab>(resolvedTab);
  if (resolvedTab !== syncedInitial && (queryTab || initialTab)) {
    setSyncedInitial(resolvedTab);
    setTab(resolvedTab);
  }

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [savedPosts, setSavedPosts] = useState<EnrichedSavedPost[]>([]);
  const [savedSolutions, setSavedSolutions] = useState<EnrichedSavedSolution[]>([]);
  const [collections, setCollections] = useState<CollectionWithCount[]>([]);
  const [activeCollection, setActiveCollection] = useState<CollectionWithCount | null>(null);
  const [collectionItems, setCollectionItems] = useState<CollectionItemDetail[]>([]);
  const [myProblems, setMyProblems] = useState<ProblemRow[]>([]);
  const [mySolutions, setMySolutions] = useState<UserSolutionSummary[]>([]);
  const [myComments, setMyComments] = useState<MyCommentEntry[]>([]);
  const [likedPosts, setLikedPosts] = useState<LikedPostEntry[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>([]);
  const [drafts, setDrafts] = useState<ProblemRow[]>([]);
  const [followingFeed, setFollowingFeed] = useState<FeedItem[]>([]);

  // Collection dialog states
  const [colDialogOpen, setColDialogOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<CollectionWithCount | null>(null);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colPrivate, setColPrivate] = useState(true);
  const [colSaving, setColSaving] = useState(false);

  // Bulk actions on Saved Posts
  const [selectedSavedIds, setSelectedSavedIds] = useState<Set<string>>(() => new Set());
  const [bulkSavedBusy, setBulkSavedBusy] = useState(false);
  const [targetCollectionId, setTargetCollectionId] = useState('');

  useEffect(() => {
    if (!user || tab !== 'saved_posts' || collections.length > 0) return;
    let active = true;
    void collectionService.listMyCollections().then((res) => {
      if (active && res.ok) setCollections(res.data);
    });
    return () => {
      active = false;
    };
  }, [user, tab, collections.length]);

  const toggleSavedSelect = (problemId: string) => {
    setSelectedSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(problemId)) next.delete(problemId);
      else next.add(problemId);
      return next;
    });
  };

  const allSavedSelected =
    savedPosts.length > 0 && savedPosts.every((p) => selectedSavedIds.has(p.problem_id));

  const toggleSelectAllSaved = () => {
    if (allSavedSelected) {
      setSelectedSavedIds(new Set());
    } else {
      setSelectedSavedIds(new Set(savedPosts.map((p) => p.problem_id)));
    }
  };

  const handleBulkRemoveSaved = async () => {
    const ids = Array.from(selectedSavedIds);
    if (ids.length === 0) return;
    setBulkSavedBusy(true);
    await Promise.allSettled(ids.map((id) => savedService.unsaveProblem(id)));
    const idSet = new Set(ids);
    setSavedPosts((prev) => prev.filter((p) => !idSet.has(p.problem_id)));
    setSelectedSavedIds(new Set());
    setBulkSavedBusy(false);
    push({ variant: 'success', title: `Removed ${ids.length} saved post${ids.length === 1 ? '' : 's'}` });
  };

  const handleBulkMoveToCollection = async () => {
    const ids = Array.from(selectedSavedIds);
    if (ids.length === 0 || !targetCollectionId) return;
    setBulkSavedBusy(true);
    await Promise.allSettled(
      ids.map((id) => collectionService.addProblemToCollection(targetCollectionId, id)),
    );
    setSelectedSavedIds(new Set());
    setBulkSavedBusy(false);
    push({ variant: 'success', title: `Moved ${ids.length} post${ids.length === 1 ? '' : 's'} to collection` });
  };

  // Confirmations
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'collection'; id: string; label: string }
    | { kind: 'problem'; id: string; label: string }
    | { kind: 'history' }
    | null
  >(null);

  const handleSelectTab = (next: SavedHubTab) => {
    setTab(next);
    setSearchParams(next === 'saved_posts' ? {} : { tab: next }, { replace: true });
  };

  const loadTabData = useCallback(async (activeTab: SavedHubTab, uid: string) => {
    setLoading(true);
    setError(null);
    const client = getSupabaseClient();

    if (activeTab === 'saved_posts') {
      const res = await savedService.listSavedProblems(50);
      if (!res.ok) {
        setError(res.error.message);
      } else {
        const ids = res.data.map((r) => r.problem_id);
        const titleMap = new Map<string, { title: string; status: string }>();
        if (client && ids.length > 0) {
          const { data } = await client
            .from('problems')
            .select('id, title, status')
            .in('id', ids);
          for (const p of data ?? []) {
            titleMap.set(p.id, { title: p.title, status: p.status });
          }
        }
        setSavedPosts(
          res.data.map((r) => ({
            problem_id: r.problem_id,
            created_at: r.created_at,
            title: titleMap.get(r.problem_id)?.title ?? `Saved post (${r.problem_id.slice(0, 8)})`,
            status: titleMap.get(r.problem_id)?.status ?? 'open',
          })),
        );
      }
    } else if (activeTab === 'saved_solutions') {
      const res = await savedService.listSavedSolutions(50);
      if (!res.ok) {
        setError(res.error.message);
      } else {
        const ids = res.data.map((r) => r.solution_id);
        const solMap = new Map<string, { title: string; content: string; problem_id: string }>();
        if (client && ids.length > 0) {
          const { data } = await client
            .from('solutions')
            .select('id, title, content, problem_id')
            .in('id', ids);
          for (const s of data ?? []) {
            solMap.set(s.id, { title: s.title, content: s.content, problem_id: s.problem_id });
          }
        }
        setSavedSolutions(
          res.data.map((r) => {
            const detail = solMap.get(r.solution_id);
            return {
              solution_id: r.solution_id,
              problem_id: detail?.problem_id ?? null,
              created_at: r.created_at,
              title: detail?.title ?? `Saved solution (${r.solution_id.slice(0, 8)})`,
              content: detail?.content ?? '',
            };
          }),
        );
      }
    } else if (activeTab === 'collections') {
      const res = await collectionService.listMyCollections();
      if (!res.ok) {
        setError(res.error.message);
      } else {
        setCollections(res.data);
      }
    } else if (activeTab === 'my_problems') {
      const res = await problemService.listMyProblems(false);
      if (res.ok) setMyProblems(res.data);
      else setError(res.error.message);
    } else if (activeTab === 'drafts') {
      const res = await problemService.listMyProblems(true);
      if (res.ok) setDrafts(res.data.filter((p) => p.status === 'draft'));
      else setError(res.error.message);
    } else if (activeTab === 'my_solutions') {
      const res = await profileService.listUserSolutions(uid, 50);
      if (res.ok) setMySolutions(res.data);
      else setError(res.error.message);
    } else if (activeTab === 'my_comments') {
      if (!client) {
        setMyComments([]);
      } else {
        const { data, error: cErr } = await client
          .from('comments')
          .select('id, content, created_at, problem_id, solution_id, problems:problem_id(title), solutions:solution_id(title, problem_id)')
          .eq('author_id', uid)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(50);
        if (cErr) {
          setError(cErr.message);
        } else {
          const rows = (data ?? []) as unknown as Array<{
            id: string;
            content: string;
            created_at: string;
            problem_id: string | null;
            solution_id: string | null;
            problems?: { title: string } | null;
            solutions?: { title: string; problem_id: string } | null;
          }>;
          setMyComments(
            rows.map((r) => ({
              id: r.id,
              content: r.content,
              created_at: r.created_at,
              problem_id: r.problem_id ?? r.solutions?.problem_id ?? null,
              solution_id: r.solution_id,
              target_title: r.problems?.title ?? r.solutions?.title ?? 'Thread',
            })),
          );
        }
      }
    } else if (activeTab === 'liked_posts') {
      if (!client) {
        setLikedPosts([]);
      } else {
        const { data, error: lErr } = await client
          .from('post_likes')
          .select('problem_id, created_at, problems:problem_id(title, status)')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(50);
        if (lErr) {
          setError(lErr.message);
        } else {
          const rows = (data ?? []) as unknown as Array<{
            problem_id: string;
            created_at: string;
            problems?: { title: string; status: string } | null;
          }>;
          setLikedPosts(
            rows.map((r) => ({
              problem_id: r.problem_id,
              created_at: r.created_at,
              title: r.problems?.title ?? `Post (${r.problem_id.slice(0, 8)})`,
              status: r.problems?.status ?? 'open',
            })),
          );
        }
      }
    } else if (activeTab === 'recently_viewed') {
      const res = await engagementService.listRecentlyViewed(30);
      if (res.ok) setRecentlyViewed(res.data);
      else setError(res.error.message);
    } else if (activeTab === 'following_activity') {
      const res = await recommendationService.getFeed({ mode: 'following', limit: 30 });
      if (res.ok) setFollowingFeed(res.data);
      else setError(res.error.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadTabData(tab, user.id);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [tab, user, loadTabData]);

  const handleOpenCollection = async (col: CollectionWithCount) => {
    setActiveCollection(col);
    const res = await collectionService.listCollectionItems(col.id);
    if (res.ok) setCollectionItems(res.data);
    else push({ variant: 'error', title: 'Unable to load collection', description: res.error.message });
  };

  const handleSaveCollection = async (e: FormEvent) => {
    e.preventDefault();
    setColSaving(true);
    const res = editingCol
      ? await collectionService.updateCollection(editingCol.id, {
          name: colName,
          description: colDesc,
          isPrivate: colPrivate,
        })
      : await collectionService.createCollection({
          name: colName,
          description: colDesc,
          isPrivate: colPrivate,
        });
    setColSaving(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Collection save failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: editingCol ? 'Collection updated' : 'Collection created' });
    setColDialogOpen(false);
    setEditingCol(null);
    setColName('');
    setColDesc('');
    setColPrivate(true);
    if (user) void loadTabData('collections', user.id);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !user) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    if (target.kind === 'collection') {
      const res = await collectionService.deleteCollection(target.id);
      if (!res.ok) {
        push({ variant: 'error', title: 'Delete failed', description: res.error.message });
        return;
      }
      setCollections((prev) => prev.filter((c) => c.id !== target.id));
      if (activeCollection?.id === target.id) setActiveCollection(null);
      push({ variant: 'success', title: 'Collection deleted' });
    } else if (target.kind === 'problem') {
      const res = await problemService.softDeleteProblem(target.id);
      if (!res.ok) {
        push({ variant: 'error', title: 'Delete failed', description: res.error.message });
        return;
      }
      setDrafts((prev) => prev.filter((p) => p.id !== target.id));
      setMyProblems((prev) => prev.filter((p) => p.id !== target.id));
      push({ variant: 'success', title: 'Post deleted' });
    } else if (target.kind === 'history') {
      const res = await engagementService.clearRecentlyViewed();
      if (!res.ok) {
        push({ variant: 'error', title: 'Clear failed', description: res.error.message });
        return;
      }
      setRecentlyViewed([]);
      push({ variant: 'success', title: 'Viewing history cleared' });
    }
  };

  const handlePublishDraft = async (draft: ProblemRow) => {
    const res = await problemService.updateProblem(draft.id, { status: 'open' });
    if (!res.ok) {
      push({ variant: 'error', title: 'Publish failed', description: res.error.message });
      return;
    }
    setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
    push({ variant: 'success', title: 'Draft published', description: draft.title });
  };

  if (!user) {
    return (
      <EmptyState
        icon={<Bookmark className="h-6 w-6" />}
        title="Sign in to view your library & activity"
        description="Bookmarks, collections, drafts, comments, and viewing history sync to your account."
        action={
          <Link to={ROUTES.LOGIN}>
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[var(--color-text-primary)]">
            {tab === 'drafts' ? 'Drafts' : 'Saved & Activity Hub'}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Manage bookmarks, custom collections, drafts, authored threads, and activity history.
          </p>
        </div>
        {tab === 'collections' && (
          <Button
            size="sm"
            leftIcon={<FolderPlus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => {
              setEditingCol(null);
              setColName('');
              setColDesc('');
              setColPrivate(true);
              setColDialogOpen(true);
            }}
          >
            New Collection
          </Button>
        )}
        {tab === 'recently_viewed' && recentlyViewed.length > 0 && (
          <Button
            size="sm"
            variant="danger"
            leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setDeleteTarget({ kind: 'history' })}
          >
            Clear History
          </Button>
        )}
      </div>

      <Tabs
        value={tab}
        onChange={handleSelectTab}
        ariaLabel="Saved and activity sections"
        items={[
          { value: 'saved_posts', label: 'Saved Posts' },
          { value: 'saved_solutions', label: 'Saved Solutions' },
          { value: 'collections', label: 'Collections' },
          { value: 'my_problems', label: 'My Problems' },
          { value: 'my_solutions', label: 'My Solutions' },
          { value: 'my_comments', label: 'My Comments' },
          { value: 'liked_posts', label: 'Liked Posts' },
          { value: 'recently_viewed', label: 'Recently Viewed' },
          { value: 'drafts', label: 'Drafts' },
          { value: 'following_activity', label: 'Following' },
        ]}
      />

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : (
        <>
          {tab === 'saved_posts' && (
            savedPosts.length === 0 ? (
              <EmptyState
                icon={<Bookmark className="h-6 w-6" />}
                title="No saved posts yet"
                description="Bookmark any problem in the feed to revisit it here."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3.5 py-2">
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                    <input
                      type="checkbox"
                      checked={allSavedSelected}
                      onChange={toggleSelectAllSaved}
                      className="h-4 w-4 accent-[var(--color-accent-blue)]"
                    />
                    <span>
                      {selectedSavedIds.size > 0
                        ? `${selectedSavedIds.size} selected`
                        : 'Select all'}
                    </span>
                  </label>
                  {selectedSavedIds.size > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {collections.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Choose collection"
                            value={targetCollectionId}
                            onChange={(e) => setTargetCollectionId(e.target.value)}
                            className="min-h-[36px] rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                          >
                            <option value="">Collection...</option>
                            {collections.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={bulkSavedBusy}
                            disabled={!targetCollectionId}
                            onClick={() => void handleBulkMoveToCollection()}
                            className="min-h-[36px]"
                          >
                            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" /> Move to Collection
                          </Button>
                        </div>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        loading={bulkSavedBusy}
                        onClick={() => void handleBulkRemoveSaved()}
                        className="min-h-[36px]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove Selected
                      </Button>
                    </div>
                  )}
                </div>

                {savedPosts.map((item) => {
                  const isSelected = selectedSavedIds.has(item.problem_id);
                  return (
                    <Card
                      key={item.problem_id}
                      padding="sm"
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3',
                        isSelected && 'ring-2 ring-[var(--color-accent-blue)]/40',
                      )}
                    >
                      <label className="inline-flex shrink-0 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSavedSelect(item.problem_id)}
                          aria-label={`Select saved post: ${item.title}`}
                          className="h-4 w-4 accent-[var(--color-accent-blue)]"
                        />
                      </label>
                      <Link to={`/problem/${item.problem_id}`} className="min-w-0 flex-1 no-underline">
                        <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">{item.title}</p>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                          <Badge tone={item.status === 'solved' ? 'green' : 'blue'}>{item.status}</Badge>
                          <span>Saved {formatRelativeTime(item.created_at)}</span>
                        </div>
                      </Link>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void savedService.unsaveProblem(item.problem_id).then((res) => {
                            if (res.ok) {
                              setSavedPosts((prev) => prev.filter((p) => p.problem_id !== item.problem_id));
                              setSelectedSavedIds((prev) => {
                                if (!prev.has(item.problem_id)) return prev;
                                const next = new Set(prev);
                                next.delete(item.problem_id);
                                return next;
                              });
                            } else {
                              push({ variant: 'error', title: 'Remove failed', description: res.error.message });
                            }
                          });
                        }}
                      >
                        Remove
                      </Button>
                    </Card>
                  );
                })}
              </div>
            )
          )}

          {tab === 'saved_solutions' && (
            savedSolutions.length === 0 ? (
              <EmptyState
                icon={<Lightbulb className="h-6 w-6" />}
                title="No saved solutions yet"
                description="Save standout answers from problem threads to keep them handy."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {savedSolutions.map((item) => (
                  <Card key={item.solution_id} padding="sm" className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {item.problem_id ? (
                        <Link
                          to={`/problem/${item.problem_id}`}
                          className="text-sm font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                        >
                          {item.title}
                        </Link>
                      ) : (
                        <p className="text-sm font-bold text-[var(--color-text-primary)]">{item.title}</p>
                      )}
                      {item.content && (
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                          {item.content}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-text-muted)]">
                        <span>Saved {formatRelativeTime(item.created_at)}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-blue-soft)] px-2 py-0.5 font-medium text-[var(--color-accent-blue)]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {estimateReadingMinutes(item.title, item.content ?? '')}m read
                        </span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void savedService.unsaveSolution(item.solution_id).then((res) => {
                          if (res.ok) {
                            setSavedSolutions((prev) => prev.filter((s) => s.solution_id !== item.solution_id));
                          } else {
                            push({ variant: 'error', title: 'Remove failed', description: res.error.message });
                          }
                        });
                      }}
                    >
                      Remove
                    </Button>
                  </Card>
                ))}
              </div>
            )
          )}

          {tab === 'collections' && (
            <div className="flex flex-col gap-4">
              {activeCollection ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Button size="sm" variant="ghost" onClick={() => setActiveCollection(null)}>
                        ← Back to Collections
                      </Button>
                      <h2 className="mt-1 text-lg font-bold text-[var(--color-text-primary)]">
                        {activeCollection.name}
                      </h2>
                      {activeCollection.description && (
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {activeCollection.description}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingCol(activeCollection);
                          setColName(activeCollection.name);
                          setColDesc(activeCollection.description);
                          setColPrivate(activeCollection.is_private);
                          setColDialogOpen(true);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'collection',
                            id: activeCollection.id,
                            label: activeCollection.name,
                          })
                        }
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                  {collectionItems.length === 0 ? (
                    <EmptyState
                      icon={<Bookmark className="h-6 w-6" />}
                      title="Collection is empty"
                      description="Save problems or solutions to this collection from the feed."
                    />
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {collectionItems.map((ci) => {
                        const targetUrl = ci.problem_id
                          ? `/problem/${ci.problem_id}`
                          : ci.solution?.problem_id
                            ? `/problem/${ci.solution.problem_id}`
                            : ROUTES.HOME;
                        const label = ci.problem?.title ?? ci.solution?.title ?? 'Saved item';
                        return (
                          <Card key={ci.id} padding="sm" className="flex flex-wrap items-center justify-between gap-3">
                            <Link to={targetUrl} className="min-w-0 flex-1 no-underline">
                              <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                                {label}
                              </p>
                              <p className="text-xs text-[var(--color-text-muted)]">
                                {ci.solution_id ? 'Solution' : 'Problem'} · Added {formatRelativeTime(ci.added_at)}
                              </p>
                            </Link>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                void collectionService.removeItem(ci.id).then((res) => {
                                  if (res.ok) {
                                    setCollectionItems((prev) => prev.filter((x) => x.id !== ci.id));
                                    setCollections((prev) =>
                                      prev.map((c) =>
                                        c.id === activeCollection.id
                                          ? { ...c, items_count: Math.max(0, c.items_count - 1) }
                                          : c,
                                      ),
                                    );
                                  } else {
                                    push({ variant: 'error', title: 'Remove failed', description: res.error.message });
                                  }
                                });
                              }}
                            >
                              Remove
                            </Button>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : collections.length === 0 ? (
                <EmptyState
                  icon={<FolderPlus className="h-6 w-6" />}
                  title="No collections yet"
                  description="Organize bookmarked problems and solutions into custom folders."
                  action={
                    <Button onClick={() => setColDialogOpen(true)}>Create Collection</Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {collections.map((col) => (
                    <Card key={col.id} interactive className="flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenCollection(col)}
                            className="cursor-pointer text-left text-base font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                          >
                            {col.name}
                          </button>
                          <Badge tone={col.is_private ? 'neutral' : 'blue'}>
                            {col.is_private ? 'Private' : 'Public'}
                          </Badge>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                          {col.description || 'No description'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3">
                        <span className="text-xs text-[var(--color-text-muted)]">
                          {col.items_count} items
                        </span>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="ghost" onClick={() => void handleOpenCollection(col)}>
                            Open
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingCol(col);
                              setColName(col.name);
                              setColDesc(col.description);
                              setColPrivate(col.is_private);
                              setColDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setDeleteTarget({ kind: 'collection', id: col.id, label: col.name })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-rose)]" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'my_problems' && (
            myProblems.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="No published problems yet"
                description="Share your first problem to start receiving community solutions."
                action={
                  <Link to={ROUTES.PROBLEMS_CREATE}>
                    <Button>Create Post</Button>
                  </Link>
                }
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {myProblems.map((p) => (
                  <Card key={p.id} padding="sm" className="flex flex-wrap items-center justify-between gap-3">
                    <Link to={`/problem/${p.id}`} className="min-w-0 flex-1 no-underline">
                      <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">{p.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                        <Badge tone={p.status === 'solved' ? 'green' : 'blue'}>{p.status}</Badge>
                        <Badge tone="neutral">{p.visibility}</Badge>
                        {p.bounty_points > 0 && <Badge tone="amber">{p.bounty_points} pts</Badge>}
                        <span>{p.solutions_count} solutions · {formatRelativeTime(p.created_at)}</span>
                      </div>
                    </Link>
                    <div className="flex gap-1.5">
                      <Link to={`/problems/${p.id}/edit`}>
                        <Button size="sm" variant="secondary">Edit</Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleteTarget({ kind: 'problem', id: p.id, label: p.title })}
                      >
                        Delete
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )
          )}

          {tab === 'my_solutions' && (
            mySolutions.length === 0 ? (
              <EmptyState
                icon={<Lightbulb className="h-6 w-6" />}
                title="No solutions submitted yet"
                description="Help solve open problems to build your reputation and badges."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {mySolutions.map((s) => (
                  <Link
                    key={s.id}
                    to={`/problem/${s.problem_id}`}
                    className="cs-surface block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--color-text-muted)]">
                        On <strong className="text-[var(--color-text-primary)]">{s.problem_title}</strong>
                      </p>
                      <div className="flex items-center gap-1.5">
                        {s.is_accepted && <Badge tone="green">Accepted</Badge>}
                        <Badge tone="neutral">{s.votes_score} score</Badge>
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[var(--color-text-primary)]">{s.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">{s.content}</p>
                  </Link>
                ))}
              </div>
            )
          )}

          {tab === 'my_comments' && (
            myComments.length === 0 ? (
              <EmptyState
                icon={<MessageCircle className="h-6 w-6" />}
                title="No comments yet"
                description="Comments and replies you post across CrowdSolve appear here."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {myComments.map((c) => (
                  <Link
                    key={c.id}
                    to={c.problem_id ? `/problem/${c.problem_id}` : ROUTES.HOME}
                    className="cs-surface block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                      <span className="truncate font-semibold text-[var(--color-text-primary)]">
                        On {c.target_title}
                      </span>
                      <span className="shrink-0">{formatRelativeTime(c.created_at)}</span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm text-[var(--color-text-secondary)]">{c.content}</p>
                  </Link>
                ))}
              </div>
            )
          )}

          {tab === 'liked_posts' && (
            likedPosts.length === 0 ? (
              <EmptyState
                icon={<Heart className="h-6 w-6" />}
                title="No liked posts yet"
                description="Posts you like will show up here for easy lookup."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {likedPosts.map((item) => (
                  <Link
                    key={item.problem_id}
                    to={`/problem/${item.problem_id}`}
                    className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">{item.title}</p>
                      <Badge tone={item.status === 'solved' ? 'green' : 'blue'} className="mt-1">
                        {item.status}
                      </Badge>
                    </div>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      Liked {formatRelativeTime(item.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            )
          )}

          {tab === 'recently_viewed' && (
            recentlyViewed.length === 0 ? (
              <EmptyState
                icon={<History className="h-6 w-6" />}
                title="No recently viewed threads"
                description="Problems you open will appear here automatically."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {recentlyViewed.map((item) => (
                  <Link
                    key={item.problem_id}
                    to={`/problem/${item.problem_id}`}
                    className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">{item.title}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <Badge tone="neutral">{item.category_name}</Badge>
                        <Badge tone={item.status === 'solved' ? 'green' : 'blue'}>{item.status}</Badge>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatRelativeTime(item.viewed_at)}
                    </span>
                  </Link>
                ))}
              </div>
            )
          )}

          {tab === 'drafts' && (
            drafts.length === 0 ? (
              <EmptyState
                icon={<Edit3 className="h-6 w-6" />}
                title="No saved drafts"
                description="Save any in-progress post as a draft to finish and publish later."
                action={
                  <Link to={ROUTES.PROBLEMS_CREATE}>
                    <Button>Start a Draft</Button>
                  </Link>
                }
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {drafts.map((draft) => (
                  <Card key={draft.id} padding="sm" className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="amber">Draft</Badge>
                        <Badge tone="neutral">{draft.visibility}</Badge>
                        <span className="text-xs text-[var(--color-text-muted)]">
                          Updated {formatRelativeTime(draft.updated_at)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-[var(--color-text-primary)]">
                        {draft.title || 'Untitled draft'}
                      </p>
                      <p className="line-clamp-1 text-xs text-[var(--color-text-secondary)]">
                        {draft.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Link to={`/problems/${draft.id}/edit`}>
                        <Button size="sm" variant="secondary">Edit</Button>
                      </Link>
                      <Button size="sm" variant="solve" onClick={() => void handlePublishDraft(draft)}>
                        Publish
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleteTarget({ kind: 'problem', id: draft.id, label: draft.title })}
                      >
                        Delete
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )
          )}

          {tab === 'following_activity' && (
            followingFeed.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="No activity from followed members"
                description="Follow contributors on the Leaderboard or Explore page to see their latest posts here."
                action={
                  <Link to={ROUTES.LEADERBOARD}>
                    <Button variant="secondary">Discover Contributors</Button>
                  </Link>
                }
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {followingFeed.map((item) => (
                  <Link
                    key={item.id}
                    to={`/problem/${item.id}`}
                    className="cs-surface block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
                      <span>
                        <strong className="text-[var(--color-text-primary)]">{item.author_display_name}</strong>{' '}
                        in {item.category_name}
                      </span>
                      <span>{formatRelativeTime(item.created_at)}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[var(--color-text-primary)]">{item.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                      {item.description}
                    </p>
                  </Link>
                ))}
              </div>
            )
          )}
        </>
      )}

      <Dialog
        open={colDialogOpen}
        onClose={() => setColDialogOpen(false)}
        title={editingCol ? 'Edit Collection' : 'New Collection'}
        description="Group saved posts and solutions by topic or project."
        size="sm"
      >
        <form onSubmit={(e) => void handleSaveCollection(e)} className="flex flex-col gap-4">
          <Input
            label="Collection name"
            value={colName}
            onChange={(e) => setColName(e.target.value)}
            maxLength={80}
            required
          />
          <Textarea
            label="Description"
            value={colDesc}
            onChange={(e) => setColDesc(e.target.value)}
            rows={2}
            maxLength={300}
          />
          <Toggle
            label="Private collection"
            description="Only you can see this collection."
            checked={colPrivate}
            onChange={setColPrivate}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setColDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={colSaving}>
              {editingCol ? 'Save' : 'Create'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmationDialog
        open={deleteTarget !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title={
          deleteTarget?.kind === 'collection'
            ? 'Delete collection?'
            : deleteTarget?.kind === 'history'
              ? 'Clear viewing history?'
              : 'Delete post?'
        }
        description={
          deleteTarget?.kind === 'collection'
            ? `"${deleteTarget.label}" will be removed. Your underlying bookmarks remain untouched.`
            : deleteTarget?.kind === 'history'
              ? 'This removes your recently viewed problem list from your account.'
              : `"${deleteTarget?.label ?? 'This post'}" will be removed from your profile and feeds.`
        }
        confirmLabel="Delete"
        destructive
      />
    </PageReveal>
  );
}

export function EditProblemPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [visibility, setVisibility] = useState<ProblemVisibilityDb>('public');
  const [status, setStatus] = useState<string>('open');
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [bountyPoints, setBountyPoints] = useState(0);
  const [links, setLinks] = useState<ProblemLinkItem[]>([]);
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [myReputation, setMyReputation] = useState<number | null>(null);
  const [authorId, setAuthorId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void (async () => {
      const [probRes, catRes] = await Promise.all([
        problemService.getProblemById(id),
        categoryService.listActive(),
      ]);
      if (!active) return;
      if (catRes.ok) setCategories(catRes.data);
      if (probRes.ok && probRes.data) {
        const p = probRes.data;
        setAuthorId(p.author_id);
        setTitle(p.title);
        setDescription(p.description);
        setExpectedOutcome(p.expected_outcome ?? '');
        setCategoryId(p.category_id);
        setVisibility(p.visibility);
        setStatus(p.status);
        setCreatedAt(p.created_at ?? null);
        setIsAnonymous(Boolean(p.is_anonymous));
        setBountyPoints(Number(p.bounty_points ?? 0));
        setLinks(Array.isArray(p.links) ? (p.links as unknown as ProblemLinkItem[]) : []);
      }

      if (user) {
        const dashRes = await gamificationService.getDashboardStats();
        if (active && dashRes.ok) {
          setMyReputation(dashRes.data.reputation);
        }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [id, user]);

  const handleAddLink = () => {
    if (!newLinkUrl.trim()) return;
    if (!isValidHttpUrl(newLinkUrl)) {
      push({ variant: 'error', title: 'Invalid URL', description: 'Use a valid http:// or https:// URL.' });
      return;
    }
    setLinks((prev) => [...prev, { url: newLinkUrl.trim(), label: newLinkLabel.trim() || undefined }]);
    setNewLinkUrl('');
    setNewLinkLabel('');
  };

  const handleSave = async (e: FormEvent, publishNow = false) => {
    e.preventDefault();
    if (!id) return;

    const cleanBounty = Math.max(0, Math.floor(Number.isFinite(bountyPoints) ? bountyPoints : 0));
    if (myReputation !== null && cleanBounty > myReputation) {
      push({
        variant: 'error',
        title: 'Bounty exceeds available reputation',
        description: `You currently have ${myReputation} reputation points.`,
      });
      return;
    }

    setSaving(true);
    const res = await problemService.updateProblem(id, {
      title: title.trim(),
      description: description.trim(),
      expectedOutcome: expectedOutcome.trim() || null,
      categoryId: categoryId || undefined,
      visibility,
      status: publishNow ? 'open' : undefined,
      links,
      isAnonymous,
      bountyPoints: cleanBounty,
    });
    if (res.ok && tagsInput.trim()) {
      const parsed = tagsInput.split(/[,\s]+/).filter(Boolean);
      await tagService.attachTags(id, parsed);
    }
    setSaving(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    push({
      variant: 'success',
      title: publishNow ? 'Draft published!' : 'Post updated',
    });
    navigate(publishNow ? ROUTES.HOME : `/problem/${id}`, { replace: true });
  };

  if (loading) return <Skeleton className="h-72 w-full rounded-[var(--radius-xl)]" />;

  if (!authorId) {
    return (
      <EmptyState
        icon={<FileText className="h-6 w-6" />}
        title="Post not found"
        description="This problem may have been deleted or you do not have access."
        action={
          <Link to={ROUTES.HOME}>
            <Button>Back to Feed</Button>
          </Link>
        }
      />
    );
  }

  if (user && authorId !== user.id) {
    return (
      <Alert tone="warning">
        Only the original author can edit this post.
      </Alert>
    );
  }

  const isDraft = status === 'draft';
  const editableNow = canEditPost(createdAt, status);
  const remainingEdit = getRemainingEditLabel(createdAt, status);

  if (!editableNow) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="warning">
          This post can no longer be edited because the 1-hour editing window after publishing has expired. You can still view or delete it from the post page.
        </Alert>
        <div className="flex gap-2">
          <Link to={`/problem/${id}`}>
            <Button variant="secondary">Back to Post</Button>
          </Link>
          <Link to={ROUTES.HOME}>
            <Button variant="ghost">Home Feed</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <PageReveal>
      <form
        onSubmit={(e) => void handleSave(e, false)}
        className="cs-surface flex flex-col gap-5 rounded-[var(--radius-xl)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[22px] font-bold text-[var(--color-text-primary)]">
              {isDraft ? 'Edit Draft' : 'Edit Post'}
            </h1>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {isDraft
                ? 'Update visibility, links, tags, bounty points, or publish your draft.'
                : 'Posts can be edited within 1 hour of publishing.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {remainingEdit && <Badge tone="amber">{remainingEdit}</Badge>}
            <Badge tone={isDraft ? 'amber' : 'blue'}>{status}</Badge>
          </div>
        </div>

        <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} />
        <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={6} required />
        <Textarea
          label="Expected outcome (optional)"
          value={expectedOutcome}
          onChange={(e) => setExpectedOutcome(e.target.value)}
          rows={2}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-category" className="text-sm font-medium text-[var(--color-text-primary)]">
              Category
            </label>
            <select
              id="edit-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="min-h-11 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-visibility" className="text-sm font-medium text-[var(--color-text-primary)]">
              Visibility
            </label>
            <select
              id="edit-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as ProblemVisibilityDb)}
              className="min-h-11 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
            >
              <option value="public">Public (everyone)</option>
              <option value="unlisted">Unlisted (direct link)</option>
              <option value="followers">Followers only</option>
              <option value="private">Private (only you)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Add tags (comma or space separated)"
            placeholder="react, postgres, performance"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          <Input
            label="Reputation bounty points"
            type="number"
            min={0}
            value={String(bountyPoints)}
            onChange={(e) => setBountyPoints(Number(e.target.value))}
            hint={myReputation !== null ? `Available balance: ${myReputation} pts (no real money)` : 'Points-only reward'}
          />
        </div>

        {/* External Links */}
        <div className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
            <Link2 className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
            Reference links
          </h2>
          {links.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {links.map((lk, idx) => (
                <li key={`${lk.url}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                  <a
                    href={lk.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-w-0 items-center gap-1 truncate text-[var(--color-accent-blue)] hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{lk.label || lk.url}</span>
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setLinks((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            <input
              type="url"
              placeholder="https://example.com"
              value={newLinkUrl}
              onChange={(e) => setNewLinkUrl(e.target.value)}
              className="min-h-10 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] sm:col-span-3"
            />
            <input
              type="text"
              placeholder="Label (optional)"
              value={newLinkLabel}
              onChange={(e) => setNewLinkLabel(e.target.value)}
              className="min-h-10 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] sm:col-span-1"
            />
            <Button type="button" variant="secondary" size="sm" onClick={handleAddLink}>
              Add
            </Button>
          </div>
        </div>

        <Toggle
          label="Post anonymously"
          description="Your display name and avatar remain hidden from other members on public feeds."
          checked={isAnonymous}
          onChange={setIsAnonymous}
        />

        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save Changes
          </Button>
          {isDraft && (
            <Button
              type="button"
              variant="solve"
              loading={saving}
              onClick={(e) => void handleSave(e, true)}
            >
              Publish Draft
            </Button>
          )}
        </div>
      </form>
    </PageReveal>
  );
}

export function ChallengeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { push } = useToast();

  const [challenge, setChallenge] = useState<ChallengeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [entryTitle, setEntryTitle] = useState('');
  const [entrySummary, setEntrySummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void challengeService.listPublic(50).then((res) => {
      if (!active) return;
      if (res.ok) {
        setChallenge(res.data.find((c) => c.id === id) ?? null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const handleSubmitEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (!challenge || !user) return;
    setSubmitting(true);
    const res = await challengeService.submitEntry({
      challengeId: challenge.id,
      title: entryTitle.trim(),
      summary: entrySummary.trim(),
    });
    setSubmitting(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Submission failed', description: res.error.message });
      return;
    }
    setSubmitted(true);
    setEntryTitle('');
    setEntrySummary('');
    push({ variant: 'success', title: 'Challenge entry submitted!' });
  };

  if (loading) return <Skeleton className="h-56 w-full rounded-[var(--radius-xl)]" />;
  if (!challenge) {
    return (
      <EmptyState
        icon={<Trophy className="h-6 w-6" />}
        title="Challenge not found"
        description="This challenge may have closed or does not exist."
        action={
          <Link to={ROUTES.CHALLENGES}>
            <Button>Browse Challenges</Button>
          </Link>
        }
      />
    );
  }

  return (
    <PageReveal className="flex flex-col gap-5">
      <Card padding="none" className="overflow-hidden rounded-[var(--radius-xl)]">
        {challenge.image_url && (
          <img
            src={challenge.image_url}
            alt={challenge.title}
            className="max-h-72 w-full object-cover"
          />
        )}
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={challenge.status === 'active' || challenge.status === 'open' ? 'green' : 'neutral'} className="capitalize">
              {challenge.status}
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {challenge.participants_count} participants
            </span>
            {challenge.deadline_at && (
              <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Deadline {new Date(challenge.deadline_at).toLocaleDateString()}
              </span>
            )}
          </div>
          <h1 className="mt-3 text-[24px] font-bold text-[var(--color-text-primary)]">
            {challenge.title}
          </h1>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {challenge.description}
          </p>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">
            Submit a Solution Entry
          </h2>
          <Link to={ROUTES.PROBLEMS_CREATE} className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline">
            Or start a public discussion →
          </Link>
        </div>

        {!user ? (
          <Alert tone="info">
            Sign in to submit your entry to this challenge.{' '}
            <Link to={ROUTES.LOGIN} className="font-semibold underline">
              Sign In
            </Link>
          </Alert>
        ) : submitted ? (
          <Alert tone="success">
            Your solution entry has been recorded! You can submit another update below if needed.
          </Alert>
        ) : null}

        {user && (
          <form onSubmit={(e) => void handleSubmitEntry(e)} className="flex flex-col gap-4">
            <Input
              label="Entry title"
              placeholder="Concise title for your solution approach"
              value={entryTitle}
              onChange={(e) => setEntryTitle(e.target.value)}
              required
              maxLength={140}
            />
            <Textarea
              label="Solution summary"
              placeholder="Explain your approach, measurable impact, and steps others can reproduce."
              value={entrySummary}
              onChange={(e) => setEntrySummary(e.target.value)}
              rows={5}
              required
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="solve"
                loading={submitting}
                leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              >
                Submit Entry
              </Button>
            </div>
          </form>
        )}
      </Card>
    </PageReveal>
  );
}

export function KnowledgeLibraryPage() {
  const [problems, setProblems] = useState<ProblemRow[]>([]);
  const [solutions, setSolutions] = useState<PopularSolutionSummary[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [selectedCat, setSelectedCat] = useState('all');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'solved' | 'solutions'>('solved');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      const [probsRes, solsRes, catRes] = await Promise.all([
        problemService.listProblems({ status: 'solved', limit: 50 }),
        solutionService.listPopularSolutions(50, 0),
        categoryService.listActive(),
      ]);
      if (!active) return;
      if (probsRes.ok) setProblems(probsRes.data);
      else setError(probsRes.error.message);
      if (solsRes.ok) setSolutions(solsRes.data.filter((s) => s.is_accepted));
      if (catRes.ok) setCategories(catRes.data);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const catNameById = useMemo(() => {
    const map = new Map<string, { name: string; slug: string }>();
    for (const c of categories) {
      map.set(c.id, { name: c.name, slug: c.slug });
    }
    return map;
  }, [categories]);

  const filteredProblems = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return problems.filter((p) => {
      const catInfo = catNameById.get(p.category_id);
      if (selectedCat !== 'all' && catInfo?.slug !== selectedCat && p.category_id !== selectedCat) {
        return false;
      }
      if (tokens.length === 0) return true;
      const haystack = `${p.title} ${p.description} ${catInfo?.name ?? ''}`.toLowerCase();
      return tokens.every((tk) => haystack.includes(tk));
    });
  }, [problems, query, selectedCat, catNameById]);

  const filteredSolutions = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return solutions.filter((s) => {
      if (selectedCat !== 'all' && s.category_slug !== selectedCat) return false;
      if (tokens.length === 0) return true;
      const haystack = `${s.title} ${s.content} ${s.problem_title} ${s.category_name}`.toLowerCase();
      return tokens.every((tk) => haystack.includes(tk));
    });
  }, [solutions, query, selectedCat]);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title flex items-center gap-2 text-[var(--color-text-primary)]">
            <BookOpen className="h-6 w-6 text-[var(--color-accent-green)]" aria-hidden="true" />
            Knowledge Library
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Searchable archive of verified solved problems and community-accepted solutions.
          </p>
        </div>
        <Link to={ROUTES.PROBLEMS}>
          <Button size="sm" variant="secondary">Browse All Problems</Button>
        </Link>
      </div>

      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search solved problems, solutions, and keywords..."
            aria-label="Search knowledge library"
            className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-2 pl-10 pr-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
          />
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={cn(
              'min-h-9 shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
              selectedCat === 'all'
                ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
            )}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.slug)}
              className={cn(
                'min-h-9 shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                selectedCat === cat.slug
                  ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="Knowledge archive views"
        items={[
          { value: 'solved', label: 'Solved Problems', count: filteredProblems.length },
          { value: 'solutions', label: 'Accepted Solutions', count: filteredSolutions.length },
        ]}
      />

      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : tab === 'solved' ? (
        filteredProblems.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-6 w-6" />}
            title="No solved problems match"
            description="When authors accept a community solution, the thread is archived here automatically."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filteredProblems.map((p) => {
              const cat = catNameById.get(p.category_id);
              return (
                <Link
                  key={p.id}
                  to={`/problem/${p.id}`}
                  className="cs-surface cs-card-interactive block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="green">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Solved
                      </Badge>
                      {cat && <Badge tone="blue">{cat.name}</Badge>}
                    </div>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(p.updated_at)}
                    </span>
                  </div>
                  <h2 className="mt-2 text-base font-bold text-[var(--color-text-primary)]">{p.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                    {p.description}
                  </p>
                  <p className="mt-2.5 text-xs text-[var(--color-text-muted)]">
                    {p.solutions_count} solutions · {p.comments_count} comments · {p.votes_score} score
                  </p>
                </Link>
              );
            })}
          </div>
        )
      ) : filteredSolutions.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No accepted solutions match"
          description="Accepted solutions from real community threads appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredSolutions.map((s) => (
            <Link
              key={s.id}
              to={`/problem/${s.problem_id}`}
              className="cs-surface cs-card-interactive block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="green">Accepted</Badge>
                  <Badge tone="blue">{s.category_name}</Badge>
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {formatRelativeTime(s.created_at)}
                </span>
              </div>
              <h2 className="mt-2 text-base font-bold text-[var(--color-text-primary)]">{s.title}</h2>
              <p className="mt-1 text-xs font-medium text-[var(--color-text-muted)]">
                For: {s.problem_title} · by {s.author_display_name}
              </p>
              <p className="mt-1.5 line-clamp-3 text-sm text-[var(--color-text-secondary)]">
                {s.content}
              </p>
            </Link>
          ))}
        </div>
      )}
    </PageReveal>
  );
}

export function EditProfilePage() {
  return <SettingsPage />;
}

export function ProfileSubPage({
  tab,
  section,
}: {
  tab?: 'problems' | 'solutions' | 'activity';
  section?: 'problems' | 'solutions' | 'activity';
}) {
  const activeTab = tab ?? section ?? 'problems';
  const { username } = useParams<{ username: string }>();
  const [items, setItems] = useState<Array<{ id: string; title: string; link: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!username) return;
    let active = true;
    void profileService.getByUsername(username).then(async (res) => {
      if (!active || !res.ok || !res.data) {
        if (active) setLoading(false);
        return;
      }
      if (activeTab === 'solutions') {
        const sols = await profileService.listUserSolutions(res.data.id, 30);
        if (active && sols.ok) {
          setItems(sols.data.map((s) => ({ id: s.id, title: s.title, link: `/problem/${s.problem_id}`, created_at: s.created_at })));
        }
      } else if (activeTab === 'activity') {
        const act = await profileService.listUserActivity(res.data.id, 30);
        if (active && act.ok) {
          setItems(act.data.map((a) => ({ id: a.id, title: a.title, link: `/problem/${a.target_id}`, created_at: a.created_at })));
        }
      } else {
        const probs = await profileService.listUserProblems(res.data.id, 30);
        if (active && probs.ok) {
          setItems(probs.data.map((p) => ({ id: p.id, title: p.title, link: `/problem/${p.id}`, created_at: p.created_at })));
        }
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [username, activeTab]);

  return (
    <PageReveal className="flex flex-col gap-4">
      <h1 className="text-[22px] font-bold capitalize text-[var(--color-text-primary)]">
        @{username} · {activeTab}
      </h1>
      {loading ? (
        <Skeleton className="h-32 w-full rounded-[var(--radius-lg)]" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-5 w-5" />}
          title={`No ${activeTab} yet`}
          description="Real activity will appear here."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item) => (
            <Link
              key={item.id}
              to={item.link}
              className="cs-surface block rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
            >
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">{item.title}</p>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">{formatRelativeTime(item.created_at)}</p>
            </Link>
          ))}
        </div>
      )}
    </PageReveal>
  );
}
