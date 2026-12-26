import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type CommunityRow = Database['public']['Tables']['communities']['Row'];
export type CommunityMemberRow = Database['public']['Tables']['community_members']['Row'];

export interface CommunitySummary extends CommunityRow {
  is_member?: boolean;
  my_role?: 'member' | 'moderator' | 'owner' | null;
  category_name?: string | null;
  category_slug?: string | null;
}

export interface CommunityMemberProfile {
  user_id: string;
  role: 'member' | 'moderator' | 'owner';
  joined_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified: boolean;
}

export interface CreateCommunityInput {
  name: string;
  slug?: string;
  description?: string;
  rules?: string;
  categoryId?: string | null;
  coverUrl?: string | null;
  avatarUrl?: string | null;
  isPrivate?: boolean;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export const communityService = {
  async listCommunities(options?: {
    search?: string;
    categoryId?: string;
    limit?: number;
  }): Promise<ServiceResult<CommunitySummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const max = Math.min(Math.max(options?.limit ?? 40, 1), 100);
    let query = client
      .from('communities')
      .select('*, categories:category_id(name, slug)')
      .order('members_count', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(max);

    if (options?.categoryId) {
      query = query.eq('category_id', options.categoryId);
    }
    if (options?.search?.trim()) {
      const safe = options.search.trim().replace(/[%,()]/g, '');
      query = query.or(`name.ilike.%${safe}%,description.ilike.%${safe}%,slug.ilike.%${safe}%`);
    }

    const { data, error } = await query;
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load communities.') };
    }

    const { data: userData } = await client.auth.getUser();
    const myMemberships = new Map<string, 'member' | 'moderator' | 'owner'>();
    if (userData.user) {
      const { data: mems } = await client
        .from('community_members')
        .select('community_id, role')
        .eq('user_id', userData.user.id);
      for (const m of mems ?? []) {
        myMemberships.set(m.community_id, m.role);
      }
    }

    const rows = (data ?? []) as unknown as Array<
      CommunityRow & { categories?: { name: string; slug: string } | null }
    >;

    return ok(
      rows.map((r) => ({
        ...r,
        is_member: myMemberships.has(r.id),
        my_role: myMemberships.get(r.id) ?? null,
        category_name: r.categories?.name ?? null,
        category_slug: r.categories?.slug ?? null,
      })),
    );
  },

  async listMyCommunities(): Promise<ServiceResult<CommunitySummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return ok([]);

    const { data, error } = await client
      .from('community_members')
      .select('role, communities:community_id(*)')
      .eq('user_id', userData.user.id)
      .order('joined_at', { ascending: false });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load your communities.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      role: 'member' | 'moderator' | 'owner';
      communities: CommunityRow | null;
    }>;

    return ok(
      rows
        .filter((r): r is { role: 'member' | 'moderator' | 'owner'; communities: CommunityRow } => Boolean(r.communities))
        .map((r) => ({
          ...r.communities,
          is_member: true,
          my_role: r.role,
        })),
    );
  },

  async getBySlugOrId(identifier: string): Promise<ServiceResult<CommunitySummary | null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
    const { data, error } = await client
      .from('communities')
      .select('*, categories:category_id(name, slug)')
      .eq(isUuid ? 'id' : 'slug', identifier)
      .maybeSingle();

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load community.') };
    }
    if (!data) return ok(null);

    const row = data as unknown as CommunityRow & { categories?: { name: string; slug: string } | null };
    let isMember = false;
    let myRole: 'member' | 'moderator' | 'owner' | null = null;
    const { data: userData } = await client.auth.getUser();
    if (userData.user) {
      const { data: mem } = await client
        .from('community_members')
        .select('role')
        .eq('community_id', row.id)
        .eq('user_id', userData.user.id)
        .maybeSingle();
      if (mem) {
        isMember = true;
        myRole = mem.role;
      }
    }

    return ok({
      ...row,
      is_member: isMember,
      my_role: myRole,
      category_name: row.categories?.name ?? null,
      category_slug: row.categories?.slug ?? null,
    });
  },

  async createCommunity(input: CreateCommunityInput): Promise<ServiceResult<CommunityRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to create a community.', 401);
    }

    const name = input.name.trim();
    if (name.length < 3 || name.length > 80) {
      return fail('INVALID_NAME', 'Community name must be between 3 and 80 characters.', 400);
    }
    const slug = slugify(input.slug || name);
    if (!slug) {
      return fail('INVALID_SLUG', 'Enter a valid alphanumeric community name or slug.', 400);
    }

    const { data, error } = await client
      .from('communities')
      .insert({
        name,
        slug,
        description: input.description?.trim() ?? '',
        rules: input.rules?.trim() ?? '',
        category_id: input.categoryId ?? null,
        created_by: userData.user.id,
        cover_url: input.coverUrl ?? null,
        avatar_url: input.avatarUrl ?? null,
        is_private: Boolean(input.isPrivate),
      })
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to create community.') };
    }
    return ok(data);
  },

  async updateCommunity(
    communityId: string,
    patch: Partial<{
      name: string;
      description: string;
      rules: string;
      coverUrl: string | null;
      avatarUrl: string | null;
      isPrivate: boolean;
    }>,
  ): Promise<ServiceResult<CommunityRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const updates: Database['public']['Tables']['communities']['Update'] = {};
    if (patch.name !== undefined) updates.name = patch.name.trim();
    if (patch.description !== undefined) updates.description = patch.description.trim();
    if (patch.rules !== undefined) updates.rules = patch.rules.trim();
    if (patch.coverUrl !== undefined) updates.cover_url = patch.coverUrl;
    if (patch.avatarUrl !== undefined) updates.avatar_url = patch.avatarUrl;
    if (patch.isPrivate !== undefined) updates.is_private = patch.isPrivate;

    const { data, error } = await client
      .from('communities')
      .update(updates)
      .eq('id', communityId)
      .select('*')
      .single();

    if (error || !data) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to update community.') };
    }
    return ok(data);
  },

  async joinCommunity(communityId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to join a community.', 401);
    }

    const { error } = await client.from('community_members').insert({
      community_id: communityId,
      user_id: userData.user.id,
      role: 'member',
    });

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to join community.') };
    }
    return ok(null);
  },

  async leaveCommunity(communityId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to leave a community.', 401);
    }

    const { error } = await client
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', userData.user.id);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to leave community.') };
    }
    return ok(null);
  },

  async listMembers(communityId: string, limit = 50): Promise<ServiceResult<CommunityMemberProfile[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('community_members')
      .select('user_id, role, joined_at, profiles:user_id(username, display_name, avatar_url, is_verified)')
      .eq('community_id', communityId)
      .order('joined_at', { ascending: true })
      .limit(Math.min(Math.max(limit, 1), 100));

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to load community members.') };
    }

    const rows = (data ?? []) as unknown as Array<{
      user_id: string;
      role: 'member' | 'moderator' | 'owner';
      joined_at: string;
      profiles?: {
        username: string;
        display_name: string;
        avatar_url: string | null;
        is_verified: boolean;
      } | null;
    }>;

    return ok(
      rows.map((r) => ({
        user_id: r.user_id,
        role: r.role,
        joined_at: r.joined_at,
        username: r.profiles?.username ?? 'member',
        display_name: r.profiles?.display_name ?? 'Member',
        avatar_url: r.profiles?.avatar_url ?? null,
        is_verified: Boolean(r.profiles?.is_verified),
      })),
    );
  },
};
