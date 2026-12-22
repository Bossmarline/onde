import { Badge, type BadgeTone } from './Badge';
import type { ProblemStatus } from '@/data/fixtures';

export function StatusBadge({
  status,
}: {
  status: ProblemStatus | 'active' | 'upcoming' | 'completed' | 'reviewing';
}) {
  const map: Record<string, { label: string; tone: BadgeTone }> = {
    open: { label: 'Open', tone: 'blue' },
    in_progress: { label: 'In Progress', tone: 'amber' },
    solved: { label: 'Solved', tone: 'green' },
    active: { label: 'Active', tone: 'green' },
    upcoming: { label: 'Upcoming', tone: 'blue' },
    completed: { label: 'Completed', tone: 'neutral' },
    reviewing: { label: 'Reviewing', tone: 'amber' },
  };
  const cfg = map[status] ?? { label: status, tone: 'neutral' as const };
  return (
    <Badge tone={cfg.tone}>
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-current opacity-80"
      />
      {cfg.label}
    </Badge>
  );
}

export function CategoryBadge({ category }: { category: string }) {
  const toneMap: Record<string, BadgeTone> = {
    Environment: 'green',
    Agriculture: 'amber',
    Design: 'rose',
    Education: 'teal',
    Technology: 'blue',
    Engineering: 'blue',
    Business: 'amber',
    Science: 'blue',
    Startups: 'teal',
    'Daily Life': 'neutral',
  };
  return <Badge tone={toneMap[category] ?? 'neutral'}>{category}</Badge>;
}

export function Tag({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/70 px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)]">
      #{label}
    </span>
  );
}
