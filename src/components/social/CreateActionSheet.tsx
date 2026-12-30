import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  ChevronRight,
  FileText,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import { PRIMARY_POST_TYPE_CONFIGS, type ManagedPostType } from '@/lib/postTypeMeta';
import { postTypeService } from '@/services/postTypeService';
import { cn } from '@/lib/utilities';

export interface CreateActionSheetProps {
  open: boolean;
  onClose: () => void;
}

function renderCreateIcon(type: ManagedPostType) {
  switch (type) {
    case 'question':
      return <HelpCircle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />;
    case 'problem':
      return <AlertCircle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />;
    case 'article':
      return <FileText className="h-5 w-5" strokeWidth={2} aria-hidden="true" />;
    case 'poll':
      return <BarChart3 className="h-5 w-5" strokeWidth={2} aria-hidden="true" />;
    case 'information':
    default:
      return <Info className="h-5 w-5" strokeWidth={2} aria-hidden="true" />;
  }
}

/**
 * Redesigned Create (+) bottom sheet (centered glass dialog on desktop).
 * Displays EXACTLY the 5 primary Crowd Solve post categories.
 */
export function CreateActionSheet({ open, onClose }: CreateActionSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openRef = useRef(open);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const descId = useId();
  const [disabledTypes, setDisabledTypes] = useState<Set<ManagedPostType>>(new Set());

  useEffect(() => {
    openRef.current = open;
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      void postTypeService.listSettings().then((res) => {
        if (!res.ok) return;
        const off = new Set<ManagedPostType>();
        for (const row of res.data) {
          if (!row.is_enabled) off.add(row.post_type);
        }
        setDisabledTypes(off);
      });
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

  const visibleOptions = PRIMARY_POST_TYPE_CONFIGS.filter((opt) => !disabledTypes.has(opt.key));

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
        'fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-full rounded-t-[28px] rounded-b-none border border-white/70 bg-white/90 p-0 text-[var(--color-text-primary)] shadow-[0_24px_64px_rgba(15,35,75,0.18)] backdrop-blur-2xl',
        'backdrop:bg-slate-950/35 backdrop:backdrop-blur-[3px]',
        'sm:inset-auto sm:m-auto sm:w-[min(94dvw,30rem)] sm:rounded-[28px]',
        'transition-all duration-200 motion-reduce:transition-none',
      )}
    >
      {/* Mobile drag indicator */}
      <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-slate-300/90" />
      </div>

      <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-subtle)]/80 px-5 pb-3.5 pt-3 sm:px-6 sm:pt-5">
        <div className="min-w-0">
          <h2 id={titleId} className="text-[17px] font-bold tracking-tight text-[var(--color-text-primary)]">
            Create on Crowd Solve
          </h2>
          <p id={descId} className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            Choose what you want to share with the community.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close create menu"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--color-surface-muted)]/90 text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Create post categories"
        className="max-h-[min(78dvh,calc(100dvh-env(safe-area-inset-top,0px)-6rem))] overflow-y-auto px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-5 sm:pb-5"
      >
        <div className="flex flex-col gap-2">
          {visibleOptions.map((opt) => (
            <Link
              key={opt.key}
              to={opt.to}
              onClick={onClose}
              className="group flex min-h-[64px] items-center gap-3.5 rounded-2xl border border-[var(--color-border-subtle)]/90 bg-white/80 px-3.5 py-3 no-underline transition-all duration-150 hover:border-[var(--color-accent-blue-border)] hover:bg-[#F3F8FF] active:scale-[0.985]"
            >
              <span
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-transform duration-150 group-hover:scale-105',
                  opt.iconColorClass,
                )}
              >
                {renderCreateIcon(opt.key)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold text-[var(--color-text-primary)]">
                  {opt.label}
                </span>
                <span className="mt-0.5 line-clamp-1 block text-[12px] text-[var(--color-text-secondary)]">
                  {opt.description}
                </span>
              </span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-accent-blue)]"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </nav>
    </dialog>
  );
}
