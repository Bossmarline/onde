import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getPublicMediaUrl, type PostMediaRecord } from '@/services';

export interface MediaLightboxProps {
  media: PostMediaRecord[];
  initialIndex: number | null;
  onClose: () => void;
}

export function MediaLightbox({ media, initialIndex, onClose }: MediaLightboxProps) {
  const [index, setIndex] = useState(initialIndex ?? 0);
  const [lastInitial, setLastInitial] = useState(initialIndex);
  const isOpen = initialIndex !== null && media.length > 0;

  if (initialIndex !== lastInitial) {
    setLastInitial(initialIndex);
    if (initialIndex !== null) setIndex(initialIndex);
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, media.length - 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, media.length, onClose]);

  if (!isOpen) return null;
  const current = media[index];
  if (!current) return null;
  const url = getPublicMediaUrl(current.storage_bucket, current.storage_path);
  const poster = getPublicMediaUrl(current.storage_bucket, current.thumbnail_path);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-md"
    >
      <button
        type="button"
        aria-label="Close media viewer"
        onClick={onClose}
        className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
      >
        <X className="h-5 w-5" />
      </button>

      {media.length > 1 && index > 0 && (
        <button
          type="button"
          aria-label="Previous item"
          onClick={(e) => {
            e.stopPropagation();
            setIndex((i) => Math.max(i - 1, 0));
          }}
          className="absolute left-4 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[90dvh] max-w-[92vw] items-center justify-center">
        {current.media_type === 'video' && url ? (
          <video
            src={url}
            poster={poster ?? undefined}
            controls
            autoPlay
            playsInline
            className="max-h-[85dvh] max-w-full rounded-2xl"
          />
        ) : url ? (
          <img
            src={url}
            alt={current.alt_text ?? 'Post attachment'}
            className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
          />
        ) : null}
      </div>

      {media.length > 1 && index < media.length - 1 && (
        <button
          type="button"
          aria-label="Next item"
          onClick={(e) => {
            e.stopPropagation();
            setIndex((i) => Math.min(i + 1, media.length - 1));
          }}
          className="absolute right-4 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {media.length > 1 && (
        <div className="absolute bottom-5 rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white">
          {index + 1} / {media.length}
        </div>
      )}
    </div>
  );
}
