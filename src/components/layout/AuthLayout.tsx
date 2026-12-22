import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ROUTES } from '@/constants';
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="flex h-[var(--header-height)] items-center justify-between px-4 sm:px-8">
        <BrandLogo />
        <Link
          to={ROUTES.LANDING}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to site
        </Link>
      </header>

      <main
        id="main-content"
        className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6"
      >
        <div className="w-full max-w-md">
          <Outlet />
        </div>
        <div className="mt-6">
          <SupabaseStatusBadge />
        </div>
      </main>
    </div>
  );
}
