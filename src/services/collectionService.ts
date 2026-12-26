import type { Database } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type SavedCollectionRow = Database['public']['Tables']['saved_collections']['Row'];
export type SavedCollectionItemRow = Database['public']['Tables']['saved_collection_items']['Row'];

export interface CollectionWithCount extends SavedCollectionRow {
  items_count: number;
}

export interface CollectionItemDetail extends SavedCollectionItemRow {
  problem?: {
    id: string;
    title: string;
    status: string;
    created_at: string;
  } | null;
  solution?: {
    id: string;
    problem_id: string;
    title: string;
    created_at: string;
  } | null;
}

function isMissingM009Error(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === '42P01' ||
    e.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(e.message ?? '')
  );
}

function migrationMissingError() {
  return fail(
    'MIGRATION_REQUIRED',
    'Saved collections require Supabase Migration 009.',
    503,
  );
}

export const collectionService = {
  async listMyCollections(): Promise<ServiceResult<CollectionWithCount[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to view your collections.', 401);
    }

    const { data, error } = await client
      .from('saved_collections')
      .select('*, saved_collection_items(count)')
      .eq('user_id', userData.user.id)
      .order('updated_at', { ascending: false });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load collections.') };
    }

    const rows = (data ?? []) as unknown as Array<
      SavedCollectionRow & { saved_collection_items?: Array<{ count: number }> }
    >;

    return ok(
      rows.map((r) => ({
        id: r.id,
        user_id: r.user_id,
        name: r.name,
        description: r.description,
        is_private: r.is_private,
        created_at: r.created_at,
        updated_at: r.updated_at,
        items_count: Number(r.saved_collection_items?.[0]?.count ?? 0),
      })),
    );
  },

  async createCollection(input: {
    name: string;
    description?: string;
    isPrivate?: boolean;
  }): Promise<ServiceResult<SavedCollectionRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to create a collection.', 401);
    }

    const name = input.name.trim();
    if (!name || name.length > 80) {
      return fail('INVALID_NAME', 'Collection name must be between 1 and 80 characters.', 400);
    }

    const { data, error } = await client
      .from('saved_collections')
      .insert({
        user_id: userData.user.id,
        name,
        description: input.description?.trim() ?? '',
        is_private: input.isPrivate ?? true,
      })
      .select('*')
      .single();

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to create collection.') };
    }
    return ok(data);
  },

  async updateCollection(
    id: string,
    patch: { name?: string; description?: string; isPrivate?: boolean },
  ): Promise<ServiceResult<SavedCollectionRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const updates: Database['public']['Tables']['saved_collections']['Update'] = {};
    if (patch.name !== undefined) updates.name = patch.name.trim();
    if (patch.description !== undefined) updates.description = patch.description.trim();
    if (patch.isPrivate !== undefined) updates.is_private = patch.isPrivate;

    const { data, error } = await client
      .from('saved_collections')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to update collection.') };
    }
    return ok(data);
  },

  async deleteCollection(id: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.from('saved_collections').delete().eq('id', id);
    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to delete collection.') };
    }
    return ok(null);
  },

  async listCollectionItems(collectionId: string): Promise<ServiceResult<CollectionItemDetail[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('saved_collection_items')
      .select(
        '*, problems:problem_id(id, title, status, created_at), solutions:solution_id(id, problem_id, title, created_at)',
      )
      .eq('collection_id', collectionId)
      .order('added_at', { ascending: false });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load collection items.') };
    }

    const rows = (data ?? []) as unknown as Array<
      SavedCollectionItemRow & {
        problems?: CollectionItemDetail['problem'];
        solutions?: CollectionItemDetail['solution'];
      }
    >;

    return ok(
      rows.map((r) => ({
        id: r.id,
        collection_id: r.collection_id,
        problem_id: r.problem_id,
        solution_id: r.solution_id,
        added_at: r.added_at,
        problem: r.problems ?? null,
        solution: r.solutions ?? null,
      })),
    );
  },

  async addProblemToCollection(
    collectionId: string,
    problemId: string,
  ): Promise<ServiceResult<SavedCollectionItemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('saved_collection_items')
      .insert({ collection_id: collectionId, problem_id: problemId })
      .select('*')
      .single();

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to add item to collection.') };
    }
    return ok(data);
  },

  async addSolutionToCollection(
    collectionId: string,
    solutionId: string,
  ): Promise<ServiceResult<SavedCollectionItemRow>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client
      .from('saved_collection_items')
      .insert({ collection_id: collectionId, solution_id: solutionId })
      .select('*')
      .single();

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to add solution to collection.') };
    }
    return ok(data);
  },

  async removeItem(itemId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.from('saved_collection_items').delete().eq('id', itemId);
    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to remove item from collection.') };
    }
    return ok(null);
  },
};
