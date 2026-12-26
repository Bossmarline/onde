import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utilities';
import { LIQUID_SPRING } from '@/components/common/MotionPrimitives';

export interface TabOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly count?: number;
  readonly icon?: ReactNode;
}

export interface TabsProps<T extends string = string> {
  options?: readonly TabOption<T>[];
  items?: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string = string>({
  options,
  items,
  value,
  onChange,
  ariaLabel = 'Filter tabs',
  className,
}: TabsProps<T>) {
  const layoutGroupId = useId();
  const prefersReduced = useReducedMotion();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const list = options ?? items ?? [];

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (list.length === 0) return;
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % list.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + list.length) % list.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = list.length - 1;

    if (nextIndex !== null) {
      const nextOption = list[nextIndex];
      if (!nextOption) return;
      e.preventDefault();
      onChange(nextOption.value);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  const docReduced =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-reduced-motion') === 'true';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-1',
        className,
      )}
    >
      {list.map((option, idx) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            tabIndex={isActive ? 0 : -1}
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[calc(var(--radius-md)-4px)] px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:text-sm',
              isActive
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutGroupId}
                transition={prefersReduced || docReduced ? { duration: 0 } : LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-[calc(var(--radius-md)-4px)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-xs)]"
              />
            )}
            {option.icon && (
              <span className="relative z-10 inline-flex shrink-0" aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span className="relative z-10">{option.label}</span>
            {option.count !== undefined && (
              <span
                className={cn(
                  'relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums',
                  isActive
                    ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                    : 'bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)]',
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
