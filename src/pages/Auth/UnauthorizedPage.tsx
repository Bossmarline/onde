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
      <Card padding="lg" className="glass-card w-full max-w-md text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>

        <Badge tone="rose" className="mb-3">
          403 · Access Restricted
        </Badge>

        <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)]">
          {reason === 'suspended' ? 'Account Suspended' : 'Unauthorized Access'}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {reason === 'suspended'
            ? 'Your account is currently suspended and cannot access protected areas. Contact platform administrators if you believe this is an error.'
            : 'You do not have permission to view this page. Administrative areas require server-verified moderator or administrator privileges.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to={ROUTES.LANDING}
            className="sky-pill inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-semibold text-[var(--color-text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return Home
          </Link>
          <Link
            to={ROUTES.LOGIN}
            className="sky-btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-semibold"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign In
          </Link>
        </div>
      </Card>
    </PageReveal>
  );
}
