import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Award,
  Bell,
  BellOff,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  Flag,
  FolderPlus,
  Heart,
  Link2,
  MessageCircle,
  MoreVertical,
  Play,
  Repeat2,
  Send,
  Share2,
  ThumbsDown,
  UserMinus,
  VolumeX,
} from 'lucide-react';
import {
  engagementService,
  getPublicMediaUrl,
  maskAnonymousFeedItem,
  privacyService,
  reportService,
  savedService,
  type FeedItem,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, Badge, Button, Dialog, Textarea, useToast } from '@/components/ui';
import { LIQUID_SPRING, RippleSurface } from '@/components/common';
import {
  MediaLightbox,
  PollWidget,
  SaveToCollectionDialog,
  VerifiedBadge,
} from '@/components/social';
import { ShareToMessageDialog } from '@/components/social/ShareToMessageDialog';
import { cn, formatRelativeTime } from '@/lib/utilities';

export interface LiveFeedCardProps {
  item: FeedItem;
  onDismiss?: (id: string) => void;
  onFollowChanged?: (authorId: string, following: boolean) => void;
  onLikeChanged?: (problemId: string, liked: boolean, count: number) => void;
  onSavedChanged?: (problemId: string, saved: boolean) => void;
  onRepostChanged?: (problemId: string, reposted: boolean, count: number) => void;
  onFollowProblemChanged?: (problemId: string, following: boolean) => void;
}

const REPORT_REASONS = [
  'Spam or self-promotion',
  'Harassment or hate speech',
  'Misinformation or unsafe advice',
  'Duplicate or off-topic post',
  'Privacy or sensitive data',
] as const;

function safeExternalUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderRichTokens(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(^|[\s(])([@#])([a-zA-Z0-9_][a-zA-Z0-9_-]{1,39})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);

  while (match !== null) {
    const prefix = match[1] ?? '';
    const sigil = match[2] ?? '';
    const token = match[3] ?? '';
    const tokenStart = match.index + prefix.length;

    if (tokenStart > lastIndex) {
      nodes.push(text.slice(lastIndex, tokenStart));
    }

    if (sigil === '@') {
      nodes.push(
        <Link
          key={`m-${tokenStart}`}
          to={`/profile/${encodeURIComponent(token.toLowerCase())}`}
          className="font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          @{token}
        </Link>,
      );
    } else if (sigil === '#') {
      nodes.push(
        <Link
          key={`h-${tokenStart}`}
          to={`/search?q=${encodeURIComponent(`#${token}`)}`}
          className="font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          #{token}
        </Link>,
      );
    }

    lastIndex = match.index + match[0].length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function getStatusMeta(item: FeedItem): { label: string; tone: 'success' | 'blue' | 'amber' | 'neutral' } {
  if (item.accepted_solution_id || item.status === 'solved') {
    return { label: 'Solved', tone: 'success' };
  }
  if (item.status === 'in_progress') {
    return { label: 'In Progress', tone: 'amber' };
  }
  if (item.status === 'closed') {
    return { label: 'Closed', tone: 'neutral' };
  }
  if (item.solutions_count === 0) {
    return { label: 'Unsolved', tone: 'blue' };
  }
  return { label: 'Open', tone: 'blue' };
}

function FeedInlineVideo({ src, poster }: { src: string; poster?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && !entry.isIntersecting && !el.paused) {
          el.pause();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      controls
      preload="metadata"
      playsInline
      className="max-h-[420px] w-full bg-black object-contain"
    />
  );
}

export function LiveFeedCard({
  item,
  onDismiss,
  onFollowChanged,
  onLikeChanged,
  onSavedChanged,
  onRepostChanged,
  onFollowProblemChanged,
}: LiveFeedCardProps) {
  const { user } = useAuth();
  const { push } = useToast();
  const prefersReduced = useReducedMotion();
  const docReduced =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-reduced-motion') === 'true';
  const reducedMotion = Boolean(prefersReduced || docReduced);

  const safeItem = useMemo(() => maskAnonymousFeedItem(item, user?.id), [item, user?.id]);

  const [liked, setLiked] = useState(item.liked_by_me);
  const [likesCount, setLikesCount] = useState(item.likes_count);
  const [saved, setSaved] = useState(item.saved_by_me);
  const [sharesCount, setSharesCount] = useState(item.shares_count);
  const [reposted, setReposted] = useState(Boolean(item.reposted_by_me));
  const [repostsCount, setRepostsCount] = useState(Number(item.reposts_count ?? 0));
  const [following, setFollowing] = useState(Boolean(safeItem.is_following_author));
  const [followingProblem, setFollowingProblem] = useState(Boolean(item.is_following_problem));
  const [likePending, setLikePending] = useState(false);
  const [repostPending, setRepostPending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [sendMessageOpen, setSendMessageOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [syncedItem, setSyncedItem] = useState(item);
  const menuRef = useRef<HTMLDivElement>(null);

  if (
    syncedItem.id !== item.id ||
    syncedItem.liked_by_me !== item.liked_by_me ||
    syncedItem.likes_count !== item.likes_count ||
    syncedItem.saved_by_me !== item.saved_by_me ||
    syncedItem.shares_count !== item.shares_count ||
    syncedItem.reposted_by_me !== item.reposted_by_me ||
    syncedItem.reposts_count !== item.reposts_count ||
    syncedItem.is_following_author !== item.is_following_author ||
    syncedItem.is_following_problem !== item.is_following_problem
  ) {
    setSyncedItem(item);
    setLiked(item.liked_by_me);
    setLikesCount(item.likes_count);
    setSaved(item.saved_by_me);
    setSharesCount(item.shares_count);
    setReposted(Boolean(item.reposted_by_me));
    setRepostsCount(Number(item.reposts_count ?? 0));
    setFollowing(Boolean(safeItem.is_following_author));
    setFollowingProblem(Boolean(item.is_following_problem));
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

  const isOwnPost = Boolean(user?.id && item.author_id && user.id === item.author_id);
  const isMaskedAnonymous = Boolean(item.is_anonymous && !isOwnPost);
  const mediaList = item.media ?? [];
  const visualMedia = mediaList.filter((m) => m.media_type === 'image' || m.media_type === 'video');
  const displayCat = item.category_slug === 'programming' ? 'Coding' : item.category_name;
  const statusMeta = getStatusMeta(item);
  const bountyPoints = Math.max(0, Number(item.bounty_points ?? 0));
  const safeLinks = useMemo(
    () =>
      (item.links ?? [])
        .map((l) => ({ url: safeExternalUrl(l.url), label: l.label?.trim() }))
        .filter((l): l is { url: string; label: string | undefined } => Boolean(l.url))
        .slice(0, 3),
    [item.links],
  );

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

  const handleToggleRepost = async () => {
    if (repostPending) return;
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to repost threads.' });
      return;
    }
    const prev = reposted;
    const prevCount = repostsCount;
    const next = !prev;
    setReposted(next);
    setRepostsCount(Math.max(0, prevCount + (next ? 1 : -1)));
    setRepostPending(true);

    const res = await engagementService.toggleRepost(item.id);
    setRepostPending(false);

    if (!res.ok) {
      setReposted(prev);
      setRepostsCount(prevCount);
      push({ variant: 'error', title: 'Repost failed', description: res.error.message });
      return;
    }
    setReposted(res.data.reposted);
    setRepostsCount(res.data.count);
    onRepostChanged?.(item.id, res.data.reposted, res.data.count);
    push({ variant: 'success', title: res.data.reposted ? 'Reposted to your profile' : 'Repost removed' });
  };

  const handleToggleFollowProblem = async () => {
    setMenuOpen(false);
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow updates.' });
      return;
    }
    const prev = followingProblem;
    setFollowingProblem(!prev);
    const res = await engagementService.toggleProblemFollow(item.id);
    if (!res.ok) {
      setFollowingProblem(prev);
      push({ variant: 'error', title: 'Could not update follow', description: res.error.message });
      return;
    }
    setFollowingProblem(res.data.following);
    onFollowProblemChanged?.(item.id, res.data.following);
    push({
      variant: 'success',
      title: res.data.following ? 'Following problem updates' : 'Unfollowed problem',
    });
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

  const handleCopyLink = async () => {
    setMenuOpen(false);
    const url = `${window.location.origin}/problem/${item.id}`;
    try {
      await navigator.clipboard.writeText(url);
      push({ variant: 'success', title: 'Link copied' });
    } catch {
      push({ variant: 'error', title: 'Unable to copy link' });
    }
  };

  const handleToggleFollow = async () => {
    setMenuOpen(false);
    if (isMaskedAnonymous || !safeItem.author_id) return;
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow creators.' });
      return;
    }
    const prev = following;
    setFollowing(!prev);
    const res = await engagementService.toggleFollowUser(safeItem.author_id);
    if (!res.ok) {
      setFollowing(prev);
      push({ variant: 'error', title: 'Could not update follow', description: res.error.message });
      return;
    }
    setFollowing(res.data.following);
    onFollowChanged?.(safeItem.author_id, res.data.following);
    push({
      variant: 'success',
      title: res.data.following ? `Following ${safeItem.author_display_name}` : `Unfollowed ${safeItem.author_display_name}`,
    });
  };

  const handleMuteCreator = async () => {
    setMenuOpen(false);
    if (isMaskedAnonymous || !safeItem.author_id || !user) return;
    const res = await privacyService.muteUser(safeItem.author_id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not mute user', description: res.error.message });
      return;
    }
    onDismiss?.(item.id);
    push({ variant: 'success', title: `Muted @${safeItem.author_username}` });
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

  const handleSubmitReport = async () => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to report content.' });
      return;
    }
    setReportBusy(true);
    const res = await reportService.submitReport({
      targetType: 'problem',
      targetId: item.id,
      reason: reportReason,
      details: reportDetails.trim() || undefined,
    });
    setReportBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Report failed', description: res.error.message });
      return;
    }
    setReportOpen(false);
    setReportDetails('');
    push({ variant: 'success', title: 'Report submitted', description: 'Moderators will review this post.' });
  };

  return (
    <>
      <article className="cs-surface min-w-0 rounded-[24px] p-4 transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5">
        {/* Top Row: Avatar + Username + Verified + Timestamp • In Category + Follow pill + 3-dot Menu */}
        <header className="mb-3 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {isMaskedAnonymous ? (
              <div className="shrink-0" aria-hidden="true">
                <Avatar name="Anonymous" size="md" />
              </div>
            ) : (
              <Link to={`/profile/${safeItem.author_username}`} className="shrink-0">
                <Avatar
                  name={safeItem.author_display_name}
                  src={safeItem.author_avatar_url ?? undefined}
                  size="md"
                />
              </Link>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {isMaskedAnonymous ? (
                  <span className="truncate text-[14.5px] font-bold text-[var(--color-text-primary)]">
                    Anonymous Member
                  </span>
                ) : (
                  <Link
                    to={`/profile/${safeItem.author_username}`}
                    className="truncate text-[14.5px] font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                  >
                    {safeItem.author_username}
                  </Link>
                )}
                {!isMaskedAnonymous && safeItem.author_is_verified && <VerifiedBadge />}
                {item.is_anonymous && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-bg-ice)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--color-text-secondary)]">
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    {isOwnPost ? 'You (Anon)' : 'Anonymous'}
                  </span>
                )}
              </div>
              <p className="flex flex-wrap items-center gap-1 text-[12px] text-[var(--color-text-muted)]">
                <span>{formatRelativeTime(item.created_at)}</span>
                <span aria-hidden="true">•</span>
                <Link
                  to={`/categories/${item.category_slug}`}
                  className="font-semibold text-[var(--color-accent-blue)] hover:underline"
                >
                  In {displayCat}
                </Link>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isOwnPost && !isMaskedAnonymous && (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                className={cn(
                  'min-h-[36px] cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors sm:min-h-[32px]',
                  following
                    ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)] hover:bg-[var(--color-bg-sky)]'
                    : 'bg-[var(--color-bg-ice)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]',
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
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] sm:h-8 sm:w-8"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="cs-floating-glass absolute right-0 top-10 z-30 w-56 overflow-hidden rounded-2xl py-1.5 shadow-[var(--shadow-lg)] sm:top-9"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleToggleSave()}
                    className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                  >
                    <Bookmark className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    <span>{saved ? 'Unsave post' : 'Save post'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setCollectionOpen(true);
                    }}
                    className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                  >
                    <FolderPlus className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    <span>Save to collection</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleToggleFollowProblem()}
                    className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                  >
                    {followingProblem ? (
                      <BellOff className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    ) : (
                      <Bell className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    )}
                    <span>{followingProblem ? 'Unfollow problem' : 'Follow problem'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleCopyLink()}
                    className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                  >
                    <Link2 className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    <span>Copy link</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setSendMessageOpen(true);
                    }}
                    className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                  >
                    <Send className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                    <span>Send in Message</span>
                  </button>
                  {!isOwnPost && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleNotInterested()}
                        className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                      >
                        <ThumbsDown className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                        <span>Not interested</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleHidePost()}
                        className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                      >
                        <EyeOff className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                        <span>Hide post</span>
                      </button>
                      {!isMaskedAnonymous && (
                        <>
                          {following && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleToggleFollow()}
                              className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                            >
                              <UserMinus className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                              <span>Unfollow creator</span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleMuteCreator()}
                            className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[36px]"
                          >
                            <VolumeX className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                            <span>Mute creator</span>
                          </button>
                        </>
                      )}
                      <div className="my-1 border-t border-[var(--color-border-subtle)]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          setReportOpen(true);
                        }}
                        className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)] sm:min-h-[36px]"
                      >
                        <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Report post</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Status & Bounty Chips */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <Badge tone={statusMeta.tone}>
            {statusMeta.tone === 'success' && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
            {statusMeta.label}
          </Badge>
          {bountyPoints > 0 && (
            <Badge tone="amber" title="Reputation points bounty (no real money)">
              <Award className="h-3 w-3" aria-hidden="true" />
              {bountyPoints} pts bounty
            </Badge>
          )}
          {followingProblem && (
            <Badge tone="teal">
              <Bell className="h-3 w-3" aria-hidden="true" /> Following thread
            </Badge>
          )}
        </div>

        {/* Post Title (separate from inline rich description so links never nest) */}
        <h3 className="min-w-0 break-words text-[16.5px] font-semibold leading-[1.35] tracking-[-0.015em] text-[var(--color-text-primary)]">
          <Link to={`/problem/${item.id}`} className="hover:text-[var(--color-accent-blue)]">
            {item.title}
          </Link>
        </h3>

        {item.description && (
          <p className="mt-1.5 line-clamp-4 break-words [overflow-wrap:anywhere] text-[14px] leading-[1.55] text-[var(--color-text-secondary)]">
            {renderRichTokens(item.description)}
          </p>
        )}

        {/* External Reference Links */}
        {safeLinks.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {safeLinks.map((lnk) => {
              let host = lnk.url;
              try {
                host = new URL(lnk.url).hostname.replace(/^www\./, '');
              } catch {
                // fallback to url
              }
              return (
                <a
                  key={lnk.url}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] max-w-full items-center gap-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--color-accent-blue)] hover:bg-[var(--color-accent-blue-soft)]"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{lnk.label || host}</span>
                </a>
              );
            })}
          </div>
        )}

        {/* Tags */}
        {item.tags && item.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {item.tags.slice(0, 6).map((tag) => {
              const normalized = tag.replace(/^#+/, '');
              return (
                <Link
                  key={tag}
                  to={`/search?q=${encodeURIComponent(`#${normalized}`)}`}
                  className="inline-flex min-h-[28px] items-center rounded-full bg-[var(--color-bg-ice)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--color-accent-blue)] hover:bg-[var(--color-accent-blue-soft)]"
                >
                  #{normalized}
                </Link>
              );
            })}
          </div>
        )}

        {/* Intelligent Media Rendering */}
        {visualMedia.length === 1 && (() => {
          const m = visualMedia[0];
          if (!m) return null;
          const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
          const poster = getPublicMediaUrl(m.storage_bucket, m.thumbnail_path);
          if (!url) return null;
          return (
            <div className="mt-3 overflow-hidden rounded-2xl bg-[var(--color-bg-ice)]">
              {m.media_type === 'video' ? (
                <FeedInlineVideo src={url} poster={poster ?? undefined} />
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
                    className="max-h-[420px] w-full object-cover transition-transform duration-300 hover:scale-[1.01] motion-reduce:transition-none"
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
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                  />
                  {m.media_type === 'video' && !showOverlay && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-bg-surface)]/90 text-[var(--color-text-primary)] shadow">
                        <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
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

        {/* Poll Widget */}
        {item.poll && (
          <div className="mt-3">
            <PollWidget initialPoll={item.poll} />
          </div>
        )}

        {/* Bottom Action Bar: Like, Comment, Repost, Share left; Bookmark right */}
        <footer className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2.5">
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <RippleSurface className="rounded-full">
              <button
                type="button"
                onClick={() => void handleToggleLike()}
                aria-pressed={liked}
                aria-label={liked ? 'Unlike post' : 'Like post'}
                className={cn(
                  'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-semibold transition-colors sm:min-h-[36px]',
                  liked
                    ? 'text-[var(--color-accent-rose)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)]',
                )}
              >
                <motion.span
                  key={liked ? 'liked' : 'unliked'}
                  initial={reducedMotion ? false : { scale: 0.72 }}
                  animate={{ scale: 1 }}
                  transition={reducedMotion ? { duration: 0 } : LIQUID_SPRING}
                  className="inline-flex"
                >
                  <Heart className={cn('h-[19px] w-[19px]', liked && 'fill-current')} strokeWidth={1.85} aria-hidden="true" />
                </motion.span>
                <span className="tabular-nums">{likesCount}</span>
              </button>
            </RippleSurface>

            <Link
              to={`/problem/${item.id}#comments`}
              aria-label={`${item.comments_count} comments`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-semibold text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[36px]"
            >
              <MessageCircle className="h-[19px] w-[19px]" strokeWidth={1.85} aria-hidden="true" />
              <span className="tabular-nums">{item.comments_count}</span>
            </Link>

            <RippleSurface className="rounded-full">
              <button
                type="button"
                onClick={() => void handleToggleRepost()}
                aria-pressed={reposted}
                aria-label={reposted ? 'Remove repost' : 'Repost'}
                className={cn(
                  'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-semibold transition-colors sm:min-h-[36px]',
                  reposted
                    ? 'text-[var(--color-accent-green)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-green-soft)] hover:text-[var(--color-accent-green)]',
                )}
              >
                <motion.span
                  key={reposted ? 'reposted' : 'not-reposted'}
                  initial={reducedMotion ? false : { rotate: -45, scale: 0.78 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={reducedMotion ? { duration: 0 } : LIQUID_SPRING}
                  className="inline-flex"
                >
                  <Repeat2 className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden="true" />
                </motion.span>
                <span className="tabular-nums">{repostsCount}</span>
              </button>
            </RippleSurface>

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Share post"
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-semibold text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[36px]"
            >
              <Share2 className="h-[18px] w-[18px]" strokeWidth={1.85} aria-hidden="true" />
              <span className="tabular-nums">{sharesCount}</span>
            </button>
          </div>

          <RippleSurface className="rounded-full">
            <button
              type="button"
              onClick={() => void handleToggleSave()}
              aria-pressed={saved}
              aria-label={saved ? 'Remove bookmark' : 'Bookmark post'}
              className={cn(
                'inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full p-2 transition-colors sm:min-h-[36px] sm:min-w-[36px]',
                saved
                  ? 'text-[var(--color-accent-blue)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)]',
              )}
            >
              <Bookmark className={cn('h-[19px] w-[19px]', saved && 'fill-current')} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </RippleSurface>
        </footer>
      </article>

      <MediaLightbox media={visualMedia} initialIndex={lightboxIdx} onClose={() => setLightboxIdx(null)} />

      <SaveToCollectionDialog
        open={collectionOpen}
        onClose={() => setCollectionOpen(false)}
        problemId={item.id}
        itemTitle={item.title}
      />

      <ShareToMessageDialog
        open={sendMessageOpen}
        onClose={() => setSendMessageOpen(false)}
        shareUrl={
          typeof window !== 'undefined'
            ? `${window.location.origin}/problem/${item.id}`
            : `/problem/${item.id}`
        }
        shareTitle={item.title}
        shareKind="post"
        onShared={() => {
          if (user) {
            void engagementService.recordEvent(item.id, 'share').then((res) => {
              if (res.ok) setSharesCount((c) => c + 1);
            });
          }
        }}
      />

      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report Post"
        description="Help keep CrowdSolve helpful and safe. Moderators will review this report."
        size="sm"
      >
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold text-[var(--color-text-secondary)]">
              Reason
            </legend>
            {REPORT_REASONS.map((r) => (
              <label
                key={r}
                className={cn(
                  'flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition-colors',
                  reportReason === r
                    ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-text-primary)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                )}
              >
                <input
                  type="radio"
                  name={`report-${item.id}`}
                  value={r}
                  checked={reportReason === r}
                  onChange={() => setReportReason(r)}
                />
                <span>{r}</span>
              </label>
            ))}
          </fieldset>
          <Textarea
            label="Additional details (optional)"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Share context for reviewers..."
            rows={2}
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" size="sm" loading={reportBusy} onClick={() => void handleSubmitReport()}>
              Submit Report
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
