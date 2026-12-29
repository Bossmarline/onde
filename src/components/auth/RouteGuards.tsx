import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { UserRole } from '@/types';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { Skeleton } from '@/components/ui';

function GuardLoadingScreen() {
  return (
    <main className="mx-auto flex min-h-[60dvh] w-full max-w-md flex-col justify-center gap-3 px-4 py-12">
      <Skeleton className="h-8 w-44" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-32 w-full rounded-[20px]" />
    </main>
  );
}

/**
 * Requires an active authenticated session (non-suspended).
 */
export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { loading, isAuthenticated, isSuspended } = useAuth();
  const location = useLocation();

  if (loading) return <GuardLoadingScreen />;
  if (isSuspended) {
    return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'suspended' }} />;
  }
  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname }} />;
  }
  return children ? <>{children}</> : <Outlet />;
}

/**
 * Prevents already signed-in users from opening /login, /register, or /forgot-password.
 * Redirects authenticated sessions directly to /home.
 */
export function GuestOnlyRoute({ children }: { children?: ReactNode }) {
  const { loading, isAuthenticated } = useAuth();

  if (loading) return <GuardLoadingScreen />;
  if (isAuthenticated) {
    return <Navigate to={ROUTES.HOME} replace />;
  }
  return children ? <>{children}</> : <Outlet />;
}

/**
 * Strict fail-closed owner-only RBAC guard for /admin and ALL nested /admin/* routes.
 * - Unauthenticated -> /login
 * - Authenticated non-owner (email != ekanshtwr@gmail.com OR DB role != super_admin) -> /unauthorized
 * Note: PostgreSQL RLS + is_owner_super_admin() enforce the exact same check server-side.
 */
export function AdminRoute({
  allowedRoles = ['super_admin'],
  ownerOnly = true,
  children,
}: {
  allowedRoles?: readonly UserRole[];
  ownerOnly?: boolean;
  children?: ReactNode;
}) {
  const { loading, roleLoading, isAuthenticated, isSuspended, role, isOwnerSuperAdmin } = useAuth();
  const location = useLocation();

  if (loading || roleLoading) return <GuardLoadingScreen />;

  if (!isAuthenticated) {
    if (isSuspended) {
      return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'suspended' }} />;
    }
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname }} />;
  }

  if (ownerOnly && !isOwnerSuperAdmin) {
    return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'role' }} />;
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'role' }} />;
  }

  return children ? <>{children}</> : <Outlet />;
}
