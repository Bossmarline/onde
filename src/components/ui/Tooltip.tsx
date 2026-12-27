import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utilities';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  content: string;
  side?: TooltipSide;
  children: ReactNode;
  className?: string;
}

const SIDE_CLASSES: Record<TooltipSide, string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

/**
 * Lightweight accessible hover + focus-visible tooltip.
 * Respects semantic theme tokens and prefers-reduced-motion.
 */
export function Tooltip({ content, side = 'bottom', children, className }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <span
      className={cn('relative inline-flex shrink-0', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span className="inline-flex" aria-describedby={open ? tooltipId : undefined}>
        {children}
      </span>
      <span
        id={tooltipId}
        role="tooltip"
        aria-hidden={!open}
        className={cn(
          'pointer-events-none absolute z-50 whitespace-nowrap rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--color-text-primary)] shadow-[var(--shadow-md)] transition-opacity duration-150 motion-reduce:transition-none',
          SIDE_CLASSES[side],
          open ? 'opacity-100' : 'opacity-0 invisible',
        )}
      >
        {content}
      </span>
    </span>
  );
}
