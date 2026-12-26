import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type SearchProblemResult =
  Database['public']['Functions']['search_problems']['Returns'][number];

export type ProblemSearchSort =
  | 'latest'
  | 'oldest'
  | 'most_voted'
  | 'most_discussed'
  | 'most_solutions';

export interface SearchProblemsInput {
  query?: string;
  categorySlug?: string;
  status?: string;
  sort?: ProblemSearchSort;
  limit?: number;
  offset?: number;
}

export interface TrendingSearchTerm {
  query: string;
  search_count: number;
}

export interface HashtagSearchResultItem {
  id: string;
  title: string;
  description: string;
  status: string;
  post_type: string;
  created_at: string;
  category_name: string;
  category_slug: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  is_anonymous: boolean;
  likes_count: number;
  comments_count: number;
  solutions_count: number;
}

export interface UnifiedSearchResult {
  problems: Array<{
    id: string;
    title: string;
    description: string;
    status: string;
    post_type?: string;
    created_at: string;
    category_name: string;
    category_slug: string;
    author_username: string;
    author_display_name: string;
    author_avatar_url: string | null;
    author_is_verified?: boolean;
    likes_count: number;
    comments_count: number;
  }>;
  users: Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    bio: string | null;
    is_verified?: boolean;
    followers_count: number;
    is_following: boolean;
  }>;
  solutions: Array<{
    id: string;
    problem_id: string;
    title: string;
    content: string;
    votes_score: number;
    created_at: string;
    problem_title: string;
    author_username: string;
    author_display_name: string;
    author_is_verified?: boolean;
  }>;
  topics: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    icon: string | null;
    problems_count: number;
  }>;
}

const HISTORY_STORAGE_KEY = 'cs_recent_searches_v1';

function readLocalHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items: string[]): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, 10)));
  } catch {
    // ignore storage quota errors
  }
}

export const searchService = {
  async searchProblems(input: SearchProblemsInput): Promise<ServiceResult<SearchProblemResult[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('search_problems', {
      p_query: input.query?.trim() || null,
      p_category_slug: input.categorySlug?.trim() || null,
      p_status: input.status?.trim() || null,
      p_sort: input.sort ?? 'latest',
      p_limit: Math.min(Math.max(input.limit ?? 20, 1), 50),
      p_offset: Math.max(input.offset ?? 0, 0),
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Search failed. Please try again.') };
    return ok(data ?? []);
  },

  async searchAll(query: string, limit = 15): Promise<ServiceResult<UnifiedSearchResult>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const term = query.trim();
    if (!term) return ok({ problems: [], users: [], solutions: [], topics: [] });

    // Try unified RPC (Migration 007)
    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: UnifiedSearchResult | null; error: unknown }>;
    }).rpc('search_all', { p_query: term, p_limit: Math.min(Math.max(limit, 1), 30) });

    if (!error && data) {
      return ok({
        problems: data.problems ?? [],
        users: data.users ?? [],
        solutions: data.solutions ?? [],
        topics: data.topics ?? [],
      });
    }

    // Fallback: query existing tables directly so multi-entity search always works
    const pat = `%${term}%`;
    const [probRes, userRes, catRes] = await Promise.all([
      client.rpc('search_problems', {
        p_query: term,
        p_category_slug: null,
        p_status: null,
        p_sort: 'latest',
        p_limit: limit,
        p_offset: 0,
      }),
      client
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio')
        .or(`username.ilike.${pat},display_name.ilike.${pat}`)
        .limit(10),
      client
        .from('categories')
        .select('id, name, slug, description, icon')
        .eq('is_active', true)
        .or(`name.ilike.${pat},slug.ilike.${pat}`)
        .limit(8),
    ]);

    return ok({
      problems: (probRes.data ?? []).map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description.slice(0, 180),
        status: p.status,
        created_at: p.created_at,
        category_name: 'General',
        category_slug: 'general',
        author_username: `member_${p.author_id.slice(0, 6)}`,
        author_display_name: `Member ${p.author_id.slice(0, 6)}`,
        author_avatar_url: null,
        likes_count: Math.max(0, p.votes_score),
        comments_count: p.comments_count,
      })),
      users: (userRes.data ?? []).map((u) => ({
        ...u,
        followers_count: 0,
        is_following: false,
      })),
      solutions: [],
      topics: (catRes.data ?? []).map((c) => ({ ...c, problems_count: 0 })),
    });
  },

  async getTrendingSearches(limit = 10): Promise<ServiceResult<TrendingSearchTerm[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: TrendingSearchTerm[] | null; error: unknown }>;
    }).rpc('get_trending_searches', { p_limit: Math.min(Math.max(limit, 1), 25) });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load trending searches.') };
    }
    return ok(
      (data ?? []).map((r) => ({
        query: String(r.query ?? ''),
        search_count: Number(r.search_count ?? 0),
      })),
    );
  },

  async searchByHashtag(tag: string, limit = 20): Promise<ServiceResult<HashtagSearchResultItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const clean = tag.trim().replace(/^#+/, '');
    if (!clean) return ok([]);

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: HashtagSearchResultItem[] | null; error: unknown }>;
    }).rpc('search_by_hashtag', {
      p_tag: clean,
      p_limit: Math.min(Math.max(limit, 1), 50),
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to search hashtag.') };
    }
    return ok(
      (data ?? []).map((r) => ({
        ...r,
        author_is_verified: Boolean(r.author_is_verified),
        is_anonymous: Boolean(r.is_anonymous),
        likes_count: Number(r.likes_count ?? 0),
        comments_count: Number(r.comments_count ?? 0),
        solutions_count: Number(r.solutions_count ?? 0),
      })),
    );
  },

  async listRecentSearches(): Promise<string[]> {
    const client = getSupabaseClient();
    if (!client) return readLocalHistory();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return readLocalHistory();

    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (k: string, v: string) => {
            order: (c2: string, o: { ascending: boolean }) => {
              limit: (n: number) => Promise<{ data: Array<{ query: string }> | null; error: unknown }>;
            };
          };
        };
      };
    })
      .from('search_history')
      .select('query')
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })
      .limit(12);

    if (error || !data) return readLocalHistory();
    const unique = Array.from(new Set(data.map((r) => r.query))).slice(0, 8);
    return unique;
  },

  async addRecentSearch(query: string): Promise<void> {
    const clean = query.trim().slice(0, 120);
    if (!clean) return;

    const current = readLocalHistory().filter((q) => q.toLowerCase() !== clean.toLowerCase());
    writeLocalHistory([clean, ...current]);

    const client = getSupabaseClient();
    if (!client) return;
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return;

    await (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
      };
    })
      .from('search_history')
      .insert({ user_id: userData.user.id, query: clean });
  },

  async clearRecentSearches(): Promise<void> {
    writeLocalHistory([]);

    const client = getSupabaseClient();
    if (!client) return;
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return;

    await (client as unknown as {
      from: (t: string) => {
        delete: () => { eq: (k: string, v: string) => Promise<{ error: unknown }> };
      };
    })
      .from('search_history')
      .delete()
      .eq('user_id', userData.user.id);
  },
};
