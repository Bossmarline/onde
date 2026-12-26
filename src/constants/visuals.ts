/**
 * Centralized editorial photography library for CrowdSolve.
 * Cohesive daylight architectural & still-life photography stored in public/assets/.
 * Zero synthetic faces or external unverified hotlinks.
 */

export const EDITORIAL_IMAGES = {
  heroStudio: '/assets/hero-studio.webp',
  editorialCollab: '/assets/editorial-collab.webp',
  technology: '/assets/topic-technology.webp',
  design: '/assets/topic-design.webp',
  education: '/assets/topic-education.webp',
  environment: '/assets/topic-environment.webp',
  community: '/assets/topic-community.webp',
  science: '/assets/topic-science.webp',
  business: '/assets/topic-business.webp',
  engineering: '/assets/topic-engineering.webp',
  urban: '/assets/topic-urban.webp',
  agriculture: '/assets/topic-agriculture.webp',
} as const;

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  technology: EDITORIAL_IMAGES.technology,
  programming: EDITORIAL_IMAGES.technology,
  design: EDITORIAL_IMAGES.design,
  education: EDITORIAL_IMAGES.education,
  environment: EDITORIAL_IMAGES.environment,
  sustainability: EDITORIAL_IMAGES.environment,
  community: EDITORIAL_IMAGES.community,
  civic: EDITORIAL_IMAGES.urban,
  science: EDITORIAL_IMAGES.science,
  business: EDITORIAL_IMAGES.business,
  startups: EDITORIAL_IMAGES.editorialCollab,
  engineering: EDITORIAL_IMAGES.engineering,
  productivity: EDITORIAL_IMAGES.heroStudio,
  career: EDITORIAL_IMAGES.business,
  agriculture: EDITORIAL_IMAGES.agriculture,
  'daily life': EDITORIAL_IMAGES.urban,
  general: EDITORIAL_IMAGES.heroStudio,
};

export function getTopicImage(topicOrCategory?: string | null): string {
  if (!topicOrCategory) return EDITORIAL_IMAGES.heroStudio;
  const key = topicOrCategory.trim().toLowerCase();
  return CATEGORY_IMAGE_MAP[key] ?? EDITORIAL_IMAGES.editorialCollab;
}

export interface TopicCollectionItem {
  readonly name: string;
  readonly slug: string;
  readonly subtitle: string;
  readonly image: string;
  readonly accent: 'blue' | 'green' | 'amber' | 'sky' | 'slate';
}

export const TOPIC_COLLECTIONS: readonly TopicCollectionItem[] = [
  {
    name: 'Technology',
    slug: 'technology',
    subtitle: 'Open hardware, infrastructure & resilient systems',
    image: EDITORIAL_IMAGES.technology,
    accent: 'blue',
  },
  {
    name: 'Environment',
    slug: 'environment',
    subtitle: 'Watersheds, clean air & climate adaptation',
    image: EDITORIAL_IMAGES.environment,
    accent: 'green',
  },
  {
    name: 'Design',
    slug: 'design',
    subtitle: 'Accessibility, materials & public wayfinding',
    image: EDITORIAL_IMAGES.design,
    accent: 'sky',
  },
  {
    name: 'Education',
    slug: 'education',
    subtitle: 'Shared libraries, curricula & classroom tools',
    image: EDITORIAL_IMAGES.education,
    accent: 'amber',
  },
  {
    name: 'Engineering',
    slug: 'engineering',
    subtitle: 'Microgrids, solar architecture & field mechanics',
    image: EDITORIAL_IMAGES.engineering,
    accent: 'blue',
  },
  {
    name: 'Science',
    slug: 'science',
    subtitle: 'Open instruments, optics & reproducible labs',
    image: EDITORIAL_IMAGES.science,
    accent: 'slate',
  },
  {
    name: 'Community',
    slug: 'community',
    subtitle: 'Neighborhood commons, spaces & civic participation',
    image: EDITORIAL_IMAGES.community,
    accent: 'green',
  },
  {
    name: 'Agriculture',
    slug: 'agriculture',
    subtitle: 'Smart irrigation, soil stewardship & food systems',
    image: EDITORIAL_IMAGES.agriculture,
    accent: 'green',
  },
  {
    name: 'Business',
    slug: 'business',
    subtitle: 'Cooperative operations, supply chains & strategy',
    image: EDITORIAL_IMAGES.business,
    accent: 'slate',
  },
  {
    name: 'Daily Life',
    slug: 'daily-life',
    subtitle: 'Transit clarity, accessibility & everyday craft',
    image: EDITORIAL_IMAGES.urban,
    accent: 'sky',
  },
];
