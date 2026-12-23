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
 * Redirects unauthenticated visitors to /login preserving destination path.
 */
export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { loading, isAuthenticated, isSuspended } = useAuth();
  const location = useLocation();

  if (loading) {
    return <GuardLoadingScreen />;
  }

  if (isSuspended) {
    return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'suspended' }} />;
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname }} />;
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Fail-closed RBAC route guard for /admin and nested admin routes.
 * - Unauthenticated (or unconfigured Supabase) -> /login
 * - Authenticated without required server-verified role -> /unauthorized
 * Note: Frontend guards improve UX only; PostgreSQL RLS + RPCs enforce real security.
 */
export function AdminRoute({
  allowedRoles = ['super_admin', 'admin', 'moderator'],
  children,
}: {
  allowedRoles?: readonly UserRole[];
  children?: ReactNode;
}) {
  const { loading, isAuthenticated, isSuspended, role } = useAuth();
  const location = useLocation();

  if (loading) {
    return <GuardLoadingScreen />;
  }

  if (!isAuthenticated) {
    if (isSuspended) {
      return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'suspended' }} />;
    }
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname }} />;
  }

  if (!allowedRoles.includes(role)) {
    return <Navigate to={ROUTES.UNAUTHORIZED} replace state={{ reason: 'role' }} />;
  }

  return children ? <>{children}</> : <Outlet />;
}
