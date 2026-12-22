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

      <header className="flex h-[var(--header-height)] items-center justify-between px-4 pt-2 sm:px-8">
        <BrandLogo pill showTagline />
        <Link
          to={ROUTES.LANDING}
          className="sky-pill inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-[var(--color-text-primary)] transition-transform hover:scale-[1.03]"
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
