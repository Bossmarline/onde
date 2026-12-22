import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4"
    >
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        onClick={() => onPageChange(Math.max(1, page - 1))}
      >
        Previous
      </Button>
      <span className="text-xs font-medium text-[var(--color-text-secondary)]">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
      >
        Next
      </Button>
    </nav>
  );
}
