import type { BadgeProps } from '@/components/ui/Badge';

export type ManagedPostType =
  | 'question'
  | 'problem'
  | 'solution'
  | 'news'
  | 'education'
  | 'technology'
  | 'article'
  | 'poll';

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

export const POST_TYPE_CONFIGS: readonly PostTypeConfig[] = [
  {
    key: 'question',
    label: 'Ask a Question',
    shortLabel: 'Question',
    description: 'Get direct answers and help from peers',
    badgeTone: 'amber',
    iconColorClass:
      'bg-[#FFF6E5] text-[#B45309] border-[#FDE2B8]',
    to: '/problems/create?type=question',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: true,
  },
  {
    key: 'problem',
    label: 'Post a Problem',
    shortLabel: 'Problem',
    description: 'Describe a challenge and select the Best Solution',
    badgeTone: 'blue',
    iconColorClass:
      'bg-[#EBF4FF] text-[#1D6BFF] border-[#C9E0FF]',
    to: '/problems/create?type=problem',
    supportsSolvedStatus: true,
    supportsAnsweredStatus: false,
  },
  {
    key: 'solution',
    label: 'Share a Solution',
    shortLabel: 'Solution',
    description: 'Browse open problems or share a practical fix',
    badgeTone: 'success',
    iconColorClass:
      'bg-[#E8F8EF] text-[#15803D] border-[#BBE7CB]',
    to: '/problems?status=open',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'news',
    label: 'Share News',
    shortLabel: 'News',
    description: 'Post verified news, current events & updates',
    badgeTone: 'rose',
    iconColorClass:
      'bg-[#FFF0F2] text-[#BE123C] border-[#FECDD3]',
    to: '/problems/create?type=news',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'education',
    label: 'Education & Learning',
    shortLabel: 'Education',
    description: 'Share notes, study guides & learning resources',
    badgeTone: 'teal',
    iconColorClass:
      'bg-[#E8F7F8] text-[#0F766E] border-[#B6E6E9]',
    to: '/problems/create?type=education',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'technology',
    label: 'Technology & Innovation',
    shortLabel: 'Technology',
    description: 'Share tech breakthroughs, tools & engineering tips',
    badgeTone: 'info',
    iconColorClass:
      'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE]',
    to: '/problems/create?type=technology',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'article',
    label: 'Write an Article',
    shortLabel: 'Article',
    description: 'Publish a detailed story, essay or deep dive',
    badgeTone: 'neutral',
    iconColorClass:
      'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
    to: '/problems/create?type=article',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
  {
    key: 'poll',
    label: 'Create a Poll',
    shortLabel: 'Poll',
    description: 'Collect community opinions with live voting',
    badgeTone: 'teal',
    iconColorClass:
      'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
    to: '/problems/create?type=poll',
    supportsSolvedStatus: false,
    supportsAnsweredStatus: false,
  },
] as const;

const CONFIG_MAP = new Map<string, PostTypeConfig>(
  POST_TYPE_CONFIGS.map((c) => [c.key, c]),
);

export function normalizePostType(raw?: string | null): string {
  const key = (raw ?? 'problem').toLowerCase().trim();
  if (key === 'post' || key === 'text' || key === 'image' || key === 'multi_image') {
    return 'problem';
  }
  return key;
}

export function getPostTypeBadgeMeta(
  postType?: string | null,
): { key: string; label: string; tone: NonNullable<BadgeProps['tone']> } | null {
  const raw = (postType ?? '').toLowerCase().trim();
  if (!raw || raw === 'text' || raw === 'image' || raw === 'multi_image' || raw === 'post') {
    return null;
  }
  const found = CONFIG_MAP.get(raw);
  if (!found) return null;
  return { key: found.key, label: found.shortLabel, tone: found.badgeTone };
}

/**
 * Intelligent post-type-based status logic.
 * - PROBLEM: Unsolved / Solved
 * - QUESTION: Unanswered / Answered
 * - POLL: Active / Ended
 * - NEWS, EDUCATION, TECHNOLOGY, ARTICLE, SOLUTION, legacy posts: NO solved/unsolved badge!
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
    pt === 'news' ||
    pt === 'education' ||
    pt === 'technology' ||
    pt === 'article' ||
    pt === 'solution' ||
    pt === 'post'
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

  // Question status: Unanswered / Answered (NEVER "Unsolved"/"Solved")
  if (pt === 'question') {
    if (item.accepted_solution_id || item.status === 'solved') {
      return { label: 'Answered', tone: 'success' };
    }
    if ((item.solutions_count ?? 0) > 0) {
      return { label: 'Answered', tone: 'blue' };
    }
    return { label: 'Unanswered', tone: 'amber' };
  }

  // Problem status: Unsolved / Solved
  if (item.accepted_solution_id || item.status === 'solved') {
    return { label: 'Solved', tone: 'success' };
  }
  if (item.status === 'closed') {
    return { label: 'Closed', tone: 'neutral' };
  }
  if (pt === 'problem') {
    return { label: 'Unsolved', tone: 'amber' };
  }

  // Legacy text/image/multi_image posts do not show Unsolved
  return null;
}
