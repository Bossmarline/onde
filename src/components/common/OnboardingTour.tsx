import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Compass,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card } from '@/components/ui';
import { cn } from '@/lib/utilities';

export const ONBOARDING_TOUR_STORAGE_KEY = 'cs_onboarding_tour_v1';
export const ONBOARDING_TOUR_REPLAY_EVENT = 'cs:replay-tour';

/**
 * Resets the onboarding tour persistence flag and broadcasts a replay event
 * so an active OnboardingTour opens immediately without reloading the page.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function resetOnboardingTour(): void {
  try {
    window.localStorage.removeItem(ONBOARDING_TOUR_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  window.dispatchEvent(new CustomEvent(ONBOARDING_TOUR_REPLAY_EVENT));
}

interface TourStep {
  title: string;
  description: string;
  hint: string;
  icon: typeof Compass;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'Home & Categories',
    description:
      'Switch between For You, Following, Trending, and Popular Solutions. Follow topics in the category rail to personalize your feed.',
    hint: 'Step 1 of 5',
    icon: Compass,
  },
  {
    title: 'Create Post',
    description:
      'Publish a problem with our crisp 3-step wizard. Add images, links, tags, and autosaved drafts so you never lose progress.',
    hint: 'Step 2 of 5',
    icon: Plus,
  },
  {
    title: 'Messages',
    description:
      'Start real-time direct conversations with contributors and collaborators. Unread counts update automatically in your navigation.',
    hint: 'Step 3 of 5',
    icon: MessageSquare,
  },
  {
    title: 'Notifications',
    description:
      'Stay updated on accepted solutions, replies, mentions, and follows. Use bulk actions to mark read or clean up alerts quickly.',
    hint: 'Step 4 of 5',
    icon: Bell,
  },
  {
    title: 'Ctrl+K Command Palette',
    description:
      'Press Ctrl+K (or ⌘+K on Mac) anywhere in the app to jump to any page, run instant live search, toggle theme, or replay this tour.',
    hint: 'Step 5 of 5',
    icon: Search,
  },
];

function isTourCompleted(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_TOUR_STORAGE_KEY) === 'completed';
  } catch {
    return true;
  }
}

function markTourCompleted(): void {
  try {
    window.localStorage.setItem(ONBOARDING_TOUR_STORAGE_KEY, 'completed');
  } catch {
    // Ignore storage errors gracefully.
  }
}

/**
 * Skippable 5-step guided onboarding tour for first-time signed-in users.
 * Persists completion in localStorage under `cs_onboarding_tour_v1`.
 */
export function OnboardingTour() {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (loading || !user) return;
    if (isTourCompleted()) return;
    const timer = window.setTimeout(() => {
      setStepIndex(0);
      setOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [user, loading]);

  useEffect(() => {
    const handleReplay = () => {
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener(ONBOARDING_TOUR_REPLAY_EVENT, handleReplay);
    return () => window.removeEventListener(ONBOARDING_TOUR_REPLAY_EVENT, handleReplay);
  }, []);

  const handleClose = useCallback(() => {
    markTourCompleted();
    setOpen(false);
  }, []);

  const handleNext = useCallback(() => {
    if (stepIndex >= TOUR_STEPS.length - 1) {
      handleClose();
      return;
    }
    setStepIndex((prev) => prev + 1);
  }, [stepIndex, handleClose]);

  const handleBack = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose, handleNext, handleBack]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  if (!step) return null;
  const Icon = step.icon;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cs-tour-title"
      aria-describedby="cs-tour-desc"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <Card
        glass
        padding="lg"
        className="w-full max-w-[440px] rounded-[var(--radius-xl)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-lg)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-accent-blue)]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {step.hint}
              </p>
              <h2
                id="cs-tour-title"
                className="text-[17px] font-bold text-[var(--color-text-primary)]"
              >
                {step.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Skip onboarding tour"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p
          id="cs-tour-desc"
          className="mt-3 text-sm leading-relaxed text-[var(--color-text-secondary)]"
        >
          {step.description}
        </p>

        {/* Progress dots */}
        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          {TOUR_STEPS.map((s, idx) => (
            <span
              key={s.title}
              className={cn(
                'h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none',
                idx === stepIndex
                  ? 'w-6 bg-[var(--color-accent-blue)]'
                  : idx < stepIndex
                    ? 'w-3 bg-[var(--color-accent-blue)]/45'
                    : 'w-2 bg-[var(--color-border-default)]',
              )}
            />
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-4">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[40px] cursor-pointer rounded-full px-3 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={handleBack} className="min-h-[40px]">
                Back
              </Button>
            )}
            <Button type="button" variant="primary" size="sm" onClick={handleNext} className="min-h-[40px]">
              {isLast ? 'Finish' : 'Next'}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
