import { Info } from 'lucide-react';
import { cn } from '@/lib/utilities';

export function FixtureNotice({
  className,
  label = 'Preview mode — showing clearly marked local development fixtures. Live backend persistence connects in a future Supabase phase.',
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-accent-blue-border)] bg-[var(--color-bg-ice)]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]',
        className,
      )}
    >
      <Info
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-accent-blue)]"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}
