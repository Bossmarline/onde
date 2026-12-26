import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  CheckCircle2,
  EyeOff,
  Flag,
  Heart,
  Link2,
  MessageCircle,
  MoreVertical,
  Play,
  Share2,
  ThumbsDown,
  UserMinus,
} from 'lucide-react';
import {
  engagementService,
  getPublicMediaUrl,
  reportService,
  savedService,
  type FeedItem,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, useToast } from '@/components/ui';
import { MediaLightbox, PollWidget, VerifiedBadge } from '@/components/social';
import { cn, formatRelativeTime } from '@/lib/utilities';

export interface LiveFeedCardProps {
  item: FeedItem;
  onDismiss?: (id: string) => void;
  onFollowChanged?: (authorId: string, following: boolean) => void;
  onLikeChanged?: (problemId: string, liked: boolean, count: number) => void;
  onSavedChanged?: (problemId: string, saved: boolean) => void;
}

export function LiveFeedCard({
  item,
  onDismiss,
  onFollowChanged,
  onLikeChanged,
  onSavedChanged,
}: LiveFeedCardProps) {
  const { user } = useAuth();
  const { push } = useToast();
  const [liked, setLiked] = useState(item.liked_by_me);
  const [likesCount, setLikesCount] = useState(item.likes_count);
  const [saved, setSaved] = useState(item.saved_by_me);
  const [sharesCount, setSharesCount] = useState(item.shares_count);
  const [following, setFollowing] = useState(Boolean(item.is_following_author));
  const [likePending, setLikePending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [syncedItem, setSyncedItem] = useState(item);
  const menuRef = useRef<HTMLDivElement>(null);

  if (
    syncedItem.id !== item.id ||
    syncedItem.liked_by_me !== item.liked_by_me ||
    syncedItem.likes_count !== item.likes_count ||
    syncedItem.saved_by_me !== item.saved_by_me ||
    syncedItem.shares_count !== item.shares_count ||
    syncedItem.is_following_author !== item.is_following_author
  ) {
    setSyncedItem(item);
    setLiked(item.liked_by_me);
    setLikesCount(item.likes_count);
    setSaved(item.saved_by_me);
    setSharesCount(item.shares_count);
    setFollowing(Boolean(item.is_following_author));
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  const isOwnPost = user?.id === item.author_id;
  const mediaList = item.media ?? [];
  const visualMedia = mediaList.filter((m) => m.media_type === 'image' || m.media_type === 'video');
  const displayCat = item.category_slug === 'programming' ? 'Coding' : item.category_name;

  const handleToggleLike = async () => {
    if (likePending) return;
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to like posts.' });
      return;
    }
    const prevLiked = liked;
    const prevCount = likesCount;
    const nextLiked = !liked;
    const nextCount = Math.max(0, likesCount + (nextLiked ? 1 : -1));
    setLiked(nextLiked);
    setLikesCount(nextCount);
    setLikePending(true);

    const res = await engagementService.togglePostLike(item.id);
    setLikePending(false);

    if (!res.ok) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      push({ variant: 'error', title: 'Like failed', description: res.error.message });
      return;
    }
    setLiked(res.data.liked);
    setLikesCount(res.data.count);
    onLikeChanged?.(item.id, res.data.liked, res.data.count);
    if (res.data.liked && item.category_id) {
      void engagementService.recordTopicSignal(item.category_id, 0.75);
    }
  };

  const handleToggleSave = async () => {
    setMenuOpen(false);
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to save posts.' });
      return;
    }
    const prev = saved;
    setSaved(!prev);
    const res = prev
      ? await savedService.unsaveProblem(item.id)
      : await savedService.saveProblem(item.id);
    if (!res.ok) {
      setSaved(prev);
      push({ variant: 'error', title: 'Could not update bookmark', description: res.error.message });
      return;
    }
    onSavedChanged?.(item.id, !prev);
    push({ variant: 'success', title: !prev ? 'Saved to bookmarks' : 'Removed from bookmarks' });
  };

  const handleShare = async () => {
    setMenuOpen(false);
    const url = `${window.location.origin}/problem/${item.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        push({ variant: 'success', title: 'Link copied', description: 'Ready to share.' });
      }
      if (user) {
        const res = await engagementService.recordEvent(item.id, 'share');
        if (res.ok) setSharesCount((c) => c + 1);
      }
    } catch {
      // user cancelled native share
    }
  };

  const handleToggleFollow = async () => {
    setMenuOpen(false);
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow creators.' });
      return;
    }
    const prev = following;
    setFollowing(!prev);
    const res = await engagementService.toggleFollowUser(item.author_id);
    if (!res.ok) {
      setFollowing(prev);
      push({ variant: 'error', title: 'Could not update follow', description: res.error.message });
      return;
    }
    setFollowing(res.data.following);
    onFollowChanged?.(item.author_id, res.data.following);
    push({
      variant: 'success',
      title: res.data.following ? `Following ${item.author_display_name}` : `Unfollowed ${item.author_display_name}`,
    });
  };

  const handleNotInterested = async () => {
    setMenuOpen(false);
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to personalize your feed.' });
      return;
    }
    const res = await engagementService.recordEvent(item.id, 'not_interested');
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not save preference', description: res.error.message });
      return;
    }
    onDismiss?.(item.id);
    push({ variant: 'success', title: 'We will show less like this' });
  };

  const handleHidePost = async () => {
    setMenuOpen(false);
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to hide posts.' });
      return;
    }
    const res = await engagementService.recordEvent(item.id, 'hide_post');
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not hide post', description: res.error.message });
      return;
    }
    onDismiss?.(item.id);
    push({ variant: 'success', title: 'Post hidden from your feed' });
  };

  const handleReport = async () => {
    setMenuOpen(false);
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to report content.' });
      return;
    }
    const res = await reportService.submitReport({
      targetType: 'problem',
      targetId: item.id,
      reason: 'Reported from feed menu',
    });
    if (!res.ok) {
      push({ variant: 'error', title: 'Report failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Report submitted', description: 'Moderators will review this post.' });
  };

  return (
    <>
      <article className="rounded-[24px] border border-white/85 bg-white/88 p-4 shadow-[0_8px_28px_rgba(15,35,75,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-md transition-shadow hover:shadow-[0_12px_34px_rgba(15,35,75,0.09)] sm:p-5">
        {/* Top Row: Avatar + Username + Verified + Timestamp • In Category + Follow pill + 3-dot Menu */}
        <header className="mb-3 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link to={`/profile/${item.author_username}`} className="shrink-0">
              <Avatar
                name={item.author_display_name}
                src={item.author_avatar_url ?? undefined}
                size="md"
              />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <Link
                  to={`/profile/${item.author_username}`}
                  className="truncate text-[14.5px] font-bold text-[#0F1E33] hover:text-[#1D6BFF]"
                >
                  {item.author_username}
                </Link>
                {item.author_is_verified && <VerifiedBadge />}
              </div>
              <p className="flex flex-wrap items-center gap-1 text-[12px] text-[var(--color-text-muted)]">
                <span>{formatRelativeTime(item.created_at)}</span>
                <span aria-hidden="true">•</span>
                <Link
                  to={`/categories/${item.category_slug}`}
                  className="font-semibold text-[#1D6BFF] hover:underline"
                >
                  In {displayCat}
                </Link>
                {item.accepted_solution_id && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span className="inline-flex items-center gap-0.5 font-semibold text-[#0D8259]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Solved
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isOwnPost && (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                className={cn(
                  'cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                  following
                    ? 'bg-[#EAF2FF] text-[#1D6BFF] hover:bg-[#DCE9FF]'
                    : 'bg-[#F1F5FA] text-[#162940] hover:bg-[#E4ECF6]',
                )}
              >
                {following ? 'Following' : 'Follow'}
              </button>
            )}

            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Post options"
                onClick={() => setMenuOpen((o) => !o)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="cs-floating-glass absolute right-0 top-9 z-30 w-48 overflow-hidden rounded-2xl py-1.5 shadow-[0_14px_34px_rgba(15,35,75,0.16)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleToggleSave()}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[#EEF4FF]"
                  >
                    <Bookmark className="h-4 w-4 text-[var(--color-text-muted)]" />
                    <span>{saved ? 'Unsave post' : 'Save post'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleShare()}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[#EEF4FF]"
                  >
                    <Link2 className="h-4 w-4 text-[var(--color-text-muted)]" />
                    <span>Copy link</span>
                  </button>
                  {!isOwnPost && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleNotInterested()}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[#EEF4FF]"
                      >
                        <ThumbsDown className="h-4 w-4 text-[var(--color-text-muted)]" />
                        <span>Not interested</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleHidePost()}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[#EEF4FF]"
                      >
                        <EyeOff className="h-4 w-4 text-[var(--color-text-muted)]" />
                        <span>Hide post</span>
                      </button>
                      {following && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleToggleFollow()}
                          className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[#EEF4FF]"
                        >
                          <UserMinus className="h-4 w-4 text-[var(--color-text-muted)]" />
                          <span>Unfollow creator</span>
                        </button>
                      )}
                      <div className="my-1 border-t border-[var(--color-border-subtle)]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleReport()}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-rose-600 hover:bg-rose-50"
                      >
                        <Flag className="h-4 w-4" />
                        <span>Report post</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Post Title & Description (clicks navigate to full detail page) */}
        <Link to={`/problem/${item.id}`} className="block min-w-0 no-underline">
          <h3 className="break-words text-[16.5px] font-semibold leading-[1.35] tracking-[-0.015em] text-[#0F1E33] hover:text-[#1D6BFF]">
            {item.title}
          </h3>
          {item.description && (
            <p className="mt-1.5 line-clamp-3 break-words [overflow-wrap:anywhere] text-[14px] leading-[1.55] text-[#435366]">
              {item.description}
            </p>
          )}
        </Link>

        {/* Tags */}
        {item.tags && item.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {item.tags.slice(0, 5).map((tag) => (
              <Link
                key={tag}
                to={`/search?q=${encodeURIComponent(tag)}`}
                className="rounded-full bg-[#F1F6FC] px-2.5 py-0.5 text-[11.5px] font-medium text-[#1D6BFF] hover:bg-[#E1EDFD]"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}

        {/* Intelligent Media Rendering: Single Image, Video, or Multi-Image Horizontal Strip with +N overlay */}
        {visualMedia.length === 1 && (() => {
          const m = visualMedia[0];
          if (!m) return null;
          const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
          const poster = getPublicMediaUrl(m.storage_bucket, m.thumbnail_path);
          if (!url) return null;
          return (
            <div className="mt-3 overflow-hidden rounded-2xl bg-[var(--color-bg-ice)]">
              {m.media_type === 'video' ? (
                <video
                  src={url}
                  poster={poster ?? undefined}
                  controls
                  preload="metadata"
                  playsInline
                  className="max-h-[420px] w-full bg-black object-contain"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setLightboxIdx(0)}
                  className="block w-full cursor-zoom-in overflow-hidden"
                >
                  <img
                    src={url}
                    alt={m.alt_text ?? item.title}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[420px] w-full object-cover transition-transform duration-300 hover:scale-[1.01]"
                  />
                </button>
              )}
            </div>
          );
        })()}

        {visualMedia.length > 1 && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {visualMedia.slice(0, 3).map((m, idx) => {
              const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
              const poster = getPublicMediaUrl(m.storage_bucket, m.thumbnail_path);
              const src = m.media_type === 'video' ? (poster ?? url) : url;
              const extraCount = visualMedia.length - 3;
              const showOverlay = idx === 2 && extraCount > 0;
              if (!src) return null;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className="group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-2xl bg-[var(--color-bg-ice)]"
                >
                  <img
                    src={src}
                    alt={m.alt_text ?? `${item.title} attachment ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {m.media_type === 'video' && !showOverlay && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#0F1E33] shadow">
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </span>
                    </span>
                  )}
                  {showOverlay && (
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/60 text-lg font-bold text-white">
                      +{extraCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Poll Widget (matching mockup blue progress bars) */}
        {item.poll && (
          <div className="mt-3">
            <PollWidget initialPoll={item.poll} />
          </div>
        )}

        {/* Bottom Action Bar: Like, Comment, Share left; Bookmark right */}
        <footer className="mt-3.5 flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void handleToggleLike()}
              aria-pressed={liked}
              aria-label={liked ? 'Unlike post' : 'Like post'}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 text-[13.5px] font-semibold transition-colors',
                liked ? 'text-rose-500' : 'text-[#2C3E52] hover:text-rose-500',
              )}
            >
              <Heart className={cn('h-[19px] w-[19px]', liked && 'fill-current')} strokeWidth={1.85} />
              <span className="tabular-nums">{likesCount}</span>
            </button>

            <Link
              to={`/problem/${item.id}#comments`}
              aria-label="View comments"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#2C3E52] transition-colors hover:text-[#1D6BFF]"
            >
              <MessageCircle className="h-[19px] w-[19px]" strokeWidth={1.85} />
              <span className="tabular-nums">{item.comments_count}</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Share post"
              className="inline-flex cursor-pointer items-center gap-1.5 text-[13.5px] font-semibold text-[#2C3E52] transition-colors hover:text-[#1D6BFF]"
            >
              <Share2 className="h-[18px] w-[18px]" strokeWidth={1.85} />
              <span className="tabular-nums">{sharesCount}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleSave()}
            aria-pressed={saved}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark post'}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center rounded-full p-1.5 transition-colors',
              saved ? 'text-[#1D6BFF]' : 'text-[#2C3E52] hover:bg-[#EEF4FF] hover:text-[#1D6BFF]',
            )}
          >
            <Bookmark className={cn('h-[19px] w-[19px]', saved && 'fill-current')} strokeWidth={1.85} />
          </button>
        </footer>
      </article>

      <MediaLightbox media={visualMedia} initialIndex={lightboxIdx} onClose={() => setLightboxIdx(null)} />
    </>
  );
}
