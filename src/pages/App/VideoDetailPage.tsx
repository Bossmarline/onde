import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Clapperboard,
  Eye,
  Film,
  Flag,
  Heart,
  MessageCircle,
  Send,
  Settings2,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  engagementService,
  reportService,
  videoService,
  type VideoCommentItem,
  type VideoFeedItem,
} from '@/services';
import type { ReportTargetType } from '@/services/reportService';
import { useAuth } from '@/hooks/useAuth';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  Dialog,
  EmptyState,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui';
import { ShareToMessageDialog, VerifiedBadge } from '@/components/social';
import { cn, formatRelativeTime } from '@/lib/utilities';

interface QualityOption {
  label: string;
  url: string;
}

function getOrCreateViewSessionKey(): string {
  if (typeof window === 'undefined') return `tab-${Date.now()}`;
  const storageKey = 'crowdsolve_video_session_key';
  try {
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(storageKey, created);
    return created;
  } catch {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function parseQualityVariants(raw: unknown[], fallbackUrl: string | null): QualityOption[] {
  const options: QualityOption[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const rawUrl = typeof rec.url === 'string' ? rec.url : typeof rec.src === 'string' ? rec.src : '';
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
    const heightNum = Number(rec.height);
    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim()
        : Number.isFinite(heightNum) && heightNum > 0
          ? `${heightNum}p`
          : 'Alt';
    options.push({ label, url: rawUrl });
  }
  if (options.length > 0 && fallbackUrl && !options.some((o) => o.url === fallbackUrl)) {
    return [{ label: 'Auto', url: fallbackUrl }, ...options];
  }
  return options;
}

function formatCompactCount(n: number): string {
  const val = Math.max(0, Number.isFinite(n) ? n : 0);
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(val));
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const [video, setVideo] = useState<VideoFeedItem | null>(null);
  const [related, setRelated] = useState<VideoFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedQualityUrl, setSelectedQualityUrl] = useState<string | null>(null);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);

  const [comments, setComments] = useState<VideoCommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [replyTo, setReplyTo] = useState<VideoCommentItem | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const sessionKeyRef = useRef<string>(getOrCreateViewSessionKey());
  const watchAccumRef = useRef(0);
  const lastTickRef = useRef(0);
  const viewRecordedRef = useRef(false);
  const completedSentRef = useRef(false);

  const loadVideo = useCallback(async (videoId: string) => {
    setLoading(true);
    setError(null);
    setSelectedQualityUrl(null);
    watchAccumRef.current = 0;
    lastTickRef.current = 0;
    viewRecordedRef.current = false;
    completedSentRef.current = false;

    const [detailRes, relatedRes] = await Promise.all([
      videoService.getVideoById(videoId),
      videoService.getVideosFeed({ limit: 8 }),
    ]);

    if (!detailRes.ok) {
      setVideo(null);
      setError(detailRes.error.message);
      setLoading(false);
      return;
    }

    setVideo(detailRes.data);
    if (relatedRes.ok) {
      setRelated(relatedRes.data.filter((item) => item.id !== videoId).slice(0, 6));
    } else {
      setRelated([]);
    }
    setLoading(false);
  }, []);

  const loadComments = useCallback(async (videoId: string) => {
    setCommentsLoading(true);
    const res = await videoService.listComments(videoId, 100);
    if (res.ok) {
      setComments(res.data);
    } else {
      setComments([]);
    }
    setCommentsLoading(false);
  }, []);

  useEffect(() => {
    if (!id) return;
    const t = window.setTimeout(() => {
      void loadVideo(id);
      void loadComments(id);
    }, 0);
    const unsub = videoService.subscribeToVideoComments(id, () => {
      void loadComments(id);
    });
    return () => {
      window.clearTimeout(t);
      unsub();
    };
  }, [id, loadVideo, loadComments]);

  const qualityOptions = useMemo(
    () => (video ? parseQualityVariants(video.quality_variants, video.video_url) : []),
    [video],
  );
  const activeSrc = selectedQualityUrl ?? video?.video_url ?? undefined;
  const isOwner = Boolean(user && video && user.id === video.user_id);

  const maybeRecordQualifiedView = useCallback(
    async (completed: boolean) => {
      if (!video) return;
      if (viewRecordedRef.current && (!completed || completedSentRef.current)) return;
      const watchSec = Math.max(watchAccumRef.current, completed ? Math.max(3, video.duration_sec) : 0);
      if (watchSec < 3 && !completed) return;

      if (completed) completedSentRef.current = true;
      viewRecordedRef.current = true;

      const res = await videoService.recordView(
        video.id,
        sessionKeyRef.current,
        watchSec,
        completed,
      );
      if (res.ok && res.data.views_count >= 0) {
        setVideo((prev) =>
          prev && prev.id === video.id ? { ...prev, views_count: res.data.views_count } : prev,
        );
      }
    },
    [video],
  );

  const handleTimeUpdate = () => {
    const el = videoElRef.current;
    if (!el || !video) return;
    const nowTime = el.currentTime;
    const prevTick = lastTickRef.current;
    if (prevTick > 0 && nowTime > prevTick && nowTime - prevTick < 1.5) {
      watchAccumRef.current += nowTime - prevTick;
    }
    lastTickRef.current = nowTime;

    if (!viewRecordedRef.current && watchAccumRef.current >= 3) {
      void maybeRecordQualifiedView(false);
    }
  };

  const handleSelectQuality = (url: string) => {
    const el = videoElRef.current;
    const savedTime = el?.currentTime ?? 0;
    const wasPlaying = Boolean(el && !el.paused);
    setSelectedQualityUrl(url);
    setQualityMenuOpen(false);
    window.setTimeout(() => {
      const updated = videoElRef.current;
      if (updated) {
        updated.currentTime = savedTime;
        if (wasPlaying) {
          void updated.play().catch(() => undefined);
        }
      }
    }, 60);
  };

  const handleToggleLike = async () => {
    if (!video) return;
    if (!user) {
      push({ variant: 'info', title: 'Sign in to like this video' });
      return;
    }
    const res = await videoService.toggleLike(video.id);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setVideo((prev) =>
      prev ? { ...prev, liked_by_me: res.data.liked, likes_count: res.data.likes_count } : prev,
    );
  };

  const handleToggleSave = async () => {
    if (!video) return;
    if (!user) {
      push({ variant: 'info', title: 'Sign in to save this video' });
      return;
    }
    const res = await videoService.toggleSave(video.id);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setVideo((prev) =>
      prev ? { ...prev, saved_by_me: res.data.saved, saves_count: res.data.saves_count } : prev,
    );
    push({ variant: 'success', title: res.data.saved ? 'Saved video' : 'Removed from saved' });
  };

  const handleToggleFollow = async () => {
    if (!video) return;
    if (!user) {
      push({ variant: 'info', title: 'Sign in to follow creators' });
      return;
    }
    const res = await engagementService.toggleFollowUser(video.user_id);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setVideo((prev) => (prev ? { ...prev, is_following: res.data.following } : prev));
  };

  const handleShared = async (channel: 'dm' | 'copy' | 'native') => {
    if (!video) return;
    const res = await videoService.recordShare(video.id, channel);
    if (res.ok) {
      setVideo((prev) => (prev ? { ...prev, shares_count: res.data.shares_count } : prev));
    }
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!video || submittingComment) return;
    if (!user) {
      push({ variant: 'info', title: 'Sign in to comment' });
      return;
    }
    const text = commentBody.trim();
    if (!text) return;

    setSubmittingComment(true);
    const res = await videoService.addComment(video.id, text, replyTo?.id ?? null);
    setSubmittingComment(false);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setComments((prev) =>
      prev.some((c) => c.id === res.data.id) ? prev : [...prev, res.data],
    );
    setVideo((prev) => (prev ? { ...prev, comments_count: prev.comments_count + 1 } : prev));
    setCommentBody('');
    setReplyTo(null);
  };

  const handleToggleCommentLike = async (commentId: string) => {
    if (!user) {
      push({ variant: 'info', title: 'Sign in to like comments' });
      return;
    }
    const res = await videoService.toggleCommentLike(commentId);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, liked_by_me: res.data.liked, likes_count: res.data.likes_count }
          : c,
      ),
    );
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!video) return;
    const res = await videoService.deleteComment(commentId);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_comment_id !== commentId));
    setVideo((prev) =>
      prev ? { ...prev, comments_count: Math.max(0, prev.comments_count - 1) } : prev,
    );
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!video || submittingReport) return;
    setSubmittingReport(true);
    const res = await reportService.submitReport({
      targetType: 'video' as ReportTargetType,
      targetId: video.id,
      reason: reportReason,
      details: reportDetails,
    });
    setSubmittingReport(false);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Report submitted for review' });
    setReportOpen(false);
    setReportReason('');
    setReportDetails('');
  };

  const handleConfirmDelete = async () => {
    if (!video) return;
    setDeleteOpen(false);
    const res = await videoService.deleteVideo(video.id);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Video deleted' });
    navigate(video.kind === 'reel' ? '/reels' : '/home');
  };

  const topComments = comments.filter((c) => !c.parent_comment_id);
  const repliesByParent = useMemo(() => {
    const map = new Map<string, VideoCommentItem[]>();
    for (const c of comments) {
      if (!c.parent_comment_id) continue;
      const list = map.get(c.parent_comment_id) ?? [];
      list.push(c);
      map.set(c.parent_comment_id, list);
    }
    return map;
  }, [comments]);

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="aspect-video w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-8 w-2/3 rounded-[var(--radius-md)]" />
        <Skeleton className="h-24 w-full rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  if (error || !video) {
    return (
      <EmptyState
        icon={<Film className="h-6 w-6" aria-hidden="true" />}
        title="Video unavailable"
        description={error ?? 'This video may have been removed or is set to private.'}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link
              to="/reels"
              className="cs-btn-primary inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold"
            >
              Browse Reels
            </Link>
            <Link
              to="/home"
              className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--color-border-default)] px-5 text-sm font-medium text-[var(--color-text-primary)]"
            >
              Back to Home
            </Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Top back bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to={video.kind === 'reel' ? `/reels?id=${video.id}` : '/home'}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{video.kind === 'reel' ? 'Open in Reels' : 'Back to Feed'}</span>
        </Link>

        <div className="flex items-center gap-2">
          <Badge tone={video.kind === 'reel' ? 'rose' : 'blue'}>
            {video.kind === 'reel' ? 'Reel' : 'Video'}
          </Badge>
          {video.processing_status !== 'READY' && (
            <Badge tone={video.processing_status === 'FAILED' ? 'rose' : 'amber'}>
              {video.processing_status}
            </Badge>
          )}
        </div>
      </div>

      {/* Responsive Player (landscape, square, vertical) */}
      <div className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border-subtle)] bg-black shadow-[var(--shadow-md)]">
        {activeSrc ? (
          <video
            ref={videoElRef}
            src={activeSrc}
            poster={video.thumbnail_url ?? undefined}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              if (video.trim_start_sec > 0 && e.currentTarget.currentTime < video.trim_start_sec) {
                e.currentTarget.currentTime = video.trim_start_sec;
              }
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={() => void maybeRecordQualifiedView(true)}
            className="mx-auto aspect-auto max-h-[75dvh] w-full object-contain"
          />
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center text-white/70">
            <Clapperboard className="mb-2 h-10 w-10" aria-hidden="true" />
            <p className="text-sm font-medium">Video stream is not available yet.</p>
          </div>
        )}

        {qualityOptions.length > 1 && (
          <div className="absolute right-3 top-3 z-10">
            <div className="relative">
              <button
                type="button"
                onClick={() => setQualityMenuOpen((v) => !v)}
                aria-label="Select video quality"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-black/55 px-3 text-xs font-semibold text-white backdrop-blur-md hover:bg-black/75"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {qualityOptions.find((o) => o.url === (selectedQualityUrl ?? video.video_url))
                    ?.label ?? 'Quality'}
                </span>
              </button>
              {qualityMenuOpen && (
                <div className="absolute right-0 mt-1.5 min-w-[110px] rounded-[var(--radius-md)] border border-white/15 bg-neutral-900/95 p-1 text-white shadow-xl">
                  {qualityOptions.map((opt) => {
                    const active = (selectedQualityUrl ?? video.video_url) === opt.url;
                    return (
                      <button
                        key={opt.url}
                        type="button"
                        onClick={() => handleSelectQuality(opt.url)}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium',
                          active ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10',
                        )}
                      >
                        <span>{opt.label}</span>
                        {active && <span aria-hidden="true">•</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Video Title, Stats & Actions */}
      <Card className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-lg font-bold leading-snug text-[var(--color-text-primary)] sm:text-xl">
            {video.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              {formatCompactCount(video.views_count)} views
            </span>
            {video.duration_sec > 0 && <span>{formatDuration(video.duration_sec)}</span>}
            {video.created_at && <span>{formatRelativeTime(video.created_at)}</span>}
            {video.category_slug && (
              <span className="capitalize">{video.category_slug.replace(/-/g, ' ')}</span>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={video.liked_by_me ? 'danger' : 'outline'}
            onClick={() => void handleToggleLike()}
            leftIcon={
              <Heart className={cn('h-4 w-4', video.liked_by_me && 'fill-current')} />
            }
            className="min-h-[44px] rounded-full sm:min-h-[38px]"
          >
            {formatCompactCount(video.likes_count)}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={video.saved_by_me ? 'secondary' : 'outline'}
            onClick={() => void handleToggleSave()}
            leftIcon={
              <Bookmark className={cn('h-4 w-4', video.saved_by_me && 'fill-current')} />
            }
            className="min-h-[44px] rounded-full sm:min-h-[38px]"
          >
            {video.saved_by_me ? 'Saved' : 'Save'}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShareOpen(true)}
            leftIcon={<Send className="h-4 w-4" />}
            className="min-h-[44px] rounded-full sm:min-h-[38px]"
          >
            Share ({formatCompactCount(video.shares_count)})
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setReportReason('');
              setReportDetails('');
              setReportOpen(true);
            }}
            leftIcon={<Flag className="h-4 w-4" />}
            className="min-h-[44px] rounded-full sm:min-h-[38px]"
          >
            Report
          </Button>

          {isOwner && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => setDeleteOpen(true)}
              leftIcon={<Trash2 className="h-4 w-4" />}
              className="min-h-[44px] rounded-full sm:min-h-[38px]"
            >
              Delete
            </Button>
          )}
        </div>

        {/* Creator Card */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] p-3">
          <Link
            to={`/profile/${encodeURIComponent(video.author_username)}`}
            className="flex min-w-0 items-center gap-3 text-inherit no-underline"
          >
            <Avatar
              name={video.author_display_name}
              src={video.author_avatar_url ?? undefined}
              size="md"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-sm font-semibold text-[var(--color-text-primary)]">
                <span className="truncate">{video.author_display_name}</span>
                {video.author_is_verified && <VerifiedBadge />}
              </p>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                @{video.author_username}
              </p>
            </div>
          </Link>

          {!isOwner && (
            <Button
              type="button"
              size="sm"
              variant={video.is_following ? 'secondary' : 'primary'}
              onClick={() => void handleToggleFollow()}
              leftIcon={
                video.is_following ? (
                  <UserCheck className="h-4 w-4" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )
              }
              className="min-h-[44px] shrink-0 rounded-full sm:min-h-[38px]"
            >
              {video.is_following ? 'Following' : 'Follow'}
            </Button>
          )}
        </div>

        {/* Description & Hashtags */}
        {(video.description || video.hashtags.length > 0) && (
          <div className="flex flex-col gap-2.5 border-t border-[var(--color-border-subtle)] pt-3">
            {video.description && (
              <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {video.description}
              </p>
            )}
            {video.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {video.hashtags.map((tag) => (
                  <Link
                    key={tag}
                    to={`/search?q=${encodeURIComponent(`#${tag}`)}`}
                    className="rounded-full bg-[var(--color-accent-blue-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent-blue)] hover:underline"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Threaded Comments Section */}
      <Card className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Comments ({video.comments_count})
          </h2>
        </div>

        <form onSubmit={(e) => void handleAddComment(e)} className="flex flex-col gap-2">
          {replyTo && (
            <div className="flex items-center justify-between rounded-md bg-[var(--color-bg-ice)] px-3 py-1.5 text-xs text-[var(--color-text-secondary)]">
              <span className="truncate">Replying to @{replyTo.author_username}</span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="ml-2 cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder={user ? 'Write a thoughtful comment...' : 'Sign in to join the discussion'}
              disabled={!user}
              maxLength={2000}
              className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
            />
            <Button
              type="submit"
              size="md"
              loading={submittingComment}
              disabled={!user || !commentBody.trim()}
              className="min-h-[44px] shrink-0 rounded-full"
            >
              Post
            </Button>
          </div>
        </form>

        {commentsLoading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
            <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
          </div>
        ) : topComments.length === 0 ? (
          <p className="py-4 text-center text-sm text-[var(--color-text-muted)]">
            No comments yet. Be the first to reply.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {topComments.map((comment) => {
              const replies = repliesByParent.get(comment.id) ?? [];
              const canDelete = Boolean(user && user.id === comment.user_id);
              return (
                <div key={comment.id} className="flex flex-col gap-2">
                  <div className="flex gap-2.5">
                    <Avatar
                      name={comment.author_display_name}
                      src={comment.author_avatar_url ?? undefined}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Link
                          to={`/profile/${encodeURIComponent(comment.author_username)}`}
                          className="font-semibold text-[var(--color-text-primary)] hover:underline"
                        >
                          @{comment.author_username}
                        </Link>
                        {comment.author_is_verified && <VerifiedBadge />}
                        <span className="text-[var(--color-text-muted)]">
                          {formatRelativeTime(comment.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-sm text-[var(--color-text-primary)]">
                        {comment.content}
                      </p>
                      <div className="mt-1 flex items-center gap-3 text-xs text-[var(--color-text-muted)]">
                        <button
                          type="button"
                          onClick={() => void handleToggleCommentLike(comment.id)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 hover:text-[var(--color-text-primary)]',
                            comment.liked_by_me && 'text-rose-500',
                          )}
                        >
                          <Heart
                            className={cn('h-3.5 w-3.5', comment.liked_by_me && 'fill-rose-500')}
                            aria-hidden="true"
                          />
                          <span>{comment.likes_count}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setReplyTo(comment)}
                          className="cursor-pointer hover:text-[var(--color-text-primary)]"
                        >
                          Reply
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(comment.id)}
                            className="cursor-pointer text-[var(--color-accent-rose)] hover:underline"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {replies.length > 0 && (
                    <div className="ml-10 flex flex-col gap-2 border-l border-[var(--color-border-subtle)] pl-3">
                      {replies.map((reply) => {
                        const canDeleteReply = Boolean(user && user.id === reply.user_id);
                        return (
                          <div key={reply.id} className="flex gap-2">
                            <Avatar
                              name={reply.author_display_name}
                              src={reply.author_avatar_url ?? undefined}
                              size="xs"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1 text-xs">
                                <span className="font-semibold text-[var(--color-text-primary)]">
                                  @{reply.author_username}
                                </span>
                                <span className="text-[var(--color-text-muted)]">
                                  {formatRelativeTime(reply.created_at)}
                                </span>
                              </div>
                              <p className="mt-0.5 break-words text-xs text-[var(--color-text-primary)]">
                                {reply.content}
                              </p>
                              <div className="mt-1 flex items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleCommentLike(reply.id)}
                                  className={cn(
                                    'inline-flex cursor-pointer items-center gap-1',
                                    reply.liked_by_me && 'text-rose-500',
                                  )}
                                >
                                  <Heart
                                    className={cn(
                                      'h-3 w-3',
                                      reply.liked_by_me && 'fill-rose-500',
                                    )}
                                    aria-hidden="true"
                                  />
                                  <span>{reply.likes_count}</span>
                                </button>
                                {canDeleteReply && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(reply.id)}
                                    className="cursor-pointer text-[var(--color-accent-rose)]"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Related Videos Rail (only rendered when real rows exist) */}
      {related.length > 0 && (
        <section aria-label="Related videos" className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            More Videos &amp; Reels
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {related.map((item) => (
              <Link
                key={item.id}
                to={item.kind === 'reel' ? `/reels?id=${item.id}` : `/video/${item.id}`}
                className="group cs-surface flex flex-col overflow-hidden rounded-[var(--radius-lg)] text-inherit no-underline transition-shadow hover:shadow-[var(--shadow-md)]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  {item.thumbnail_url ? (
                    <img
                      src={item.thumbnail_url}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/50">
                      <Film className="h-7 w-7" aria-hidden="true" />
                    </div>
                  )}
                  {item.duration_sec > 0 && (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {formatDuration(item.duration_sec)}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1 p-3">
                  <p className="line-clamp-2 text-xs font-semibold text-[var(--color-text-primary)]">
                    {item.title}
                  </p>
                  <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                    @{item.author_username} • {formatCompactCount(item.views_count)} views
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Share-to-Message Dialog */}
      <ShareToMessageDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        shareUrl={video.kind === 'reel' ? `/reels?id=${video.id}` : `/video/${video.id}`}
        shareTitle={video.title}
        shareKind={video.kind}
        onShared={(channel) => void handleShared(channel)}
      />

      {/* Report Video Dialog */}
      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report Video"
        description="Help keep CrowdSolve safe and constructive."
        size="sm"
      >
        <form onSubmit={(e) => void handleSubmitReport(e)} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-[var(--color-text-primary)]">
            <span>Reason</span>
            <input
              type="text"
              required
              minLength={5}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="e.g. Spam, misleading, or unsafe content"
              className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm font-normal text-[var(--color-text-primary)]"
            />
          </label>
          <Textarea
            label="Details (optional)"
            rows={3}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Share any context that helps moderators review quickly."
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={submittingReport}
              disabled={reportReason.trim().length < 5}
            >
              Submit Report
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Video Confirmation */}
      <ConfirmationDialog
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete video?"
        description="This permanently removes your video and its stored media files."
        confirmLabel="Delete Video"
        destructive
      />
    </div>
  );
}
