import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type FeedMode =
  | 'for_you'
  | 'following'
  | 'latest'
  | 'trending'
  | 'most_helpful'
  | 'unanswered'
  | 'recommended';

export interface RankingWeights {
  topicRelevance: number;
  interestMatch: number;
  followingAuthor: number;
  freshness: number;
  freshnessHalfLifeHours: number;
  like: number;
  comment: number;
  solution: number;
  acceptedSolution: number;
  share: number;
  spamPenalty: number;
  diversityPenalty: number;
}

export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  topicRelevance: 2.5,
  interestMatch: 3.0,
  followingAuthor: 2.75,
  freshness: 2.2,
  freshnessHalfLifeHours: 72,
  like: 1.0,
  comment: 1.8,
  solution: 2.4,
  acceptedSolution: 3.2,
  share: 1.4,
  spamPenalty: 5.0,
  diversityPenalty: 0.65,
};

export interface FeedItem {
  id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  category_id: string;
  category_name: string;
  category_slug: string;
  title: string;
  description: string;
  status: string;
  accepted_solution_id: string | null;
  created_at: string;
  likes_count: number;
  comments_count: number;
  solutions_count: number;
  shares_count: number;
  views_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  score: number;
}

export interface RankableCandidate {
  id: string;
  authorId: string;
  categorySlug: string;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  solutionsCount: number;
  sharesCount: number;
  recentLikes48h?: number;
  recentComments48h?: number;
  hasAcceptedSolution: boolean;
  openReportsCount?: number;
  qualityLengthScore?: number;
}

export interface UserFeedContext {
  selectedInterests: string[];
  followedAuthorIds: string[];
  notInterestedIds: string[];
  nowMs?: number;
}

/**
 * Pure, deterministic recommendation & ranking engine.
 * Mirrors `public.get_feed()` in PostgreSQL Migration 006 so unit tests
 * and server-side scoring share identical semantics.
 */
export function rankFeedCandidates<T extends RankableCandidate>(
  candidates: T[],
  mode: FeedMode,
  context: UserFeedContext,
  weights: RankingWeights = DEFAULT_RANKING_WEIGHTS,
): Array<T & { score: number }> {
  const now = context.nowMs ?? Date.now();
  const interests = new Set(context.selectedInterests.map((s) => s.toLowerCase()));
  const followed = new Set(context.followedAuthorIds);
  const dismissed = new Set(context.notInterestedIds);

  const eligible = candidates.filter((item) => {
    if (dismissed.has(item.id)) return false;
    if (mode === 'following' && !followed.has(item.authorId)) return false;
    if (mode === 'unanswered' && item.hasAcceptedSolution) return false;
    return true;
  });

  if (mode === 'latest') {
    return eligible
      .map((item) => ({ ...item, score: 0 }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  const scored = eligible.map((item) => {
    const ageHours = Math.max((now - Date.parse(item.createdAt)) / 3_600_000, 0);
    const reports = item.openReportsCount ?? 0;
    const quality = Math.min(Math.max(item.qualityLengthScore ?? 0, 0), 1);

    let score: number;

    if (mode === 'trending') {
      const velocity =
        (item.recentLikes48h ?? item.likesCount) * 2.0 +
        (item.recentComments48h ?? item.commentsCount) * 3.0 +
        item.sharesCount * 1.5;
      score = velocity / Math.pow(ageHours + 2, 1.35) - reports * weights.spamPenalty;
    } else if (mode === 'most_helpful') {
      score =
        (item.hasAcceptedSolution ? weights.acceptedSolution : 0) +
        item.solutionsCount * weights.solution +
        Math.log1p(Math.max(item.likesCount, 0)) * weights.like -
        reports * weights.spamPenalty;
    } else {
      const matchesInterest = interests.has(item.categorySlug.toLowerCase())
        ? weights.interestMatch
        : 0;
      const followsAuthor = followed.has(item.authorId) ? weights.followingAuthor : 0;
      const freshness =
        weights.freshness / (1 + ageHours / Math.max(weights.freshnessHalfLifeHours, 1));
      const engagement =
        Math.log1p(Math.max(item.likesCount, 0)) * weights.like +
        Math.log1p(Math.max(item.commentsCount, 0)) * weights.comment +
        Math.log1p(Math.max(item.solutionsCount, 0)) * weights.solution +
        Math.log1p(Math.max(item.sharesCount, 0)) * weights.share;
      const helpfulBoost = item.hasAcceptedSolution ? weights.acceptedSolution : 0;
      const qualityBoost = quality * weights.topicRelevance * 0.4;

      score =
        matchesInterest +
        followsAuthor +
        freshness +
        engagement +
        helpfulBoost +
        qualityBoost -
        reports * weights.spamPenalty;
    }

    return { ...item, score: Math.round(score * 10000) / 10000 };
  });

  // Sort initially by raw score descending, then apply creator/topic diversity re-ranking
  scored.sort((a, b) => b.score - a.score || Date.parse(b.createdAt) - Date.parse(a.createdAt));

  if (mode === 'for_you' || mode === 'recommended') {
    const authorCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();
    const adjusted = scored.map((item) => {
      const aSeen = authorCounts.get(item.authorId) ?? 0;
      const cSeen = categoryCounts.get(item.categorySlug) ?? 0;
      authorCounts.set(item.authorId, aSeen + 1);
      categoryCounts.set(item.categorySlug, cSeen + 1);
      const penalty = (aSeen * 1.0 + cSeen * 0.35) * weights.diversityPenalty;
      return { ...item, score: Math.round((item.score - penalty) * 10000) / 10000 };
    });
    adjusted.sort((a, b) => b.score - a.score || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return adjusted;
  }

  return scored;
}

export const recommendationService = {
  async getFeed(options?: {
    mode?: FeedMode;
    limit?: number;
    offset?: number;
    categorySlug?: string | null;
  }): Promise<ServiceResult<FeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const mode = options?.mode ?? 'for_you';
    const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50);
    const offset = Math.max(options?.offset ?? 0, 0);

    const { data, error } = await (client as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: FeedItem[] | null; error: unknown }>;
    }).rpc('get_feed', {
      p_mode: mode,
      p_limit: limit,
      p_offset: offset,
      p_category_slug: options?.categorySlug ?? null,
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load feed.') };
    }

    return ok(
      (data ?? []).map((row) => ({
        ...row,
        likes_count: Number(row.likes_count ?? 0),
        comments_count: Number(row.comments_count ?? 0),
        solutions_count: Number(row.solutions_count ?? 0),
        shares_count: Number(row.shares_count ?? 0),
        views_count: Number(row.views_count ?? 0),
        score: Number(row.score ?? 0),
      })),
    );
  },
};
