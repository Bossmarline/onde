import { useMemo, useState } from 'react';
import { CheckCircle2, Image as ImageIcon, MessageSquare, Pin, ThumbsUp } from 'lucide-react';
import { Badge, Button, Dialog } from '@/components/ui';
import { VerifiedBadge } from './VerifiedBadge';
import { cn, formatRelativeTime } from '@/lib/utilities';

export interface ComparableSolution {
  id: string;
  title: string;
  content: string;
  author_username: string;
  author_display_name: string;
  author_is_verified?: boolean;
  votes_score: number;
  upvotes_count?: number;
  downvotes_count?: number;
  replies_count?: number;
  media_count?: number;
  is_pinned?: boolean;
  created_at: string;
}

export interface SolutionComparisonModalProps {
  open: boolean;
  onClose: () => void;
  problemTitle: string;
  solutions: ComparableSolution[];
  acceptedSolutionId?: string | null;
  isProblemOwner?: boolean;
  onAccept?: (solutionId: string) => void;
}

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function SolutionComparisonModal({
  open,
  onClose,
  problemTitle,
  solutions,
  acceptedSolutionId,
  isProblemOwner = false,
  onAccept,
}: SolutionComparisonModalProps) {
  const ordered = useMemo(() => {
    return [...solutions].sort((a, b) => {
      const aAcc = acceptedSolutionId === a.id ? 1 : 0;
      const bAcc = acceptedSolutionId === b.id ? 1 : 0;
      if (aAcc !== bAcc) return bAcc - aAcc;
      const aPin = a.is_pinned ? 1 : 0;
      const bPin = b.is_pinned ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return b.votes_score - a.votes_score;
    });
  }, [solutions, acceptedSolutionId]);

  const defaultSelected = useMemo(
    () => ordered.slice(0, Math.min(3, ordered.length)).map((s) => s.id),
    [ordered],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(defaultSelected);
  const [prevKey, setPrevKey] = useState('');
  const syncKey = `${open}-${ordered.map((s) => s.id).join(',')}`;

  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open) {
      const validExisting = selectedIds.filter((id) => ordered.some((s) => s.id === id));
      if (validExisting.length >= 2) {
        setSelectedIds(validExisting.slice(0, 3));
      } else {
        setSelectedIds(defaultSelected);
      }
    }
  }

  const compared = useMemo(
    () => ordered.filter((s) => selectedIds.includes(s.id)).slice(0, 3),
    [ordered, selectedIds],
  );

  const maxScore = useMemo(
    () => Math.max(...compared.map((s) => s.votes_score), 0),
    [compared],
  );
  const maxReplies = useMemo(
    () => Math.max(...compared.map((s) => s.replies_count ?? 0), 0),
    [compared],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev;
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Compare Solutions"
      description={problemTitle}
      size="xl"
    >
      <div className="flex flex-col gap-4">
        {ordered.length > 2 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              Select 2 or 3 solutions to compare side by side:
            </p>
            <div className="flex flex-wrap gap-2">
              {ordered.map((sol) => {
                const active = selectedIds.includes(sol.id);
                return (
                  <button
                    key={sol.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSelect(sol.id)}
                    className={cn(
                      'inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                    )}
                  >
                    <span className="max-w-[160px] truncate">{sol.title}</span>
                    {acceptedSolutionId === sol.id && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          role="region"
          aria-label="Side-by-side solution comparison"
          tabIndex={0}
          className="overflow-x-auto pb-2 focus-visible:outline-offset-2"
        >
          <div
            className={cn(
              'grid min-w-[540px] gap-3',
              compared.length >= 3 ? 'grid-cols-3' : 'grid-cols-2',
            )}
          >
            {compared.map((sol) => {
              const isAccepted = acceptedSolutionId === sol.id;
              const words = countWords(sol.content);
              const isTopScore = maxScore > 0 && sol.votes_score === maxScore;
              const isTopReplies = maxReplies > 0 && (sol.replies_count ?? 0) === maxReplies;

              return (
                <article
                  key={sol.id}
                  className={cn(
                    'flex min-w-0 flex-col gap-3 rounded-2xl border p-4',
                    isAccepted
                      ? 'border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]',
                  )}
                >
                  <header className="flex flex-col gap-1.5 border-b border-[var(--color-border-subtle)] pb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isAccepted && (
                        <Badge tone="success">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Accepted
                        </Badge>
                      )}
                      {sol.is_pinned && (
                        <Badge tone="blue">
                          <Pin className="h-3 w-3" aria-hidden="true" /> Pinned
                        </Badge>
                      )}
                      {!isAccepted && !sol.is_pinned && <Badge tone="neutral">Proposed</Badge>}
                    </div>
                    <h3 className="break-words text-sm font-bold text-[var(--color-text-primary)]">
                      {sol.title}
                    </h3>
                    <p className="flex items-center gap-1 truncate text-xs text-[var(--color-text-muted)]">
                      <span className="truncate">@{sol.author_username}</span>
                      {sol.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                      <span aria-hidden="true">•</span>
                      <span>{formatRelativeTime(sol.created_at)}</span>
                    </p>
                  </header>

                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div
                      className={cn(
                        'rounded-xl border px-2.5 py-2',
                        isTopScore
                          ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]',
                      )}
                    >
                      <dt className="flex items-center gap-1 text-[var(--color-text-muted)]">
                        <ThumbsUp className="h-3 w-3" aria-hidden="true" /> Score
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                        {sol.votes_score}
                        {sol.upvotes_count !== undefined && sol.downvotes_count !== undefined && (
                          <span className="ml-1 text-[11px] font-normal text-[var(--color-text-muted)]">
                            (+{sol.upvotes_count}/-{sol.downvotes_count})
                          </span>
                        )}
                      </dd>
                    </div>
                    <div
                      className={cn(
                        'rounded-xl border px-2.5 py-2',
                        isTopReplies
                          ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]',
                      )}
                    >
                      <dt className="flex items-center gap-1 text-[var(--color-text-muted)]">
                        <MessageSquare className="h-3 w-3" aria-hidden="true" /> Replies
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold tabular-nums text-[var(--color-text-primary)]">
                        {sol.replies_count ?? 0}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2.5 py-2">
                      <dt className="text-[var(--color-text-muted)]">Detail</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                        {words} words
                      </dd>
                    </div>
                    <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2.5 py-2">
                      <dt className="flex items-center gap-1 text-[var(--color-text-muted)]">
                        <ImageIcon className="h-3 w-3" aria-hidden="true" /> Media
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                        {sol.media_count ?? 0}
                      </dd>
                    </div>
                  </dl>

                  <div className="max-h-72 flex-1 overflow-y-auto rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3">
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--color-text-primary)]">
                      {sol.content}
                    </p>
                  </div>

                  {isProblemOwner && onAccept && !isAccepted && (
                    <Button
                      size="sm"
                      variant="solve"
                      className="min-h-[44px] w-full sm:min-h-[36px]"
                      onClick={() => {
                        onAccept(sol.id);
                        onClose();
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Mark Accepted
                    </Button>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
