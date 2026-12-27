import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Film,
  Flame,
  Hash,
  MessageCircle,
  MessageSquare,
  Play,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  engagementService,
  profileService,
  recommendationService,
  searchService,
  solutionService,
  storyService,
  videoService,
  type FeedItem,
  type FeedMode,
  type HashtagSearchResultItem,
  type PersonalizedCategory,
  type PopularSolutionSummary,
  type RecentlyViewedItem,
  type StoryGroup,
  type SuggestedUserSummary,
  type TrendingSearchTerm,
  type UnifiedSearchResult,
  type VideoFeedItem,
} from '@/services';
import type { ProblemSearchSort, SearchProblemResult } from '@/services/searchService';
import { useAuth } from '@/hooks/useAuth';
import { LiveFeedCard } from '@/components/domain';
import { PullToRefresh } from '@/components/common';
import {
  FollowingCarousel,
  InterestCategoryRail,
  StoriesRow,
  StoryViewerModal,
  VerifiedBadge,
} from '@/components/social';
import { Alert, Avatar, Badge, Button, EmptyState, Skeleton, Tabs, useToast } from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

const PAGE_SIZE = 12;

function formatVideoDuration(sec: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatCompactViews(count: number): string {
  const n = Math.max(0, Number(count) || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

const HOME_FEED_MODES: Array<{ value: FeedMode; label: string }> = [
  { value: 'for_you', label: 'For You' },
  { value: 'following', label: 'Following' },
  { value: 'trending', label: 'Trending' },
  { value: 'latest', label: 'Latest' },
  { value: 'recommended', label: 'Recommended' },
  { value: 'popular_solutions', label: 'Popular Solutions' },
];

function PopularSolutionCard({ solution }: { solution: PopularSolutionSummary }) {
  const catLabel = solution.category_slug === 'programming' ? 'Coding' : solution.category_name;
  return (
    <article className="cs-surface min-w-0 rounded-[24px] p-4 transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5">
      <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link to={`/profile/${solution.author_username}`} className="shrink-0">
            <Avatar
              name={solution.author_display_name}
              src={solution.author_avatar_url ?? undefined}
              size="sm"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <Link
                to={`/profile/${solution.author_username}`}
                className="truncate text-sm font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
              >
                {solution.author_display_name}
              </Link>
              {solution.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
            </div>
            <p className="truncate text-xs text-[var(--color-text-muted)]">
              @{solution.author_username} • {formatRelativeTime(solution.created_at)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {solution.is_accepted && (
            <Badge tone="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Accepted
            </Badge>
          )}
          <Badge tone="blue">{catLabel}</Badge>
        </div>
      </div>

      <p className="text-xs text-[var(--color-text-muted)]">
        Solution for{' '}
        <Link
          to={`/problem/${solution.problem_id}`}
          className="font-semibold text-[var(--color-accent-blue)] hover:underline"
        >
          {solution.problem_title}
        </Link>
      </p>

      <h3 className="mt-1.5 break-words text-[16px] font-semibold text-[var(--color-text-primary)]">
        <Link to={`/problem/${solution.problem_id}`} className="hover:text-[var(--color-accent-blue)]">
          {solution.title}
        </Link>
      </h3>
      <p className="mt-1 line-clamp-3 break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-[var(--color-text-secondary)]">
        {solution.content}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2.5 text-xs font-medium text-[var(--color-text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 tabular-nums text-[var(--color-text-secondary)]">
            <ThumbsUp className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
            {solution.upvotes_count}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums text-[var(--color-text-secondary)]">
            <ThumbsDown className="h-3.5 w-3.5 text-[var(--color-accent-rose)]" aria-hidden="true" />
            {solution.downvotes_count}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {solution.replies_count} replies
          </span>
        </div>
        <Link
          to={`/problem/${solution.problem_id}`}
          className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-[var(--color-accent-blue)] hover:underline sm:min-h-[28px]"
        >
          View thread <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const { push } = useToast();

  const [feedMode, setFeedMode] = useState<FeedMode>('for_you');
  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [activeCategorySlug, setActiveCategorySlug] = useState<string | null>(null);

  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [activeStoryGroupIdx, setActiveStoryGroupIdx] = useState<number | null>(null);

  const [followingPosts, setFollowingPosts] = useState<FeedItem[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>([]);
  const [latestVideos, setLatestVideos] = useState<VideoFeedItem[]>([]);

  const [items, setItems] = useState<FeedItem[]>([]);
  const [popularSolutions, setPopularSolutions] = useState<PopularSolutionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<FeedItem[]>([]);
  const solutionsRef = useRef<PopularSolutionSummary[]>([]);
  const likeSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    solutionsRef.current = popularSolutions;
  }, [popularSolutions]);

  const loadCategories = useCallback(async () => {
    const res = await recommendationService.getPersonalizedCategories();
    if (res.ok) setCategories(res.data);
  }, []);

  const loadStories = useCallback(async () => {
    if (!user) {
      setStoryGroups([]);
      return;
    }
    const res = await storyService.listActiveStories();
    if (res.ok) setStoryGroups(res.data);
  }, [user]);

  const loadFollowingCarousel = useCallback(async () => {
    if (!user) {
      setFollowingPosts([]);
      return;
    }
    const res = await recommendationService.getFeed({ mode: 'following', limit: 6, offset: 0 });
    if (res.ok) setFollowingPosts(res.data);
  }, [user]);

  const loadRecentlyViewed = useCallback(async () => {
    if (!user) {
      setRecentlyViewed([]);
      return;
    }
    const res = await engagementService.listRecentlyViewed(8);
    if (res.ok) setRecentlyViewed(res.data);
  }, [user]);

  const loadLatestVideos = useCallback(async () => {
    const res = await videoService.getVideosFeed({
      kind: 'all',
      mode: 'latest',
      limit: 8,
      offset: 0,
    });
    if (res.ok) setLatestVideos(res.data);
  }, []);

  const fetchFeedPage = useCallback(
    async (mode: FeedMode, slug: string | null, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }

      if (mode === 'popular_solutions') {
        const offset = append ? solutionsRef.current.length : 0;
        const res = await solutionService.listPopularSolutions(PAGE_SIZE, offset);
        if (!res.ok) {
          if (!append) {
            setPopularSolutions([]);
            setError(res.error.message);
          }
          setHasMore(false);
        } else {
          const rows = res.data;
          setHasMore(rows.length >= PAGE_SIZE);
          setPopularSolutions((prev) => {
            if (!append) return rows;
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...rows.filter((x) => !seen.has(x.id))];
          });
        }
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const excludeIds = append ? itemsRef.current.map((i) => i.id) : [];
      const effectiveMode: FeedMode = slug && mode === 'for_you' ? 'recommended' : mode;
      const res = await recommendationService.getFeed({
        mode: effectiveMode,
        categorySlug: slug,
        limit: PAGE_SIZE,
        offset: append ? excludeIds.length : 0,
        excludeIds,
      });

      if (!res.ok) {
        if (!append) {
          setItems([]);
          setError(res.error.message);
        }
        setHasMore(false);
      } else {
        const nextRows = res.data;
        setHasMore(nextRows.length >= PAGE_SIZE);
        setItems((prev) => {
          if (!append) return nextRows;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...nextRows.filter((n) => !seen.has(n.id))];
        });
      }

      setLoading(false);
      setLoadingMore(false);
    },
    [],
  );

  // Initial metadata loads
  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCategories();
      void loadStories();
      void loadFollowingCarousel();
      void loadRecentlyViewed();
      void loadLatestVideos();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadCategories, loadStories, loadFollowingCarousel, loadRecentlyViewed, loadLatestVideos]);

  // Feed load on mode or category change
  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchFeedPage(feedMode, activeCategorySlug, false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [feedMode, activeCategorySlug, fetchFeedPage]);

  // Infinite scroll IntersectionObserver
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchFeedPage(feedMode, activeCategorySlug, true);
        }
      },
      { rootMargin: '420px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, feedMode, activeCategorySlug, fetchFeedPage]);

  // Realtime like count synchronization for visible feed posts (capped to 12 channels)
  const visiblePostIdsKey = useMemo(
    () =>
      feedMode === 'popular_solutions'
        ? ''
        : items
            .slice(0, 12)
            .map((i) => i.id)
            .join(','),
    [feedMode, items],
  );

  useEffect(() => {
    if (!visiblePostIdsKey) return;
    const ids = visiblePostIdsKey.split(',').filter(Boolean);
    if (ids.length === 0) return;

    const scheduleSync = () => {
      if (likeSyncTimerRef.current !== null) {
        window.clearTimeout(likeSyncTimerRef.current);
      }
      likeSyncTimerRef.current = window.setTimeout(() => {
        void engagementService.getEngagement(ids).then((res) => {
          if (!res.ok) return;
          const byId = new Map(res.data.map((e) => [e.problem_id, e]));
          setItems((prev) =>
            prev.map((item) => {
              const latest = byId.get(item.id);
              if (!latest) return item;
              if (
                latest.likes_count === item.likes_count &&
                latest.liked_by_me === item.liked_by_me
              ) {
                return item;
              }
              return {
                ...item,
                likes_count: latest.likes_count,
                liked_by_me: latest.liked_by_me,
              };
            }),
          );
        });
      }, 320);
    };

    const unsubs = ids.map((id) => engagementService.subscribeToPostLikes(id, scheduleSync));
    return () => {
      if (likeSyncTimerRef.current !== null) {
        window.clearTimeout(likeSyncTimerRef.current);
      }
      for (const unsub of unsubs) unsub();
    };
  }, [visiblePostIdsKey]);

  const handlePullRefresh = async () => {
    await Promise.all([
      loadCategories(),
      loadStories(),
      loadFollowingCarousel(),
      loadRecentlyViewed(),
      loadLatestVideos(),
      fetchFeedPage(feedMode, activeCategorySlug, false),
    ]);
  };

  const handleToggleInterest = async (categoryId: string, nextFollowed: boolean) => {
    const res = await engagementService.setUserInterest(categoryId, nextFollowed);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not update interest', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: nextFollowed ? 'Topic followed' : 'Topic unfollowed' });
    await loadCategories();
  };

  const handleCategorySelect = (slug: string | null) => {
    setActiveCategorySlug(slug);
    if (slug) {
      const cat = categories.find((c) => c.slug === slug);
      if (cat && user) void engagementService.recordTopicSignal(cat.id, 0.3);
    }
  };

  const handleClearRecentlyViewed = async () => {
    const res = await engagementService.clearRecentlyViewed();
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not clear history', description: res.error.message });
      return;
    }
    setRecentlyViewed([]);
  };

  const handleFollowChanged = (authorId: string, following: boolean) => {
    setItems((prev) =>
      prev.map((i) => (i.author_id === authorId ? { ...i, is_following_author: following } : i)),
    );
    void loadFollowingCarousel();
    void loadStories();
  };

  const handleLikeChanged = (problemId: string, liked: boolean, count: number) => {
    setItems((prev) =>
      prev.map((i) => (i.id === problemId ? { ...i, liked_by_me: liked, likes_count: count } : i)),
    );
    setFollowingPosts((prev) =>
      prev.map((i) => (i.id === problemId ? { ...i, liked_by_me: liked, likes_count: count } : i)),
    );
  };

  const handleRepostChanged = (problemId: string, reposted: boolean, count: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.id === problemId ? { ...i, reposted_by_me: reposted, reposts_count: count } : i,
      ),
    );
  };

  const handleCarouselLike = async (item: FeedItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to like posts.' });
      return;
    }
    const res = await engagementService.togglePostLike(item.id);
    if (res.ok) {
      handleLikeChanged(item.id, res.data.liked, res.data.count);
    }
  };

  const handleCarouselShare = async (item: FeedItem) => {
    const url = `${window.location.origin}/problem/${item.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        push({ variant: 'success', title: 'Link copied' });
      }
      if (user) void engagementService.recordEvent(item.id, 'share');
    } catch {
      // cancelled
    }
  };

  const isPopularSolutionsMode = feedMode === 'popular_solutions';
  const activeCount = isPopularSolutionsMode ? popularSolutions.length : items.length;

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
      <div className="flex flex-col gap-4 sm:gap-5">
        {/* 1. Dynamic Interest Category Pill Rail */}
        <InterestCategoryRail
          categories={categories}
          activeSlug={activeCategorySlug}
          onSelect={handleCategorySelect}
          onToggleInterest={handleToggleInterest}
          isAuthenticated={Boolean(user)}
        />

        {/* 2. Stories Section */}
        <StoriesRow
          groups={storyGroups}
          isAuthenticated={Boolean(user)}
          onSelectGroup={(idx) => setActiveStoryGroupIdx(idx)}
          onStoryCreated={() => void loadStories()}
        />

        {/* 3. Recently Viewed real DB strip (shown only when rows exist) */}
        {recentlyViewed.length > 0 && (
          <section
            aria-label="Recently viewed"
            className="cs-surface min-w-0 rounded-[22px] p-3.5 sm:p-4"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Recently Viewed
              </h2>
              <button
                type="button"
                onClick={() => void handleClearRecentlyViewed()}
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" /> Clear
              </button>
            </div>
            <div className="no-scrollbar cs-snap-rail flex gap-2.5 overflow-x-auto pb-1">
              {recentlyViewed.map((rv) => (
                <Link
                  key={rv.problem_id}
                  to={`/problem/${rv.problem_id}`}
                  className="flex w-[220px] shrink-0 snap-start flex-col gap-1 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2.5 no-underline transition-colors hover:border-[var(--color-accent-blue-border)] hover:bg-[var(--color-accent-blue-soft)]/40"
                >
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-medium text-[var(--color-text-muted)]">
                    <span className="truncate text-[var(--color-accent-blue)]">
                      {rv.category_slug === 'programming' ? 'Coding' : rv.category_name}
                    </span>
                    <span className="shrink-0 capitalize">{rv.status.replace('_', ' ')}</span>
                  </div>
                  <p className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--color-text-primary)]">
                    {rv.title}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 4. Following Horizontal Post Carousel */}
        {followingPosts.length > 0 && activeCategorySlug === null && feedMode === 'for_you' && (
          <FollowingCarousel
            items={followingPosts}
            onLike={(item) => void handleCarouselLike(item)}
            onShare={(item) => void handleCarouselShare(item)}
          />
        )}

        {/* 4b. Latest Videos & Reels Rail (real DB rows only) */}
        {latestVideos.length > 0 && (
          <section
            aria-label="Latest videos and reels"
            className="cs-surface min-w-0 rounded-[22px] p-3.5 sm:p-4"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Film className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                Latest Videos &amp; Reels
              </h2>
              <Link
                to={ROUTES.REELS}
                className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-[var(--color-accent-blue)] no-underline hover:underline"
              >
                Watch Reels <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="no-scrollbar cs-snap-rail flex gap-2.5 overflow-x-auto pb-1">
              {latestVideos.map((v) => {
                const targetTo =
                  v.kind === 'reel'
                    ? `${ROUTES.REELS}?id=${encodeURIComponent(v.id)}`
                    : `/video/${encodeURIComponent(v.id)}`;
                return (
                  <Link
                    key={v.id}
                    to={targetTo}
                    className="group flex w-[164px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] no-underline transition-colors hover:border-[var(--color-accent-blue-border)] sm:w-[180px]"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--color-bg-ice)]">
                      {v.thumbnail_url ? (
                        <img
                          src={v.thumbnail_url}
                          alt={v.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                          {v.kind === 'reel' ? (
                            <Film className="h-6 w-6 opacity-70" aria-hidden="true" />
                          ) : (
                            <Play className="h-6 w-6 opacity-70" aria-hidden="true" />
                          )}
                        </div>
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                        {v.kind === 'reel' ? 'Reel' : 'Video'}
                      </span>
                      <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                        {formatVideoDuration(v.duration_sec)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 p-2.5">
                      <p className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--color-text-primary)]">
                        {v.title}
                      </p>
                      <p className="flex items-center gap-1 truncate text-[10.5px] text-[var(--color-text-muted)]">
                        <span>@{v.author_username}</span>
                        <span aria-hidden="true">•</span>
                        <span className="tabular-nums">{formatCompactViews(v.views_count)} views</span>
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. Feed Mode Selector Pills */}
        <nav aria-label="Feed mode" className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          {HOME_FEED_MODES.map((m) => {
            const active = feedMode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFeedMode(m.value)}
                className={cn(
                  'inline-flex min-h-[40px] shrink-0 cursor-pointer items-center rounded-full border px-4 py-1.5 text-[13px] font-semibold transition-colors sm:min-h-[34px]',
                  active
                    ? 'border-[var(--color-accent-blue)] bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)] shadow-[var(--shadow-xs)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-glass-pill-bg)] text-[var(--color-text-secondary)] hover:bg-[var(--color-glass-pill-hover)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {m.label}
              </button>
            );
          })}
        </nav>

        {/* 6. Main Infinite Feed */}
        <section aria-label="Main feed" className="flex flex-col gap-3.5 sm:gap-4">
          {error && (
            <Alert variant="warning" title="Feed setup needed">
              {error}
            </Alert>
          )}

          {loading ? (
            <div className="flex flex-col gap-3.5">
              <Skeleton className="h-52 w-full rounded-[24px]" />
              <Skeleton className="h-64 w-full rounded-[24px]" />
              <Skeleton className="h-44 w-full rounded-[24px]" />
            </div>
          ) : activeCount === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title={
                isPopularSolutionsMode
                  ? 'No popular solutions yet'
                  : feedMode === 'following'
                    ? user
                      ? 'Nothing from people you follow yet'
                      : 'Sign in to see posts from people you follow'
                    : activeCategorySlug
                      ? 'No posts in this topic yet'
                      : 'No posts yet — be the first to ask'
              }
              description={
                isPopularSolutionsMode
                  ? 'Contribute helpful solutions to open problems to see them featured here.'
                  : feedMode === 'following'
                    ? 'Follow contributors in Explore to build your personalized following stream.'
                    : activeCategorySlug
                      ? 'Try switching back to For You or publish the first problem in this category.'
                      : 'Publish a real problem, question, photo, video, or poll for the community to solve together.'
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {activeCategorySlug && (
                    <Button variant="secondary" onClick={() => setActiveCategorySlug(null)}>
                      Show All Topics
                    </Button>
                  )}
                  {feedMode === 'following' && (
                    <Link to={ROUTES.EXPLORE}>
                      <Button variant="secondary">Discover Experts</Button>
                    </Link>
                  )}
                  <Link to={ROUTES.PROBLEMS_CREATE}>
                    <Button>Create Post</Button>
                  </Link>
                </div>
              }
            />
          ) : isPopularSolutionsMode ? (
            <>
              {popularSolutions.map((sol) => (
                <PopularSolutionCard key={sol.id} solution={sol} />
              ))}
            </>
          ) : (
            <>
              {items.map((item) => (
                <LiveFeedCard
                  key={item.id}
                  item={item}
                  onDismiss={(id) => setItems((prev) => prev.filter((x) => x.id !== id))}
                  onFollowChanged={handleFollowChanged}
                  onLikeChanged={handleLikeChanged}
                  onRepostChanged={handleRepostChanged}
                />
              ))}
            </>
          )}

          {!loading && activeCount > 0 && (
            <div ref={sentinelRef} className="flex min-h-[24px] items-center justify-center py-2">
              {loadingMore && <Skeleton className="h-32 w-full rounded-[24px]" />}
              {!hasMore && (
                <p className="text-xs font-medium text-[var(--color-text-muted)]">
                  You&apos;re all caught up.
                </p>
              )}
            </div>
          )}
        </section>

        <StoryViewerModal
          groups={storyGroups}
          initialGroupIndex={activeStoryGroupIdx}
          onClose={() => setActiveStoryGroupIdx(null)}
        />
      </div>
    </PullToRefresh>
  );
}

type ExploreStatusFilter = 'all' | 'open' | 'solved' | 'unsolved';
type ExploreSortOption = 'trending' | 'latest' | 'most_voted' | 'most_helpful' | 'recommended';

const EXPLORE_SORT_OPTIONS: Array<{ value: ExploreSortOption; label: string }> = [
  { value: 'trending', label: 'Trending' },
  { value: 'latest', label: 'Latest' },
  { value: 'most_voted', label: 'Popular' },
  { value: 'most_helpful', label: 'Most Helpful' },
  { value: 'recommended', label: 'Recommended' },
];

const EXPLORE_STATUS_OPTIONS: Array<{ value: ExploreStatusFilter; label: string }> = [
  { value: 'all', label: 'All Status' },
  { value: 'open', label: 'Open' },
  { value: 'solved', label: 'Solved' },
  { value: 'unsolved', label: 'Unsolved' },
];

export function ExplorePage() {
  const { user } = useAuth();
  const { push } = useToast();

  const [sort, setSort] = useState<ExploreSortOption>('trending');
  const [statusFilter, setStatusFilter] = useState<ExploreStatusFilter>('all');
  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  const [suggestedUsers, setSuggestedUsers] = useState<SuggestedUserSummary[]>([]);
  const [followedUserIds, setFollowedUserIds] = useState<Record<string, boolean>>({});
  const [trendingSearches, setTrendingSearches] = useState<TrendingSearchTerm[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [popularSolutions, setPopularSolutions] = useState<PopularSolutionSummary[]>([]);

  const [items, setItems] = useState<FeedItem[]>([]);
  const [searchResults, setSearchResults] = useState<SearchProblemResult[]>([]);
  const [usingSearchResults, setUsingSearchResults] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCats = useCallback(async () => {
    const res = await recommendationService.getPersonalizedCategories();
    if (res.ok) setCategories(res.data);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCats();
      void profileService.getSuggestedUsers(10).then((res) => {
        if (res.ok) setSuggestedUsers(res.data);
      });
      void searchService.getTrendingSearches(8).then((res) => {
        if (res.ok) setTrendingSearches(res.data);
      });
      void searchService.listRecentSearches().then(setRecentSearches);
      void solutionService.listPopularSolutions(4, 0).then((res) => {
        if (res.ok) setPopularSolutions(res.data);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadCats, user]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);

      // Use deterministic search_problems RPC when explicit open/solved status or popular vote sort is active
      if (statusFilter === 'open' || statusFilter === 'solved' || sort === 'most_voted') {
        setUsingSearchResults(true);
        const searchSort: ProblemSearchSort =
          sort === 'most_voted'
            ? 'most_voted'
            : sort === 'most_helpful'
              ? 'most_solutions'
              : sort === 'trending'
                ? 'most_discussed'
                : 'latest';
        const res = await searchService.searchProblems({
          categorySlug: selectedSlug ?? undefined,
          status: statusFilter === 'open' ? 'open' : statusFilter === 'solved' ? 'solved' : undefined,
          sort: searchSort,
          limit: 24,
        });
        if (!active) return;
        if (res.ok) {
          setSearchResults(
            statusFilter === 'unsolved'
              ? res.data.filter((r) => !r.accepted_solution_id && r.status !== 'solved')
              : res.data,
          );
          setItems([]);
        } else {
          setSearchResults([]);
          setError(res.error.message);
        }
        setLoading(false);
        return;
      }

      setUsingSearchResults(false);
      const feedMode: FeedMode =
        statusFilter === 'unsolved'
          ? 'unanswered'
          : sort === 'most_helpful'
            ? 'most_helpful'
            : sort === 'latest'
              ? 'latest'
              : sort === 'recommended'
                ? 'recommended'
                : 'trending';

      const res = await recommendationService.getFeed({
        mode: feedMode,
        categorySlug: selectedSlug,
        limit: 24,
      });
      if (!active) return;
      if (res.ok) {
        setItems(res.data);
        setSearchResults([]);
      } else {
        setItems([]);
        setError(res.error.message);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [sort, statusFilter, selectedSlug]);

  const handleToggleInterest = async (categoryId: string, nextFollowed: boolean) => {
    const res = await engagementService.setUserInterest(categoryId, nextFollowed);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not update interest', description: res.error.message });
      return;
    }
    await loadCats();
  };

  const handleToggleFollowSuggested = async (target: SuggestedUserSummary) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow members.' });
      return;
    }
    const prev = Boolean(followedUserIds[target.id]);
    setFollowedUserIds((map) => ({ ...map, [target.id]: !prev }));
    const res = await engagementService.toggleFollowUser(target.id);
    if (!res.ok) {
      setFollowedUserIds((map) => ({ ...map, [target.id]: prev }));
      push({ variant: 'error', title: 'Follow failed', description: res.error.message });
      return;
    }
    setFollowedUserIds((map) => ({ ...map, [target.id]: res.data.following }));
  };

  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.slug === 'programming' ? 'Coding' : c.name])),
    [categories],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            Explore
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Discover experts, trending problems, top solutions, and active topics.
          </p>
        </div>
        <Link to={ROUTES.SEARCH}>
          <Button variant="secondary" size="sm" className="min-h-[44px] sm:min-h-[36px]">
            <Search className="h-4 w-4" aria-hidden="true" /> Search All
          </Button>
        </Link>
      </div>

      {/* Trending & Recent Searches */}
      {(trendingSearches.length > 0 || recentSearches.length > 0) && (
        <section className="cs-surface flex flex-col gap-3 rounded-[22px] p-4">
          {trendingSearches.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Flame className="h-3.5 w-3.5 text-[var(--color-accent-amber)]" aria-hidden="true" />
                Trending Searches
              </h2>
              <div className="flex flex-wrap gap-2">
                {trendingSearches.map((t) => (
                  <Link
                    key={t.query}
                    to={`/search?q=${encodeURIComponent(t.query)}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-accent-blue-border)] hover:bg-[var(--color-accent-blue-soft)]"
                  >
                    <TrendingUp className="h-3 w-3 text-[var(--color-accent-blue)]" aria-hidden="true" />
                    <span>{t.query}</span>
                    {t.search_count > 0 && (
                      <span className="text-[10.5px] font-normal text-[var(--color-text-muted)] tabular-nums">
                        {t.search_count}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {recentSearches.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Recent
              </h2>
              <div className="flex flex-wrap gap-2">
                {recentSearches.slice(0, 6).map((term) => (
                  <Link
                    key={term}
                    to={`/search?q=${encodeURIComponent(term)}`}
                    className="inline-flex min-h-[36px] items-center rounded-full bg-[var(--color-bg-ice)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)]"
                  >
                    {term}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Expert Discovery / Suggested Contributors */}
      {suggestedUsers.length > 0 && (
        <section aria-label="Discover experts" className="cs-surface flex flex-col gap-3 rounded-[22px] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[var(--color-text-primary)]">
              <Users className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Experts &amp; Recommended Members
            </h2>
            <Link to={ROUTES.LEADERBOARD} className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline">
              Leaderboard
            </Link>
          </div>
          <div className="no-scrollbar cs-snap-rail flex gap-3 overflow-x-auto pb-1">
            {suggestedUsers.map((person) => {
              const isFollowing = Boolean(followedUserIds[person.id]);
              return (
                <article
                  key={person.id}
                  className="flex w-[228px] shrink-0 snap-start flex-col justify-between gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Link to={`/profile/${person.username}`} className="shrink-0">
                      <Avatar name={person.display_name} src={person.avatar_url ?? undefined} size="md" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/profile/${person.username}`}
                        className="flex items-center gap-1 truncate text-sm font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                      >
                        <span className="truncate">{person.display_name}</span>
                        {person.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                      </Link>
                      <p className="truncate text-xs text-[var(--color-text-muted)]">@{person.username}</p>
                      <p className="mt-1 text-[11px] font-medium text-[var(--color-text-secondary)] tabular-nums">
                        {person.reputation} rep • {person.followers_count} followers
                      </p>
                    </div>
                  </div>
                  {person.bio && (
                    <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">{person.bio}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={isFollowing ? 'secondary' : 'primary'}
                      className="min-h-[38px] flex-1 sm:min-h-[32px]"
                      onClick={() => void handleToggleFollowSuggested(person)}
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      {isFollowing ? 'Following' : 'Follow'}
                    </Button>
                    <Link
                      to={`/messages?user=${encodeURIComponent(person.username)}`}
                      aria-label={`Message ${person.display_name}`}
                      className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[32px] sm:min-w-[32px]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Interest Category Rail */}
      <InterestCategoryRail
        categories={categories}
        activeSlug={selectedSlug}
        onSelect={setSelectedSlug}
        onToggleInterest={handleToggleInterest}
        isAuthenticated={Boolean(user)}
      />

      {/* Advanced Filter Bar */}
      <section aria-label="Explore filters" className="cs-surface flex flex-col gap-3 rounded-[22px] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {EXPLORE_STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={statusFilter === opt.value}
                onClick={() => setStatusFilter(opt.value)}
                className={cn(
                  'min-h-[38px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors sm:min-h-[32px]',
                  statusFilter === opt.value
                    ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
              <span className="sr-only">Filter by category</span>
              <select
                value={selectedSlug ?? ''}
                onChange={(e) => setSelectedSlug(e.target.value || null)}
                className="min-h-[40px] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:min-h-[34px]"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.slug === 'programming' ? 'Coding' : c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
              <span className="sr-only">Sort order</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as ExploreSortOption)}
                className="min-h-[40px] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:min-h-[34px]"
              >
                {EXPLORE_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    Sort: {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </section>

      {error && (
        <Alert variant="warning" title="Feed unavailable">
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-48 w-full rounded-[24px]" />
          <Skeleton className="h-48 w-full rounded-[24px]" />
        </div>
      ) : usingSearchResults ? (
        searchResults.length === 0 ? (
          <EmptyState
            title="No matching problems"
            description="Try adjusting your category or status filter."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setStatusFilter('all');
                  setSelectedSlug(null);
                  setSort('trending');
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-3.5">
            {searchResults.map((p) => {
              const catName = categoryNameById.get(p.category_id) ?? 'General';
              const isSolved = Boolean(p.accepted_solution_id || p.status === 'solved');
              return (
                <article
                  key={p.id}
                  className="cs-surface min-w-0 rounded-[24px] p-4 transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge tone={isSolved ? 'success' : 'blue'}>
                      {isSolved ? 'Solved' : p.status.replace('_', ' ')}
                    </Badge>
                    <span className="text-xs font-semibold text-[var(--color-accent-blue)]">
                      {catName}
                    </span>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(p.created_at)}
                    </span>
                  </div>
                  <h3 className="break-words text-[16.5px] font-semibold text-[var(--color-text-primary)]">
                    <Link to={`/problem/${p.id}`} className="hover:text-[var(--color-accent-blue)]">
                      {p.title}
                    </Link>
                  </h3>
                  <p className="mt-1 line-clamp-2 break-words text-sm text-[var(--color-text-secondary)]">
                    {p.description}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--color-text-muted)] tabular-nums">
                    <span>{p.votes_score} votes</span>
                    <span>{p.solutions_count} solutions</span>
                    <span>{p.comments_count} comments</span>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching posts"
          description="Try another filter or publish the first post in this topic."
          action={
            <Link to={ROUTES.PROBLEMS_CREATE}>
              <Button>Create Post</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => (
            <LiveFeedCard
              key={item.id}
              item={item}
              onDismiss={(id) => setItems((prev) => prev.filter((x) => x.id !== id))}
              onFollowChanged={(authorId, following) =>
                setItems((prev) =>
                  prev.map((i) => (i.author_id === authorId ? { ...i, is_following_author: following } : i)),
                )
              }
            />
          ))}
        </div>
      )}

      {/* Popular Solutions Preview */}
      {popularSolutions.length > 0 && (
        <section aria-label="Popular solutions preview" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Popular Solutions
            </h2>
            <Link to={ROUTES.SOLUTIONS} className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline">
              View all solutions
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {popularSolutions.map((sol) => (
              <PopularSolutionCard key={sol.id} solution={sol} />
            ))}
          </div>
        </section>
      )}

      {/* Real Categories Grid */}
      {categories.length > 0 && (
        <section aria-label="Browse categories" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-[var(--color-text-primary)]">
              <Compass className="h-4.5 w-4.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Browse Categories
            </h2>
            <Link to={ROUTES.CATEGORIES} className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline">
              All topics
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <article
                key={cat.id}
                className="cs-surface flex min-w-0 flex-col justify-between gap-3 rounded-2xl p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/categories/${cat.slug}`}
                      className="text-sm font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                    >
                      {cat.slug === 'programming' ? 'Coding' : cat.name}
                    </Link>
                    <Badge tone="neutral">{cat.problems_count} posts</Badge>
                  </div>
                  {cat.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                      {cat.description}
                    </p>
                  )}
                </div>
                {user && (
                  <Button
                    size="sm"
                    variant={cat.is_followed ? 'secondary' : 'outline'}
                    className="min-h-[38px] w-full sm:min-h-[32px]"
                    onClick={() => void handleToggleInterest(cat.id, !cat.is_followed)}
                  >
                    {cat.is_followed ? 'Following Topic' : 'Follow Topic'}
                  </Button>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

type SearchTab = 'all' | 'problems' | 'videos' | 'reels' | 'users' | 'solutions' | 'topics' | 'hashtags';
type SearchStatusFilter = 'all' | 'open' | 'solved' | 'unsolved';
type SearchSortFilter = 'relevance' | 'latest' | 'most_voted';

function parseSearchTabParam(raw: string | null, query: string): SearchTab {
  if (
    raw === 'problems' ||
    raw === 'videos' ||
    raw === 'reels' ||
    raw === 'solutions' ||
    raw === 'topics' ||
    raw === 'hashtags'
  ) {
    return raw;
  }
  if (raw === 'people' || raw === 'users') return 'users';
  if (raw === 'all') return 'all';
  return query.trim().startsWith('#') ? 'hashtags' : 'all';
}

function tabToUrlType(tab: SearchTab): string {
  return tab === 'users' ? 'people' : tab;
}

function parseStatusParam(raw: string | null): SearchStatusFilter {
  if (raw === 'open' || raw === 'solved' || raw === 'unsolved') return raw;
  return 'all';
}

function parseSortParam(raw: string | null): SearchSortFilter {
  if (raw === 'latest' || raw === 'most_voted') return raw;
  return 'relevance';
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const urlQuery = params.get('q') ?? '';
  const urlType = params.get('type');
  const urlStatus = parseStatusParam(params.get('status'));
  const urlCategory = params.get('category') ?? '';
  const urlSort = parseSortParam(params.get('sort'));

  const [inputValue, setInputValue] = useState(urlQuery);
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);
  const [activeTab, setActiveTab] = useState<SearchTab>(() => parseSearchTabParam(urlType, urlQuery));
  const [prevUrlType, setPrevUrlType] = useState(urlType);
  const [statusFilter, setStatusFilter] = useState<SearchStatusFilter>(urlStatus);
  const [categoryFilter, setCategoryFilter] = useState<string>(urlCategory);
  const [sortFilter, setSortFilter] = useState<SearchSortFilter>(urlSort);
  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [filteredProblems, setFilteredProblems] = useState<SearchProblemResult[] | null>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [trendingSearches, setTrendingSearches] = useState<TrendingSearchTerm[]>([]);
  const [results, setResults] = useState<UnifiedSearchResult>({
    problems: [],
    users: [],
    solutions: [],
    topics: [],
  });
  const [hashtagResults, setHashtagResults] = useState<HashtagSearchResultItem[]>([]);
  const [videoResults, setVideoResults] = useState<VideoFeedItem[]>([]);
  const [reelResults, setReelResults] = useState<VideoFeedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(
    Boolean(urlQuery.trim() || urlStatus !== 'all' || urlCategory),
  );
  const { user } = useAuth();

  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery);
    setInputValue(urlQuery);
    if (urlQuery.trim().startsWith('#') && !urlType) {
      setActiveTab('hashtags');
    }
  }

  if (urlType !== prevUrlType) {
    setPrevUrlType(urlType);
    setActiveTab(parseSearchTabParam(urlType, urlQuery));
  }

  const updateUrlParams = useCallback(
    (patch: {
      q?: string;
      type?: SearchTab;
      status?: SearchStatusFilter;
      category?: string;
      sort?: SearchSortFilter;
    }) => {
      const next = new URLSearchParams(params);
      const q = patch.q !== undefined ? patch.q : inputValue.trim();
      const type = patch.type !== undefined ? patch.type : activeTab;
      const status = patch.status !== undefined ? patch.status : statusFilter;
      const category = patch.category !== undefined ? patch.category : categoryFilter;
      const sort = patch.sort !== undefined ? patch.sort : sortFilter;

      if (q) next.set('q', q);
      else next.delete('q');

      if (type !== 'all') next.set('type', tabToUrlType(type));
      else next.delete('type');

      if (status !== 'all') next.set('status', status);
      else next.delete('status');

      if (category) next.set('category', category);
      else next.delete('category');

      if (sort !== 'relevance') next.set('sort', sort);
      else next.delete('sort');

      setParams(next, { replace: true });
    },
    [params, setParams, inputValue, activeTab, statusFilter, categoryFilter, sortFilter],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void searchService.listRecentSearches().then(setRecentSearches);
      void searchService.getTrendingSearches(10).then((res) => {
        if (res.ok) setTrendingSearches(res.data);
      });
      void recommendationService.getPersonalizedCategories().then((res) => {
        if (res.ok) setCategories(res.data);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, [user]);

  const executeSearch = useCallback(
    async (
      raw: string,
      status: SearchStatusFilter,
      category: string,
      sort: SearchSortFilter,
    ) => {
      const clean = raw.trim();
      const hasProblemFilters = status !== 'all' || Boolean(category) || sort !== 'relevance';

      if (!clean && !hasProblemFilters) {
        setResults({ problems: [], users: [], solutions: [], topics: [] });
        setHashtagResults([]);
        setVideoResults([]);
        setReelResults([]);
        setFilteredProblems(null);
        setHasSearched(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setHasSearched(true);

      const isHashtagQuery = clean.startsWith('#');
      const tagTerm = clean.replace(/^#+/, '');

      if (isHashtagQuery && tagTerm) {
        const [hashRes, vidRes, reelRes] = await Promise.all([
          searchService.searchByHashtag(tagTerm, 25),
          videoService.searchVideos(tagTerm, 'video', 18),
          videoService.searchVideos(tagTerm, 'reel', 18),
        ]);
        setHashtagResults(hashRes.ok ? hashRes.data : []);
        setVideoResults(vidRes.ok ? vidRes.data : []);
        setReelResults(reelRes.ok ? reelRes.data : []);
        setResults({ problems: [], users: [], solutions: [], topics: [] });
        setFilteredProblems(null);
        setLoading(false);
        return;
      }

      const rpcSort: ProblemSearchSort =
        sort === 'most_voted' ? 'most_voted' : 'latest';
      const rpcStatus = status === 'open' || status === 'solved' ? status : undefined;

      const [allRes, hashRes, probRes, vidRes, reelRes] = await Promise.all([
        clean ? searchService.searchAll(clean, 20) : Promise.resolve(null),
        clean && tagTerm.length >= 2 && !tagTerm.includes(' ')
          ? searchService.searchByHashtag(tagTerm, 15)
          : Promise.resolve(null),
        hasProblemFilters
          ? searchService.searchProblems({
              query: clean || undefined,
              categorySlug: category || undefined,
              status: rpcStatus,
              sort: rpcSort,
              limit: 24,
            })
          : Promise.resolve(null),
        clean ? videoService.searchVideos(clean, 'video', 18) : Promise.resolve(null),
        clean ? videoService.searchVideos(clean, 'reel', 18) : Promise.resolve(null),
      ]);

      if (allRes && allRes.ok) {
        setResults(allRes.data);
        const matchedTopic = allRes.data.topics[0];
        if (matchedTopic && user) {
          void engagementService.recordTopicSignal(matchedTopic.id, 0.4);
        }
      } else if (!clean) {
        setResults({ problems: [], users: [], solutions: [], topics: [] });
      }

      if (probRes && probRes.ok) {
        const rows =
          status === 'unsolved'
            ? probRes.data.filter((r) => !r.accepted_solution_id && r.status !== 'solved')
            : probRes.data;
        setFilteredProblems(rows);
      } else if (!hasProblemFilters) {
        setFilteredProblems(null);
      }

      setHashtagResults(hashRes && hashRes.ok ? hashRes.data : []);
      setVideoResults(vidRes && vidRes.ok ? vidRes.data : []);
      setReelResults(reelRes && reelRes.ok ? reelRes.data : []);
      setLoading(false);
    },
    [user],
  );

  // Debounced live search when query or filters change
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void executeSearch(inputValue, statusFilter, categoryFilter, sortFilter);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [inputValue, statusFilter, categoryFilter, sortFilter, executeSearch]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = inputValue.trim();
    const nextTab: SearchTab = clean.startsWith('#') ? 'hashtags' : activeTab;
    if (clean.startsWith('#')) setActiveTab('hashtags');
    updateUrlParams({ q: clean, type: nextTab });
    if (clean) {
      await searchService.addRecentSearch(clean);
      setRecentSearches(await searchService.listRecentSearches());
    }
    await executeSearch(clean, statusFilter, categoryFilter, sortFilter);
  };

  const handlePickTerm = async (term: string) => {
    const nextTab: SearchTab = term.startsWith('#') ? 'hashtags' : 'all';
    setInputValue(term);
    setActiveTab(nextTab);
    updateUrlParams({ q: term, type: nextTab });
    await searchService.addRecentSearch(term);
    setRecentSearches(await searchService.listRecentSearches());
    await executeSearch(term, statusFilter, categoryFilter, sortFilter);
  };

  const handleClearHistory = async () => {
    await searchService.clearRecentSearches();
    setRecentSearches([]);
  };

  const displayedProblems = filteredProblems ?? results.problems;

  const totalCount =
    displayedProblems.length +
    videoResults.length +
    reelResults.length +
    results.users.length +
    results.solutions.length +
    results.topics.length +
    hashtagResults.length;

  const hasAnyActiveFilter =
    statusFilter !== 'all' || Boolean(categoryFilter) || sortFilter !== 'relevance';

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="cs-page-title text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
          Search CrowdSolve
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Find problems, videos, reels, solutions, people, topics, and #hashtags.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-2 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-1.5 shadow-[var(--shadow-sm)] focus-within:border-[var(--color-accent-blue)]"
      >
        <Search className="h-4.5 w-4.5 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
        <input
          type="search"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Search problems, @users, solutions, topics, or #hashtags..."
          aria-label="Search CrowdSolve"
          autoFocus
          className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
        />
        {inputValue && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setInputValue('');
              setActiveTab('all');
              setStatusFilter('all');
              setCategoryFilter('');
              setSortFilter('relevance');
              setParams({}, { replace: true });
            }}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <Button type="submit" size="sm" className="min-h-[40px] sm:min-h-[34px]">
          Search
        </Button>
      </form>

      {/* URL-Synced Filter Chips */}
      <div className="flex flex-col gap-2.5">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter by status">
          {(
            [
              { value: 'all', label: 'All Status' },
              { value: 'open', label: 'Open' },
              { value: 'solved', label: 'Solved' },
              { value: 'unsolved', label: 'Unsolved' },
            ] as Array<{ value: SearchStatusFilter; label: string }>
          ).map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(opt.value);
                  updateUrlParams({ status: opt.value });
                }}
                className={cn(
                  'inline-flex min-h-[38px] shrink-0 cursor-pointer items-center rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-[32px]',
                  active
                    ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {opt.label}
              </button>
            );
          })}

          <span className="h-4 w-px shrink-0 bg-[var(--color-border-subtle)]" aria-hidden="true" />

          {(
            [
              { value: 'relevance', label: 'Relevance' },
              { value: 'latest', label: 'Latest' },
              { value: 'most_voted', label: 'Most Voted' },
            ] as Array<{ value: SearchSortFilter; label: string }>
          ).map((opt) => {
            const active = sortFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSortFilter(opt.value);
                  updateUrlParams({ sort: opt.value });
                }}
                className={cn(
                  'inline-flex min-h-[38px] shrink-0 cursor-pointer items-center rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-[32px]',
                  active
                    ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              const nextCat = e.target.value;
              setCategoryFilter(nextCat);
              updateUrlParams({ category: nextCat });
            }}
            className="min-h-[40px] rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:min-h-[34px]"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.slug === 'programming' ? 'Coding' : cat.name}
              </option>
            ))}
          </select>

          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setCategoryFilter('');
                setSortFilter('relevance');
                updateUrlParams({ status: 'all', category: '', sort: 'relevance' });
              }}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
            </button>
          )}

          <button
            type="button"
            aria-pressed={activeTab === 'videos'}
            onClick={() => {
              const nextTab: SearchTab = activeTab === 'videos' ? 'all' : 'videos';
              setActiveTab(nextTab);
              updateUrlParams({ type: nextTab });
            }}
            className={cn(
              'inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-[32px]',
              activeTab === 'videos'
                ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
            )}
          >
            <Video className="h-3.5 w-3.5" aria-hidden="true" /> Videos
          </button>

          <button
            type="button"
            aria-pressed={activeTab === 'reels'}
            onClick={() => {
              const nextTab: SearchTab = activeTab === 'reels' ? 'all' : 'reels';
              setActiveTab(nextTab);
              updateUrlParams({ type: nextTab });
            }}
            className={cn(
              'inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-[32px]',
              activeTab === 'reels'
                ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
            )}
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" /> Reels
          </button>
        </div>
      </div>

      {/* Trending & Recent Searches when idle */}
      {!hasSearched && (
        <div className="flex flex-col gap-4">
          {trendingSearches.length > 0 && (
            <section className="cs-surface rounded-2xl p-4">
              <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Flame className="h-3.5 w-3.5 text-[var(--color-accent-amber)]" aria-hidden="true" /> Trending searches
              </h2>
              <div className="flex flex-wrap gap-2">
                {trendingSearches.map((t) => (
                  <button
                    key={t.query}
                    type="button"
                    onClick={() => void handlePickTerm(t.query)}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent-blue-border)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[32px]"
                  >
                    <TrendingUp className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                    <span>{t.query}</span>
                    {t.search_count > 0 && (
                      <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums">{t.search_count}</span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {recentSearches.length > 0 && (
            <section className="cs-surface rounded-2xl p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Recent searches
                </h2>
                <button
                  type="button"
                  onClick={() => void handleClearHistory()}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 text-xs font-medium text-[var(--color-accent-rose)] hover:underline sm:min-h-[28px]"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Clear history
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => void handlePickTerm(term)}
                    className="min-h-[38px] cursor-pointer rounded-full bg-[var(--color-bg-ice)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[32px]"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {hasSearched && (
        <>
          <Tabs
            items={[
              { value: 'all', label: `All`, count: totalCount },
              { value: 'problems', label: `Problems`, count: displayedProblems.length },
              { value: 'videos', label: `Videos`, count: videoResults.length },
              { value: 'reels', label: `Reels`, count: reelResults.length },
              { value: 'users', label: `People`, count: results.users.length },
              { value: 'solutions', label: `Solutions`, count: results.solutions.length },
              { value: 'topics', label: `Topics`, count: results.topics.length },
              { value: 'hashtags', label: `#Hashtags`, count: hashtagResults.length },
            ]}
            value={activeTab}
            onChange={(v) => {
              const nextTab = v as SearchTab;
              setActiveTab(nextTab);
              updateUrlParams({ type: nextTab });
            }}
          />

          {loading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          ) : totalCount === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title={
                inputValue.trim()
                  ? `No results for "${inputValue.trim()}"`
                  : 'No matching posts found'
              }
              description="Try broader keywords, adjust your filters, or explore trending topics."
            />
          ) : (
            <div className="flex flex-col gap-5">
              {(activeTab === 'all' || activeTab === 'topics') && results.topics.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">Topics</h2>
                  <div className="flex flex-wrap gap-2">
                    {results.topics.map((t) => (
                      <Link
                        key={t.id}
                        to={`/categories/${t.slug}`}
                        className="inline-flex min-h-[40px] items-center rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-4 py-2 text-sm font-medium text-[var(--color-accent-blue)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[34px]"
                      >
                        {t.slug === 'programming' ? 'Coding' : t.name}
                        {t.problems_count > 0 && (
                          <span className="ml-1.5 text-xs text-[var(--color-text-muted)] tabular-nums">
                            {t.problems_count}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'users') && results.users.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-secondary)]">
                    <Users className="h-4 w-4" aria-hidden="true" /> People
                  </h2>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {results.users.map((u) => (
                      <div
                        key={u.id}
                        className="cs-surface flex items-center justify-between gap-2 rounded-2xl p-3"
                      >
                        <Link
                          to={`/profile/${u.username}`}
                          className="flex min-w-0 flex-1 items-center gap-3 no-underline"
                        >
                          <Avatar name={u.display_name} src={u.avatar_url ?? undefined} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1 truncate text-sm font-semibold text-[var(--color-text-primary)]">
                              <span className="truncate">{u.display_name}</span>
                              {u.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                            </p>
                            <p className="truncate text-xs text-[var(--color-text-muted)]">@{u.username}</p>
                          </div>
                        </Link>
                        <Link
                          to={`/messages?user=${encodeURIComponent(u.username)}`}
                          aria-label={`Message ${u.display_name}`}
                          className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[34px] sm:min-w-[34px]"
                        >
                          <MessageSquare className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'videos') && videoResults.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-secondary)]">
                    <Video className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                    Videos
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {videoResults.map((v) => (
                      <Link
                        key={v.id}
                        to={`/video/${encodeURIComponent(v.id)}`}
                        className="cs-surface group flex min-w-0 flex-col overflow-hidden rounded-2xl no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-[var(--color-bg-ice)]">
                          {v.thumbnail_url ? (
                            <img
                              src={v.thumbnail_url}
                              alt={v.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                              <Play className="h-7 w-7 opacity-70" aria-hidden="true" />
                            </div>
                          )}
                          <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-white">
                            {formatVideoDuration(v.duration_sec)}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1 p-3">
                          <h3 className="line-clamp-2 text-sm font-semibold text-[var(--color-text-primary)]">
                            {v.title}
                          </h3>
                          <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                            <span>@{v.author_username}</span>
                            <span aria-hidden="true">•</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              {formatCompactViews(v.views_count)} views
                            </span>
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'reels') && reelResults.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-secondary)]">
                    <Film className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                    Reels
                  </h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {reelResults.map((r) => (
                      <Link
                        key={r.id}
                        to={`${ROUTES.REELS}?id=${encodeURIComponent(r.id)}`}
                        className="cs-surface group relative aspect-[9/16] min-w-0 overflow-hidden rounded-2xl bg-[var(--color-bg-ice)] no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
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
                            <Film className="h-7 w-7 opacity-70" aria-hidden="true" />
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2.5 text-white">
                          <p className="line-clamp-2 text-xs font-semibold leading-snug">{r.title}</p>
                          <p className="mt-1 flex items-center justify-between text-[10.5px] opacity-90">
                            <span className="truncate">@{r.author_username}</span>
                            <span className="tabular-nums">{formatCompactViews(r.views_count)}</span>
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {activeTab === 'videos' && videoResults.length === 0 && (
                <EmptyState
                  icon={<Video className="h-5 w-5" />}
                  title="No matching videos"
                  description="Try a different keyword or browse Reels for short-form clips."
                />
              )}

              {activeTab === 'reels' && reelResults.length === 0 && (
                <EmptyState
                  icon={<Film className="h-5 w-5" />}
                  title="No matching reels"
                  description="Try a different keyword or browse all published Reels."
                  action={
                    <Link to={ROUTES.REELS}>
                      <Button variant="secondary">Open Reels</Button>
                    </Link>
                  }
                />
              )}

              {(activeTab === 'all' || activeTab === 'hashtags') && hashtagResults.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-secondary)]">
                    <Hash className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                    Tagged with #{inputValue.trim().replace(/^#+/, '')}
                  </h2>
                  {hashtagResults.map((h) => (
                    <Link
                      key={h.id}
                      to={`/problem/${h.id}`}
                      className="cs-surface block rounded-2xl p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                        {h.is_anonymous ? (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <EyeOff className="h-3 w-3" aria-hidden="true" /> Anonymous Member
                          </span>
                        ) : (
                          <span className="font-semibold text-[var(--color-accent-blue)]">@{h.author_username}</span>
                        )}
                        <span aria-hidden="true">•</span>
                        <span>{formatRelativeTime(h.created_at)}</span>
                        <span aria-hidden="true">•</span>
                        <span>In {h.category_slug === 'programming' ? 'Coding' : h.category_name}</span>
                      </div>
                      <h3 className="mt-1 break-words text-[15.5px] font-semibold text-[var(--color-text-primary)]">
                        {h.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 break-words text-sm text-[var(--color-text-secondary)]">
                        {h.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-[var(--color-text-muted)] tabular-nums">
                        <span>{h.likes_count} likes</span>
                        <span>{h.solutions_count} solutions</span>
                        <span>{h.comments_count} comments</span>
                      </div>
                    </Link>
                  ))}
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'problems') && displayedProblems.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">Problems &amp; Posts</h2>
                  {displayedProblems.map((p) => {
                    const authorLabel =
                      'author_username' in p && typeof p.author_username === 'string'
                        ? `@${p.author_username}`
                        : null;
                    const categoryLabel =
                      'category_name' in p && typeof p.category_name === 'string'
                        ? p.category_name
                        : 'category_id' in p && typeof p.category_id === 'string'
                          ? categories.find((c) => c.id === p.category_id)?.name ?? null
                          : null;
                    return (
                      <Link
                        key={p.id}
                        to={`/problem/${p.id}`}
                        className="cs-surface block rounded-2xl p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                      >
                        <p className="text-xs font-medium text-[var(--color-accent-blue)]">
                          {[authorLabel, formatRelativeTime(p.created_at), categoryLabel ? `In ${categoryLabel}` : null]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                        <h3 className="mt-1 break-words text-[15.5px] font-semibold text-[var(--color-text-primary)]">
                          {p.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 break-words text-sm text-[var(--color-text-secondary)]">
                          {p.description}
                        </p>
                      </Link>
                    );
                  })}
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'solutions') && results.solutions.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">Solutions</h2>
                  {results.solutions.map((s) => (
                    <Link
                      key={s.id}
                      to={`/problem/${s.problem_id}`}
                      className="cs-surface block rounded-2xl p-4 no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
                    >
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Solution to <strong className="text-[var(--color-text-primary)]">{s.problem_title}</strong> • by @{s.author_username}
                      </p>
                      <h3 className="mt-1 break-words text-[15px] font-semibold text-[var(--color-text-primary)]">
                        {s.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 break-words text-sm text-[var(--color-text-secondary)]">
                        {s.content}
                      </p>
                    </Link>
                  ))}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
