import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utilities';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

const toneStyles: Record<AlertTone, { wrap: string; icon: typeof Info }> = {
  info: {
    wrap: 'border-[var(--color-accent-blue-border)] bg-[var(--color-bg-ice)] text-[var(--color-text-primary)]',
    icon: Info,
  },
  success: {
    wrap: 'border-[var(--color-soft-green)] bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]',
    icon: CheckCircle2,
  },
  warning: {
    wrap: 'border-[var(--color-accent-amber-border)] bg-[var(--color-warm-cream)] text-[var(--color-accent-amber)]',
    icon: TriangleAlert,
  },
  error: {
    wrap: 'border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]',
    icon: AlertCircle,
  },
};

export function Alert({
  tone,
  variant,
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  variant?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const cfg = toneStyles[tone ?? variant ?? 'info'];
  const Icon = cfg.icon;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-[var(--radius-md)] border px-4 py-3 text-sm',
        cfg.wrap,
        className,
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={cn(title && 'mt-0.5 opacity-90')}>{children}</div>
      </div>
    </div>
  );
}
