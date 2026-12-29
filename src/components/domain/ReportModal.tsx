import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import {
  REPORT_REASONS_LIST,
  reportService,
  type ReportReasonCategory,
  type ReportTargetType,
  type SubmittedReportConfirmation,
} from '@/services';
import { Badge, Button, Dialog, Textarea, useToast } from '@/components/ui';
import { cn } from '@/lib/utilities';

export interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel?: string;
  detailsPrefix?: string;
  onSubmitted?: (confirmation: SubmittedReportConfirmation) => void;
}

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
  detailsPrefix,
  onSubmitted,
}: ReportModalProps) {
  const { push } = useToast();
  const navigate = useNavigate();

  const [selectedCategory, setSelectedCategory] = useState<ReportReasonCategory>('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<SubmittedReportConfirmation | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedReason =
    REPORT_REASONS_LIST.find((r) => r.category === selectedCategory) ?? REPORT_REASONS_LIST[0];

  const resetAndClose = () => {
    setConfirmation(null);
    setSelectedCategory('spam');
    setDetails('');
    setCopied(false);
    onClose();
  };

  const handleCopyCode = async () => {
    if (!confirmation) return;
    try {
      await navigator.clipboard.writeText(confirmation.report_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      push({ variant: 'error', title: 'Could not copy Report ID' });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !selectedReason) return;

    setSubmitting(true);
    const mergedDetails = detailsPrefix
      ? `${detailsPrefix} ${details.trim()}`.trim()
      : details.trim();

    const res = await reportService.submitReport({
      targetType,
      targetId,
      reasonCategory: selectedReason.category,
      reason: selectedReason.label,
      details: mergedDetails || undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      push({
        variant: 'error',
        title: 'Report could not be submitted',
        description: res.error.message,
      });
      return;
    }

    setConfirmation(res.data);
    onSubmitted?.(res.data);
  };

  const handleTrackReport = () => {
    if (!confirmation) return;
    const code = confirmation.report_code;
    resetAndClose();
    navigate(`/my-reports?code=${encodeURIComponent(code)}`);
  };

  const titleText = confirmation
    ? 'Report Submitted'
    : targetLabel
      ? `Report ${targetLabel}`
      : `Report ${targetType}`;

  const descText = confirmation
    ? 'Thank you for helping keep CrowdSolve safe and respectful.'
    : 'Select the reason that best describes the issue. Your identity is kept strictly confidential.';

  return (
    <Dialog open={open} onClose={resetAndClose} title={titleText} description={descText} size="md">
      {confirmation ? (
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--color-text-primary)]">
              Thank you for keeping CrowdSolve safe
            </h3>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Our moderation team has received your report and will review it manually. We will send updates automatically to your email.
            </p>
          </div>

          <div className="w-full rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 p-4 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Unique Report ID
              </span>
              <Badge tone="info">Submitted</Badge>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2">
              <code className="font-mono text-sm font-bold tracking-wide text-[var(--color-text-primary)]">
                {confirmation.report_code}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--color-accent-blue)] transition-colors hover:bg-[var(--color-accent-blue-soft)]"
                aria-label="Copy Report ID"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-2.5 text-xs text-[var(--color-text-secondary)]">
              <span className="font-semibold text-[var(--color-text-primary)]">Reason:</span>{' '}
              {confirmation.reason}
            </p>
            {confirmation.reported_username && (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                <span className="font-semibold text-[var(--color-text-primary)]">Reported User:</span>{' '}
                @{confirmation.reported_username}
              </p>
            )}
          </div>

          <div className="flex w-full flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" size="sm" onClick={resetAndClose}>
              Done
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleTrackReport}>
              Track Report
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-semibold text-[var(--color-text-secondary)]">
              Select a reason
            </legend>
            <div className="grid max-h-[270px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {REPORT_REASONS_LIST.map((option) => {
                const active = selectedCategory === option.category;
                return (
                  <label
                    key={option.category}
                    className={cn(
                      'flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors',
                      active
                        ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-text-primary)]'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                    )}
                  >
                    <input
                      type="radio"
                      name={`report-reason-${targetId}`}
                      value={option.category}
                      checked={active}
                      onChange={() => setSelectedCategory(option.category)}
                      className="shrink-0 accent-[var(--color-accent-blue)]"
                    />
                    <span className="leading-snug">{option.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Textarea
            label="Additional details (optional)"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Share specific context or dates to help our moderation team review faster..."
          />

          <div className="flex items-start gap-2 rounded-xl bg-[var(--color-bg-ice)] px-3 py-2 text-[11px] text-[var(--color-text-secondary)]">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-accent-blue)]" aria-hidden="true" />
            <span>
              Reports are reviewed manually by our moderation team. Reported users cannot see your identity.
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={resetAndClose}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={submitting}>
              Submit Report
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
