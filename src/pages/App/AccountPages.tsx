import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AtSign,
  Award,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Download,
  Flame,
  Heart,
  ImagePlus,
  KeyRound,
  Laptop,
  Lightbulb,
  LogOut,
  MessageCircle,
  MessageSquare,
  Monitor,
  Moon,
  Palette,
  Repeat2,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
  User,
  UserPlus,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  attachmentService,
  authService,
  categoryService,
  downloadJsonExport,
  engagementService,
  gamificationService,
  getNotificationTargetRoute,
  levelFromPoints,
  notificationService,
  privacyService,
  profileService,
  recommendationService,
  securityService,
  type LeaderboardPeriod,
  type MfaFactorSummary,
  type NotificationPrefs,
  type NotificationRecord,
  type PeriodLeaderboardEntry,
  type PersonalizedCategory,
  type SafetyUserSummary,
  type TotpEnrollmentResult,
  type UserSessionRecord,
} from '@/services';
import type { CategoryRow } from '@/services/categoryService';
import type { FontSizePreferenceDb, ThemePreferenceDb } from '@/types/database';
import { useAuth } from '@/hooks/useAuth';
import { usePreferences } from '@/app/providers/PreferencesContext';
import { SUPPORTED_LOCALES, useTranslation, type Locale } from '@/lib/i18n';
import { formatDateByLocale } from '@/lib/i18n/localeFormat';
import { DownloadAppButton, PageReveal, resetOnboardingTour, WebPushSettingsCard } from '@/components/common';
import { VerifiedBadge } from '@/components/social';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

export { MessagesPage } from './MessagesPage';
export { ProfilePage } from './ProfilePage';

function toSafeQrSrc(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('<svg')) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
  }
  return null;
}

function parseLeaderboardPeriod(raw: string | null): LeaderboardPeriod {
  if (raw === 'weekly' || raw === 'monthly') return raw;
  return 'all';
}

export function LeaderboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [period, setPeriodState] = useState<LeaderboardPeriod>(() =>
    parseLeaderboardPeriod(searchParams.get('period')),
  );
  const [categoryId, setCategoryIdState] = useState<string>(() => searchParams.get('category') ?? '');
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [rows, setRows] = useState<PeriodLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setPeriod = useCallback(
    (next: LeaderboardPeriod) => {
      setPeriodState(next);
      const updated = new URLSearchParams(searchParams);
      if (next === 'all') updated.delete('period');
      else updated.set('period', next);
      setSearchParams(updated, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const setCategoryId = useCallback(
    (next: string) => {
      setCategoryIdState(next);
      const updated = new URLSearchParams(searchParams);
      if (!next) updated.delete('category');
      else updated.set('category', next);
      setSearchParams(updated, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    let active = true;
    void categoryService.listActive().then((res) => {
      if (active && res.ok) setCategories(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      setNotice(null);

      const res = await gamificationService.getLeaderboard(period, {
        categoryId: categoryId || null,
        limit: 30,
      });
      if (!active) return;

      if (res.ok) {
        setRows(res.data);
      } else if (res.error.code === 'MIGRATION_REQUIRED' && period === 'all' && !categoryId) {
        const fb = await engagementService.listRealContributors(30);
        if (!active) return;
        if (fb.ok) {
          setRows(
            fb.data.map((entry) => ({
              ...entry,
              is_verified: false,
              badges_count: 0,
              current_streak: 0,
              period_points: entry.reputation,
            })),
          );
          setNotice('Period and category leaderboards activate once Migration 009 is applied. Showing global DB contributors.');
        } else {
          setError(fb.error.message);
        }
      } else {
        setRows([]);
        setError(res.error.message);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [period, categoryId]);

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title flex items-center gap-2 text-[var(--color-text-primary)]">
            <Trophy className="h-6 w-6 text-[var(--color-accent-amber)]" aria-hidden="true" />
            Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Ranked strictly from real submitted solutions, accepted answers, and earned points.
          </p>
        </div>

        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          aria-label="Filter leaderboard by category"
          className="min-h-11 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <Tabs
        value={period}
        onChange={setPeriod}
        ariaLabel="Leaderboard timeframe"
        items={[
          { value: 'all', label: 'Global' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
        ]}
      />

      {notice && <Alert tone="info">{notice}</Alert>}
      {error && <Alert tone="warning">{error}</Alert>}

      {loading ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No rankings recorded yet"
          description={
            period === 'all'
              ? 'As members publish problems and accepted solutions, real rankings appear here.'
              : `No contributor points recorded for the ${period} window yet.`
          }
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {rows.map((row, idx) => {
            const rank = idx + 1;
            const lvl = levelFromPoints(row.reputation);
            const displayPts = period === 'all' ? row.reputation : row.period_points;

            return (
              <Link
                key={row.id}
                to={`/profile/${row.username}`}
                className={cn(
                  'cs-surface cs-card-interactive flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] p-3.5 no-underline transition-shadow hover:shadow-[var(--shadow-md)] sm:p-4',
                  rank === 1 && 'border-[var(--color-accent-amber-border)] bg-[var(--color-accent-amber-soft)]',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={cn(
                      'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                      rank === 1
                        ? 'bg-[var(--color-accent-amber)] text-[var(--color-text-inverse)]'
                        : rank === 2
                          ? 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                          : rank === 3
                            ? 'bg-[var(--color-accent-teal-soft)] text-[var(--color-accent-teal)]'
                            : 'bg-[var(--color-surface-muted)] text-[var(--color-text-muted)]',
                    )}
                  >
                    #{rank}
                  </span>
                  <Avatar name={row.display_name} src={row.avatar_url ?? undefined} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                        {row.display_name}
                      </span>
                      {row.is_verified && <VerifiedBadge className="h-4 w-4 shrink-0" />}
                      <Badge tone="blue" className="text-[10px]">
                        Lv.{lvl.level}
                      </Badge>
                      {row.current_streak > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--color-accent-amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-accent-amber)]">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          {row.current_streak}d
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[var(--color-text-muted)]">
                      @{row.username}
                      {row.badges_count > 0 ? ` · ${row.badges_count} badges` : ''}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums text-[var(--color-accent-blue)]">
                    {displayPts} pts
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {row.accepted_count} accepted · {row.solutions_count} solutions
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </PageReveal>
  );
}

function notifIcon(type: string) {
  switch (type) {
    case 'new_message':
      return <MessageSquare className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />;
    case 'repost':
      return <Repeat2 className="h-4 w-4 text-[var(--color-accent-teal)]" aria-hidden="true" />;
    case 'solution_liked':
    case 'post_liked':
    case 'comment_liked':
      return <Heart className="h-4 w-4 text-[var(--color-accent-rose)]" aria-hidden="true" />;
    case 'solution_reply':
    case 'comment_added':
    case 'comment_reply':
      return <MessageCircle className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />;
    case 'solution_submitted':
      return <Lightbulb className="h-4 w-4 text-[var(--color-accent-amber)]" aria-hidden="true" />;
    case 'solution_accepted':
      return <CheckCircle2 className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />;
    case 'user_followed':
      return <UserPlus className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />;
    case 'followed_user_post':
      return <BellRing className="h-4 w-4 text-[var(--color-accent-teal)]" aria-hidden="true" />;
    case 'mention':
      return <AtSign className="h-4 w-4 text-[var(--color-accent-amber)]" aria-hidden="true" />;
    case 'achievement_unlocked':
      return <Award className="h-4 w-4 text-[var(--color-accent-amber)]" aria-hidden="true" />;
    case 'reputation_update':
      return <TrendingUp className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />;
    case 'community_update':
      return <Users className="h-4 w-4 text-[var(--color-accent-teal)]" aria-hidden="true" />;
    case 'report_update':
      return <ShieldAlert className="h-4 w-4 text-[var(--color-accent-rose)]" aria-hidden="true" />;
    case 'system':
      return <Sparkles className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />;
    default:
      return <Bell className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />;
  }
}

type NotifFilter = 'all' | 'unread' | 'mentions' | 'messages' | 'achievements';

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();
  const { locale } = useTranslation();

  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [filter, setFilter] = useState<NotifFilter>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const res = await notificationService.listMine(80);
    if (res.ok) {
      setItems(res.data);
    } else {
      setLoadError(res.error.message);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = notificationService.subscribeToNotifications(user.id, (incoming) => {
      if (!incoming) {
        void load();
        return;
      }
      setItems((prev) => {
        const exists = prev.some((n) => n.id === incoming.id);
        if (exists) {
          return prev.map((n) => (n.id === incoming.id ? incoming : n));
        }
        return [incoming, ...prev];
      });
    });
    return unsubscribe;
  }, [user, load]);

  const handleMarkAllRead = async () => {
    const res = await notificationService.markAllRead();
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setSelectedIds(new Set());
    push({ variant: 'success', title: 'All caught up' });
  };

  const handleClearAll = async () => {
    setClearConfirmOpen(false);
    const res = await notificationService.clearAll();
    if (!res.ok) {
      push({ variant: 'error', title: 'Clear failed', description: res.error.message });
      return;
    }
    setItems([]);
    setSelectedIds(new Set());
    push({ variant: 'success', title: 'Notifications cleared' });
  };

  const handleDeleteOne = async (id: string) => {
    const prev = items;
    setItems((list) => list.filter((x) => x.id !== id));
    setSelectedIds((prevSet) => {
      if (!prevSet.has(id)) return prevSet;
      const next = new Set(prevSet);
      next.delete(id);
      return next;
    });
    const res = await notificationService.deleteNotification(id);
    if (!res.ok) {
      setItems(prev);
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
    }
  };

  const handleClickRow = async (n: NotificationRecord) => {
    if (!n.is_read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      void notificationService.markRead(n.id);
    }
    navigate(getNotificationTargetRoute(n));
  };

  const filtered = useMemo(() => {
    if (filter === 'unread') return items.filter((n) => !n.is_read);
    if (filter === 'mentions') return items.filter((n) => n.type === 'mention');
    if (filter === 'messages') return items.filter((n) => n.type === 'new_message');
    if (filter === 'achievements') {
      return items.filter(
        (n) =>
          n.type === 'achievement_unlocked' ||
          n.type === 'reputation_update' ||
          n.type === 'solution_accepted',
      );
    }
    return items;
  }, [items, filter]);

  const unreadCount = items.filter((n) => !n.is_read).length;
  const visibleSelectedIds = useMemo(
    () => filtered.map((n) => n.id).filter((id) => selectedIds.has(id)),
    [filtered, selectedIds],
  );
  const allVisibleSelected =
    filtered.length > 0 && visibleSelectedIds.length === filtered.length;

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((n) => n.id)));
    }
  };

  const handleBulkMarkRead = async () => {
    if (visibleSelectedIds.length === 0) return;
    setBulkBusy(true);
    const idSet = new Set(visibleSelectedIds);
    await Promise.allSettled(visibleSelectedIds.map((id) => notificationService.markRead(id)));
    setItems((prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, is_read: true } : n)));
    setSelectedIds(new Set());
    setBulkBusy(false);
    push({ variant: 'success', title: `Marked ${idSet.size} as read` });
  };

  const handleBulkDelete = async () => {
    if (visibleSelectedIds.length === 0) return;
    setBulkBusy(true);
    const idSet = new Set(visibleSelectedIds);
    await Promise.allSettled(
      visibleSelectedIds.map((id) => notificationService.deleteNotification(id)),
    );
    setItems((prev) => prev.filter((n) => !idSet.has(n.id)));
    setSelectedIds(new Set());
    setBulkBusy(false);
    push({ variant: 'success', title: `Deleted ${idSet.size} notifications` });
  };

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[var(--color-text-primary)]">Notifications</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            {unreadCount > 0
              ? `${unreadCount} unread updates arriving in real time.`
              : 'Likes, replies, mentions, messages, reposts, and achievements.'}
          </p>
        </div>
        {user && items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {unreadCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<CheckCheck className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void handleMarkAllRead()}
              >
                Mark all read
              </Button>
            )}
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setClearConfirmOpen(true)}
            >
              Clear all
            </Button>
          </div>
        )}
      </div>

      {user && (
        <Tabs
          value={filter}
          onChange={setFilter}
          ariaLabel="Notification filters"
          items={[
            { value: 'all', label: 'All', count: items.length },
            { value: 'unread', label: 'Unread', count: unreadCount },
            { value: 'mentions', label: 'Mentions' },
            { value: 'messages', label: 'Messages' },
            { value: 'achievements', label: 'Achievements' },
          ]}
        />
      )}

      {user && filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3.5 py-2">
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              className="h-4 w-4 accent-[var(--color-accent-blue)]"
            />
            <span>
              {visibleSelectedIds.length > 0
                ? `${visibleSelectedIds.length} selected`
                : 'Select all'}
            </span>
          </label>
          {visibleSelectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={bulkBusy}
                onClick={() => void handleBulkMarkRead()}
                className="min-h-[36px]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> Mark Selected Read
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={bulkBusy}
                onClick={() => void handleBulkDelete()}
                className="min-h-[36px]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete Selected
              </Button>
            </div>
          )}
        </div>
      )}

      {!user ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Sign in to view notifications"
          description="Track likes, replies, mentions, messages, and new followers in real time."
          action={
            <Link to={ROUTES.LOGIN}>
              <Button>Sign In</Button>
            </Link>
          }
        />
      ) : loading ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : loadError ? (
        <Alert variant="error" title="Could not load notifications">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{loadError}</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={filter === 'all' ? 'No notifications yet' : `No ${filter} notifications`}
          description="Real activity on your posts, solutions, messages, and achievements appears here live."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((n) => {
            const isSelected = selectedIds.has(n.id);
            const localizedDate = formatDateByLocale(n.created_at, {
              locale,
              style: 'datetime',
            });
            return (
              <div
                key={n.id}
                className={cn(
                  'group flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-all duration-150',
                  n.is_read
                    ? 'border-[var(--color-border-subtle)] bg-white hover:border-[var(--color-border-default)] hover:bg-[var(--color-bg-canvas)]'
                    : 'border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]/70 shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-blue-soft)]',
                  isSelected && 'ring-2 ring-[var(--color-accent-blue)]/40',
                )}
              >
                <label className="inline-flex shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectOne(n.id)}
                    aria-label={`Select notification: ${n.title}`}
                    className="h-4 w-4 rounded accent-[var(--color-accent-blue)]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => void handleClickRow(n)}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                >
                  <span className="relative mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--color-border-subtle)] bg-white shadow-[var(--shadow-xs)]">
                    {notifIcon(n.type)}
                    {!n.is_read && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--color-accent-blue)] ring-2 ring-white"
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          'truncate text-[13.5px] leading-snug',
                          n.is_read
                            ? 'font-medium text-[var(--color-text-primary)]'
                            : 'font-bold text-[var(--color-text-primary)]',
                        )}
                      >
                        {n.title}
                      </span>
                      <time
                        dateTime={n.created_at}
                        title={localizedDate}
                        className="shrink-0 text-[11px] font-medium text-[var(--color-text-muted)]"
                      >
                        {formatRelativeTime(n.created_at)}
                      </time>
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-[12.5px] leading-relaxed text-[var(--color-text-secondary)]">
                      {n.message}
                    </span>
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  {!n.is_read && (
                    <button
                      type="button"
                      aria-label="Mark notification as read"
                      title="Mark as read"
                      onClick={() => {
                        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
                        void notificationService.markRead(n.id);
                      }}
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-accent-blue)] transition-colors hover:bg-[var(--color-bg-ice)]"
                    >
                      <CheckCheck className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Delete notification"
                    title="Delete"
                    onClick={() => void handleDeleteOne(n.id)}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        open={clearConfirmOpen}
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => void handleClearAll()}
        title="Clear all notifications?"
        description="This permanently deletes all notifications from your inbox."
        confirmLabel="Clear all"
        destructive
      />
    </PageReveal>
  );
}

type SettingsTab = 'profile' | 'interests' | 'appearance' | 'notifications' | 'security';

const FEED_MODE_OPTIONS = [
  { value: 'for_you', label: 'For You' },
  { value: 'following', label: 'Following' },
  { value: 'trending', label: 'Trending' },
  { value: 'latest', label: 'Latest' },
  { value: 'recommended', label: 'Recommended' },
  { value: 'popular_solutions', label: 'Popular Solutions' },
];

const NOTIF_PREF_FIELDS: Array<{ key: keyof NotificationPrefs; label: string; desc: string }> = [
  { key: 'likes', label: 'Likes', desc: 'When someone likes your posts, comments, or solutions.' },
  { key: 'comments', label: 'Comments', desc: 'New comments on problems you authored.' },
  { key: 'replies', label: 'Replies', desc: 'Replies to your comments and solution threads.' },
  { key: 'follows', label: 'New followers', desc: 'When a member starts following your profile.' },
  { key: 'solutions', label: 'Solutions', desc: 'New or accepted solutions on your problems.' },
  { key: 'messages', label: 'Direct messages', desc: 'New 1:1 messages and message requests.' },
  { key: 'reposts', label: 'Reposts', desc: 'When someone reposts your thread.' },
  { key: 'followed_posts', label: 'Followed users posts', desc: 'When people you follow publish a new post.' },
  { key: 'achievements', label: 'Achievements & badges', desc: 'When you unlock a new badge or milestone.' },
  { key: 'reputation', label: 'Reputation updates', desc: 'When your reputation score changes.' },
];

function parseSettingsTabParam(raw: string | null): SettingsTab {
  if (raw === 'interests' || raw === 'appearance' || raw === 'notifications') return raw;
  if (raw === 'privacy' || raw === 'security') return 'security';
  return 'profile';
}

function settingsTabToParam(tab: SettingsTab): string {
  return tab === 'security' ? 'privacy' : tab;
}

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { preferences, updatePreferences } = usePreferences();
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const { push } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTabState] = useState<SettingsTab>(() =>
    parseSettingsTabParam(searchParams.get('tab')),
  );

  const setTab = useCallback(
    (next: SettingsTab) => {
      setTabState(next);
      const updated = new URLSearchParams(searchParams);
      if (next === 'profile') updated.delete('tab');
      else updated.set('tab', settingsTabToParam(next));
      setSearchParams(updated, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  // Logged-in devices state
  const [deviceSessions, setDeviceSessions] = useState<UserSessionRecord[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const loadDeviceSessions = useCallback(async () => {
    if (!user) {
      setDeviceSessions([]);
      return;
    }
    setDevicesLoading(true);
    try {
      const res = await securityService.listMySessions();
      if (res.ok) setDeviceSessions(res.data);
    } catch {
      // Ignore gracefully before M010 is applied.
    } finally {
      setDevicesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (tab !== 'security' || !user) return;
    const tId = window.setTimeout(() => {
      void loadDeviceSessions();
    }, 0);
    return () => window.clearTimeout(tId);
  }, [tab, user, loadDeviceSessions]);

  const handleRevokeDevice = async (sessionId: string) => {
    setRevokingId(sessionId);
    const res = await securityService.revokeMySession(sessionId);
    setRevokingId(null);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not revoke session', description: res.error.message });
      return;
    }
    setDeviceSessions((prev) => prev.filter((s) => s.id !== sessionId));
    push({ variant: 'success', title: 'Session revoked' });
  };

  const handleRevokeOtherDevices = async () => {
    setRevokingOthers(true);
    const res = await securityService.revokeOtherSessions();
    setRevokingOthers(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not revoke other sessions', description: res.error.message });
      return;
    }
    await loadDeviceSessions();
    push({ variant: 'success', title: 'Signed out of other devices' });
  };

  // Profile form states
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [socialGithub, setSocialGithub] = useState('');
  const [socialLinkedin, setSocialLinkedin] = useState('');
  const [socialX, setSocialX] = useState('');
  const [socialInstagram, setSocialInstagram] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [avatarLinkInput, setAvatarLinkInput] = useState('');
  const [coverLinkInput, setCoverLinkInput] = useState('');
  const [savingAvatarLink, setSavingAvatarLink] = useState(false);
  const [savingCoverLink, setSavingCoverLink] = useState(false);
  const [syncedProfileId, setSyncedProfileId] = useState<string | null>(profile?.id ?? null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);

  if (profile && profile.id !== syncedProfileId) {
    setSyncedProfileId(profile.id);
    setDisplayName(profile.display_name ?? '');
    setUsername(profile.username ?? '');
    setBio(profile.bio ?? '');
  }

  // Interests & muted keywords
  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [newKeyword, setNewKeyword] = useState('');

  // Security & Privacy states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [mfaFactors, setMfaFactors] = useState<MfaFactorSummary[]>([]);
  const [enrollment, setEnrollment] = useState<TotpEnrollmentResult | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [removeFactorTarget, setRemoveFactorTarget] = useState<MfaFactorSummary | null>(null);

  const [blockedUsers, setBlockedUsers] = useState<SafetyUserSummary[]>([]);
  const [mutedUsers, setMutedUsers] = useState<SafetyUserSummary[]>([]);
  const [sessionInfo, setSessionInfo] = useState<{
    email: string | null;
    provider: string;
    expiresAt: number | null;
    lastSignInAt: string | null;
  } | null>(null);

  const [exporting, setExporting] = useState(false);
  const [signOutAllOpen, setSignOutAllOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  // Hydrate extended profile fields + interests
  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      const catRes = await recommendationService.getPersonalizedCategories();
      if (active && catRes.ok) setCategories(catRes.data);

      if (profile?.username) {
        const statsRes = await profileService.getByUsername(profile.username);
        if (active && statsRes.ok && statsRes.data) {
          const p = statsRes.data;
          setCoverUrl(p.cover_url ?? null);
          setLocation(p.location ?? '');
          setWebsiteUrl(p.website_url ?? '');
          setIsPrivate(Boolean(p.is_private));
          setSocialGithub(p.social_links?.github ?? '');
          setSocialLinkedin(p.social_links?.linkedin ?? '');
          setSocialX(p.social_links?.x ?? '');
          setSocialInstagram(p.social_links?.instagram ?? '');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [user, profile?.username]);

  // Hydrate security & safety tab lazily
  useEffect(() => {
    if (!user || tab !== 'security') return;
    let active = true;
    void (async () => {
      const [factorsRes, blockedRes, mutedRes, sessRes] = await Promise.all([
        privacyService.listMfaFactors(),
        privacyService.listBlockedUsers(),
        privacyService.listMutedUsers(),
        privacyService.getCurrentSessionSummary(),
      ]);
      if (!active) return;
      if (factorsRes.ok) setMfaFactors(factorsRes.data);
      if (blockedRes.ok) setBlockedUsers(blockedRes.data);
      if (mutedRes.ok) setMutedUsers(mutedRes.data);
      if (sessRes.ok && sessRes.data) setSessionInfo(sessRes.data);
    })();
    return () => {
      active = false;
    };
  }, [user, tab]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    const socialLinks: Record<string, string> = {};
    if (socialGithub.trim()) socialLinks.github = socialGithub.trim();
    if (socialLinkedin.trim()) socialLinks.linkedin = socialLinkedin.trim();
    if (socialX.trim()) socialLinks.x = socialX.trim();
    if (socialInstagram.trim()) socialLinks.instagram = socialInstagram.trim();

    const res = await profileService.updateProfile({
      displayName,
      username,
      bio,
      coverUrl,
      location: location.trim() || null,
      websiteUrl: websiteUrl.trim() || null,
      socialLinks,
      isPrivate,
    });
    setSavingProfile(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    await refreshProfile?.();
    const targetUsername = username.trim() || profile?.username || '';
    push({ variant: 'success', title: 'Profile updated' });
    navigate(targetUsername ? `/profile/${encodeURIComponent(targetUsername)}` : ROUTES.HOME, {
      replace: true,
    });
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploadingAvatar(true);
    const up = await attachmentService.uploadToBucket(file, 'avatars');
    if (!up.ok || !up.data.publicUrl) {
      setUploadingAvatar(false);
      push({
        variant: 'error',
        title: 'Avatar upload failed',
        description: up.ok ? 'No URL returned.' : up.error.message,
      });
      return;
    }
    const save = await profileService.updateProfile({ avatarUrl: up.data.publicUrl });
    setUploadingAvatar(false);
    if (!save.ok) {
      push({ variant: 'error', title: 'Could not save avatar', description: save.error.message });
      return;
    }
    await refreshProfile?.();
    const targetUsername = profile?.username || username.trim() || '';
    push({ variant: 'success', title: 'Profile photo updated' });
    navigate(targetUsername ? `/profile/${encodeURIComponent(targetUsername)}` : ROUTES.HOME, {
      replace: true,
    });
  };

  const handleCoverUpload = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploadingCover(true);
    const up = await attachmentService.uploadToBucket(file, 'avatars');
    if (!up.ok || !up.data.publicUrl) {
      setUploadingCover(false);
      push({
        variant: 'error',
        title: 'Cover upload failed',
        description: up.ok ? 'No URL returned.' : up.error.message,
      });
      return;
    }
    const save = await profileService.updateProfile({ coverUrl: up.data.publicUrl });
    setUploadingCover(false);
    if (!save.ok) {
      push({ variant: 'error', title: 'Could not save cover', description: save.error.message });
      return;
    }
    setCoverUrl(up.data.publicUrl);
    await refreshProfile?.();
    const targetUsername = profile?.username || username.trim() || '';
    push({ variant: 'success', title: 'Cover image updated' });
    navigate(targetUsername ? `/profile/${encodeURIComponent(targetUsername)}` : ROUTES.HOME, {
      replace: true,
    });
  };

  const isValidImageUrl = (raw: string): boolean => {
    try {
      const parsed = new URL(raw.trim());
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const handleApplyAvatarLink = async () => {
    if (!user) return;
    const clean = avatarLinkInput.trim();
    if (!isValidImageUrl(clean)) {
      push({ variant: 'error', title: 'Invalid image URL', description: 'Please enter a valid http:// or https:// image link.' });
      return;
    }
    setSavingAvatarLink(true);
    const save = await profileService.updateProfile({ avatarUrl: clean });
    setSavingAvatarLink(false);
    if (!save.ok) {
      push({ variant: 'error', title: 'Could not save photo link', description: save.error.message });
      return;
    }
    setAvatarLinkInput('');
    await refreshProfile?.();
    push({ variant: 'success', title: 'Profile photo updated from link' });
  };

  const handleApplyCoverLink = async () => {
    if (!user) return;
    const clean = coverLinkInput.trim();
    if (!isValidImageUrl(clean)) {
      push({ variant: 'error', title: 'Invalid banner URL', description: 'Please enter a valid http:// or https:// image link.' });
      return;
    }
    setSavingCoverLink(true);
    const save = await profileService.updateProfile({ coverUrl: clean });
    setSavingCoverLink(false);
    if (!save.ok) {
      push({ variant: 'error', title: 'Could not save banner link', description: save.error.message });
      return;
    }
    setCoverUrl(clean);
    setCoverLinkInput('');
    await refreshProfile?.();
    push({ variant: 'success', title: 'Cover banner updated from link' });
  };

  const handleToggleInterest = async (cat: PersonalizedCategory) => {
    const next = !cat.is_followed;
    setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_followed: next } : c)));
    const res = await engagementService.setUserInterest(cat.id, next);
    if (!res.ok) {
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_followed: !next } : c)));
      push({ variant: 'error', title: 'Interest update failed', description: res.error.message });
    }
  };

  const handleAddMutedKeyword = async () => {
    const clean = newKeyword.trim().toLowerCase();
    if (!clean) return;
    if (preferences.content_prefs.muted_keywords.includes(clean)) {
      setNewKeyword('');
      return;
    }
    const next = [...preferences.content_prefs.muted_keywords, clean].slice(0, 50);
    setNewKeyword('');
    const okSync = await updatePreferences({
      content_prefs: { ...preferences.content_prefs, muted_keywords: next },
    });
    if (okSync) push({ variant: 'success', title: 'Muted keyword added' });
  };

  const handleRemoveMutedKeyword = async (kw: string) => {
    const next = preferences.content_prefs.muted_keywords.filter((k) => k !== kw);
    await updatePreferences({
      content_prefs: { ...preferences.content_prefs, muted_keywords: next },
    });
  };

  const handleUpdatePref = async (patch: Parameters<typeof updatePreferences>[0], label?: string) => {
    const synced = await updatePreferences(patch);
    if (label) {
      push({
        variant: synced ? 'success' : 'info',
        title: synced ? label : `${label} (saved locally)`,
      });
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      push({ variant: 'error', title: 'Passwords do not match' });
      return;
    }
    setUpdatingPassword(true);
    const res = await privacyService.updatePassword(newPassword);
    setUpdatingPassword(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Password update failed', description: res.error.message });
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    push({ variant: 'success', title: 'Password updated' });
  };

  const handleStartTotp = async () => {
    setMfaBusy(true);
    const res = await privacyService.enrollTotpMfa();
    setMfaBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Unable to start 2FA setup', description: res.error.message });
      return;
    }
    setEnrollment(res.data);
  };

  const handleVerifyTotp = async (e: FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    setMfaBusy(true);
    const res = await privacyService.verifyTotpMfa(enrollment.id, totpCode);
    setMfaBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Verification failed', description: res.error.message });
      return;
    }
    setEnrollment(null);
    setTotpCode('');
    const list = await privacyService.listMfaFactors();
    if (list.ok) setMfaFactors(list.data);
    push({ variant: 'success', title: 'Two-factor authentication enabled' });
  };

  const handleConfirmUnenroll = async () => {
    if (!removeFactorTarget) return;
    const target = removeFactorTarget;
    setRemoveFactorTarget(null);
    setMfaBusy(true);
    const res = await privacyService.unenrollMfaFactor(target.id);
    setMfaBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not disable 2FA', description: res.error.message });
      return;
    }
    setMfaFactors((prev) => prev.filter((f) => f.id !== target.id));
    push({ variant: 'success', title: '2FA factor removed' });
  };

  const handleExportData = async () => {
    setExporting(true);
    const res = await privacyService.exportMyPersonalData();
    setExporting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Export failed', description: res.error.message });
      return;
    }
    downloadJsonExport(res.data);
    push({ variant: 'success', title: 'Personal data exported (JSON)' });
  };

  const handleSignOutAll = async () => {
    setSignOutAllOpen(false);
    const res = await privacyService.signOutAllDevices();
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Signed out of all devices' });
    navigate(ROUTES.LANDING);
  };

  const handleDeactivate = async () => {
    setDeactivateOpen(false);
    setDeactivating(true);
    const res = await privacyService.deactivateMyAccount();
    setDeactivating(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not deactivate account', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Account deactivated' });
    navigate(ROUTES.LANDING);
  };

  const handleSignOut = async () => {
    await authService.logout();
    push({ variant: 'success', title: 'Signed out' });
    navigate(ROUTES.LANDING);
  };

  if (!user) {
    return (
      <EmptyState
        icon={<Settings className="h-6 w-6" aria-hidden="true" />}
        title="Sign in to manage settings"
        description="Edit your profile, appearance, notifications, privacy, and account security."
        action={
          <Link to={ROUTES.LOGIN}>
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  const qrSrc = enrollment ? toSafeQrSrc(enrollment.qr_code) : null;

  return (
    <PageReveal className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[var(--color-text-primary)]">{t('settings.title')}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Customize your profile, feed, appearance, accessibility, notifications, and security.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          onClick={() => void handleSignOut()}
        >
          {t('nav.signOut')}
        </Button>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="Settings categories"
        items={[
          { value: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
          { value: 'interests', label: 'Interests & Feed', icon: <Sparkles className="h-4 w-4" /> },
          { value: 'appearance', label: t('settings.appearance'), icon: <Palette className="h-4 w-4" /> },
          { value: 'notifications', label: t('settings.notifications'), icon: <Bell className="h-4 w-4" /> },
          { value: 'security', label: t('settings.privacy'), icon: <Shield className="h-4 w-4" /> },
        ]}
      />

      {/* 1. PROFILE */}
      {tab === 'profile' && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="cs-surface flex flex-col gap-5 rounded-[var(--radius-xl)] p-5 sm:p-6"
        >
          {/* Cover Banner */}
          <div className="flex flex-col gap-2">
            <div
              className="relative h-32 w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] bg-cover bg-center sm:h-40"
              style={
                coverUrl
                  ? { backgroundImage: `url(${coverUrl})` }
                  : {
                      backgroundImage:
                        'linear-gradient(125deg, var(--color-accent-blue-soft), var(--color-bg-ice), var(--color-accent-teal-soft))',
                    }
              }
            >
              <input
                ref={coverRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => void handleCoverUpload(e.target.files?.[0])}
              />
              <div className="absolute bottom-3 right-3 flex gap-2">
                {coverUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="glass"
                    onClick={() => setCoverUrl(null)}
                  >
                    Remove
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="glass"
                  loading={uploadingCover}
                  leftIcon={<ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => coverRef.current?.click()}
                >
                  {coverUrl ? 'Change Cover' : 'Add Cover'}
                </Button>
              </div>
            </div>
            <div className="mt-2.5 flex flex-col gap-2">
              <p className="text-xs text-[var(--color-text-muted)]">
                Recommended banner size: <span className="font-semibold text-[var(--color-text-secondary)]">1500 × 500 px (3:1 ratio)</span> • JPG, PNG, or WebP
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Input
                    label="Or paste banner image URL / link"
                    type="url"
                    placeholder="https://example.com/banner.jpg"
                    value={coverLinkInput}
                    onChange={(e) => setCoverLinkInput(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={savingCoverLink}
                  disabled={!coverLinkInput.trim()}
                  onClick={() => void handleApplyCoverLink()}
                  className="sm:mb-0.5"
                >
                  Apply Banner Link
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-4">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar
                name={displayName || user.email || 'User'}
                src={profile?.avatar_url ?? undefined}
                size="xl"
              />
              <div>
                <input
                  ref={avatarRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={uploadingAvatar}
                  leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => avatarRef.current?.click()}
                >
                  Change Photo
                </Button>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  Recommended photo size: <span className="font-semibold text-[var(--color-text-secondary)]">400 × 400 px (1:1 square)</span> • {user.email}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Or paste profile photo URL / link"
                  type="url"
                  placeholder="https://example.com/photo.jpg"
                  value={avatarLinkInput}
                  onChange={(e) => setAvatarLinkInput(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={savingAvatarLink}
                disabled={!avatarLinkInput.trim()}
                onClick={() => void handleApplyAvatarLink()}
                className="sm:mb-0.5"
              >
                Apply Photo Link
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            <Input label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>

          <Textarea label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={500} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Location"
              placeholder="Bengaluru, India"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={80}
            />
            <Input
              label="Website URL"
              type="url"
              placeholder="https://yoursite.com"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Social links</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="GitHub"
                placeholder="https://github.com/username"
                value={socialGithub}
                onChange={(e) => setSocialGithub(e.target.value)}
              />
              <Input
                label="LinkedIn"
                placeholder="https://linkedin.com/in/username"
                value={socialLinkedin}
                onChange={(e) => setSocialLinkedin(e.target.value)}
              />
              <Input
                label="X (Twitter)"
                placeholder="https://x.com/username"
                value={socialX}
                onChange={(e) => setSocialX(e.target.value)}
              />
              <Input
                label="Instagram"
                placeholder="https://instagram.com/username"
                value={socialInstagram}
                onChange={(e) => setSocialInstagram(e.target.value)}
              />
            </div>
          </div>

          <Toggle
            label={t('settings.privateAccount')}
            description="When enabled, non-followers see a respectful privacy notice instead of full activity details."
            checked={isPrivate}
            onChange={setIsPrivate}
          />

          <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-4">
            <Button type="submit" loading={savingProfile}>
              {t('settings.saveChanges')}
            </Button>
          </div>
        </form>
      )}

      {/* 2. INTERESTS & FEED */}
      {tab === 'interests' && (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">Followed Topics</h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Topics you follow are prioritized in your homepage pills and For You feed.
            </p>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => void handleToggleInterest(cat)}
                  className={cn(
                    'min-h-9 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                    cat.is_followed
                      ? 'border-[var(--color-btn-primary-end)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]',
                  )}
                >
                  {cat.slug === 'programming' ? 'Coding' : cat.name}
                </button>
              ))}
            </div>
          </Card>

          <Card className="flex flex-col gap-4">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">Feed Preferences</h2>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="feed-default-mode" className="text-sm font-medium text-[var(--color-text-primary)]">
                Default feed tab
              </label>
              <select
                id="feed-default-mode"
                value={preferences.feed_defaults.default_mode}
                onChange={(e) =>
                  void handleUpdatePref(
                    { feed_defaults: { ...preferences.feed_defaults, default_mode: e.target.value } },
                    'Default feed updated',
                  )
                }
                className="min-h-11 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)]"
              >
                {FEED_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <Toggle
              label="Compact feed cards"
              description="Show tighter spacing so more posts fit on screen."
              checked={preferences.feed_defaults.compact_mode}
              onChange={(checked) =>
                void handleUpdatePref({
                  feed_defaults: { ...preferences.feed_defaults, compact_mode: checked },
                })
              }
            />
            <Toggle
              label="Hide sensitive content"
              description="Filter posts flagged as sensitive out of public discovery feeds."
              checked={preferences.content_prefs.hide_sensitive}
              onChange={(checked) =>
                void handleUpdatePref({
                  content_prefs: { ...preferences.content_prefs, hide_sensitive: checked },
                })
              }
            />
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">Muted Keywords</h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Hide posts matching these terms from your personalized browsing views.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add keyword or hashtag..."
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddMutedKeyword();
                  }
                }}
                className="min-h-11 flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)]"
              />
              <Button variant="secondary" onClick={() => void handleAddMutedKeyword()}>
                Add
              </Button>
            </div>
            {preferences.content_prefs.muted_keywords.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {preferences.content_prefs.muted_keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-ice)] px-3 py-1 text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    {kw}
                    <button
                      type="button"
                      aria-label={`Remove ${kw}`}
                      onClick={() => void handleRemoveMutedKeyword(kw)}
                      className="cursor-pointer rounded-full p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-accent-rose)]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 3. APPEARANCE & ACCESSIBILITY */}
      {tab === 'appearance' && (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">{t('settings.theme')}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  { id: 'light', label: t('settings.themeLight'), desc: 'Milky-white daylight glass', icon: Sun },
                  { id: 'dark', label: t('settings.themeDark'), desc: 'Calm slate/navy dark mode', icon: Moon },
                  { id: 'system', label: t('settings.themeSystem'), desc: 'Match device appearance', icon: Monitor },
                ] as Array<{ id: ThemePreferenceDb; label: string; desc: string; icon: typeof Sun }>
              ).map(({ id, label, desc, icon: Icon }) => {
                const active = preferences.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void handleUpdatePref({ theme: id }, `${label} theme applied`)}
                    className={cn(
                      'flex cursor-pointer flex-col items-start gap-2 rounded-[var(--radius-lg)] border p-4 text-left transition-colors',
                      active
                        ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)]'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] hover:bg-[var(--color-bg-ice)]',
                    )}
                  >
                    <Icon
                      className={cn('h-5 w-5', active ? 'text-[var(--color-accent-blue)]' : 'text-[var(--color-text-secondary)]')}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-bold text-[var(--color-text-primary)]">{label}</span>
                    <span className="text-xs text-[var(--color-text-secondary)]">{desc}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="flex flex-col gap-4">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {t('settings.language')} &amp; {t('settings.fontSize')}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pref-language" className="text-sm font-medium text-[var(--color-text-primary)]">
                  {t('settings.language')}
                </label>
                <select
                  id="pref-language"
                  value={preferences.language}
                  onChange={(e) =>
                    void handleUpdatePref({ language: e.target.value as Locale }, 'Language updated')
                  }
                  className="min-h-11 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)]"
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label} ({loc.nativeLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-[var(--color-text-primary)]">
                  {t('settings.fontSize')}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'sm', label: t('settings.fontSmall') },
                      { value: 'md', label: t('settings.fontMedium') },
                      { value: 'lg', label: t('settings.fontLarge') },
                    ] as Array<{ value: FontSizePreferenceDb; label: string }>
                  ).map((sz) => (
                    <button
                      key={sz.value}
                      type="button"
                      aria-pressed={preferences.font_size === sz.value}
                      onClick={() => void handleUpdatePref({ font_size: sz.value })}
                      className={cn(
                        'min-h-11 cursor-pointer rounded-[var(--radius-sm)] border px-2 text-xs font-semibold transition-colors',
                        preferences.font_size === sz.value
                          ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                      )}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col gap-4">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {t('settings.accessibility')}
            </h2>
            <Toggle
              label={t('settings.reducedMotion')}
              description="Minimize spring transitions, ripples, and parallax effects across the interface."
              checked={preferences.reduced_motion}
              onChange={(checked) => void handleUpdatePref({ reduced_motion: checked })}
            />
            <Toggle
              label={t('settings.highContrast')}
              description="Strengthen borders, text contrast, and focus ring thickness."
              checked={preferences.high_contrast}
              onChange={(checked) => void handleUpdatePref({ high_contrast: checked })}
            />
            <div className="border-t border-[var(--color-border-subtle)] pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                onClick={() => {
                  resetOnboardingTour();
                  push({ variant: 'success', title: 'Tour restarted', description: 'Follow the guided steps.' });
                }}
                className="min-h-[40px]"
              >
                Replay Onboarding Tour
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* 4. NOTIFICATIONS */}
      {tab === 'notifications' && (
        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Notification Channels
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              Choose which activity events trigger real-time alerts in your inbox.
            </p>
          </div>
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {NOTIF_PREF_FIELDS.map((field) => (
              <div key={field.key} className="py-3 first:pt-0 last:pb-0">
                <Toggle
                  label={field.label}
                  description={field.desc}
                  checked={preferences.notification_prefs[field.key]}
                  onChange={(checked) =>
                    void handleUpdatePref({
                      notification_prefs: {
                        ...preferences.notification_prefs,
                        [field.key]: checked,
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 5. PRIVACY & SECURITY */}
      {tab === 'security' && (
        <div className="flex flex-col gap-4">
          {/* Messaging Privacy */}
          <Card className="flex flex-col gap-4">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">Messaging Privacy</h2>
            <Toggle
              label={t('settings.onlineStatus')}
              description="Show your live green dot when active in chat and on your profile."
              checked={preferences.show_online_status}
              onChange={(checked) => void handleUpdatePref({ show_online_status: checked })}
            />
            <Toggle
              label={t('settings.readReceipts')}
              description="Let recipients see when you have read direct messages."
              checked={preferences.show_read_receipts}
              onChange={(checked) => void handleUpdatePref({ show_read_receipts: checked })}
            />
            <Toggle
              label={t('settings.messageRequests')}
              description="Allow members you do not follow to send pending chat requests."
              checked={preferences.allow_message_requests}
              onChange={(checked) => void handleUpdatePref({ allow_message_requests: checked })}
            />
          </Card>

          {/* Change Password */}
          <Card>
            <form onSubmit={(e) => void handlePasswordChange(e)} className="flex flex-col gap-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                <KeyRound className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                {t('settings.changePassword')}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="New password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                />
                <Input
                  label="Confirm password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" loading={updatingPassword}>
                  Update Password
                </Button>
              </div>
            </form>
          </Card>

          {/* Optional 2FA / TOTP */}
          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
                  {t('settings.twoFactor')} (TOTP)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  Protect your account with an optional authenticator app.
                </p>
              </div>
              {!enrollment && (
                <Button size="sm" variant="secondary" loading={mfaBusy} onClick={() => void handleStartTotp()}>
                  Add Authenticator
                </Button>
              )}
            </div>

            {mfaFactors.length > 0 && (
              <ul className="flex flex-col gap-2">
                {mfaFactors.map((f) => (
                  <li
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <Badge tone={f.status === 'verified' ? 'green' : 'amber'}>{f.status}</Badge>
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">
                        {f.friendly_name || f.factor_type.toUpperCase()}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setRemoveFactorTarget(f)}
                    >
                      Disable
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {enrollment && (
              <form
                onSubmit={(e) => void handleVerifyTotp(e)}
                className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] p-4"
              >
                <p className="text-xs font-medium text-[var(--color-text-primary)]">
                  Scan this QR code with your authenticator app, then enter the 6-digit verification code.
                </p>
                {qrSrc && (
                  <img
                    src={qrSrc}
                    alt="Two-factor authentication QR code"
                    className="h-44 w-44 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-white p-2"
                  />
                )}
                <p className="break-all font-mono text-xs text-[var(--color-text-secondary)]">
                  Manual key: <strong>{enrollment.secret}</strong>
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <Input
                    label="6-digit code"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    required
                  />
                  <Button type="submit" variant="solve" size="sm" loading={mfaBusy}>
                    Verify &amp; Enable
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEnrollment(null);
                      setTotpCode('');
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </Card>

          {/* My Reports Tracking */}
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                <ShieldAlert className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                My Reports
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Search submitted reports by Report ID and view moderation review statuses.
              </p>
            </div>
            <Link to="/my-reports">
              <Button variant="secondary" size="sm">Track My Reports</Button>
            </Link>
          </Card>

          {/* Feature Requests */}
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                <Award className="h-4 w-4 text-amber-500" aria-hidden="true" />
                Recommend a Feature
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Suggest new ideas for CrowdSolve and upvote requests from the community.
              </p>
            </div>
            <Link to="/feature-requests">
              <Button variant="secondary" size="sm">Open Ideas Board</Button>
            </Link>
          </Card>

          {/* Web Push Notifications */}
          <WebPushSettingsCard />

          {/* Download / Install App (PWA) */}
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Download CrowdSolve App
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Install CrowdSolve on your phone or desktop for faster access and offline support.
              </p>
            </div>
            <DownloadAppButton size="sm" variant="primary" />
          </Card>

          {/* Blocked & Muted Users */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                <ShieldAlert className="h-4 w-4 text-[var(--color-accent-rose)]" aria-hidden="true" />
                {t('settings.blockedUsers')}
              </h2>
              {blockedUsers.length === 0 ? (
                <p className="text-xs text-[var(--color-text-secondary)]">No blocked users.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {blockedUsers.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar name={u.display_name} src={u.avatar_url ?? undefined} size="sm" />
                        <span className="truncate text-sm text-[var(--color-text-primary)]">@{u.username}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          void privacyService.unblockUser(u.id).then((res) => {
                            if (res.ok) setBlockedUsers((prev) => prev.filter((x) => x.id !== u.id));
                            else push({ variant: 'error', title: 'Failed', description: res.error.message });
                          });
                        }}
                      >
                        {t('common.unblock')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
                <VolumeX className="h-4 w-4 text-[var(--color-text-secondary)]" aria-hidden="true" />
                {t('settings.mutedUsers')}
              </h2>
              {mutedUsers.length === 0 ? (
                <p className="text-xs text-[var(--color-text-secondary)]">No muted users.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {mutedUsers.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar name={u.display_name} src={u.avatar_url ?? undefined} size="sm" />
                        <span className="truncate text-sm text-[var(--color-text-primary)]">@{u.username}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          void privacyService.unmuteUser(u.id).then((res) => {
                            if (res.ok) setMutedUsers((prev) => prev.filter((x) => x.id !== u.id));
                            else push({ variant: 'error', title: 'Failed', description: res.error.message });
                          });
                        }}
                      >
                        {t('common.unmute')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Active Session & Sign Out All */}
          <Card className="flex flex-col gap-3">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">{t('settings.sessions')}</h2>
            {sessionInfo && (
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3 text-xs text-[var(--color-text-secondary)]">
                <p>
                  <strong className="text-[var(--color-text-primary)]">Current session:</strong>{' '}
                  {sessionInfo.email ?? user.email} ({sessionInfo.provider})
                </p>
                {sessionInfo.lastSignInAt && (
                  <p className="mt-1">
                    Last sign-in:{' '}
                    {formatDateByLocale(sessionInfo.lastSignInAt, {
                      locale,
                      style: 'datetime',
                    })}
                  </p>
                )}
              </div>
            )}

            {/* Logged-in Devices (user_sessions) */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  <Laptop className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                  Logged-in Devices
                </h3>
                {deviceSessions.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={revokingOthers}
                    onClick={() => void handleRevokeOtherDevices()}
                    className="min-h-[36px]"
                  >
                    Revoke other sessions
                  </Button>
                )}
              </div>

              {devicesLoading ? (
                <Skeleton className="h-14 w-full rounded-xl" />
              ) : deviceSessions.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">
                  No additional tracked device sessions yet.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {deviceSessions.map((dev) => (
                    <li
                      key={dev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--color-text-primary)]">
                          {dev.device_label || 'Browser Session'}
                          {dev.is_revoked && (
                            <Badge tone="neutral" className="ml-2">
                              Revoked
                            </Badge>
                          )}
                        </p>
                        <p className="mt-0.5 text-[var(--color-text-muted)]">
                          Last active:{' '}
                          {formatDateByLocale(dev.last_active_at, {
                            locale,
                            style: 'datetime',
                          })}
                        </p>
                      </div>
                      {!dev.is_revoked && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={revokingId === dev.id}
                          onClick={() => void handleRevokeDevice(dev.id)}
                          className="min-h-[36px]"
                        >
                          Revoke
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setSignOutAllOpen(true)}
              >
                Sign out all devices
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={exporting}
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void handleExportData()}
              >
                {t('settings.exportData')} (JSON)
              </Button>
            </div>
          </Card>

          {/* Danger Zone: Deactivate Account */}
          <Card className="border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)]">
            <h2 className="text-base font-bold text-[var(--color-accent-rose)]">
              {t('settings.deactivateAccount')}
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Soft-deletes your account and anonymizes personal profile fields while preserving community threads.
              Owner super-admin accounts are automatically safeguarded from accidental lockout.
            </p>
            <div className="mt-3">
              <Button
                variant="danger"
                size="sm"
                loading={deactivating}
                onClick={() => setDeactivateOpen(true)}
              >
                Delete / Deactivate Account
              </Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmationDialog
        open={removeFactorTarget !== null}
        onCancel={() => setRemoveFactorTarget(null)}
        onConfirm={() => void handleConfirmUnenroll()}
        title="Disable authenticator factor?"
        description="Removing this TOTP factor lowers your account security until you enroll a new one."
        confirmLabel="Disable 2FA"
        destructive
      />

      <ConfirmationDialog
        open={signOutAllOpen}
        onCancel={() => setSignOutAllOpen(false)}
        onConfirm={() => void handleSignOutAll()}
        title="Sign out of all devices?"
        description="Every active browser and mobile session will be revoked immediately."
        confirmLabel="Sign out all"
        destructive
      />

      <ConfirmationDialog
        open={deactivateOpen}
        onCancel={() => setDeactivateOpen(false)}
        onConfirm={() => void handleDeactivate()}
        title="Deactivate your account?"
        description="Your profile will be soft-deleted and personal details anonymized. Published solutions stay attributed anonymously to protect community knowledge. Platform owner accounts are protected from accidental self-lockout."
        confirmLabel="Deactivate Account"
        destructive
      />
    </PageReveal>
  );
}
