import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  Award,
  Bookmark,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  Film,
  Flag,
  Flame,
  Globe,
  Link2,
  Lock,
  MapPin,
  MessageSquare,
  MoreVertical,
  Play,
  Repeat2,
  Settings,
  ShieldBan,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  engagementService,
  gamificationService,
  levelFromPoints,
  privacyService,
  profileService,
  reportService,
  savedService,
  videoService,
  type FeedItem,
  type FollowUserSummary,
  type ProfileStatsRecord,
  type UserActivityEntry,
  type UserBadgeDetail,
  type UserSolutionSummary,
  type UserVideoStats,
  type VideoFeedItem,
} from '@/services';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { usePreferences } from '@/app/providers/PreferencesContext';
import { useTranslation } from '@/lib/i18n';
import { AnimatedCounter } from '@/components/common';
import { LiveFeedCard } from '@/components/domain';
import { VerifiedBadge } from '@/components/social';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ConfirmationDialog,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

type ProfileTab = 'posts' | 'videos' | 'reels' | 'reposts' | 'solutions' | 'activity' | 'saved';
type ConnectionsModalMode = 'followers' | 'following' | 'mutual' | null;

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatCompactCount(num: number): string {
  const n = Math.max(0, Number(num) || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

interface RepostCardItem {
  id: string;
  problem_id: string;
  note: string | null;
  created_at: string;
  problem_title: string;
  problem_status: string;
  feedItem: FeedItem | null;
}

interface SavedListItem {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatSocialLabel(platform: string): string {
  const key = platform.trim().toLowerCase();
  if (key === 'github') return 'GitHub';
  if (key === 'linkedin') return 'LinkedIn';
  if (key === 'x' || key === 'twitter') return 'X';
  if (key === 'instagram') return 'Instagram';
  if (key === 'youtube') return 'YouTube';
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

function formatJoinedDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function isRecentlyOnline(lastSeenIso: string | null | undefined, nowMs: number): boolean {
  if (!lastSeenIso) return false;
  const ts = Date.parse(lastSeenIso);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts >= 0 && nowMs - ts <= ONLINE_WINDOW_MS;
}

async function hydrateFeedItemsByIds(ids: string[]): Promise<Record<string, FeedItem>> {
  const client = getSupabaseClient();
  if (!client || ids.length === 0) return {};

  const { data, error } = await client
    .from('problems')
    .select(
      'id, author_id, category_id, title, description, status, post_type, is_anonymous, bounty_points, links, accepted_solution_id, votes_score, solutions_count, comments_count, created_at, profiles:author_id(username, display_name, avatar_url, is_verified), categories:category_id(name, slug)',
    )
    .in('id', ids)
    .is('deleted_at', null);

  if (error || !data) return {};

  const rows = data as unknown as Array<{
    id: string;
    author_id: string;
    category_id: string;
    title: string;
    description: string;
    status: string;
    post_type?: string;
    is_anonymous?: boolean;
    bounty_points?: number;
    links?: Array<{ url: string; label?: string }>;
    accepted_solution_id: string | null;
    votes_score: number;
    solutions_count: number;
    comments_count: number;
    created_at: string;
    profiles?: {
      username: string;
      display_name: string;
      avatar_url: string | null;
      is_verified?: boolean;
    } | null;
    categories?: { name: string; slug: string } | null;
  }>;

  const map: Record<string, FeedItem> = {};
  for (const r of rows) {
    map[r.id] = {
      id: r.id,
      author_id: r.author_id,
      author_username: r.is_anonymous ? 'anonymous' : (r.profiles?.username ?? 'member'),
      author_display_name: r.is_anonymous ? 'Anonymous Member' : (r.profiles?.display_name ?? 'Member'),
      author_avatar_url: r.is_anonymous ? null : (r.profiles?.avatar_url ?? null),
      author_is_verified: r.is_anonymous ? false : Boolean(r.profiles?.is_verified),
      category_id: r.category_id,
      category_name: r.categories?.name ?? 'General',
      category_slug: r.categories?.slug ?? 'general',
      title: r.title,
      description: r.description,
      status: r.status,
      post_type: r.post_type ?? 'problem',
      accepted_solution_id: r.accepted_solution_id,
      created_at: r.created_at,
      likes_count: Math.max(0, Number(r.votes_score ?? 0)),
      comments_count: Number(r.comments_count ?? 0),
      solutions_count: Number(r.solutions_count ?? 0),
      shares_count: 0,
      views_count: 0,
      liked_by_me: false,
      saved_by_me: false,
      is_following_author: false,
      is_anonymous: Boolean(r.is_anonymous),
      bounty_points: Number(r.bounty_points ?? 0),
      links: Array.isArray(r.links) ? r.links : [],
      media: [],
      poll: null,
      tags: [],
      score: 0,
    };
  }
  return map;
}

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user, profile: authProfile } = useAuth();
  const { preferences } = usePreferences();
  const { t } = useTranslation();
  const { push } = useToast();

  const resolvedUsername = (username ?? authProfile?.username ?? '').trim();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [profile, setProfile] = useState<ProfileStatsRecord | null>(null);
  const [posts, setPosts] = useState<FeedItem[]>([]);
  const [userVideos, setUserVideos] = useState<VideoFeedItem[]>([]);
  const [userReels, setUserReels] = useState<VideoFeedItem[]>([]);
  const [videoStats, setVideoStats] = useState<UserVideoStats>({
    total_videos: 0,
    total_reels: 0,
    total_views: 0,
  });
  const [deleteVideoTarget, setDeleteVideoTarget] = useState<VideoFeedItem | null>(null);
  const [reposts, setReposts] = useState<RepostCardItem[]>([]);
  const [solutions, setSolutions] = useState<UserSolutionSummary[]>([]);
  const [activity, setActivity] = useState<UserActivityEntry[]>([]);
  const [badges, setBadges] = useState<UserBadgeDetail[]>([]);
  const [savedItems, setSavedItems] = useState<SavedListItem[]>([]);
  const [tab, setTab] = useState<ProfileTab>('posts');
  const [loading, setLoading] = useState<boolean>(true);
  const [followBusy, setFollowBusy] = useState<boolean>(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [connectionsMode, setConnectionsMode] = useState<ConnectionsModalMode>(null);
  const [connectionsList, setConnectionsList] = useState<FollowUserSummary[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [connectionsError, setConnectionsError] = useState<string | null>(null);
  const [syncedUsername, setSyncedUsername] = useState(resolvedUsername);

  const menuRef = useRef<HTMLDivElement>(null);

  if (resolvedUsername !== syncedUsername) {
    setSyncedUsername(resolvedUsername);
    setTab('posts');
    setMenuOpen(false);
    setConnectionsMode(null);
  }

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!resolvedUsername) return;
    let active = true;

    const loadProfile = async () => {
      setLoading(true);
      const res = await profileService.getByUsername(resolvedUsername);
      if (!active) return;

      if (!res.ok || !res.data) {
        setProfile(null);
        setPosts([]);
        setUserVideos([]);
        setUserReels([]);
        setVideoStats({ total_videos: 0, total_reels: 0, total_views: 0 });
        setReposts([]);
        setSolutions([]);
        setActivity([]);
        setBadges([]);
        setSavedItems([]);
        setLoading(false);
        return;
      }

      const loadedProfile = res.data;
      setProfile(loadedProfile);

      const isSelf = user?.id === loadedProfile.id;
      const canViewContent =
        !loadedProfile.is_private || isSelf || Boolean(loadedProfile.is_following);

      const badgesPromise = gamificationService.listUserBadges(loadedProfile.id);

      if (user && !isSelf) {
        void privacyService.listMutedUsers().then((mRes) => {
          if (active && mRes.ok) {
            setIsMuted(mRes.data.some((m) => m.id === loadedProfile.id));
          }
        });
      }

      if (!canViewContent) {
        const bRes = await badgesPromise;
        if (!active) return;
        setBadges(bRes.ok ? bRes.data : []);
        setPosts([]);
        setUserVideos([]);
        setUserReels([]);
        setVideoStats({ total_videos: 0, total_reels: 0, total_views: 0 });
        setReposts([]);
        setSolutions([]);
        setActivity([]);
        setSavedItems([]);
        setLoading(false);
        return;
      }

      const [postsRes, repostsRes, solsRes, actRes, badgesRes, videosRes, reelsRes, vStatsRes] =
        await Promise.all([
          profileService.listUserProblems(loadedProfile.id, 24),
          profileService.listUserReposts(loadedProfile.id, 24),
          profileService.listUserSolutions(loadedProfile.id, 24),
          profileService.listUserActivity(loadedProfile.id, 30),
          badgesPromise,
          videoService.getUserVideos(loadedProfile.id, 'video', 24),
          videoService.getUserVideos(loadedProfile.id, 'reel', 24),
          videoService.getUserVideoStats(loadedProfile.id),
        ]);

      if (!active) return;

      setPosts(postsRes.ok ? postsRes.data : []);
      setUserVideos(videosRes.ok ? videosRes.data : []);
      setUserReels(reelsRes.ok ? reelsRes.data : []);
      setVideoStats(
        vStatsRes.ok ? vStatsRes.data : { total_videos: 0, total_reels: 0, total_views: 0 },
      );
      setSolutions(solsRes.ok ? solsRes.data : []);
      setActivity(actRes.ok ? actRes.data : []);
      setBadges(badgesRes.ok ? badgesRes.data : []);

      if (repostsRes.ok && repostsRes.data.length > 0) {
        const ids = repostsRes.data.map((r) => r.problem_id);
        const feedMap = await hydrateFeedItemsByIds(ids);
        if (!active) return;
        setReposts(
          repostsRes.data.map((r) => ({
            ...r,
            feedItem: feedMap[r.problem_id] ?? null,
          })),
        );
      } else {
        setReposts([]);
      }

      if (isSelf) {
        const savedRes = await savedService.listSavedProblems(24);
        if (active && savedRes.ok && savedRes.data.length > 0) {
          const savedIds = savedRes.data.map((s) => s.problem_id);
          const feedMap = await hydrateFeedItemsByIds(savedIds);
          if (!active) return;
          setSavedItems(
            savedRes.data.map((s) => ({
              id: s.problem_id,
              title: feedMap[s.problem_id]?.title ?? `Saved post`,
              status: feedMap[s.problem_id]?.status ?? 'open',
              created_at: s.created_at,
            })),
          );
        } else if (active) {
          setSavedItems([]);
        }
      } else {
        setSavedItems([]);
      }

      setLoading(false);
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [resolvedUsername, user?.id, user]);

  const openConnectionsModal = useCallback(
    async (mode: Exclude<ConnectionsModalMode, null>) => {
      if (!profile) return;
      setConnectionsMode(mode);
      setConnectionsLoading(true);
      setConnectionsError(null);
      setConnectionsList([]);

      const res =
        mode === 'followers'
          ? await profileService.getFollowersList(profile.id, 50)
          : mode === 'following'
            ? await profileService.getFollowingList(profile.id, 50)
            : await profileService.getMutualFollowers(profile.id, 20);

      setConnectionsLoading(false);
      if (!res.ok) {
        setConnectionsError(res.error.message);
        return;
      }
      setConnectionsList(res.data);
    },
    [profile],
  );

  const handleToggleFollow = async () => {
    if (!profile || !user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow members.' });
      return;
    }
    setFollowBusy(true);
    const res = await engagementService.toggleFollowUser(profile.id);
    setFollowBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Follow failed', description: res.error.message });
      return;
    }
    setProfile((prev) =>
      prev
        ? { ...prev, is_following: res.data.following, followers_count: res.data.followersCount }
        : prev,
    );
  };

  const handleCopyProfileLink = async () => {
    setMenuOpen(false);
    if (!profile || typeof window === 'undefined') return;
    const url = `${window.location.origin}/profile/${encodeURIComponent(profile.username)}`;
    try {
      await navigator.clipboard.writeText(url);
      push({ variant: 'success', title: t('common.copied') });
    } catch {
      push({ variant: 'info', title: 'Copy link manually', description: url });
    }
  };

  const handleToggleMuteUser = async () => {
    setMenuOpen(false);
    if (!profile || !user) {
      push({ variant: 'error', title: 'Sign in required' });
      return;
    }
    const res = isMuted
      ? await privacyService.unmuteUser(profile.id)
      : await privacyService.muteUser(profile.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    setIsMuted((prev) => !prev);
    push({
      variant: 'success',
      title: isMuted ? `Unmuted @${profile.username}` : `Muted @${profile.username}`,
    });
  };

  const handleConfirmBlock = async () => {
    setBlockConfirmOpen(false);
    if (!profile || !user) return;
    const res = await privacyService.blockUser(profile.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Block failed', description: res.error.message });
      return;
    }
    push({
      variant: 'success',
      title: `Blocked @${profile.username}`,
      description: 'They can no longer message you or interact with your posts.',
    });
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || reportBusy) return;
    setReportBusy(true);
    const res = await reportService.submitReport({
      targetType: 'profile',
      targetId: profile.id,
      reason: reportReason,
      details: reportDetails,
    });
    setReportBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Report failed', description: res.error.message });
      return;
    }
    setReportOpen(false);
    setReportReason('');
    setReportDetails('');
    push({ variant: 'success', title: 'Report submitted', description: 'Thanks for keeping CrowdSolve safe.' });
  };

  const handleConfirmDeleteVideo = async () => {
    const target = deleteVideoTarget;
    setDeleteVideoTarget(null);
    if (!target) return;

    const res = await videoService.deleteVideo(target.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }

    if (target.kind === 'reel') {
      setUserReels((prev) => prev.filter((v) => v.id !== target.id));
    } else {
      setUserVideos((prev) => prev.filter((v) => v.id !== target.id));
    }
    setVideoStats((prev) => ({
      total_videos:
        target.kind === 'video' ? Math.max(0, prev.total_videos - 1) : prev.total_videos,
      total_reels:
        target.kind === 'reel' ? Math.max(0, prev.total_reels - 1) : prev.total_reels,
      total_views: Math.max(0, prev.total_views - Number(target.views_count ?? 0)),
    }));
    push({
      variant: 'success',
      title: target.kind === 'reel' ? 'Reel deleted' : 'Video deleted',
      description: 'Media and database record removed permanently.',
    });
  };

  const socialEntries = useMemo(() => {
    const raw = profile?.social_links ?? {};
    const list: Array<{ platform: string; url: string }> = [];
    for (const [platform, value] of Object.entries(raw)) {
      const safeUrl = safeExternalUrl(value);
      if (safeUrl) list.push({ platform, url: safeUrl });
    }
    return list;
  }, [profile?.social_links]);

  if (!resolvedUsername) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Sign in to view your profile"
        description="Customize your bio, cover image, social links, and earned contributor badges."
        action={
          <Link to={ROUTES.LOGIN}>
            <Button>{t('nav.signIn')}</Button>
          </Link>
        }
      />
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
        <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Profile not found"
        description={`No member found with username "@${resolvedUsername}".`}
        action={
          <Link to={ROUTES.HOME}>
            <Button>Back to Home</Button>
          </Link>
        }
      />
    );
  }

  const isOwn = user?.id === profile.id;
  const isPrivateLocked = Boolean(profile.is_private) && !isOwn && !profile.is_following;
  const levelInfo = levelFromPoints(profile.reputation);
  const websiteSafe = safeExternalUrl(profile.website_url);
  const showOnlineDot = isOwn
    ? preferences.show_online_status
    : isRecentlyOnline(profile.last_seen_at, nowMs);
  const currentStreak = Number(profile.current_streak ?? 0);
  const displayPostsCount = Math.max(Number(profile.posts_count ?? 0), posts.length);
  const displaySolutionsCount = Math.max(Number(profile.solutions_count ?? 0), solutions.length);

  return (
    <div className="flex flex-col gap-5">
      <section className="cs-surface overflow-hidden rounded-[var(--radius-xl)]">
        {/* Cover Banner */}
        <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-[var(--color-bg-sky)] via-[var(--color-bg-ice)] to-[var(--color-soft-green)] sm:h-44">
          {profile.cover_url && (
            <img
              src={profile.cover_url}
              alt={`${profile.display_name} cover banner`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="px-4 pb-5 sm:px-6 sm:pb-6">
          {/* Avatar + Primary Action Row */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="-mt-12 rounded-full bg-[var(--color-bg-surface)] p-1 shadow-[var(--shadow-sm)] sm:-mt-14">
              <Avatar
                name={profile.display_name}
                src={profile.avatar_url ?? undefined}
                size="xl"
                online={showOnlineDot ? true : undefined}
                className="h-20 w-20 sm:h-24 sm:w-24"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3">
              {isOwn ? (
                <>
                  <Link to={ROUTES.SETTINGS_PROFILE}>
                    <Button variant="secondary" size="sm">
                      <Settings className="h-4 w-4" aria-hidden="true" /> Edit Profile
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopyProfileLink()}
                    aria-label="Copy profile link"
                  >
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </>
              ) : (
                <>
                  <Link to={`${ROUTES.MESSAGES}?user=${encodeURIComponent(profile.username)}`}>
                    <Button variant="secondary" size="sm">
                      <MessageSquare className="h-4 w-4" aria-hidden="true" /> Message
                    </Button>
                  </Link>
                  <Button
                    variant={profile.is_following ? 'outline' : 'primary'}
                    size="sm"
                    loading={followBusy}
                    onClick={() => void handleToggleFollow()}
                  >
                    {profile.is_following ? t('common.following') : t('common.follow')}
                  </Button>

                  <div ref={menuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setMenuOpen((o) => !o)}
                      aria-label="More profile options"
                      aria-expanded={menuOpen}
                      className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="cs-floating-glass absolute right-0 top-12 z-30 w-48 overflow-hidden rounded-[var(--radius-md)] p-1.5 shadow-[var(--shadow-lg)]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleCopyProfileLink()}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]"
                        >
                          <Link2 className="h-4 w-4 text-[var(--color-text-muted)]" />
                          {t('common.copyLink')}
                        </button>
                        {user && (
                          <>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleToggleMuteUser()}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]"
                            >
                              {isMuted ? (
                                <Volume2 className="h-4 w-4 text-[var(--color-text-muted)]" />
                              ) : (
                                <VolumeX className="h-4 w-4 text-[var(--color-text-muted)]" />
                              )}
                              {isMuted ? t('common.unmute') : t('common.mute')}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpen(false);
                                setBlockConfirmOpen(true);
                              }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)]"
                            >
                              <ShieldBan className="h-4 w-4" />
                              {t('common.block')}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpen(false);
                                setReportOpen(true);
                              }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-accent-amber)] hover:bg-[var(--color-accent-amber-soft)]"
                            >
                              <Flag className="h-4 w-4" />
                              {t('common.report')}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Identity & Badges */}
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="flex min-w-0 items-center gap-1.5 text-[22px] font-bold text-[var(--color-text-primary)] sm:text-[24px]">
                <span className="truncate">{profile.display_name}</span>
                {profile.is_verified && <VerifiedBadge className="h-5 w-5" />}
              </h1>
              {profile.is_private && (
                <Badge tone="neutral">
                  <Lock className="h-3 w-3" aria-hidden="true" /> Private
                </Badge>
              )}
              <Badge tone="blue">
                <Award className="h-3 w-3" aria-hidden="true" />
                Lv. {levelInfo.level} • {levelInfo.title}
              </Badge>
              {currentStreak > 0 && (
                <Badge tone="amber">
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  {t('gamification.streak', { days: currentStreak })}
                </Badge>
              )}
            </div>

            <p className="text-sm text-[var(--color-text-muted)]">@{profile.username}</p>

            {profile.bio && (
              <p className="mt-2.5 max-w-2xl whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {profile.bio}
              </p>
            )}

            {/* Metadata row */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-secondary)]">
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                  {profile.location}
                </span>
              )}
              {websiteSafe && (
                <a
                  href={websiteSafe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-accent-blue)] hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  {websiteSafe.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                </a>
              )}
              {profile.created_at && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                  Joined {formatJoinedDate(profile.created_at)}
                </span>
              )}
            </div>

            {/* Social links */}
            {socialEntries.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {socialEntries.map((item) => (
                  <a
                    key={item.platform}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] px-3 py-1 text-xs font-medium text-[var(--color-text-primary)] no-underline transition-colors hover:border-[var(--color-accent-blue-border)] hover:text-[var(--color-accent-blue)]"
                  >
                    <span>{formatSocialLabel(item.platform)}</span>
                    <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Clickable Real DB Stats Row */}
          <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-[var(--color-border-subtle)] pt-4 sm:grid-cols-4 md:grid-cols-7">
            <button
              type="button"
              onClick={() => void openConnectionsModal('followers')}
              className="cursor-pointer rounded-[var(--radius-sm)] p-1.5 text-left transition-colors hover:bg-[var(--color-bg-ice)]"
            >
              <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                <AnimatedCounter value={profile.followers_count} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Followers</p>
            </button>

            <button
              type="button"
              onClick={() => void openConnectionsModal('following')}
              className="cursor-pointer rounded-[var(--radius-sm)] p-1.5 text-left transition-colors hover:bg-[var(--color-bg-ice)]"
            >
              <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                <AnimatedCounter value={profile.following_count} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Following</p>
            </button>

            {user && !isOwn && (
              <button
                type="button"
                onClick={() => void openConnectionsModal('mutual')}
                className="cursor-pointer rounded-[var(--radius-sm)] p-1.5 text-left transition-colors hover:bg-[var(--color-bg-ice)]"
              >
                <p className="text-base font-bold tabular-nums text-[var(--color-accent-teal)]">
                  View
                </p>
                <p className="text-[11px] text-[var(--color-text-muted)]">Mutual</p>
              </button>
            )}

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-accent-blue)]">
                <AnimatedCounter value={profile.reputation} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {t('gamification.reputation')}
              </p>
            </div>

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                <AnimatedCounter value={displayPostsCount} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Posts</p>
            </div>

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                <AnimatedCounter value={displaySolutionsCount} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Solutions</p>
            </div>

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-accent-green)]">
                <AnimatedCounter value={profile.accepted_count} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Accepted</p>
            </div>

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-accent-rose)]">
                <AnimatedCounter value={Number(profile.total_likes_received ?? 0)} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Likes</p>
            </div>

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                <AnimatedCounter
                  value={Math.max(
                    videoStats.total_videos + videoStats.total_reels,
                    userVideos.length + userReels.length,
                  )}
                />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Total Videos</p>
            </div>

            <div className="p-1.5">
              <p className="text-base font-bold tabular-nums text-[var(--color-accent-teal)]">
                <AnimatedCounter value={videoStats.total_views} />
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Public Video Views</p>
            </div>
          </div>

          {/* Achievement Badges Shelf */}
          {(badges.length > 0 || isOwn) && (
            <div className="mt-4 border-t border-[var(--color-border-subtle)] pt-4">
              <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                <Award className="h-3.5 w-3.5 text-[var(--color-accent-amber)]" aria-hidden="true" />
                {t('gamification.badges')} ({badges.length})
              </h2>
              {badges.length === 0 ? (
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Publish problems, submit helpful solutions, and stay active to earn contributor
                  badges.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {badges.map((badge) => (
                    <span
                      key={badge.id}
                      title={badge.description}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent-amber-border)] bg-[var(--color-accent-amber-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-accent-amber)]"
                    >
                      <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{badge.name}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {isPrivateLocked ? (
        <EmptyState
          icon={<Lock className="h-6 w-6" />}
          title="This account is private"
          description={`Follow @${profile.username} to view their posts, reposts, solutions, and recent activity.`}
          action={
            <Button onClick={() => void handleToggleFollow()} loading={followBusy}>
              {t('common.follow')} @{profile.username}
            </Button>
          }
        />
      ) : (
        <>
          <Tabs
            ariaLabel="Profile content"
            items={[
              { value: 'posts', label: t('tabs.posts'), count: posts.length },
              { value: 'videos', label: 'Videos', count: userVideos.length },
              { value: 'reels', label: 'Reels', count: userReels.length },
              { value: 'reposts', label: 'Reposts', count: reposts.length },
              { value: 'solutions', label: 'Solutions', count: solutions.length },
              { value: 'activity', label: 'Activity', count: activity.length },
              ...(isOwn
                ? [{ value: 'saved', label: t('nav.saved'), count: savedItems.length }]
                : []),
            ]}
            value={tab}
            onChange={(v) => setTab(v as ProfileTab)}
          />

          {tab === 'posts' &&
            (posts.length === 0 ? (
              <EmptyState
                title="No posts yet"
                description={
                  isOwn
                    ? 'Publish your first problem or question to get started.'
                    : 'This member has not published any posts yet.'
                }
                action={
                  isOwn ? (
                    <Link to={ROUTES.PROBLEMS_CREATE}>
                      <Button>Create Post</Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="flex flex-col gap-4">
                {posts.map((p) => (
                  <LiveFeedCard key={p.id} item={p} />
                ))}
              </div>
            ))}

          {tab === 'videos' &&
            (userVideos.length === 0 ? (
              <EmptyState
                icon={<Video className="h-6 w-6" />}
                title="No videos yet"
                description={
                  isOwn
                    ? 'Upload a walkthrough, demo, or explainer video to share with CrowdSolve.'
                    : 'This creator has not published any videos yet.'
                }
                action={
                  isOwn ? (
                    <Link to={ROUTES.UPLOAD_VIDEO}>
                      <Button>Upload Video</Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {userVideos.map((v) => {
                  const statusTone =
                    v.processing_status === 'READY'
                      ? 'success'
                      : v.processing_status === 'FAILED'
                        ? 'rose'
                        : 'amber';
                  return (
                    <article
                      key={v.id}
                      className="cs-surface flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] transition-shadow hover:shadow-[var(--shadow-md)]"
                    >
                      <Link
                        to={`/video/${encodeURIComponent(v.id)}`}
                        className="group relative aspect-video w-full overflow-hidden bg-[var(--color-bg-ice)] no-underline"
                      >
                        {v.thumbnail_url ? (
                          <img
                            src={v.thumbnail_url}
                            alt={v.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                            <Play className="h-8 w-8 opacity-70" aria-hidden="true" />
                          </div>
                        )}
                        <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                          {formatDuration(v.duration_sec)}
                        </span>
                        {isOwn && v.processing_status !== 'READY' && (
                          <span className="absolute left-2 top-2">
                            <Badge tone={statusTone}>{v.processing_status}</Badge>
                          </span>
                        )}
                      </Link>
                      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                        <div className="min-w-0">
                          <Link
                            to={`/video/${encodeURIComponent(v.id)}`}
                            className="line-clamp-2 text-sm font-semibold text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-blue)]"
                          >
                            {v.title}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-muted)]">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              {formatCompactCount(v.views_count)} views
                            </span>
                            <span>•</span>
                            <span>{formatRelativeTime(v.created_at)}</span>
                          </div>
                        </div>
                        {isOwn && (
                          <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2">
                            <Badge tone={statusTone}>{v.processing_status}</Badge>
                            <button
                              type="button"
                              onClick={() => setDeleteVideoTarget(v)}
                              aria-label={`Delete video ${v.title}`}
                              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ))}

          {tab === 'reels' &&
            (userReels.length === 0 ? (
              <EmptyState
                icon={<Film className="h-6 w-6" />}
                title="No reels yet"
                description={
                  isOwn
                    ? 'Create a short vertical reel to share quick tips and demos.'
                    : 'This creator has not published any reels yet.'
                }
                action={
                  isOwn ? (
                    <Link to={ROUTES.CREATE_REEL}>
                      <Button>Create Reel</Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {userReels.map((r) => {
                  const statusTone =
                    r.processing_status === 'READY'
                      ? 'success'
                      : r.processing_status === 'FAILED'
                        ? 'rose'
                        : 'amber';
                  return (
                    <article
                      key={r.id}
                      className="cs-surface flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] transition-shadow hover:shadow-[var(--shadow-md)]"
                    >
                      <Link
                        to={`${ROUTES.REELS}?id=${encodeURIComponent(r.id)}`}
                        className="group relative aspect-[9/16] w-full overflow-hidden bg-[var(--color-bg-ice)] no-underline"
                      >
                        {r.thumbnail_url ? (
                          <img
                            src={r.thumbnail_url}
                            alt={r.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                            <Film className="h-8 w-8 opacity-70" aria-hidden="true" />
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2.5 text-white">
                          <p className="line-clamp-2 text-xs font-semibold leading-snug">{r.title}</p>
                          <div className="mt-1 flex items-center justify-between text-[10.5px] opacity-90">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                              {formatCompactCount(r.views_count)}
                            </span>
                            <span className="tabular-nums">{formatDuration(r.duration_sec)}</span>
                          </div>
                        </div>
                        {isOwn && r.processing_status !== 'READY' && (
                          <span className="absolute left-2 top-2">
                            <Badge tone={statusTone}>{r.processing_status}</Badge>
                          </span>
                        )}
                      </Link>
                      {isOwn && (
                        <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5">
                          <Badge tone={statusTone}>{r.processing_status}</Badge>
                          <button
                            type="button"
                            onClick={() => setDeleteVideoTarget(r)}
                            aria-label={`Delete reel ${r.title}`}
                            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-full text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ))}

          {tab === 'reposts' &&
            (reposts.length === 0 ? (
              <EmptyState
                icon={<Repeat2 className="h-6 w-6" />}
                title="No reposts yet"
                description="Posts reposted by this member will appear here."
              />
            ) : (
              <div className="flex flex-col gap-4">
                {reposts.map((rep) => (
                  <div key={rep.id} className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 px-2 text-xs text-[var(--color-text-muted)]">
                      <Repeat2 className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
                      <span>
                        Reposted {formatRelativeTime(rep.created_at)}
                      </span>
                      {rep.note && (
                        <span className="text-[var(--color-text-secondary)]">— “{rep.note}”</span>
                      )}
                    </div>
                    {rep.feedItem ? (
                      <LiveFeedCard item={rep.feedItem} />
                    ) : (
                      <Link
                        to={`/problem/${rep.problem_id}`}
                        className="cs-surface flex items-center justify-between gap-3 rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                      >
                        <span className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                          {rep.problem_title}
                        </span>
                        <Badge tone={rep.problem_status === 'solved' ? 'green' : 'neutral'}>
                          {rep.problem_status}
                        </Badge>
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            ))}

          {tab === 'solutions' &&
            (solutions.length === 0 ? (
              <EmptyState
                title="No solutions yet"
                description="Solutions contributed will appear here."
              />
            ) : (
              <div className="flex flex-col gap-3">
                {solutions.map((s) => (
                  <Link
                    key={s.id}
                    to={`/problem/${s.problem_id}`}
                    className="cs-surface rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--color-text-muted)]">
                        On{' '}
                        <strong className="text-[var(--color-text-primary)]">
                          {s.problem_title}
                        </strong>{' '}
                        • {formatRelativeTime(s.created_at)}
                      </p>
                      {s.is_accepted && (
                        <Badge tone="success">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Accepted
                        </Badge>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                      {s.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                      {s.content}
                    </p>
                  </Link>
                ))}
              </div>
            ))}

          {tab === 'activity' &&
            (activity.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-6 w-6" />}
                title="No recent activity"
                description="Problems, solutions, and reposts appear chronologically here."
              />
            ) : (
              <div className="cs-surface divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-lg)]">
                {activity.map((entry) => (
                  <Link
                    key={entry.id}
                    to={`/problem/${entry.target_id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm no-underline transition-colors hover:bg-[var(--color-bg-ice)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Badge
                        tone={
                          entry.type === 'solution'
                            ? 'green'
                            : entry.type === 'repost'
                              ? 'teal'
                              : 'blue'
                        }
                        className="shrink-0 capitalize"
                      >
                        {entry.type}
                      </Badge>
                      <span className="truncate font-medium text-[var(--color-text-primary)]">
                        {entry.title}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(entry.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            ))}

          {tab === 'saved' &&
            isOwn &&
            (savedItems.length === 0 ? (
              <EmptyState
                icon={<Bookmark className="h-5 w-5" />}
                title="No saved posts yet"
                description="Bookmark posts in your feed to revisit them here."
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {savedItems.map((s) => (
                  <Link
                    key={s.id}
                    to={`/problem/${s.id}`}
                    className="cs-surface flex items-center justify-between gap-3 rounded-[var(--radius-lg)] p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                  >
                    <span className="min-w-0 truncate text-sm font-semibold text-[var(--color-text-primary)]">
                      {s.title}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                      Saved {formatRelativeTime(s.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            ))}
        </>
      )}

      {/* Connections Dialog (Followers / Following / Mutual) */}
      <Dialog
        open={connectionsMode !== null}
        onClose={() => setConnectionsMode(null)}
        title={
          connectionsMode === 'followers'
            ? 'Followers'
            : connectionsMode === 'following'
              ? 'Following'
              : 'Mutual Followers'
        }
        description={
          connectionsMode === 'mutual'
            ? `Members you both follow with @${profile.username}.`
            : `Real connections for @${profile.username}.`
        }
      >
        {connectionsLoading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
            <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
          </div>
        ) : connectionsError ? (
          <Alert variant="warning">{connectionsError}</Alert>
        ) : connectionsList.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-text-secondary)]">
            {connectionsMode === 'followers'
              ? t('empty.followers')
              : connectionsMode === 'following'
                ? t('empty.following')
                : 'No mutual followers yet.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {connectionsList.map((member) => (
              <li key={member.id}>
                <Link
                  to={`/profile/${member.username}`}
                  onClick={() => setConnectionsMode(null)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2.5 no-underline transition-colors hover:bg-[var(--color-bg-ice)]',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar
                      name={member.display_name}
                      src={member.avatar_url ?? undefined}
                      size="sm"
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 text-sm font-semibold text-[var(--color-text-primary)]">
                        <span className="truncate">{member.display_name}</span>
                        {member.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                      </span>
                      <span className="block truncate text-xs text-[var(--color-text-muted)]">
                        @{member.username}
                      </span>
                    </span>
                  </span>
                  {member.is_following && <Badge tone="neutral">Following</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      {/* Block confirmation */}
      <ConfirmationDialog
        open={blockConfirmOpen}
        onCancel={() => setBlockConfirmOpen(false)}
        onConfirm={() => void handleConfirmBlock()}
        title={`Block @${profile.username}?`}
        description="They will no longer be able to send you direct messages or interact with your posts."
        confirmLabel="Block User"
        destructive
      />

      {/* Delete video/reel confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteVideoTarget)}
        onCancel={() => setDeleteVideoTarget(null)}
        onConfirm={() => void handleConfirmDeleteVideo()}
        title={`Delete this ${deleteVideoTarget?.kind === 'reel' ? 'reel' : 'video'}?`}
        description="This will permanently remove the video, thumbnail, and engagement history from CrowdSolve."
        confirmLabel={deleteVideoTarget?.kind === 'reel' ? 'Delete Reel' : 'Delete Video'}
        destructive
      />

      {/* Report dialog */}
      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={`Report @${profile.username}`}
        description="Help moderators keep CrowdSolve respectful and safe."
      >
        <form onSubmit={(e) => void handleSubmitReport(e)} className="flex flex-col gap-4">
          <Input
            label="Reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Spam, harassment, impersonation..."
            required
          />
          <Textarea
            label="Details (optional)"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Share context for moderators."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={reportBusy}>
              Submit Report
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
