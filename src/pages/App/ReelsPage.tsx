import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Eye,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Send,
  Settings2,
  Trash2,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  engagementService,
  reportService,
  videoService,
  type VideoCommentItem,
  type VideoFeedItem,
  type VideoFeedMode,
} from '@/services';
import type { ReportTargetType } from '@/services/reportService';
import { useAuth } from '@/hooks/useAuth';
import {
  Avatar,
  Button,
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

interface ReelFilterChip {
  id: string;
  label: string;
  mode: VideoFeedMode;
  category: string | null;
}

const REEL_FILTER_CHIPS: readonly ReelFilterChip[] = [
  { id: 'for_you', label: 'For You', mode: 'for_you', category: null },
  { id: 'following', label: 'Following', mode: 'following', category: null },
  { id: 'trending', label: 'Trending', mode: 'trending', category: null },
  { id: 'educational', label: 'Educational', mode: 'for_you', category: 'educational' },
  { id: 'technology', label: 'Technology', mode: 'for_you', category: 'technology' },
  { id: 'business', label: 'Business', mode: 'for_you', category: 'business' },
  { id: 'entertainment', label: 'Entertainment', mode: 'for_you', category: 'entertainment' },
  { id: 'gaming', label: 'Gaming', mode: 'for_you', category: 'gaming' },
  { id: 'creativity', label: 'Creativity', mode: 'for_you', category: 'creativity' },
  {
    id: 'problems-solutions',
    label: 'Problems & Solutions',
    mode: 'for_you',
    category: 'problems-solutions',
  },
] as const;

const PAGE_SIZE = 8;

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

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface ReelSlideProps {
  reel: VideoFeedItem;
  isActive: boolean;
  isNear: boolean;
  muted: boolean;
  onToggleMute: () => void;
  sessionKey: string;
  currentUserId: string | null;
  onToggleLike: (reelId: string) => void;
  onForceLike: (reelId: string) => void;
  onToggleSave: (reelId: string) => void;
  onToggleFollow: (authorId: string) => void;
  onOpenComments: (reel: VideoFeedItem) => void;
  onOpenShare: (reel: VideoFeedItem) => void;
  onOpenReport: (reel: VideoFeedItem) => void;
  onRequestDelete: (reel: VideoFeedItem) => void;
  onViewRecorded: (reelId: string, newViewsCount: number) => void;
}

function ReelSlide({
  reel,
  isActive,
  isNear,
  muted,
  onToggleMute,
  sessionKey,
  currentUserId,
  onToggleLike,
  onForceLike,
  onToggleSave,
  onToggleFollow,
  onOpenComments,
  onOpenShare,
  onOpenReport,
  onRequestDelete,
  onViewRecorded,
}: ReelSlideProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const watchAccumRef = useRef(0);
  const lastTimeTickRef = useRef(0);
  const viewRecordedRef = useRef(false);
  const completedSentRef = useRef(false);

  const [pausedByUser, setPausedByUser] = useState(false);
  const [showPlayPulse, setShowPlayPulse] = useState<'play' | 'pause' | null>(null);
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Math.max(0, reel.duration_sec || 0));
  const [menuOpen, setMenuOpen] = useState(false);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [selectedQualityUrl, setSelectedQualityUrl] = useState<string | null>(null);
  const [expandedDesc, setExpandedDesc] = useState(false);

  const qualityOptions = useMemo(
    () => parseQualityVariants(reel.quality_variants, reel.video_url),
    [reel.quality_variants, reel.video_url],
  );
  const activeSrc = selectedQualityUrl ?? reel.video_url ?? undefined;
  const isOwner = Boolean(currentUserId && currentUserId === reel.user_id);

  // Sync play/pause based on active visibility & user pause state
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (isActive && !pausedByUser) {
      el.muted = muted;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay might be blocked if unmuted before interaction
        });
      }
    } else {
      el.pause();
    }
  }, [isActive, pausedByUser, muted, activeSrc]);

  // Reset user pause and tick ref when scrolled away
  useEffect(() => {
    if (!isActive) {
      const t = window.setTimeout(() => {
        setPausedByUser(false);
        setMenuOpen(false);
        setQualityMenuOpen(false);
      }, 0);
      lastTimeTickRef.current = 0;
      return () => window.clearTimeout(t);
    }
  }, [isActive]);

  // Cleanup tap timeout on unmount
  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
    };
  }, []);

  const maybeRecordQualifiedView = useCallback(
    async (completed: boolean) => {
      if (viewRecordedRef.current && (!completed || completedSentRef.current)) return;
      const watchSec = Math.max(watchAccumRef.current, completed ? Math.max(3, duration) : 0);
      if (watchSec < 3 && !completed) return;

      if (completed) {
        completedSentRef.current = true;
      }
      viewRecordedRef.current = true;

      const res = await videoService.recordView(reel.id, sessionKey, watchSec, completed);
      if (res.ok && res.data.views_count >= 0) {
        onViewRecorded(reel.id, res.data.views_count);
      }
    },
    [reel.id, sessionKey, duration, onViewRecorded],
  );

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const nowTime = el.currentTime;
    const prevTick = lastTimeTickRef.current;
    if (prevTick > 0 && nowTime > prevTick && nowTime - prevTick < 1.5) {
      watchAccumRef.current += nowTime - prevTick;
    }
    lastTimeTickRef.current = nowTime;
    setCurrentTime(nowTime);

    if (
      reel.trim_end_sec !== null &&
      reel.trim_end_sec > reel.trim_start_sec &&
      nowTime >= reel.trim_end_sec
    ) {
      if (!completedSentRef.current) {
        void maybeRecordQualifiedView(true);
      }
      el.currentTime = reel.trim_start_sec;
      return;
    }

    if (!viewRecordedRef.current && watchAccumRef.current >= 3) {
      void maybeRecordQualifiedView(false);
    }
  };

  const handleEnded = () => {
    void maybeRecordQualifiedView(true);
    const el = videoRef.current;
    if (el && isActive && !pausedByUser) {
      el.currentTime = reel.trim_start_sec > 0 ? reel.trim_start_sec : 0;
      void el.play().catch(() => undefined);
    }
  };

  const triggerPlayPulse = (state: 'play' | 'pause') => {
    setShowPlayPulse(state);
    window.setTimeout(() => {
      setShowPlayPulse((curr) => (curr === state ? null : curr));
    }, 550);
  };

  const togglePlayPause = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      setPausedByUser(false);
      void el.play().catch(() => undefined);
      triggerPlayPulse('play');
    } else {
      setPausedByUser(true);
      el.pause();
      triggerPlayPulse('pause');
    }
  };

  const handleSurfaceClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input, [data-reel-control]')) {
      return;
    }
    const now = Date.now();
    const diff = now - lastTapRef.current;
    lastTapRef.current = now;

    if (diff < 280) {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      setHeartBurstKey((k) => k + 1);
      onForceLike(reel.id);
      return;
    }

    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      togglePlayPause();
    }, 240);
  };

  const handleScrub = (nextTime: number) => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(nextTime)) return;
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
    lastTimeTickRef.current = nextTime;
  };

  const handleSelectQuality = (url: string) => {
    const el = videoRef.current;
    const savedTime = el?.currentTime ?? 0;
    setSelectedQualityUrl(url);
    setQualityMenuOpen(false);
    window.setTimeout(() => {
      const updated = videoRef.current;
      if (updated) {
        updated.currentTime = savedTime;
        if (isActive && !pausedByUser) {
          void updated.play().catch(() => undefined);
        }
      }
    }, 60);
  };

  const progressMax = Math.max(duration, 0.1);
  const progressPct = Math.min(100, Math.max(0, (currentTime / progressMax) * 100));

  return (
    <article
      className="relative flex h-full w-full snap-start snap-always items-center justify-center bg-black"
      aria-label={`Reel by ${reel.author_display_name}: ${reel.title}`}
    >
      <div
        onClick={handleSurfaceClick}
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black sm:mx-auto sm:aspect-[9/16] sm:h-[calc(100%-24px)] sm:w-auto sm:max-w-[460px] sm:rounded-[24px] sm:shadow-2xl"
      >
        {activeSrc ? (
          <video
            ref={videoRef}
            src={isNear ? activeSrc : undefined}
            poster={reel.thumbnail_url ?? undefined}
            preload={isNear ? 'auto' : 'none'}
            playsInline
            muted={muted}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (Number.isFinite(el.duration) && el.duration > 0) {
                setDuration(el.duration);
              }
              if (reel.trim_start_sec > 0 && el.currentTime < reel.trim_start_sec) {
                el.currentTime = reel.trim_start_sec;
              }
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-900 p-6 text-center text-white/80">
            <Clapperboard className="mb-3 h-10 w-10 opacity-70" aria-hidden="true" />
            <p className="text-sm font-medium">Video stream unavailable</p>
          </div>
        )}

        {/* Bottom gradient for crisp overlay legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        />
        {/* Top subtle gradient for category bar legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent"
        />

        {/* Double-tap spring heart burst */}
        <AnimatePresence>
          {heartBurstKey > 0 && (
            <motion.div
              key={heartBurstKey}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1.25, opacity: 1 }}
              exit={{ scale: 1.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              aria-hidden="true"
            >
              <Heart className="h-24 w-24 fill-rose-500 text-rose-500 drop-shadow-[0_12px_28px_rgba(244,63,94,0.55)]" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tap play/pause transient indicator */}
        <AnimatePresence>
          {showPlayPulse && (
            <motion.div
              key={showPlayPulse}
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              aria-hidden="true"
            >
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md">
                {showPlayPulse === 'play' ? (
                  <Play className="ml-1 h-8 w-8 fill-white" />
                ) : (
                  <Pause className="h-8 w-8 fill-white" />
                )}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top-right mute & quality controls */}
        <div
          data-reel-control
          className="absolute right-3 top-14 z-20 flex items-center gap-2 sm:top-4"
        >
          {qualityOptions.length > 1 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setQualityMenuOpen((v) => !v)}
                aria-label="Select video quality"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
              </button>
              {qualityMenuOpen && (
                <div className="absolute right-0 mt-1.5 min-w-[110px] rounded-[var(--radius-md)] border border-white/15 bg-neutral-900/95 p-1 text-white shadow-xl backdrop-blur-md">
                  {qualityOptions.map((opt) => {
                    const active = (selectedQualityUrl ?? reel.video_url) === opt.url;
                    return (
                      <button
                        key={opt.url}
                        type="button"
                        onClick={() => handleSelectQuality(opt.url)}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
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
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute reel' : 'Mute reel'}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65"
          >
            {muted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Right vertical action rail */}
        <div
          data-reel-control
          className="absolute bottom-[calc(98px+env(safe-area-inset-bottom,0px))] right-2.5 z-20 flex flex-col items-center gap-3 sm:bottom-16 sm:right-3"
        >
          <button
            type="button"
            onClick={() => onToggleLike(reel.id)}
            aria-label={reel.liked_by_me ? 'Unlike reel' : 'Like reel'}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 text-white"
          >
            <span
              className={cn(
                'inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition-transform active:scale-90',
                reel.liked_by_me && 'bg-rose-500/25 text-rose-400',
              )}
            >
              <Heart
                className={cn('h-5 w-5', reel.liked_by_me && 'fill-rose-500 text-rose-500')}
                aria-hidden="true"
              />
            </span>
            <span className="text-[11px] font-semibold drop-shadow">
              {formatCompactCount(reel.likes_count)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(reel)}
            aria-label={`Comments (${reel.comments_count})`}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 text-white"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition-transform active:scale-90">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold drop-shadow">
              {formatCompactCount(reel.comments_count)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(reel)}
            aria-label="Share reel"
            className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 text-white"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition-transform active:scale-90">
              <Send className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold drop-shadow">
              {formatCompactCount(reel.shares_count)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(reel.id)}
            aria-label={reel.saved_by_me ? 'Remove from saved' : 'Save reel'}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 text-white"
          >
            <span
              className={cn(
                'inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-md transition-transform active:scale-90',
                reel.saved_by_me && 'bg-amber-400/25 text-amber-300',
              )}
            >
              <Bookmark
                className={cn('h-5 w-5', reel.saved_by_me && 'fill-amber-400 text-amber-400')}
                aria-hidden="true"
              />
            </span>
            <span className="text-[11px] font-semibold drop-shadow">
              {reel.saved_by_me ? 'Saved' : 'Save'}
            </span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More reel options"
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-colors hover:bg-black/60"
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div className="absolute bottom-12 right-0 min-w-[152px] rounded-[var(--radius-md)] border border-white/15 bg-neutral-900/95 p-1 text-white shadow-xl backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenReport(reel);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-xs font-medium text-white/90 hover:bg-white/10"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report reel</span>
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRequestDelete(reel);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-xs font-medium text-rose-400 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete reel</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom metadata overlay */}
        <div
          data-reel-control
          className="absolute inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom,0px))] z-10 flex max-w-[calc(100%-68px)] flex-col gap-2 px-4 sm:bottom-6 sm:max-w-[calc(100%-74px)]"
        >
          {/* Creator row */}
          <div className="flex items-center gap-2.5">
            <Link
              to={`/profile/${encodeURIComponent(reel.author_username)}`}
              className="flex min-w-0 items-center gap-2 text-white no-underline"
            >
              <Avatar
                name={reel.author_display_name}
                src={reel.author_avatar_url ?? undefined}
                size="sm"
                className="ring-2 ring-white/40"
              />
              <span className="flex min-w-0 items-center gap-1 text-sm font-semibold drop-shadow">
                <span className="truncate">@{reel.author_username}</span>
                {reel.author_is_verified && <VerifiedBadge />}
              </span>
            </Link>

            {!isOwner && (
              <button
                type="button"
                onClick={() => onToggleFollow(reel.user_id)}
                className={cn(
                  'inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors',
                  reel.is_following
                    ? 'bg-white/20 text-white backdrop-blur-md hover:bg-white/30'
                    : 'bg-white text-neutral-950 hover:bg-white/90',
                )}
              >
                {reel.is_following ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Follow</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Title & Description */}
          <div className="text-white drop-shadow">
            <h2 className="text-sm font-semibold leading-snug">{reel.title}</h2>
            {reel.description && (
              <p
                onClick={() => setExpandedDesc((v) => !v)}
                className={cn(
                  'mt-0.5 cursor-pointer text-xs leading-relaxed text-white/85',
                  !expandedDesc && 'line-clamp-2',
                )}
              >
                {reel.description}
              </p>
            )}
          </div>

          {/* Hashtags */}
          {reel.hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {reel.hashtags.slice(0, 5).map((tag) => (
                <Link
                  key={tag}
                  to={`/search?q=${encodeURIComponent(`#${tag}`)}`}
                  className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {/* Views & time */}
          <div className="flex items-center gap-3 text-[11px] font-medium text-white/75">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{formatCompactCount(reel.views_count)} views</span>
            </span>
            <span>{formatSeconds(currentTime)} / {formatSeconds(duration)}</span>
            {reel.created_at && <span>{formatRelativeTime(reel.created_at)}</span>}
          </div>
        </div>

        {/* Scrubbable progress bar */}
        <div
          data-reel-control
          className="absolute inset-x-0 bottom-[calc(74px+env(safe-area-inset-bottom,0px))] z-20 px-2 sm:bottom-0 sm:px-0"
        >
          <div className="relative flex h-6 items-center">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/25 sm:rounded-none">
              <div
                className="h-full bg-white transition-[width] duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={progressMax}
              step={0.1}
              value={Math.min(currentTime, progressMax)}
              onChange={(e) => handleScrub(Number(e.target.value))}
              aria-label="Seek reel playback position"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        </div>
      </div>
    </article>
  );
}

export function ReelsPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const deepLinkedId = searchParams.get('id');

  const [selectedChipId, setSelectedChipId] = useState('for_you');
  const [reels, setReels] = useState<VideoFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);

  const [sessionKey] = useState<string>(() => getOrCreateViewSessionKey());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const deepLinkAppliedRef = useRef<string | null>(null);

  // Comment drawer state
  const [commentReel, setCommentReel] = useState<VideoFeedItem | null>(null);
  const [comments, setComments] = useState<VideoCommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [replyTo, setReplyTo] = useState<VideoCommentItem | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  // Share, report, delete dialogs
  const [shareReel, setShareReel] = useState<VideoFeedItem | null>(null);
  const [reportReel, setReportReel] = useState<VideoFeedItem | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VideoFeedItem | null>(null);

  const activeChip = useMemo(
    () => REEL_FILTER_CHIPS.find((c) => c.id === selectedChipId) ?? REEL_FILTER_CHIPS[0],
    [selectedChipId],
  );

  const loadFeed = useCallback(
    async (reset: boolean, currentCount = 0, existingIds: string[] = []) => {
      if (reset) {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      const chip = activeChip ?? { mode: 'for_you' as VideoFeedMode, category: null };
      const res = await videoService.getReelsFeed({
        mode: chip.mode,
        category: chip.category,
        limit: PAGE_SIZE,
        offset: reset ? 0 : currentCount,
        excludeIds: reset ? [] : existingIds.slice(0, 40),
      });

      if (!res.ok) {
        if (reset) {
          setReels([]);
          setError(res.error.message);
        }
        setHasMore(false);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      let nextRows = res.data;
      if (reset && deepLinkedId && deepLinkAppliedRef.current !== deepLinkedId) {
        deepLinkAppliedRef.current = deepLinkedId;
        const alreadyIn = nextRows.findIndex((r) => r.id === deepLinkedId);
        if (alreadyIn > 0) {
          const picked = nextRows[alreadyIn];
          if (picked) {
            nextRows = [picked, ...nextRows.filter((r) => r.id !== deepLinkedId)];
          }
        } else if (alreadyIn === -1) {
          const singleRes = await videoService.getVideoById(deepLinkedId);
          if (singleRes.ok) {
            nextRows = [singleRes.data, ...nextRows];
          }
        }
      }

      if (reset) {
        setReels(nextRows);
        setActiveIndex(0);
        if (containerRef.current) containerRef.current.scrollTop = 0;
      } else {
        setReels((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...nextRows.filter((r) => !seen.has(r.id))];
        });
      }

      setHasMore(res.data.length >= PAGE_SIZE);
      setLoading(false);
      setLoadingMore(false);
    },
    [activeChip, deepLinkedId],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadFeed(true);
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadFeed]);

  // IntersectionObserver for active reel detection
  useEffect(() => {
    const root = containerRef.current;
    if (!root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idxAttr = entry.target.getAttribute('data-reel-index');
            const parsed = idxAttr ? Number(idxAttr) : -1;
            if (Number.isInteger(parsed) && parsed >= 0) {
              bestRatio = entry.intersectionRatio;
              bestIdx = parsed;
            }
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.55) {
          setActiveIndex(bestIdx);
        }
      },
      { root, threshold: [0.55, 0.75, 0.9] },
    );

    for (let i = 0; i < reels.length; i += 1) {
      const node = slideRefs.current[i];
      if (node) observer.observe(node);
    }

    return () => observer.disconnect();
  }, [reels.length]);

  // Infinite pagination when approaching end of loaded reels
  useEffect(() => {
    if (
      !loading &&
      !loadingMore &&
      hasMore &&
      reels.length > 0 &&
      activeIndex >= reels.length - 2
    ) {
      const t = window.setTimeout(() => {
        void loadFeed(
          false,
          reels.length,
          reels.map((r) => r.id),
        );
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [activeIndex, reels, hasMore, loading, loadingMore, loadFeed]);

  const scrollToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(idx, reels.length - 1));
      const target = slideRefs.current[clamped];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [reels.length],
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || commentReel || shareReel || reportReel) return;
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToIndex, commentReel, shareReel, reportReel]);

  const handleToggleLike = useCallback(
    async (reelId: string) => {
      if (!user) {
        push({ variant: 'info', title: 'Sign in to like reels' });
        return;
      }
      const res = await videoService.toggleLike(reelId);
      if (!res.ok) {
        push({ variant: 'error', title: res.error.message });
        return;
      }
      setReels((prev) =>
        prev.map((r) =>
          r.id === reelId
            ? { ...r, liked_by_me: res.data.liked, likes_count: res.data.likes_count }
            : r,
        ),
      );
    },
    [user, push],
  );

  const handleForceLike = useCallback(
    (reelId: string) => {
      const target = reels.find((r) => r.id === reelId);
      if (target && !target.liked_by_me) {
        void handleToggleLike(reelId);
      }
    },
    [reels, handleToggleLike],
  );

  const handleToggleSave = useCallback(
    async (reelId: string) => {
      if (!user) {
        push({ variant: 'info', title: 'Sign in to save reels' });
        return;
      }
      const res = await videoService.toggleSave(reelId);
      if (!res.ok) {
        push({ variant: 'error', title: res.error.message });
        return;
      }
      setReels((prev) =>
        prev.map((r) =>
          r.id === reelId
            ? { ...r, saved_by_me: res.data.saved, saves_count: res.data.saves_count }
            : r,
        ),
      );
      push({ variant: 'success', title: res.data.saved ? 'Saved reel' : 'Removed from saved' });
    },
    [user, push],
  );

  const handleToggleFollow = useCallback(
    async (authorId: string) => {
      if (!user) {
        push({ variant: 'info', title: 'Sign in to follow creators' });
        return;
      }
      const res = await engagementService.toggleFollowUser(authorId);
      if (!res.ok) {
        push({ variant: 'error', title: res.error.message });
        return;
      }
      setReels((prev) =>
        prev.map((r) =>
          r.user_id === authorId ? { ...r, is_following: res.data.following } : r,
        ),
      );
    },
    [user, push],
  );

  const handleViewRecorded = useCallback((reelId: string, newViewsCount: number) => {
    setReels((prev) =>
      prev.map((r) => (r.id === reelId ? { ...r, views_count: newViewsCount } : r)),
    );
  }, []);

  // Load comments & subscribe via Realtime when drawer is open
  const loadComments = useCallback(async (videoId: string) => {
    setCommentsLoading(true);
    const res = await videoService.listComments(videoId, 80);
    if (res.ok) {
      setComments(res.data);
    } else {
      setComments([]);
    }
    setCommentsLoading(false);
  }, []);

  useEffect(() => {
    if (!commentReel) return;
    const videoId = commentReel.id;
    const t = window.setTimeout(() => {
      void loadComments(videoId);
    }, 0);
    const unsub = videoService.subscribeToVideoComments(videoId, () => {
      void loadComments(videoId);
    });
    return () => {
      window.clearTimeout(t);
      unsub();
    };
  }, [commentReel, loadComments]);

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentReel || submittingComment) return;
    if (!user) {
      push({ variant: 'info', title: 'Sign in to comment' });
      return;
    }
    const text = commentBody.trim();
    if (!text) return;

    setSubmittingComment(true);
    const res = await videoService.addComment(commentReel.id, text, replyTo?.id ?? null);
    setSubmittingComment(false);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setComments((prev) =>
      prev.some((c) => c.id === res.data.id) ? prev : [...prev, res.data],
    );
    setReels((prev) =>
      prev.map((r) =>
        r.id === commentReel.id ? { ...r, comments_count: r.comments_count + 1 } : r,
      ),
    );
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
    if (!commentReel) return;
    const res = await videoService.deleteComment(commentId);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_comment_id !== commentId));
    setReels((prev) =>
      prev.map((r) =>
        r.id === commentReel.id
          ? { ...r, comments_count: Math.max(0, r.comments_count - 1) }
          : r,
      ),
    );
  };

  const handleShared = async (channel: 'dm' | 'copy' | 'native') => {
    if (!shareReel) return;
    const res = await videoService.recordShare(shareReel.id, channel);
    if (res.ok) {
      setReels((prev) =>
        prev.map((r) =>
          r.id === shareReel.id ? { ...r, shares_count: res.data.shares_count } : r,
        ),
      );
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportReel || submittingReport) return;
    setSubmittingReport(true);
    const res = await reportService.submitReport({
      targetType: 'video' as ReportTargetType,
      targetId: reportReel.id,
      reason: reportReason,
      details: reportDetails,
    });
    setSubmittingReport(false);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Report submitted for review' });
    setReportReel(null);
    setReportReason('');
    setReportDetails('');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    const res = await videoService.deleteVideo(targetId);
    if (!res.ok) {
      push({ variant: 'error', title: res.error.message });
      return;
    }
    setReels((prev) => prev.filter((r) => r.id !== targetId));
    push({ variant: 'success', title: 'Reel deleted' });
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

  return (
    <div className="relative h-[calc(100dvh-60px)] w-full overflow-hidden bg-black">
      {/* Scrollable category pills at top */}
      <nav
        aria-label="Reels categories"
        className="no-scrollbar absolute inset-x-0 top-0 z-30 flex items-center gap-1.5 overflow-x-auto px-3 pb-2 pt-[calc(10px+env(safe-area-inset-top,0px))] sm:justify-center sm:px-6"
      >
        {REEL_FILTER_CHIPS.map((chip) => {
          const active = chip.id === selectedChipId;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setSelectedChipId(chip.id)}
              aria-pressed={active}
              className={cn(
                'inline-flex min-h-[36px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors backdrop-blur-md',
                active
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'bg-black/45 text-white/90 hover:bg-black/65',
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </nav>

      {/* Desktop prev/next controls */}
      {reels.length > 1 && (
        <div className="fixed right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-2 lg:flex">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => scrollToIndex(activeIndex - 1)}
            aria-label="Previous reel"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronUp className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= reels.length - 1}
            onClick={() => scrollToIndex(activeIndex + 1)}
            aria-label="Next reel"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Feed Content */}
      {loading ? (
        <div className="flex h-full w-full items-center justify-center p-6">
          <Skeleton className="h-[80%] w-full max-w-[420px] rounded-[24px] bg-white/10" />
        </div>
      ) : error ? (
        <div className="flex h-full w-full items-center justify-center px-4">
          <EmptyState
            icon={<Clapperboard className="h-6 w-6" aria-hidden="true" />}
            title="Unable to load Reels"
            description={error}
            action={
              <Button variant="primary" size="md" onClick={() => void loadFeed(true)}>
                Retry
              </Button>
            }
            className="max-w-md border-white/15 bg-neutral-900 text-white"
          />
        </div>
      ) : reels.length === 0 ? (
        <div className="flex h-full w-full items-center justify-center px-4 pb-20 sm:pb-6">
          <EmptyState
            icon={<Clapperboard className="h-6 w-6" aria-hidden="true" />}
            title="No reels here yet"
            description={
              selectedChipId === 'following'
                ? 'Follow creators or switch back to For You to discover short videos.'
                : 'Be the first to share a quick vertical tip, walkthrough, or idea with CrowdSolve.'
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link
                  to="/create-reel"
                  className="cs-btn-primary inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-5 text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Reel</span>
                </Link>
                {selectedChipId !== 'for_you' && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setSelectedChipId('for_you')}
                    className="min-h-[44px] rounded-full"
                  >
                    Browse For You
                  </Button>
                )}
              </div>
            }
            className="max-w-md"
          />
        </div>
      ) : (
        <div
          ref={containerRef}
          className="no-scrollbar h-full w-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain"
        >
          {reels.map((reel, index) => (
            <div
              key={reel.id}
              ref={(node) => {
                slideRefs.current[index] = node;
              }}
              data-reel-index={index}
              className="h-full w-full snap-start snap-always"
            >
              <ReelSlide
                reel={reel}
                isActive={index === activeIndex}
                isNear={Math.abs(index - activeIndex) <= 1}
                muted={muted}
                onToggleMute={() => setMuted((prev) => !prev)}
                sessionKey={sessionKey}
                currentUserId={user?.id ?? null}
                onToggleLike={(id) => void handleToggleLike(id)}
                onForceLike={handleForceLike}
                onToggleSave={(id) => void handleToggleSave(id)}
                onToggleFollow={(authorId) => void handleToggleFollow(authorId)}
                onOpenComments={(item) => {
                  setCommentReel(item);
                  setReplyTo(null);
                  setCommentBody('');
                }}
                onOpenShare={(item) => setShareReel(item)}
                onOpenReport={(item) => {
                  setReportReel(item);
                  setReportReason('');
                  setReportDetails('');
                }}
                onRequestDelete={(item) => setDeleteTarget(item)}
                onViewRecorded={handleViewRecorded}
              />
            </div>
          ))}
        </div>
      )}

      {/* Threaded Comments Drawer */}
      <Dialog
        open={Boolean(commentReel)}
        onClose={() => {
          setCommentReel(null);
          setReplyTo(null);
          setCommentBody('');
        }}
        title={commentReel ? `Comments (${commentReel.comments_count})` : 'Comments'}
        size="md"
      >
        <div className="flex flex-col gap-4">
          <div className="flex max-h-[45dvh] flex-col gap-3 overflow-y-auto pr-1">
            {commentsLoading ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
                <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
              </div>
            ) : topComments.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--color-text-muted)]">
                No comments yet. Start the conversation!
              </p>
            ) : (
              topComments.map((comment) => {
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
                      <div className="ml-9 flex flex-col gap-2 border-l border-[var(--color-border-subtle)] pl-3">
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
              })
            )}
          </div>

          <form onSubmit={(e) => void handleAddComment(e)} className="flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-3">
            {replyTo && (
              <div className="flex items-center justify-between rounded-md bg-[var(--color-bg-ice)] px-2.5 py-1.5 text-xs text-[var(--color-text-secondary)]">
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
                placeholder={user ? 'Add a comment...' : 'Sign in to comment...'}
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
        </div>
      </Dialog>

      {/* Share-to-Message Dialog */}
      {shareReel && (
        <ShareToMessageDialog
          open={Boolean(shareReel)}
          onClose={() => setShareReel(null)}
          shareUrl={`/reels?id=${shareReel.id}`}
          shareTitle={shareReel.title}
          shareKind="reel"
          onShared={(channel) => void handleShared(channel)}
        />
      )}

      {/* Report Reel Dialog */}
      <Dialog
        open={Boolean(reportReel)}
        onClose={() => setReportReel(null)}
        title="Report Reel"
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
            <Button variant="ghost" size="sm" onClick={() => setReportReel(null)}>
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

      {/* Delete Own Reel Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete reel?"
        description="This permanently removes your reel and its stored media files."
        confirmLabel="Delete Reel"
        destructive
      />
    </div>
  );
}
