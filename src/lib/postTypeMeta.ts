import type { BadgeProps } from '@/components/ui/Badge';

/**
 * The 5 primary post categories exposed in the redesigned Create (+) menu.
 */
export type PrimaryPostType =
  | 'question'
  | 'problem'
  | 'article'
  | 'poll'
  | 'information';

/**
 * Full set of post types supported by the database & badge renderer
 * (includes legacy categories so historical posts keep displaying cleanly).
 */
export type ManagedPostType =
  | PrimaryPostType
  | 'solution'
  | 'news'
  | 'education'
  | 'technology';

/**
 * Fixed 1-hour edit window for published posts.
 * Drafts remain editable anytime; published posts can only be edited within 1 hour.
 * Authors can still delete their own posts anytime.
 */
export const POST_EDIT_WINDOW_MS = 60 * 60 * 1000;

export function canEditPost(
  createdAt?: string | null,
  status?: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (status === 'draft') return true;
  if (!createdAt) return false;
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs <= POST_EDIT_WINDOW_MS;
}

export function getRemainingEditLabel(
  createdAt?: string | null,
  status?: string | null,
  nowMs: number = Date.now(),
): string | null {
  if (status === 'draft') return null;
  if (!createdAt) return null;
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return null;
  const remainingMs = POST_EDIT_WINDOW_MS - (nowMs - createdMs);
  if (remainingMs <= 0) return null;
  const mins = Math.ceil(remainingMs / 60000);
  if (mins >= 60) return '1h left';
  return `${mins}m left`;
}

export interface PostTypeConfig {
  key: ManagedPostType;
  label: string;
  shortLabel: string;
  description: string;
  badgeTone: NonNullable<BadgeProps['tone']>;
  iconColorClass: string;
  to: string;
  supportsSolvedStatus: boolean;
  supportsAnsweredStatus: boolean;
}

/**
 * EXACTLY 5 primary categories shown in the Create (+) menu and creation wizard.
 */
export const PRIMARY_POST_TYPE_CONFIGS: readonly PostTypeConfig[] = [
  {
    key: 'question',
    label: 'Ask a Question',
    shortLabel: 'Question',
    description: 'Ask the community and mark the Best Answer',
    badgeTone: 'amber',
    iconColorClass: 'bg-[#FFF6E5] text-[#B45309] border-[#FDE2B8]',
    to: '/problems/create?type=question',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: true,
  },
  {
    key: 'problem',
    label: 'Post a Problem',
    shortLabel: 'Problem',
    description: 'Explain a real problem and accept the Best Solution',
    badgeTone: 'blue',
    iconColorClass: 'bg-[#EBF4FF] text-[#1D6BFF] border-[#C9E0FF]',
    to: '/problems/create?type=problem',
    supportsSolvedStatus: true,
    supportsAnsweredStatus: false,
  },
  {
    key: 'article',
    label: 'Upload an Article / Research Paper',
    shortLabel: 'Article',
    description: 'Publish detailed knowledge, research & references',
    badgeTone: 'neutral',
    iconColorClass: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
    to: '/problems/create?type=article',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'poll',
    label: 'Create a Poll',
    shortLabel: 'Poll',
    description: 'Collect community opinions with live voting results',
    badgeTone: 'teal',
    iconColorClass: 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
    to: '/problems/create?type=poll',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'information',
    label: 'Share Information',
    shortLabel: 'Information',
    description: 'Share news, education, tips, tech & useful updates',
    badgeTone: 'info',
    iconColorClass: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
    to: '/problems/create?type=information',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
] as const;

/**
 * Legacy type configs kept only for rendering badges on historical posts & Admin filters.
 */
const LEGACY_POST_TYPE_CONFIGS: readonly PostTypeConfig[] = [
  {
    key: 'solution',
    label: 'Share a Solution',
    shortLabel: 'Solution',
    description: 'Browse open problems or share a practical fix',
    badgeTone: 'success',
    iconColorClass: 'bg-[#E8F8EF] text-[#15803D] border-[#BBE7CB]',
    to: '/problems?status=open',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'news',
    label: 'Share News',
    shortLabel: 'News',
    description: 'News, current events & updates',
    badgeTone: 'rose',
    iconColorClass: 'bg-[#FFF0F2] text-[#BE123C] border-[#FECDD3]',
    to: '/problems/create?type=information',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'education',
    label: 'Education & Learning',
    shortLabel: 'Education',
    description: 'Study guides & learning resources',
    badgeTone: 'teal',
    iconColorClass: 'bg-[#E8F7F8] text-[#0F766E] border-[#B6E6E9]',
    to: '/problems/create?type=information',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'technology',
    label: 'Technology & Innovation',
    shortLabel: 'Technology',
    description: 'Tech breakthroughs, tools & engineering tips',
    badgeTone: 'info',
    iconColorClass: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
    to: '/problems/create?type=information',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
] as const;

export const POST_TYPE_CONFIGS: readonly PostTypeConfig[] = [
  ...PRIMARY_POST_TYPE_CONFIGS,
  ...LEGACY_POST_TYPE_CONFIGS,
];

const CONFIG_MAP = new Map<string, PostTypeConfig>(
  POST_TYPE_CONFIGS.map((c) => [c.key, c]),
);

export function normalizePostType(raw?: string | null): string {
  const key = (raw ?? 'problem').toLowerCase().trim();
  if (key === 'post' || key === 'text' || key === 'image' || key === 'multi_image') {
    return 'information';
  }
  return key;
}

export function getPostTypeBadgeMeta(
  postType?: string | null,
): { key: string; label: string; tone: NonNullable<BadgeProps['tone']> } | null {
  const raw = (postType ?? '').toLowerCase().trim();
  if (!raw || raw === 'text' || raw === 'image' || raw === 'multi_image' || raw === 'post') {
    return { key: 'information', label: 'Information', tone: 'info' };
  }
  const found = CONFIG_MAP.get(raw);
  if (!found) return null;
  return { key: found.key, label: found.shortLabel, tone: found.badgeTone };
}

/**
 * Intelligent post-type-based status logic.
 * - PROBLEM: Unsolved / Solved / Closed
 * - QUESTION: Open / Answered / Closed
 * - POLL: Active / Ended
 * - ARTICLE, INFORMATION, NEWS, EDUCATION, TECHNOLOGY, SOLUTION, legacy posts: NO solved/unsolved badge!
 */
export function getIntelligentStatusMeta(item: {
  post_type?: string | null;
  status?: string | null;
  accepted_solution_id?: string | null;
  solutions_count?: number | null;
  poll?: unknown;
}): { label: string; tone: NonNullable<BadgeProps['tone']> } | null {
  const pt = (item.post_type ?? 'problem').toLowerCase().trim();

  // Never display Solved/Unsolved on informational/editorial types
  if (
    pt === 'information' ||
    pt === 'news' ||
    pt === 'education' ||
    pt === 'technology' ||
    pt === 'article' ||
    pt === 'solution' ||
    pt === 'post' ||
    pt === 'text' ||
    pt === 'image' ||
    pt === 'multi_image'
  ) {
    return null;
  }

  // Poll status: Active / Ended
  if (pt === 'poll' || Boolean(item.poll)) {
    const pollObj =
      item.poll && typeof item.poll === 'object'
        ? (item.poll as { closes_at?: string | null; expires_at?: string | null; is_closed?: boolean })
        : null;
    const endDate = pollObj?.closes_at ?? pollObj?.expires_at ?? null;
    const ended =
      item.status === 'closed' ||
      Boolean(pollObj?.is_closed) ||
      Boolean(endDate && new Date(endDate).getTime() < Date.now());
    return ended
      ? { label: 'Ended', tone: 'neutral' }
      : { label: 'Active', tone: 'teal' };
  }

  // Question status: Open / Answered / Closed (NEVER "Unsolved"/"Solved")
  if (pt === 'question') {
    if (item.status === 'closed') {
      return { label: 'Closed', tone: 'neutral' };
    }
    if (item.accepted_solution_id || item.status === 'solved') {
      return { label: 'Answered', tone: 'success' };
    }
    return { label: 'Open', tone: 'amber' };
  }

  // Problem status: Unsolved / Solved / Closed
  if (item.accepted_solution_id || item.status === 'solved') {
    return { label: 'Solved', tone: 'success' };
  }
  if (item.status === 'closed') {
    return { label: 'Closed', tone: 'neutral' };
  }
  if (pt === 'problem') {
    return { label: 'Unsolved', tone: 'amber' };
  }

  return null;
}
