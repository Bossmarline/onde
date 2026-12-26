import { useId } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utilities';
import { LIQUID_SPRING } from '@/components/common/MotionPrimitives';

export interface TabOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly count?: number;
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
  const list = options ?? items ?? [];

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar flex items-center gap-1 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/80 p-1',
        className,
      )}
    >
      {list.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex shrink-0 items-center gap-1.5 rounded-[calc(var(--radius-md)-4px)] px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:text-sm',
              isActive
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutGroupId}
                transition={LIQUID_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-[calc(var(--radius-md)-4px)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-xs)] border border-[var(--color-border-subtle)]"
              />
            )}
            <span className="relative z-10">{option.label}</span>
            {option.count !== undefined && (
              <span className="relative z-10 rounded-full bg-[var(--color-bg-ice)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-muted)]">
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
