import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ROUTES } from '@/constants';
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--color-bg-canvas)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="cs-header sticky top-0 z-30">
        <div className="mx-auto flex h-[var(--header-height)] w-full max-w-[var(--content-max-width)] items-center justify-between px-4 sm:px-6">
          <BrandLogo to={ROUTES.LANDING} />
          <Link
            to={ROUTES.LANDING}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-white px-3 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to site</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        className="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6"
      >
        <div className="w-full max-w-[420px]">
          <Outlet />
        </div>
        <div className="mt-6">
          <SupabaseStatusBadge />
        </div>
      </main>
    </div>
  );
}
