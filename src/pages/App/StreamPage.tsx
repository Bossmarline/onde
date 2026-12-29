import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flag,
  Heart,
  Layers,
  MessageCircle,
  Repeat2,
  Share2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  engagementService,
  getPublicMediaUrl,
  maskAnonymousFeedItem,
  recommendationService,
  savedService,
  type FeedItem,
  type FeedMode,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, Badge, Button, Dialog, EmptyState, Skeleton, useToast } from '@/components/ui';
import { RealCommentsSection, ReportModal } from '@/components/domain';
import { MediaLightbox, PollWidget, VerifiedBadge } from '@/components/social';
import { cn, formatRelativeTime } from '@/lib/utilities';
import { getIntelligentStatusMeta, getPostTypeBadgeMeta } from '@/lib/postTypeMeta';

type StreamTab = 'all' | 'following' | 'trending' | 'questions' | 'polls';

const STREAM_TABS: ReadonlyArray<{ value: StreamTab; label: string }> = [
  { value: 'all', label: 'For You' },
  { value: 'following', label: 'Following' },
  { value: 'trending', label: 'Trending' },
  { value: 'questions', label: 'Questions' },
  { value: 'polls', label: 'Polls' },
];

const PAGE_SIZE = 10;

function estimateReadingMinutes(title: string, description: string): number {
  const words = `${title} ${description}`.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

function StreamCard({
  item,
  onLike,
  onSave,
  onRepost,
  onFollow,
  onShare,
  onOpenComments,
  onOpenReport,
}: {
  item: FeedItem;
  onLike: (item: FeedItem) => void;
  onSave: (item: FeedItem) => void;
  onRepost: (item: FeedItem) => void;
  onFollow: (item: FeedItem) => void;
  onShare: (item: FeedItem) => void;
  onOpenComments: (item: FeedItem) => void;
  onOpenReport: (item: FeedItem) => void;
}) {
  const { user } = useAuth();
  const display = maskAnonymousFeedItem(item, user?.id);
  const images = useMemo(
    () => (display.media ?? []).filter((m) => m.media_type === 'image'),
    [display.media],
  );
  const [imgIdx, setImgIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [burstHeart, setBurstHeart] = useState(false);
  const lastTapRef = useRef(0);

  const activeImage = images[imgIdx];
  const activeUrl = activeImage
    ? getPublicMediaUrl(activeImage.storage_bucket, activeImage.storage_path)
    : null;
  const readMins = estimateReadingMinutes(display.title, display.description);
  const isPoll = Boolean(display.poll || display.post_type === 'poll');
  const isOwnPost = Boolean(user?.id && item.author_id === user.id);
  const isMaskedAnon = Boolean(item.is_anonymous && !isOwnPost);

  const handleSurfaceTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      if (!display.liked_by_me) {
        onLike(item);
      }
      setBurstHeart(true);
      window.setTimeout(() => setBurstHeart(false), 650);
    }
    lastTapRef.current = now;
  };

  return (
    <section
      aria-label={display.title}
      onClick={handleSurfaceTap}
      className="relative flex h-[calc(100dvh-146px)] min-h-[480px] w-full shrink-0 snap-start snap-always flex-col overflow-hidden rounded-[28px] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-lg)] sm:h-[calc(100dvh-120px)]"
    >
      {/* Background decorative subtle tint for text/poll cards */}
      {!activeUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#EFF7FF] via-[#FAFCFF] to-[#E8F4FF]"
        />
      )}

      {/* Full-bleed Horizontal Swipe Image Slider (zero overlaid buttons) */}
      {images.length > 0 && activeUrl && (
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center bg-[#0F1B2B]/5"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto scroll-smooth"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth > 0) {
                const next = Math.round(el.scrollLeft / el.clientWidth);
                if (next !== imgIdx && next >= 0 && next < images.length) {
                  setImgIdx(next);
                }
              }
            }}
          >
            {images.map((media, idx) => {
              const url = getPublicMediaUrl(media.storage_bucket, media.storage_path);
              return (
                <div
                  key={media.id || idx}
                  className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center"
                >
                  <img
                    src={url ?? undefined}
                    alt={media.alt_text || display.title}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setImgIdx(idx);
                      setLightboxOpen(true);
                    }}
                    className="max-h-full w-full cursor-zoom-in select-none object-contain"
                    draggable={false}
                  />
                </div>
              );
            })}
          </div>
          {images.length > 1 && (
            <>
              <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {imgIdx + 1}/{images.length}
              </span>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5"
              >
                {images.map((media, idx) => (
                  <span
                    key={media.id || idx}
                    className={cn(
                      'h-1.5 rounded-full transition-all duration-200',
                      idx === imgIdx ? 'w-5 bg-white shadow-sm' : 'w-1.5 bg-white/55',
                    )}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Double-tap heart burst */}
      {burstHeart && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <Heart className="h-24 w-24 animate-ping fill-rose-500 text-rose-500 opacity-85" />
        </div>
      )}

      {/* Main Content Overlay / Body */}
      <div
        className={cn(
          'relative z-10 flex flex-col gap-3 p-4 pr-16 sm:p-6 sm:pr-20',
          activeUrl
            ? 'border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/95 backdrop-blur-md'
            : 'flex-1 justify-center',
        )}
      >
        {/* Author Header */}
        <div
          className="flex flex-wrap items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {isMaskedAnon ? (
            <Avatar name="Anonymous" size="sm" />
          ) : (
            <Link to={`/profile/${display.author_username}`}>
              <Avatar
                name={display.author_display_name}
                src={display.author_avatar_url ?? undefined}
                size="sm"
              />
            </Link>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-sm font-bold text-[var(--color-text-primary)]">
              {isMaskedAnon ? (
                <span>Anonymous</span>
              ) : (
                <Link
                  to={`/profile/${display.author_username}`}
                  className="truncate hover:underline"
                >
                  {display.author_display_name}
                </Link>
              )}
              {!isMaskedAnon && display.author_is_verified && (
                <VerifiedBadge className="h-3.5 w-3.5" />
              )}
            </div>
            <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
              <span>{formatRelativeTime(display.created_at)}</span>
              <span>•</span>
              <span className="font-medium text-[var(--color-accent-blue)]">
                {display.category_name}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {readMins}m read
              </span>
            </p>
          </div>
          {!isOwnPost && !isMaskedAnon && (
            <button
              type="button"
              onClick={() => onFollow(item)}
              className={cn(
                'ml-1 inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                display.is_following_author
                  ? 'border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]'
                  : 'bg-[var(--color-btn-primary-end)] text-white',
              )}
            >
              {display.is_following_author ? (
                <>
                  <UserCheck className="h-3 w-3" /> Following
                </>
              ) : (
                <>
                  <UserPlus className="h-3 w-3" /> Follow
                </>
              )}
            </button>
          )}
        </div>

        {/* Intelligent Post Type & Status Badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(() => {
            const typeMeta = getPostTypeBadgeMeta(isPoll ? 'poll' : display.post_type);
            const statusMeta = getIntelligentStatusMeta(display);
            return (
              <>
                {typeMeta && <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>}
                {statusMeta && <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>}
              </>
            );
          })()}
          {(display.bounty_points ?? 0) > 0 && (
            <Badge tone="amber">{display.bounty_points} pts bounty</Badge>
          )}
        </div>

        {/* Title & Description */}
        <Link
          to={`/problem/${display.id}`}
          onClick={(e) => e.stopPropagation()}
          className="group no-underline"
        >
          <h2
            className={cn(
              'font-bold leading-snug tracking-[-0.02em] text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-blue)]',
              activeUrl ? 'line-clamp-2 text-base sm:text-lg' : 'text-xl sm:text-2xl',
            )}
          >
            {display.title}
          </h2>
        </Link>

        {display.description && (
          <p
            className={cn(
              'whitespace-pre-line text-sm leading-relaxed text-[var(--color-text-secondary)]',
              activeUrl ? 'line-clamp-2' : 'line-clamp-6 sm:line-clamp-8',
            )}
          >
            {display.description}
          </p>
        )}

        {/* Interactive Poll directly inside Stream */}
        {display.poll && (
          <div onClick={(e) => e.stopPropagation()} className="mt-1 max-w-lg">
            <PollWidget initialPoll={display.poll} />
          </div>
        )}

        {/* Tags */}
        {(display.tags ?? []).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(display.tags ?? []).slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-[var(--color-accent-blue-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-accent-blue)]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Right-side Floating Action Rail (Reels-style vertical interactions) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-5 right-2.5 z-20 flex flex-col items-center gap-3 sm:right-3.5"
      >
        <button
          type="button"
          onClick={() => onLike(item)}
          aria-label={display.liked_by_me ? 'Unlike post' : 'Like post'}
          aria-pressed={display.liked_by_me}
          className="flex cursor-pointer flex-col items-center gap-0.5"
        >
          <span
            className={cn(
              'cs-floating-glass inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90',
              display.liked_by_me
                ? 'bg-rose-50 text-rose-500'
                : 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-ice)]',
            )}
          >
            <Heart
              className="h-5 w-5"
              fill={display.liked_by_me ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)]">
            {display.likes_count}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(item)}
          aria-label="Open comments"
          className="flex cursor-pointer flex-col items-center gap-0.5"
        >
          <span className="cs-floating-glass inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:bg-[var(--color-bg-ice)] active:scale-90">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)]">
            {display.comments_count}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onRepost(item)}
          aria-label={display.reposted_by_me ? 'Undo repost' : 'Repost'}
          aria-pressed={Boolean(display.reposted_by_me)}
          className="flex cursor-pointer flex-col items-center gap-0.5"
        >
          <span
            className={cn(
              'cs-floating-glass inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90',
              display.reposted_by_me
                ? 'bg-emerald-50 text-emerald-600'
                : 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-ice)]',
            )}
          >
            <Repeat2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)]">
            {display.reposts_count ?? 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSave(item)}
          aria-label={display.saved_by_me ? 'Unsave post' : 'Save post'}
          aria-pressed={display.saved_by_me}
          className="flex cursor-pointer flex-col items-center gap-0.5"
        >
          <span
            className={cn(
              'cs-floating-glass inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90',
              display.saved_by_me
                ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                : 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-ice)]',
            )}
          >
            <Bookmark
              className="h-5 w-5"
              fill={display.saved_by_me ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onShare(item)}
          aria-label="Share post"
          className="flex cursor-pointer flex-col items-center gap-0.5"
        >
          <span className="cs-floating-glass inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--color-text-primary)] transition-transform hover:bg-[var(--color-bg-ice)] active:scale-90">
            <Share2 className="h-5 w-5" aria-hidden="true" />
          </span>
        </button>

        <Link
          to={`/problem/${display.id}`}
          aria-label="Open full post"
          className="cs-floating-glass inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </Link>

        {!isOwnPost && (
          <button
            type="button"
            onClick={() => onOpenReport(item)}
            aria-label="Report post"
            className="cs-floating-glass inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] transition-colors hover:text-rose-500"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {lightboxOpen && images.length > 0 && (
        <MediaLightbox
          media={images}
          initialIndex={imgIdx}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </section>
  );
}

export function StreamPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [tab, setTab] = useState<StreamTab>('all');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [commentTarget, setCommentTarget] = useState<FeedItem | null>(null);
  const [reportTarget, setReportTarget] = useState<FeedItem | null>(null);

  const feedMode: FeedMode =
    tab === 'following' ? 'following' : tab === 'trending' ? 'trending' : 'for_you';

  const loadPage = useCallback(
    async (offset: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }

      const res = await recommendationService.getFeed({
        mode: feedMode,
        limit: PAGE_SIZE,
        offset,
      });

      if (!res.ok) {
        if (!append) {
          setError(res.error.message);
          setItems([]);
        }
      } else {
        const nextRows = res.data;
        setHasMore(nextRows.length >= PAGE_SIZE);
        setItems((prev) => {
          if (!append) return nextRows;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
        });
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [feedMode],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      scrollerRef.current?.scrollTo({ top: 0 });
      void loadPage(0, false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadPage]);

  const visibleItems = useMemo(() => {
    if (tab === 'polls') return items.filter((i) => Boolean(i.poll || i.post_type === 'poll'));
    if (tab === 'questions') return items.filter((i) => i.post_type === 'question' || i.title.includes('?'));
    return items;
  }, [items, tab]);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || loadingMore || loading || !hasMore) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 400) {
      void loadPage(items.length, true);
    }
  };

  const scrollByCard = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ top: dir * (el.clientHeight - 8), behavior: 'smooth' });
  };

  const handleLike = async (item: FeedItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to like posts.' });
      return;
    }
    const prevLiked = item.liked_by_me;
    const prevCount = item.likes_count;
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id
          ? { ...x, liked_by_me: !prevLiked, likes_count: Math.max(0, prevCount + (prevLiked ? -1 : 1)) }
          : x,
      ),
    );
    const res = await engagementService.togglePostLike(item.id);
    if (!res.ok) {
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, liked_by_me: prevLiked, likes_count: prevCount } : x)),
      );
      push({ variant: 'error', title: 'Like failed', description: res.error.message });
    } else {
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, liked_by_me: res.data.liked, likes_count: res.data.count } : x)),
      );
    }
  };

  const handleSave = async (item: FeedItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to save posts.' });
      return;
    }
    const nextSaved = !item.saved_by_me;
    const res = item.saved_by_me
      ? await savedService.unsaveProblem(item.id)
      : await savedService.saveProblem(item.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Save failed', description: res.error.message });
      return;
    }
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, saved_by_me: nextSaved } : x)));
    push({ variant: 'success', title: nextSaved ? 'Saved' : 'Removed from saved' });
  };

  const handleRepost = async (item: FeedItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to repost.' });
      return;
    }
    const res = await engagementService.toggleRepost(item.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Repost failed', description: res.error.message });
      return;
    }
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, reposted_by_me: res.data.reposted, reposts_count: res.data.count } : x,
      ),
    );
  };

  const handleFollow = async (item: FeedItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow creators.' });
      return;
    }
    const res = await engagementService.toggleFollowUser(item.author_id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Follow failed', description: res.error.message });
      return;
    }
    setItems((prev) =>
      prev.map((x) => (x.author_id === item.author_id ? { ...x, is_following_author: res.data.following } : x)),
    );
  };

  const handleShare = async (item: FeedItem) => {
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
      // user cancelled share sheet
    }
  };

  return (
    <div className="relative flex min-w-0 flex-col gap-2.5">
      {/* Top Floating Stream Filter Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5">
          {STREAM_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                'shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                tab === t.value
                  ? 'bg-[var(--color-btn-primary-end)] text-white shadow-[var(--shadow-xs)]'
                  : 'border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Desktop quick up/down scroll controls */}
        <div className="hidden shrink-0 items-center gap-1 md:flex">
          <button
            type="button"
            aria-label="Previous post"
            onClick={() => scrollByCard(-1)}
            className="cs-glass-pill inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-primary)]"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next post"
            onClick={() => scrollByCard(1)}
            className="cs-glass-pill inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-primary)]"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-[calc(100dvh-160px)] min-h-[460px] w-full rounded-[28px]" />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title={tab === 'polls' ? 'No polls in stream yet' : tab === 'questions' ? 'No questions in stream yet' : 'Nothing in your stream yet'}
          description="Published posts, images, questions, and polls appear here in a vertical swipe feed."
          action={
            <Link to="/problems/create">
              <Button size="sm" variant="primary">Create First Post</Button>
            </Link>
          }
        />
      ) : (
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="no-scrollbar flex h-[calc(100dvh-146px)] min-h-[480px] snap-y snap-mandatory flex-col gap-3 overflow-y-auto scroll-smooth sm:h-[calc(100dvh-120px)]"
        >
          {visibleItems.map((item) => (
            <StreamCard
              key={item.id}
              item={item}
              onLike={(i) => void handleLike(i)}
              onSave={(i) => void handleSave(i)}
              onRepost={(i) => void handleRepost(i)}
              onFollow={(i) => void handleFollow(i)}
              onShare={(i) => void handleShare(i)}
              onOpenComments={(i) => setCommentTarget(i)}
              onOpenReport={(i) => setReportTarget(i)}
            />
          ))}
          {loadingMore && (
            <div className="py-4 text-center text-xs text-[var(--color-text-muted)]">
              Loading more posts...
            </div>
          )}
        </div>
      )}

      {/* Slide-up Comments Drawer */}
      <Dialog
        open={Boolean(commentTarget)}
        onClose={() => setCommentTarget(null)}
        title={commentTarget ? `Comments · ${commentTarget.title}` : 'Comments'}
        size="md"
      >
        {commentTarget && (
          <div className="max-h-[65vh] overflow-y-auto pr-1">
            <RealCommentsSection
              problemId={commentTarget.id}
              problemAuthorId={commentTarget.author_id}
            />
          </div>
        )}
      </Dialog>

      {/* Report Modal */}
      {reportTarget && (
        <ReportModal
          open={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
          targetType="problem"
          targetId={reportTarget.id}
          targetLabel="Post"
        />
      )}
    </div>
  );
}
