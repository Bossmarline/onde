import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { OWNER_SUPER_ADMIN_EMAIL } from '@/app/providers/AuthContext';
import { getSupabaseClient } from '@/lib/supabase';
import { securityService } from '@/services';
import { Badge, Button, Card } from '@/components/ui';

const GATEWAY_SESSION_KEY = 'cs_admin_gateway_verified_v1';
const GATEWAY_TTL_MS = 30 * 60 * 1000; // 30 minutes

function isGatewaySessionValid(userEmail: string | undefined): boolean {
  if (!userEmail || userEmail.toLowerCase() !== OWNER_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return false;
  }
  try {
    const raw = window.sessionStorage.getItem(GATEWAY_SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { email?: string; verifiedAt?: number };
    if (
      parsed.email?.toLowerCase() !== OWNER_SUPER_ADMIN_EMAIL.toLowerCase() ||
      typeof parsed.verifiedAt !== 'number'
    ) {
      return false;
    }
    return Date.now() - parsed.verifiedAt < GATEWAY_TTL_MS;
  } catch {
    return false;
  }
}

function writeGatewaySession(email: string): void {
  try {
    window.sessionStorage.setItem(
      GATEWAY_SESSION_KEY,
      JSON.stringify({ email, verifiedAt: Date.now() }),
    );
  } catch {
    // Ignore sessionStorage failures.
  }
}

/**
 * Extra fail-closed verification gateway inside `<AdminRoute ownerOnly allowedRoles={['super_admin']}>`.
 * Requires explicit confirmation on fresh tab sessions (30 min TTL), displays AAL/MFA status,
 * and logs gateway verification via `securityService.logAdminGatewayEvent`.
 */
export function AdminGateway({ children }: { children: ReactNode }) {
  const { user, isOwnerSuperAdmin, role } = useAuth();
  const [verified, setVerified] = useState<boolean>(() => isGatewaySessionValid(user?.email));
  const [aalLevel, setAalLevel] = useState<string>('aal1');
  const [nextLevel, setNextLevel] = useState<string>('aal1');
  const [confirming, setConfirming] = useState(false);

  const authorized =
    isOwnerSuperAdmin &&
    role === 'super_admin' &&
    user?.email?.toLowerCase() === OWNER_SUPER_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (!authorized || verified) return;
    let active = true;
    const client = getSupabaseClient();
    if (!client) return;

    void client.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(({ data }) => {
        if (!active || !data) return;
        setAalLevel(data.currentLevel ?? 'aal1');
        setNextLevel(data.nextLevel ?? 'aal1');
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authorized, verified]);

  const handleEnter = async () => {
    if (!authorized || !user?.email) return;
    setConfirming(true);
    try {
      await securityService.logAdminGatewayEvent('gateway_verified', {
        aal_level: aalLevel,
        next_level: nextLevel,
      });
    } catch {
      // Do not block verified owner access if audit RPC isn't yet deployed.
    } finally {
      writeGatewaySession(user.email);
      setVerified(true);
      setConfirming(false);
    }
  };

  if (!authorized) {
    return (
      <main className="mx-auto flex min-h-[70dvh] w-full max-w-md items-center justify-center px-4 py-12">
        <Card glass padding="lg" className="w-full rounded-[var(--radius-xl)] text-center">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">Access Denied</h1>
          <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
            This console is strictly restricted to the verified platform owner.
          </p>
          <div className="mt-5">
            <Link to={ROUTES.HOME}>
              <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Return Home
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  if (verified) {
    return <>{children}</>;
  }

  const mfaEnrolled = aalLevel === 'aal2';

  return (
    <main className="mx-auto flex min-h-[75dvh] w-full max-w-md items-center justify-center px-4 py-12">
      <Card glass padding="lg" className="w-full rounded-[var(--radius-xl)]">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
            <ShieldCheck className="h-5.5 w-5.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
              Admin Access Gateway
            </h1>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              Confirm your privileged session before entering the console.
            </p>
          </div>
        </div>

        <dl className="mt-5 flex flex-col gap-2.5 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/60 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--color-text-muted)]">Owner Account</dt>
            <dd className="truncate font-semibold text-[var(--color-text-primary)]">
              {OWNER_SUPER_ADMIN_EMAIL}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--color-text-muted)]">Role Verified</dt>
            <dd>
              <Badge tone="blue">super_admin</Badge>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--color-text-muted)]">AAL / MFA Status</dt>
            <dd>
              <Badge tone={mfaEnrolled ? 'green' : 'amber'}>
                {mfaEnrolled ? 'AAL2 • MFA Verified' : `${aalLevel.toUpperCase()} • ${nextLevel === 'aal2' ? 'MFA Pending' : 'MFA Not Enrolled'}`}
              </Badge>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--color-text-muted)]">Gateway Window</dt>
            <dd className="font-medium text-[var(--color-text-secondary)]">30 minutes (this tab)</dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-col gap-2">
          <Button
            type="button"
            variant="primary"
            size="lg"
            isLoading={confirming}
            onClick={() => void handleEnter()}
            className="min-h-[44px] w-full"
          >
            Enter Admin Console
          </Button>
          <Link to={ROUTES.HOME} className="w-full">
            <Button type="button" variant="outline" size="md" className="min-h-[44px] w-full">
              Cancel &amp; Return Home
            </Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
