import { Link } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';
import { ROUTES } from '@/constants';
import { Card } from '@/components/ui';

export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <Card className="w-full max-w-md text-center" padding="lg">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
          <Compass className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold tracking-[0.08em] text-[var(--color-accent-blue)] uppercase">
          404 · Page Not Found
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[var(--color-text-primary)]">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          The link may be broken or the route may not have been published yet. Return to CrowdSolve
          to keep exploring.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to={ROUTES.LANDING}
            className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white shadow-[var(--shadow-xs)] transition-colors hover:bg-[var(--color-accent-blue-hover)]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Go to Landing
          </Link>
          <Link
            to={ROUTES.HOME}
            className="inline-flex h-10 items-center rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
          >
            Open App Shell
          </Link>
        </div>
      </Card>
    </main>
  );
}
