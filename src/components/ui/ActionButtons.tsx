import { useState } from 'react';
import { ArrowBigUp, Bookmark, Check, Share2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utilities';

export function VoteButton({
  initialCount,
  label = 'Helpful',
}: {
  initialCount: number;
  label?: string;
}) {
  const [voted, setVoted] = useState(false);
  const count = initialCount + (voted ? 1 : 0);

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      aria-pressed={voted}
      aria-label={`${label}: ${count} votes`}
      onClick={() => setVoted((v) => !v)}
      className={cn(
        'inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border px-2.5 text-xs font-medium transition-colors cursor-pointer',
        voted
          ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]'
          : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
      )}
    >
      <ArrowBigUp className={cn('h-4 w-4', voted && 'fill-current')} aria-hidden="true" />
      <span>{count}</span>
    </motion.button>
  );
}

export function BookmarkButton({
  initialSaved = false,
}: {
  initialSaved?: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      aria-pressed={saved}
      aria-label={saved ? 'Remove bookmark' : 'Bookmark'}
      onClick={() => setSaved((s) => !s)}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border transition-colors cursor-pointer',
        saved
          ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]'
          : 'border-transparent text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]',
      )}
    >
      <Bookmark className={cn('h-4 w-4', saved && 'fill-current')} aria-hidden="true" />
    </motion.button>
  );
}

export function ShareButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; visual feedback still clears safely.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      aria-label={copied ? 'Link copied' : 'Copy share link'}
      onClick={handleShare}
      className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
    >
      {copied ? (
        <Check className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
      ) : (
        <Share2 className="h-4 w-4" aria-hidden="true" />
      )}
    </motion.button>
  );
}
