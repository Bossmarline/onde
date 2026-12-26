import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, X } from 'lucide-react';
import { storyService, type StoryGroup } from '@/services';
import { Avatar, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';
import { VerifiedBadge } from './VerifiedBadge';

export interface StoryViewerModalProps {
  groups: StoryGroup[];
  initialGroupIndex: number | null;
  onClose: () => void;
}

const REACTION_OPTIONS = ['👍', '💡', '🔥', '❤️'] as const;

export function StoryViewerModal({ groups, initialGroupIndex, onClose }: StoryViewerModalProps) {
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex ?? 0);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [lastInitial, setLastInitial] = useState(initialGroupIndex);
  const { push } = useToast();

  if (initialGroupIndex !== lastInitial) {
    setLastInitial(initialGroupIndex);
    if (initialGroupIndex !== null) {
      setGroupIdx(initialGroupIndex);
      setStoryIdx(0);
      setProgress(0);
    }
  }

  const isOpen = initialGroupIndex !== null && groups.length > 0;
  const activeGroup = isOpen ? groups[groupIdx] : undefined;
  const activeStory = activeGroup?.stories[storyIdx];

  const goNext = useCallback(() => {
    if (!activeGroup) return;
    setProgress(0);
    if (storyIdx < activeGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
    } else {
      onClose();
    }
  }, [activeGroup, storyIdx, groupIdx, groups.length, onClose]);

  const goPrev = useCallback(() => {
    setProgress(0);
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, (prevGroup?.stories.length ?? 1) - 1));
    }
  }, [storyIdx, groupIdx, groups]);

  // Record view
  useEffect(() => {
    if (isOpen && activeStory) {
      void storyService.recordView(activeStory.id);
    }
  }, [isOpen, activeStory]);

  // Auto-advance timer
  useEffect(() => {
    if (!isOpen || !activeStory || paused) return;
    const durationMs = Math.max(activeStory.duration_sec || 6, 3) * 1000;
    const stepMs = 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / durationMs) * 100;
        if (next >= 100) {
          goNext();
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isOpen, activeStory, paused, goNext]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, goNext, goPrev]);

  if (!isOpen || !activeGroup || !activeStory) return null;

  const handleReact = async (emoji: string) => {
    const res = await storyService.reactToStory(activeStory.id, emoji);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not react', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Reacted ${emoji}`, description: 'Sent to creator.' });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${activeGroup.author_display_name}`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/92 p-0 backdrop-blur-md sm:p-4"
    >
      <div
        className="relative flex h-full w-full max-w-[440px] flex-col overflow-hidden bg-slate-900 sm:h-[min(90dvh,780px)] sm:rounded-3xl sm:shadow-2xl"
        onMouseDown={() => setPaused(true)}
        onMouseUp={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        {/* Segmented Progress Indicators */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1">
          {activeGroup.stories.map((s, idx) => (
            <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full bg-white transition-[width] duration-100 ease-linear"
                style={{
                  width: idx < storyIdx ? '100%' : idx === storyIdx ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute inset-x-3 top-6 z-20 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              name={activeGroup.author_display_name}
              src={activeGroup.author_avatar_url ?? undefined}
              size="sm"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-sm font-semibold text-white">
                {activeGroup.author_username}
                {activeGroup.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
              </p>
              <p className="text-[11px] text-white/75">{formatRelativeTime(activeStory.created_at)}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close story viewer"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Media */}
        <div className="relative flex flex-1 items-center justify-center bg-black">
          {activeStory.media_type === 'video' && activeStory.media_url ? (
            <video
              key={activeStory.id}
              src={activeStory.media_url}
              poster={activeStory.thumbnail_url ?? undefined}
              autoPlay
              playsInline
              muted={false}
              className="h-full w-full object-contain"
              onEnded={goNext}
            />
          ) : activeStory.media_url ? (
            <img
              key={activeStory.id}
              src={activeStory.media_url}
              alt={activeStory.caption ?? `Story by ${activeGroup.author_display_name}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <p className="text-sm text-white/70">Media unavailable</p>
          )}

          {/* Tap zones */}
          <button
            type="button"
            aria-label="Previous story"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="absolute inset-y-16 left-0 w-1/3 cursor-pointer"
          />
          <button
            type="button"
            aria-label="Next story"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="absolute inset-y-16 right-0 w-1/3 cursor-pointer"
          />
        </div>

        {/* Footer Caption + Reactions */}
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
          {activeStory.caption && (
            <p className="mb-3 text-sm leading-relaxed text-white">{activeStory.caption}</p>
          )}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {REACTION_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void handleReact(emoji)}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/15 text-base backdrop-blur transition-transform hover:scale-110 hover:bg-white/25"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleReact('❤️')}
              aria-label="Like story"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-rose-500/80"
            >
              <Heart className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop side chevrons */}
        <button
          type="button"
          aria-label="Previous"
          onClick={goPrev}
          className="hidden sm:inline-flex absolute left-2 top-1/2 z-20 h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Next"
          onClick={goNext}
          className="hidden sm:inline-flex absolute right-2 top-1/2 z-20 h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
