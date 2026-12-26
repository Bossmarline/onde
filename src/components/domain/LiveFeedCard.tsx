import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  EyeOff,
  Flag,
  Heart,
  Lightbulb,
  MessageSquare,
  Share2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { getTopicImage } from '@/constants';
import {
  engagementService,
  reportService,
  savedService,
  type FeedItem,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, Badge, Card, CategoryBadge, useToast } from '@/components/ui';
import { cn } from '@/lib/utilities';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(Math.floor((Date.now() - Date.parse(iso)) / 1000), 0);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function LiveFeedCard({
  item,
  onDismiss,
}: {
  item: FeedItem;
  onDismiss?: (problemId: string) => void;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [liked, setLiked] = useState(item.liked_by_me);
  const [likesCount, setLikesCount] = useState(item.likes_count);
  const [likeBusy, setLikeBusy] = useState(false);

  const [saved, setSaved] = useState(item.saved_by_me);
  const [saveBusy, setSaveBusy] = useState(false);

  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const coverImage = getTopicImage(item.category_slug || item.category_name);
  const isOwnPost = Boolean(user && user.id === item.author_id);

  const handleLike = async () => {
    if (!user) {
      showToast('Please sign in to like posts.', 'info');
      return;
    }
    if (likeBusy) return;

    const prevLiked = liked;
    const prevCount = likesCount;
    setLiked(!prevLiked);
    setLikesCount(Math.max(prevCount + (prevLiked ? -1 : 1), 0));
    setLikeBusy(true);

    const res = await engagementService.togglePostLike(item.id);
    setLikeBusy(false);

    if (!res.ok) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      showToast(res.error.message, 'info');
      return;
    }
    setLiked(res.data.liked);
    setLikesCount(res.data.count);
  };

  const handleSave = async () => {
    if (!user) {
      showToast('Please sign in to bookmark posts.', 'info');
      return;
    }
    if (saveBusy) return;

    const prev = saved;
    setSaved(!prev);
    setSaveBusy(true);
    const res = prev
      ? await savedService.unsaveProblem(item.id)
      : await savedService.saveProblem(item.id);
    setSaveBusy(false);

    if (!res.ok) {
      setSaved(prev);
      showToast(res.error.message, 'info');
      return;
    }
    showToast(prev ? 'Removed from saved posts.' : 'Saved to bookmarks.', 'success');
  };

  const handleFollow = async () => {
    if (!user) {
      showToast('Please sign in to follow contributors.', 'info');
      return;
    }
    if (followBusy || isOwnPost) return;

    const prev = following;
    setFollowing(!prev);
    setFollowBusy(true);
    const res = await engagementService.toggleFollowUser(item.author_id);
    setFollowBusy(false);

    if (!res.ok) {
      setFollowing(prev);
      showToast(res.error.message, 'info');
      return;
    }
    setFollowing(res.data.following);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/problems/${item.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast('Link copied to clipboard.', 'success');
      }
      if (user) {
        void engagementService.recordEvent(item.id, 'share');
      }
    } catch {
      // User dismissed native share dialog
    }
  };

  const handleNotInterested = async () => {
    if (!user) {
      showToast('Sign in to customize recommendations.', 'info');
      return;
    }
    const res = await engagementService.recordEvent(item.id, 'not_interested');
    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    onDismiss?.(item.id);
    showToast('Got it. We will show fewer posts like this.', 'success');
  };

  const handleReport = async () => {
    if (!user) {
      showToast('Please sign in to report content.', 'info');
      return;
    }
    const res = await reportService.submitReport({
      targetType: 'problem',
      targetId: item.id,
      reason: 'Reported for moderator review from feed',
    });
    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    showToast('Report submitted to moderators.', 'success');
  };

  return (
    <Card
      interactive
      spotlight
      padding="none"
      className="group overflow-hidden rounded-[var(--radius-xl)]"
    >
      <Link
        to={`/problems/${item.id}`}
        className="relative block aspect-[16/6] overflow-hidden bg-[var(--color-bg-ice)]"
      >
        <img
          src={coverImage}
          alt={item.category_name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/45 via-transparent to-transparent" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <CategoryBadge category={item.category_name} />
        </div>
        <div className="absolute top-3 right-3">
          <Badge tone={item.status === 'solved' ? 'green' : 'blue'} className="capitalize">
            {item.status.replace('_', ' ')}
          </Badge>
        </div>
      </Link>

      <div className="flex flex-col gap-3.5 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              name={item.author_display_name || item.author_username}
              src={item.author_avatar_url ?? undefined}
              size="sm"
            />
            <div className="min-w-0 leading-tight">
              <Link
                to={`/profile/${item.author_username}`}
                className="block truncate text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
              >
                {item.author_display_name || item.author_username}
              </Link>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                @{item.author_username} · {formatRelativeTime(item.created_at)}
              </p>
            </div>
          </div>

          {!isOwnPost && (
            <button
              type="button"
              disabled={followBusy}
              aria-pressed={following}
              onClick={() => void handleFollow()}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-all cursor-pointer active:scale-95 disabled:opacity-60',
                following
                  ? 'border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]'
                  : 'border-[var(--color-border-subtle)] bg-white/85 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              {following ? <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{following ? 'Following' : 'Follow'}</span>
            </button>
          )}
        </div>

        <div>
          <Link
            to={`/problems/${item.id}`}
            className="text-lg font-semibold leading-snug tracking-[-0.02em] text-[var(--color-text-primary)] transition-colors hover:text-[var(--color-accent-blue)]"
          >
            {item.title}
          </Link>
          <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {item.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={likeBusy}
              aria-pressed={liked}
              onClick={() => void handleLike()}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all cursor-pointer active:scale-95 disabled:opacity-60',
                liked
                  ? 'border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]'
                  : 'border-[var(--color-border-subtle)] bg-white/80 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              <Heart className={cn('h-3.5 w-3.5', liked && 'fill-current')} aria-hidden="true" />
              <span>{likesCount}</span>
            </button>

            <Link
              to={`/problems/${item.id}#comments`}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.comments_count}</span>
            </Link>

            <Link
              to={`/problems/${item.id}#solutions`}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
              <span>{item.solutions_count}</span>
            </Link>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={saveBusy}
              aria-pressed={saved}
              aria-label={saved ? 'Remove bookmark' : 'Save bookmark'}
              onClick={() => void handleSave()}
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer',
                saved
                  ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
              )}
            >
              <Bookmark className={cn('h-3.5 w-3.5', saved && 'fill-current')} aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-label="Share post"
              onClick={() => void handleShare()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {onDismiss && (
              <button
                type="button"
                aria-label="Not interested"
                title="Not interested"
                onClick={() => void handleNotInterested()}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              aria-label="Report post"
              title="Report post"
              onClick={() => void handleReport()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)] cursor-pointer"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
