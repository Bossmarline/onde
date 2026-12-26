import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileText, HelpCircle, Shield, Users } from 'lucide-react';
import { EDITORIAL_IMAGES, ROUTES } from '@/constants';
import { Badge, Card } from '@/components/ui';
import { PageReveal, ParallaxImage } from '@/components/common';

export function AboutPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-10">
      <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="flex flex-col items-start gap-4">
          <Badge tone="blue">About Crowd Solve</Badge>
          <h1 className="cs-display-title text-[var(--color-text-primary)]">
            A calmer place to solve real problems together.
          </h1>
          <p className="text-[15.5px] leading-relaxed text-[var(--color-text-secondary)]">
            Built for students, engineers, designers, researchers, and curious neighbors — Crowd Solve separates structured problems from noise so useful ideas stay easy to find, compare, and build on.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to={ROUTES.PROBLEMS_CREATE}
              className="cs-btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-medium"
            >
              <span>Ask the Crowd</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to={ROUTES.COMMUNITIES}
              className="cs-glass-pill inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-medium text-[var(--color-text-primary)]"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Explore communities</span>
            </Link>
          </div>
        </div>

        <div className="overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white p-2 shadow-[var(--shadow-lg)]">
          <ParallaxImage
            src={EDITORIAL_IMAGES.community}
            alt="Sunlit architectural courtyard with olive trees and reflecting pool"
            fetchPriority="high"
            loading="eager"
            className="aspect-[4/3] rounded-[calc(var(--radius-2xl)-6px)]"
          />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ['Free for everyone', 'No paywalls to ask questions, propose solutions, or participate in open topic communities.'],
          ['Zero AI filler', 'Every proposal and review is authored by real people sharing lived context and verifiable trade-offs.'],
          ['Built to last', 'Role-based access control, row-level security, and structured archiving keep knowledge reliable.'],
        ].map(([title, body]) => (
          <Card key={title} glass spotlight padding="md" className="flex flex-col gap-2">
            <CheckCircle2 className="h-5 w-5 text-[var(--color-accent-green)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title}</h2>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{body}</p>
          </Card>
        ))}
      </section>
    </PageReveal>
  );
}

export function HelpPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Badge tone="blue" className="w-fit">
        <HelpCircle className="h-3 w-3" aria-hidden="true" />
        Help Center
      </Badge>
      <h1 className="cs-page-title text-[var(--color-text-primary)]">How can we help?</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {([
          ['Asking great questions', 'Use context, constraints, photos, and expected outcomes so contributors give sharper answers.', ROUTES.PROBLEMS_CREATE],
          ['Frequently asked questions', 'Read quick answers about accepted solutions, moderation, and account access.', ROUTES.FAQ],
          ['Community guidelines', 'Learn how we keep conversations constructive, safe, and respectful.', ROUTES.GUIDELINES],
          ['Privacy & security', 'Understand data ownership, RLS protection, and authentication practices.', ROUTES.PRIVACY],
        ] as const).map(([title, desc, to]) => (
          <Link key={title} to={to} className="group">
            <Card interactive glass spotlight padding="md" className="flex h-full flex-col gap-2">
              <h2 className="text-base font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-blue)]">
                {title}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{desc}</p>
            </Card>
          </Link>
        ))}
      </div>
    </PageReveal>
  );
}

export function PrivacyPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Badge tone="teal" className="w-fit">
        <Shield className="h-3 w-3" aria-hidden="true" />
        Privacy Overview
      </Badge>
      <h1 className="cs-page-title text-[var(--color-text-primary)]">Privacy policy (draft)</h1>
      <Card glass padding="lg" className="flex flex-col gap-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
        <p>
          Crowd Solve minimizes collected data. Public profiles expose only fields you choose to display such as display name, username, bio, and avatar.
        </p>
        <p>
          Authentication and storage are backed by Supabase with Row Level Security policies enforcing least-privilege access on user records.
        </p>
        <p className="text-xs text-[var(--color-text-muted)]">
          Note: This is a pre-launch policy summary. Final jurisdiction-specific legal review should be completed before general public launch.
        </p>
      </Card>
    </PageReveal>
  );
}

export function TermsPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Badge tone="neutral" className="w-fit">
        <FileText className="h-3 w-3" aria-hidden="true" />
        Terms Summary
      </Badge>
      <h1 className="cs-page-title text-[var(--color-text-primary)]">Terms of service (draft)</h1>
      <Card glass padding="lg" className="flex flex-col gap-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">
        <p>
          By participating on Crowd Solve, you agree to share constructive contributions, respect intellectual property, and follow our community guidelines.
        </p>
        <p>
          Contributors retain ownership of their original submissions while granting the platform permission to display public posts within the community feed.
        </p>
        <p className="text-xs text-[var(--color-text-muted)]">
          Note: This is a pre-launch terms summary and does not constitute formal legal advice.
        </p>
      </Card>
    </PageReveal>
  );
}
