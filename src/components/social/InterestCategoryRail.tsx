import { useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  Code2,
  Compass,
  Cpu,
  Flame,
  FlaskConical,
  GraduationCap,
  MessageCircle,
  Palette,
  Rocket,
  SlidersHorizontal,
  Users,
  Zap,
  CheckSquare,
} from 'lucide-react';
import type { PersonalizedCategory } from '@/services';
import { Dialog } from '@/components/ui';
import { cn } from '@/lib/utilities';

function categoryIcon(slug: string, iconName: string | null) {
  const key = (iconName || slug).toLowerCase();
  if (key.includes('briefcase') || key === 'business') return Briefcase;
  if (key.includes('zap') || key === 'automation') return Zap;
  if (key.includes('code') || key === 'programming' || key === 'coding') return Code2;
  if (key.includes('cpu') || key === 'technology') return Cpu;
  if (key.includes('graduation') || key === 'education') return GraduationCap;
  if (key.includes('flask') || key === 'science') return FlaskConical;
  if (key.includes('palette') || key === 'design') return Palette;
  if (key.includes('rocket') || key === 'startups') return Rocket;
  if (key.includes('check') || key === 'productivity') return CheckSquare;
  if (key.includes('compass') || key === 'career') return Compass;
  if (key.includes('users') || key === 'community') return Users;
  return MessageCircle;
}

export interface InterestCategoryRailProps {
  categories: PersonalizedCategory[];
  activeSlug: string | null;
  onSelect: (slug: string | null) => void;
  onToggleInterest: (categoryId: string, nextFollowed: boolean) => Promise<void>;
  isAuthenticated: boolean;
}

export function InterestCategoryRail({
  categories,
  activeSlug,
  onSelect,
  onToggleInterest,
  isAuthenticated,
}: InterestCategoryRailProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Show up to 6 dynamic personalized pills + More dropdown
  const topCategories = categories.slice(0, 6);

  const handleToggle = async (cat: PersonalizedCategory) => {
    setSavingId(cat.id);
    try {
      await onToggleInterest(cat.id, !cat.is_followed);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <>
      <nav
        aria-label="Interest categories"
        className="no-scrollbar -mx-3 flex items-center gap-2 overflow-x-auto px-3 py-1 sm:-mx-5 sm:px-5"
      >
        {/* For You active pill */}
        <button
          type="button"
          onClick={() => onSelect(null)}
          aria-pressed={activeSlug === null}
          className={cn(
            'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-all duration-150',
            activeSlug === null
              ? 'bg-gradient-to-r from-[#2D7EFF] to-[#1D6BFF] text-white shadow-[0_6px_16px_rgba(29,107,255,0.28)]'
              : 'cs-glass-pill text-[var(--color-text-primary)] hover:bg-white',
          )}
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          <span>For You</span>
        </button>

        {topCategories.map((cat) => {
          const Icon = categoryIcon(cat.slug, cat.icon);
          const isActive = activeSlug === cat.slug;
          const displayLabel = cat.slug === 'programming' ? 'Coding' : cat.name;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelect(isActive ? null : cat.slug)}
              aria-pressed={isActive}
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-all duration-150',
                isActive
                  ? 'bg-gradient-to-r from-[#2D7EFF] to-[#1D6BFF] text-white shadow-[0_6px_16px_rgba(29,107,255,0.28)]'
                  : 'cs-glass-pill text-[var(--color-text-primary)] hover:bg-white',
              )}
            >
              <Icon
                className={cn(
                  'h-3.5 w-3.5',
                  isActive ? 'text-white' : cat.slug === 'automation' ? 'text-amber-500' : 'text-[var(--color-text-secondary)]',
                )}
                aria-hidden="true"
              />
              <span>{displayLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className="cs-glass-pill inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-3.5 py-2 text-[13px] font-medium text-[var(--color-text-primary)] transition-colors hover:bg-white"
        >
          <span>More</span>
          <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
        </button>
      </nav>

      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Explore Topics & Manage Interests"
        description={
          isAuthenticated
            ? 'Follow topics to prioritize them in your category rail and For You feed.'
            : 'Pick any topic to filter the feed. Sign in to save personal interests.'
        }
        className="max-w-xl"
      >
        <div className="flex flex-col gap-3">
          {categories.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--color-text-muted)]">
              No active categories found yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {categories.map((cat) => {
                const Icon = categoryIcon(cat.slug, cat.icon);
                const isSelected = activeSlug === cat.slug;
                return (
                  <div
                    key={cat.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-2xl border p-3 transition-colors',
                      isSelected
                        ? 'border-[#2D7EFF] bg-[#EEF4FF]'
                        : 'border-[var(--color-border-subtle)] bg-white/80 hover:bg-white',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(cat.slug);
                        setMoreOpen(false);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1D6BFF]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold text-[var(--color-text-primary)]">
                          {cat.slug === 'programming' ? 'Coding' : cat.name}
                        </span>
                        <span className="block text-[11px] text-[var(--color-text-muted)]">
                          {cat.problems_count > 0 ? `${cat.problems_count} posts` : 'Topic'}
                          {cat.signal_score > 0 ? ' • Recommended' : ''}
                        </span>
                      </span>
                    </button>

                    {isAuthenticated && (
                      <button
                        type="button"
                        disabled={savingId === cat.id}
                        onClick={() => void handleToggle(cat)}
                        className={cn(
                          'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors disabled:opacity-60',
                          cat.is_followed
                            ? 'bg-[#1D6BFF] text-white'
                            : 'bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                        )}
                      >
                        {cat.is_followed ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" /> Following
                          </>
                        ) : (
                          'Follow'
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isAuthenticated && (
            <div className="flex items-center gap-2 rounded-xl bg-[#F4F8FF] px-3 py-2 text-[11.5px] text-[var(--color-text-secondary)]">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#1D6BFF]" aria-hidden="true" />
              <span>Category order adapts automatically to topics you follow, view, and like.</span>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
