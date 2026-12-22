import { FileText, HelpCircle, Info, Shield } from 'lucide-react';
import { ROUTES } from '@/constants';
import { RoutePlaceholder } from '@/components/common';

export function AboutPage() {
  return (
    <RoutePlaceholder
      section="Public"
      routePath={ROUTES.ABOUT}
      title="About CrowdSolve"
      description="CrowdSolve is built to turn everyday observation into structured, community-driven problem solving — starting in India and designed to scale globally."
      icon={<Info className="h-5 w-5" aria-hidden="true" />}
      plannedItems={[
        'Mission, core philosophy, and open-knowledge commitments',
        'Community principles for constructive collaboration',
        'Free-for-users sustainability overview',
        'Roadmap milestones and contributor guidelines',
      ]}
    />
  );
}

export function HelpPage() {
  return (
    <RoutePlaceholder
      section="Public"
      routePath={ROUTES.HELP}
      title="Help Center"
      description="Guidance on publishing clear problem statements, submitting practical solutions, joining communities, and keeping CrowdSolve constructive."
      icon={<HelpCircle className="h-5 w-5" aria-hidden="true" />}
      plannedItems={[
        'Getting started with publishing problems and solutions',
        'Community etiquette, reporting, and moderation appeals',
        'Account security, email verification, and password recovery',
        'Frequently asked questions for students and teams',
      ]}
    />
  );
}

export function PrivacyPage() {
  return (
    <RoutePlaceholder
      section="Legal"
      routePath={ROUTES.PRIVACY}
      tone="teal"
      title="Privacy Policy"
      description="Draft shell for CrowdSolve's privacy practices covering data minimization, authentication records, user-generated content, and account deletion."
      icon={<Shield className="h-5 w-5" aria-hidden="true" />}
      plannedItems={[
        'Data collection scope and Supabase storage boundaries',
        'Row Level Security and least-privilege access practices',
        'Cookie and session storage disclosure',
        'User rights for data export and account removal',
      ]}
    />
  );
}

export function TermsPage() {
  return (
    <RoutePlaceholder
      section="Legal"
      routePath={ROUTES.TERMS}
      tone="neutral"
      title="Terms of Service"
      description="Draft shell for platform usage rules, acceptable content standards, intellectual property ownership of contributions, and moderation enforcement."
      icon={<FileText className="h-5 w-5" aria-hidden="true" />}
      plannedItems={[
        'Acceptable use and anti-spam / anti-abuse expectations',
        'Contributor ownership and open-knowledge sharing terms',
        'Moderation, suspension, and reporting procedures',
        'Jurisdiction and future update notification terms',
      ]}
    />
  );
}
