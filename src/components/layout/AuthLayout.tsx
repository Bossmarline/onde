import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { EDITORIAL_IMAGES, ROUTES } from '@/constants';
import { BrandLogo, SupabaseStatusBadge } from '@/components/common';

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="cs-header sticky top-0 z-30">
        <div className="mx-auto flex h-[var(--header-height)] w-full max-w-[var(--content-max-width)] items-center justify-between px-4 sm:px-6">
          <BrandLogo showTagline to={ROUTES.LANDING} />
          <Link
            to={ROUTES.LANDING}
            className="cs-glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to site</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_430px]"
      >
        <div className="hidden overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border-subtle)] bg-white shadow-[var(--shadow-md)] lg:block">
          <div className="relative aspect-[4/3] overflow-hidden">
            <img
              src={EDITORIAL_IMAGES.editorialCollab}
              alt="Sunlit studio table with architectural sketchbooks and laptops"
              fetchPriority="high"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/70 via-[#0d1526]/12 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-7 text-white">
              <p className="text-xs font-medium tracking-[0.06em] text-white/80 uppercase">
                Crowd Solve
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold leading-snug tracking-[-0.02em] !text-white">
                Where thoughtful questions meet practical solutions.
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85">
                Publish problems with rich context, compare step-by-step proposals, and collaborate openly.
              </p>
            </div>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[430px] flex-col items-center">
          <div className="w-full">
            <Outlet />
          </div>
          <div className="mt-5">
            <SupabaseStatusBadge />
          </div>
        </div>
      </main>
    </div>
  );
}
