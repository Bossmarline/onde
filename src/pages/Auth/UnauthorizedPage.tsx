import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, LogIn, ShieldAlert } from 'lucide-react';
import { ROUTES } from '@/constants';
import { Badge, Card } from '@/components/ui';
import { PageReveal } from '@/components/common';

export function UnauthorizedPage() {
  const location = useLocation();
  const reason = (location.state as { reason?: string } | null)?.reason;

  return (
    <PageReveal className="flex min-h-[65dvh] items-center justify-center px-4 py-12">
      <Card glass padding="lg" className="w-full max-w-md rounded-[var(--radius-xl)] text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>

        <Badge tone="rose" className="mb-3">
          403 · Access Restricted
        </Badge>

        <h1 className="text-xl font-semibold text-[var(--color-text-primary)]">
          {reason === 'suspended' ? 'Account Suspended' : 'Unauthorized Access'}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {reason === 'suspended'
            ? 'Your account is currently suspended and cannot access protected areas. Contact platform administrators if you believe this is an error.'
            : 'You do not have permission to view this page. Administrative areas require server-verified moderator or administrator privileges.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to={ROUTES.LANDING}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-ice)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return Home
          </Link>
          <Link
            to={ROUTES.LOGIN}
            className="cs-btn-primary inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-4 text-sm font-medium transition-colors"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign In
          </Link>
        </div>
      </Card>
    </PageReveal>
  );
}
