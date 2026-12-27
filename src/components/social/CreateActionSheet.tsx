import { useEffect, useId, useRef, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Clapperboard,
  FilePlus2,
  HelpCircle,
  Lightbulb,
  Video,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utilities';

export interface CreateActionSheetProps {
  open: boolean;
  onClose: () => void;
}

interface CreateActionOption {
  id: string;
  label: string;
  description: string;
  to: string;
  icon: typeof FilePlus2;
  accentClass: string;
}

const CREATE_OPTIONS: readonly CreateActionOption[] = [
  {
    id: 'create-post',
    label: 'Create Post',
    description: 'Share a problem, idea, or update with the community',
    to: '/problems/create',
    icon: FilePlus2,
    accentClass:
      'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)] border-[var(--color-accent-blue-border)]',
  },
  {
    id: 'upload-video',
    label: 'Upload Video',
    description: 'Publish a landscape, square, or vertical walkthrough video',
    to: '/upload-video',
    icon: Video,
    accentClass:
      'bg-[var(--color-accent-teal-soft)] text-[var(--color-accent-teal)] border-[var(--color-accent-teal-border)]',
  },
  {
    id: 'create-reel',
    label: 'Create Reel',
    description: 'Record or upload a fast vertical 9:16 reel',
    to: '/create-reel',
    icon: Clapperboard,
    accentClass:
      'bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)] border-[var(--color-accent-rose-border)]',
  },
  {
    id: 'ask-question',
    label: 'Ask a Question',
    description: 'Get direct answers and troubleshooting help from peers',
    to: '/problems/create?type=question',
    icon: HelpCircle,
    accentClass:
      'bg-[var(--color-accent-amber-soft)] text-[var(--color-accent-amber)] border-[var(--color-accent-amber-border)]',
  },
  {
    id: 'share-solution',
    label: 'Share a Solution',
    description: 'Browse open problems and contribute a practical fix',
    to: '/problems?status=open',
    icon: Lightbulb,
    accentClass:
      'bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)] border-[var(--color-accent-green-border)]',
  },
] as const;

/**
 * Responsive create menu: slides up as a bottom sheet on mobile and centers as
 * a clean liquid-glass dialog on desktop. Offers all 5 creation workflows.
 */
export function CreateActionSheet({ open, onClose }: CreateActionSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openRef = useRef(open);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    openRef.current = open;
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const isOutsideBounds = (e: PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handlePointerDown = (e: PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    pressedOutsideRef.current = isOutsideBounds(e, dialog);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pressedOutsideRef.current && isOutsideBounds(e, dialog)) {
      onClose();
    }
    pressedOutsideRef.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        if (openRef.current) {
          onClose();
        }
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={cn(
        'cs-floating-glass fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-full rounded-t-[24px] rounded-b-none border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-0 text-[var(--color-text-primary)] shadow-[var(--shadow-lg)]',
        'backdrop:bg-black/40 backdrop:backdrop-blur-[2px]',
        'sm:inset-auto sm:m-auto sm:w-[min(92dvw,28rem)] sm:rounded-[var(--radius-xl)]',
        'motion-reduce:transition-none',
      )}
    >
      {/* Mobile drag indicator */}
      <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-[var(--color-border-strong)] opacity-60" />
      </div>

      <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] px-5 pb-3.5 pt-3 sm:px-6 sm:pt-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold text-[var(--color-text-primary)]">
            Create on CrowdSolve
          </h2>
          <p id={descId} className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            Choose what you would like to share
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close create menu"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] sm:h-9 sm:w-9"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Create options"
        className="max-h-[min(72dvh,calc(100dvh-env(safe-area-inset-top,0px)-6rem))] overflow-y-auto px-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-2.5 sm:px-4 sm:pb-4"
      >
        <ul className="flex flex-col gap-1.5">
          {CREATE_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <li key={option.id}>
                <Link
                  to={option.to}
                  onClick={onClose}
                  className="group flex min-h-[56px] w-full items-center gap-3.5 rounded-[var(--radius-lg)] border border-transparent px-3 py-2.5 text-left transition-colors hover:border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-blue)]"
                >
                  <span
                    className={cn(
                      'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border transition-transform group-hover:scale-105 motion-reduce:transition-none',
                      option.accentClass,
                    )}
                    aria-hidden="true"
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--color-text-primary)]">
                      {option.label}
                    </span>
                    <span className="block truncate text-xs text-[var(--color-text-secondary)]">
                      {option.description}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-text-primary)] motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </dialog>
  );
}
