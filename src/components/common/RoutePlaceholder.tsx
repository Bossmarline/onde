import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Badge, Card, type BadgeTone } from '@/components/ui';

export interface RoutePlaceholderProps {
  title: string;
  section: string;
  routePath: string;
  description: string;
  tone?: BadgeTone;
  plannedItems?: readonly string[];
  icon?: ReactNode;
  children?: ReactNode;
}

/**
 * Reusable structured shell for routes defined in the CrowdSolve architecture foundation.
 * Clearly communicates the module's scope without faking data or dead buttons.
 */
export function RoutePlaceholder({
  title,
  section,
  routePath,
  description,
  tone = 'blue',
  plannedItems = [],
  icon,
  children,
}: RoutePlaceholderProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
      className="mx-auto flex w-full max-w-4xl flex-col gap-6"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={tone}>{section}</Badge>
          <span className="rounded-[var(--radius-full)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
            {routePath}
          </span>
        </div>
        <div className="flex items-start gap-3">
          {icon && (
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-accent-blue)] shadow-[var(--shadow-xs)]">
              {icon}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--color-text-primary)] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-[15px]">
              {description}
            </p>
          </div>
        </div>
      </div>

      {plannedItems.length > 0 && (
        <Card padding="md">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Planned Module Scope
          </h2>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Route foundation established. Live data integration begins once Supabase schemas and
            auth policies are deployed in upcoming milestones.
          </p>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {plannedItems.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/65 px-3.5 py-2.5 text-sm text-[var(--color-text-secondary)]"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-accent-blue)]"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {children}
    </motion.section>
  );
}
