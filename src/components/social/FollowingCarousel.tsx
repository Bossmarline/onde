import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Heart, MessageCircle, Share2 } from 'lucide-react';
import { getTopicImage } from '@/constants';
import { getPublicMediaUrl, type FeedItem } from '@/services';
import { Avatar } from '@/components/ui';
import { formatRelativeTime, cn } from '@/lib/utilities';
import { VerifiedBadge } from './VerifiedBadge';

export interface FollowingCarouselProps {
  items: FeedItem[];
  onLike?: (item: FeedItem) => void;
  onShare?: (item: FeedItem) => void;
}

export function FollowingCarousel({ items, onLike, onShare }: FollowingCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;

  const slides = items.slice(0, 6);

  const scrollToIndex = (index: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(index, slides.length - 1));
    const width = el.clientWidth;
    el.scrollTo({ left: clamped * width, behavior: 'smooth' });
    setActiveIndex(clamped);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < slides.length) {
      setActiveIndex(idx);
    }
  };

  return (
    <section aria-label="Latest from people you follow" className="relative">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-[24px] shadow-[0_14px_34px_rgba(15,35,75,0.14)]"
      >
        {slides.map((item, idx) => {
          const firstMedia = item.media?.find((m) => m.media_type === 'image' || m.media_type === 'video');
          const bgUrl =
            (firstMedia?.media_type === 'image'
              ? getPublicMediaUrl(firstMedia.storage_bucket, firstMedia.storage_path)
              : getPublicMediaUrl(firstMedia?.storage_bucket ?? 'post-media', firstMedia?.thumbnail_path)) ??
            getTopicImage(item.category_name);

          return (
            <article
              key={item.id}
              className="relative min-w-full snap-center overflow-hidden bg-slate-900"
            >
              <img
                src={bgUrl}
                alt={item.title}
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding="async"
                className="h-[248px] w-full object-cover sm:h-[272px]"
              />
              {/* Crisp dark left/bottom scrim matching reference mockup */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#091324]/88 via-[#0F1F3A]/56 to-transparent"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#091324]/85 via-transparent to-black/15"
              />

              {/* Top row: creator avatar + username + counter pill */}
              <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2">
                <Link
                  to={`/profile/${item.author_username}`}
                  className="inline-flex min-w-0 items-center gap-2 rounded-full pr-2 text-white no-underline hover:opacity-90"
                >
                  <Avatar
                    name={item.author_display_name}
                    src={item.author_avatar_url ?? undefined}
                    size="sm"
                    className="ring-2 ring-white/80"
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 truncate text-[13px] font-semibold">
                      {item.author_username}
                      {item.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                    </span>
                    <span className="block text-[11px] text-white/80">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </span>
                </Link>

                <span className="rounded-full bg-black/45 px-2.5 py-1 text-[11.5px] font-semibold text-white backdrop-blur-md">
                  {idx + 1}/{slides.length}
                </span>
              </div>

              {/* Left copy & CTA */}
              <div className="absolute inset-x-4 bottom-4 flex flex-col items-start gap-2.5 pr-12 sm:max-w-[72%]">
                <div>
                  <h2 className="line-clamp-2 text-[20px] font-bold leading-[1.2] tracking-[-0.02em] !text-white sm:text-[23px]">
                    {item.title}
                  </h2>
                  <p className="mt-1 line-clamp-1 text-[13px] text-white/85">
                    {item.description}
                  </p>
                </div>

                <Link
                  to={`/problem/${item.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-1.5 text-[12.5px] font-semibold text-[#0F1E33] shadow-sm transition-transform hover:scale-105 active:scale-95"
                >
                  <span>View Problem</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>

                <div className="flex items-center gap-4 pt-0.5 text-[12px] font-medium text-white/90">
                  <button
                    type="button"
                    onClick={() => onLike?.(item)}
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    <Heart
                      className={cn('h-3.5 w-3.5', item.liked_by_me && 'fill-rose-400 text-rose-400')}
                      aria-hidden="true"
                    />
                    <span>{item.likes_count}</span>
                  </button>
                  <Link
                    to={`/problem/${item.id}#comments`}
                    className="inline-flex items-center gap-1 text-white/90 hover:text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.comments_count}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => onShare?.(item)}
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.shares_count}</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Circular overlay chevron controls */}
      {slides.length > 1 && (
        <>
          {activeIndex > 0 && (
            <button
              type="button"
              aria-label="Previous featured post"
              onClick={() => scrollToIndex(activeIndex - 1)}
              className="absolute left-3 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-colors hover:bg-black/60"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {activeIndex < slides.length - 1 && (
            <button
              type="button"
              aria-label="Next featured post"
              onClick={() => scrollToIndex(activeIndex + 1)}
              className="absolute right-3 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-colors hover:bg-black/60"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </>
      )}

      {/* Pagination Dots */}
      {slides.length > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5" role="tablist" aria-label="Carousel slides">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`Slide ${idx + 1}`}
              onClick={() => scrollToIndex(idx)}
              className={cn(
                'h-2 cursor-pointer rounded-full transition-all duration-200',
                idx === activeIndex ? 'w-5 bg-[#2B7FFF]' : 'w-2 bg-[#C8D8EC] hover:bg-[#9BB8DF]',
              )}
            />
          ))}
        </div>
      )}
    </section>
  );
}
