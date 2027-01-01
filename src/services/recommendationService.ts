import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';
import type { PollData } from './pollService';
import type { PostMediaRecord } from './attachmentService';
import { solutionService, type PopularSolutionSummary } from './solutionService';

export type FeedMode =
  | 'for_you'
  | 'following'
  | 'latest'
  | 'trending'
  | 'most_helpful'
  | 'unanswered'
  | 'recommended'
  | 'popular_solutions';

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
  author_is_verified?: boolean;
  category_id: string;
  category_name: string;
  category_slug: string;
  title: string;
  description: string;
  status: string;
  post_type?: string;
  accepted_solution_id: string | null;
  created_at: string;
  likes_count: number;
  comments_count: number;
  solutions_count: number;
  shares_count: number;
  views_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  is_following_author?: boolean;
  is_anonymous?: boolean;
  bounty_points?: number;
  links?: Array<{ url: string; label?: string }>;
  reposts_count?: number;
  reposted_by_me?: boolean;
  is_following_problem?: boolean;
  media?: PostMediaRecord[];
  poll?: PollData | null;
  tags?: string[];
  score: number;
}

export interface PersonalizedCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
  is_followed: boolean;
  signal_score: number;
  problems_count: number;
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
 * Pure helper ensuring anonymous posts never leak author identity in UI displays.
 */
export function maskAnonymousFeedItem(item: FeedItem, viewerUserId?: string | null): FeedItem {
  if (!item.is_anonymous) return item;
  if (viewerUserId && item.author_id && item.author_id === viewerUserId) {
    return item;
  }
  return {
    ...item,
    author_id: '',
    author_username: 'anonymous',
    author_display_name: 'Anonymous',
    author_avatar_url: null,
    author_is_verified: false,
    is_following_author: false,
  };
}

/**
 * Pure, deterministic recommendation & ranking engine.
 * Mirrors `public.get_feed_v2()` in PostgreSQL Migrations 007/009 so unit tests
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
    if (mode === 'popular_solutions' && item.solutionsCount <= 0) return false;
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
    } else if (mode === 'popular_solutions') {
      score =
        (item.hasAcceptedSolution ? weights.acceptedSolution * 1.5 : 0) +
        item.solutionsCount * weights.solution * 1.4 +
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

/**
 * Mixes a chronologically sorted (newest-first) batch so the top 2 newest posts
 * always stay at the very top, then interleaves 2 newer posts with 1 older post.
 * Scales cleanly for 100+ posts without hiding older discussions.
 */
export function mixLatestWithOlderPosts<T extends { created_at: string }>(items: T[]): T[] {
  if (items.length <= 3) return items;
  const sorted = [...items].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  const topPinned = sorted.slice(0, 2);
  const rest = sorted.slice(2);
  const mid = Math.ceil(rest.length / 2);
  const newerPool = rest.slice(0, mid);
  const olderPool = rest.slice(mid);

  const mixed: T[] = [...topPinned];
  let nIdx = 0;
  let oIdx = 0;
  while (nIdx < newerPool.length || oIdx < olderPool.length) {
    if (nIdx < newerPool.length) mixed.push(newerPool[nIdx++]!);
    if (nIdx < newerPool.length) mixed.push(newerPool[nIdx++]!);
    if (oIdx < olderPool.length) mixed.push(olderPool[oIdx++]!);
  }
  return mixed;
}

function normalizeFeedRow(row: FeedItem): FeedItem {
  const isAnon = Boolean(row.is_anonymous);
  const hideAuthor = isAnon && (!row.author_id || row.author_username === 'anonymous');
  return {
    ...row,
    author_id: hideAuthor ? '' : (row.author_id ?? ''),
    author_username: hideAuthor ? 'anonymous' : row.author_username,
    author_display_name: hideAuthor ? 'Anonymous' : row.author_display_name,
    author_avatar_url: hideAuthor ? null : row.author_avatar_url,
    author_is_verified: hideAuthor ? false : Boolean(row.author_is_verified),
    is_following_author: hideAuthor ? false : Boolean(row.is_following_author),
    is_anonymous: isAnon,
    bounty_points: Number(row.bounty_points ?? 0),
    links: Array.isArray(row.links) ? row.links : [],
    reposts_count: Number(row.reposts_count ?? 0),
    reposted_by_me: Boolean(row.reposted_by_me),
    is_following_problem: Boolean(row.is_following_problem),
    post_type: row.post_type ?? 'problem',
    likes_count: Number(row.likes_count ?? 0),
    comments_count: Number(row.comments_count ?? 0),
    solutions_count: Number(row.solutions_count ?? 0),
    shares_count: Number(row.shares_count ?? 0),
    views_count: Number(row.views_count ?? 0),
    media: Array.isArray(row.media) ? row.media : [],
    poll: row.poll && row.poll.id ? row.poll : null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    score: Number(row.score ?? 0),
  };
}

function isMissingRpcError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === 'PGRST202' ||
    e.code === '42883' ||
    /could not find the function/i.test(e.message ?? '')
  );
}

export const recommendationService = {
  async getFeed(options?: {
    mode?: FeedMode;
    limit?: number;
    offset?: number;
    categorySlug?: string | null;
    excludeIds?: string[];
  }): Promise<ServiceResult<FeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const mode = options?.mode ?? 'for_you';
    const limit = Math.min(Math.max(options?.limit ?? 15, 1), 50);
    const offset = Math.max(options?.offset ?? 0, 0);
    const categorySlug = options?.categorySlug?.trim() || null;
    const excludeIds = options?.excludeIds ?? [];

    const rpcClient = client as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: FeedItem[] | null; error: unknown }>;
    };

    // 1. Try get_feed_v2 (Migration 007/009)
    const v2 = await rpcClient.rpc('get_feed_v2', {
      p_mode: mode,
      p_limit: limit,
      p_offset: offset,
      p_category_slug: categorySlug,
      p_exclude_ids: excludeIds,
    });

    if (!v2.error) {
      const normalized = (v2.data ?? []).map(normalizeFeedRow);
      if (normalized.length > 0) {
        const missingLinksIds = normalized
          .filter((item) => !item.links || item.links.length === 0)
          .map((item) => item.id);
        if (missingLinksIds.length > 0) {
          try {
            const { data: linkRows } = await client
              .from('problems')
              .select('id, links')
              .in('id', missingLinksIds);
            if (linkRows && linkRows.length > 0) {
              const linkMap = new Map<string, Array<{ url: string; label?: string }>>();
              for (const r of linkRows) {
                if (Array.isArray(r.links) && r.links.length > 0) {
                  linkMap.set(r.id, r.links as Array<{ url: string; label?: string }>);
                }
              }
              if (linkMap.size > 0) {
                return ok(
                  normalized.map((item) =>
                    linkMap.has(item.id) ? { ...item, links: linkMap.get(item.id) } : item,
                  ),
                );
              }
            }
          } catch {
            // graceful fallback to RPC rows
          }
        }
      }
      const finalItems = mode === 'latest' ? mixLatestWithOlderPosts(normalized) : normalized;
      return ok(finalItems);
    }

    // 2. Fallback to get_feed (Migration 006)
    if (isMissingRpcError(v2.error)) {
      const v1Mode = mode === 'popular_solutions' ? 'most_helpful' : mode;
      const v1 = await rpcClient.rpc('get_feed', {
        p_mode: v1Mode,
        p_limit: limit,
        p_offset: offset,
        p_category_slug: categorySlug,
      });

      if (!v1.error) {
        const excludeSet = new Set(excludeIds);
        return ok((v1.data ?? []).filter((r) => !excludeSet.has(r.id)).map(normalizeFeedRow));
      }

      if (!isMissingRpcError(v1.error)) {
        return { ok: false, error: normalizeServiceError(v1.error, 'Unable to load feed.') };
      }

      return {
        ok: false,
        error: {
          code: 'MIGRATION_REQUIRED',
          message:
            'Run Supabase Migrations 006, 007, and 009 to enable the live engagement feed, stories, media, and polls.',
          status: 503,
        },
      };
    }

    return { ok: false, error: normalizeServiceError(v2.error, 'Unable to load feed.') };
  },

  async getPopularSolutions(limit = 20, offset = 0): Promise<ServiceResult<PopularSolutionSummary[]>> {
    return solutionService.listPopularSolutions(limit, offset);
  },

  async getPersonalizedCategories(): Promise<ServiceResult<PersonalizedCategory[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string) => Promise<{ data: PersonalizedCategory[] | null; error: unknown }>;
    }).rpc('get_personalized_categories');

    if (!error && Array.isArray(data)) {
      return ok(
        data.map((c) => ({
          ...c,
          is_followed: Boolean(c.is_followed),
          signal_score: Number(c.signal_score ?? 0),
          problems_count: Number(c.problems_count ?? 0),
        })),
      );
    }

    // Fallback to public.categories table (M001–M006)
    const { data: fallback, error: fbErr } = await client
      .from('categories')
      .select('id, name, slug, description, icon, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (fbErr) {
      return { ok: false, error: normalizeServiceError(fbErr, 'Unable to load categories.') };
    }

    return ok(
      (fallback ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        icon: c.icon,
        sort_order: c.sort_order,
        is_followed: false,
        signal_score: 0,
        problems_count: 0,
      })),
    );
  },
};
