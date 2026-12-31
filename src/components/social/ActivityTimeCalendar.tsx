import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, Flame, MousePointerClick } from 'lucide-react';
import { activityTimeService, type DailyActivityRow } from '@/services/activityTimeService';
import { formatDurationHms } from '@/lib/readingTime';
import { Alert, Card, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utilities';

export interface ActivityTimeCalendarProps {
  /** Leave empty for current signed-in user; pass userId when viewing in Admin Panel. */
  userId?: string;
  /** Number of days to render (default 112 = 16 weeks grid). */
  days?: number;
  title?: string;
  subtitle?: string;
}

function toIsoDate(d: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

function getBoxColorClass(seconds: number): string {
  if (seconds <= 0) return 'bg-[#EFF3F8] hover:bg-[#DCE7F4] border-[#E2EAF3]';
  if (seconds < 300) return 'bg-[#DCEEFF] hover:bg-[#C6E2FF] border-[#C1DDFE]'; // < 5 min
  if (seconds < 900) return 'bg-[#93C8FF] hover:bg-[#77B9FF] border-[#79B8FF]'; // 5 - 15 min
  if (seconds < 2400) return 'bg-[#4C9BFF] hover:bg-[#2F89FF] border-[#388EFA]'; // 15 - 40 min
  return 'bg-[#1D6BFF] hover:bg-[#1559D6] border-[#185CE0]'; // 40+ min
}

export function ActivityTimeCalendar({
  userId,
  days = 112,
  title = 'Activity Time Calendar',
  subtitle = 'Click any box to see exact hours, minutes, and seconds spent on Crowd Solve.',
}: ActivityTimeCalendarProps) {
  const [rows, setRows] = useState<DailyActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(() => toIsoDate(new Date()));

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      const res = await activityTimeService.getCalendar(userId, days);
      if (!active) return;
      if (!res.ok) {
        setError(res.error.message);
        setRows([]);
      } else {
        setRows(res.data);
        setSelectedDate((prev) => prev ?? res.data[0]?.activity_date ?? toIsoDate(new Date()));
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [userId, days, reloadTick]);

  const { dayCells, byDate, totalSeconds, activeDaysCount, todaySeconds } = useMemo(() => {
    const map = new Map<string, DailyActivityRow>();
    let total = 0;
    for (const r of rows) {
      map.set(r.activity_date, r);
      total += r.duration_seconds;
    }

    const now = new Date();
    const todayIso = toIsoDate(now);
    const cells: Array<{ date: string; row: DailyActivityRow | null }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const iso = toIsoDate(d);
      cells.push({ date: iso, row: map.get(iso) ?? null });
    }

    return {
      dayCells: cells,
      byDate: map,
      totalSeconds: total,
      activeDaysCount: map.size,
      todaySeconds: map.get(todayIso)?.duration_seconds ?? 0,
    };
  }, [rows, days]);

  const selectedRow = selectedDate ? byDate.get(selectedDate) ?? null : null;

  if (loading) {
    return (
      <Card className="flex flex-col gap-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4 rounded-2xl border border-[var(--color-border-subtle)] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
            <CalendarDays className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-blue-soft)] px-2.5 py-1 font-semibold text-[var(--color-accent-blue)]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Today: {formatDurationHms(todaySeconds)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-1 font-semibold text-[var(--color-text-secondary)]">
            <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            {activeDaysCount} active {activeDaysCount === 1 ? 'day' : 'days'}
          </span>
        </div>
      </div>

      {error && (
        <Alert variant="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Could not load activity calendar: {error}</span>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="cursor-pointer rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-white"
            >
              Retry
            </button>
          </div>
        </Alert>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2">
          <p className="text-[11px] text-[var(--color-text-muted)]">Total ({days} days)</p>
          <p className="text-sm font-bold text-[var(--color-text-primary)]">
            {formatDurationHms(totalSeconds)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2">
          <p className="text-[11px] text-[var(--color-text-muted)]">Daily Average</p>
          <p className="text-sm font-bold text-[var(--color-text-primary)]">
            {formatDurationHms(activeDaysCount > 0 ? Math.round(totalSeconds / activeDaysCount) : 0)}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 sm:col-span-1">
          <p className="text-[11px] text-[var(--color-text-muted)]">Today</p>
          <p className="text-sm font-bold text-[var(--color-accent-blue)]">
            {formatDurationHms(todaySeconds)}
          </p>
        </div>
      </div>

      {/* Box-Box Contribution Heatmap Calendar */}
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[300px] grid-cols-[repeat(16,minmax(14px,1fr))] gap-1.5">
          {dayCells.map(({ date, row }) => {
            const secs = row?.duration_seconds ?? 0;
            const isSelected = selectedDate === date;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setSelectedDate(date)}
                title={`${date}: ${formatDurationHms(secs)}`}
                aria-label={`${date}: ${formatDurationHms(secs)}`}
                aria-pressed={isSelected}
                className={cn(
                  'aspect-square w-full cursor-pointer rounded-[5px] border transition-transform hover:scale-110 focus:outline-none',
                  getBoxColorClass(secs),
                  isSelected && 'ring-2 ring-[#1D6BFF] ring-offset-1',
                )}
              />
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
        <span className="inline-flex items-center gap-1">
          <MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />
          Tap any box for details
        </span>
        <div className="flex items-center gap-1">
          <span>Less</span>
          {[0, 120, 600, 1500, 3000].map((v) => (
            <span
              key={v}
              className={cn('h-3 w-3 rounded-[3px] border', getBoxColorClass(v))}
              aria-hidden="true"
            />
          ))}
          <span>More</span>
        </div>
      </div>

      {/* Selected Day Detail Readout */}
      {selectedDate && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]/55 px-3.5 py-2.5 text-xs">
          <div>
            <p className="font-bold text-[var(--color-text-primary)]">{selectedDate}</p>
            <p className="text-[var(--color-text-secondary)]">
              {selectedRow
                ? `Opened ${selectedRow.sessions_count} ${selectedRow.sessions_count === 1 ? 'time' : 'times'} on this day.`
                : 'App was not opened on this day.'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[var(--color-text-muted)]">Time Spent</p>
            <p className="text-sm font-bold text-[var(--color-accent-blue)]">
              {formatDurationHms(selectedRow?.duration_seconds ?? 0)}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
