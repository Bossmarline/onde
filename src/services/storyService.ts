import { getSupabaseClient } from '@/lib/supabase';
import { compressImageFile, extractVideoMetadataAndThumbnail } from '@/lib/media/compression';
import { buildAttachmentStoragePath, getPublicMediaUrl, validateAttachmentFile } from './attachmentService';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export interface StoryItem {
  id: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  storage_bucket: string;
  storage_path: string;
  media_url: string | null;
  thumbnail_url: string | null;
  media_type: 'image' | 'video';
  caption: string | null;
  duration_sec: number;
  created_at: string;
  expires_at: string;
  viewed_by_me: boolean;
}

export interface StoryGroup {
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  has_unseen: boolean;
  stories: StoryItem[];
}

export const storyService = {
  async listActiveStories(): Promise<ServiceResult<StoryGroup[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    const uid = userData.user?.id ?? null;
    if (!uid) return ok([]);

    const nowIso = new Date().toISOString();
    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          gt: (col: string, val: string) => {
            order: (c: string, o: { ascending: boolean }) => {
              limit: (n: number) => Promise<{
                data: Array<{
                  id: string;
                  author_id: string;
                  storage_bucket: string;
                  storage_path: string;
                  thumbnail_path: string | null;
                  media_type: 'image' | 'video';
                  caption: string | null;
                  duration_sec: number;
                  created_at: string;
                  expires_at: string;
                  profiles?: {
                    username: string;
                    display_name: string;
                    avatar_url: string | null;
                    is_verified?: boolean;
                  } | null;
                }> | null;
                error: unknown;
              }>;
            };
          };
        };
      };
    })
      .from('stories')
      .select(
        'id, author_id, storage_bucket, storage_path, thumbnail_path, media_type, caption, duration_sec, created_at, expires_at, profiles:author_id(username, display_name, avatar_url, is_verified)',
      )
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(80);

    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Stories require Migration 007.') };
    }

    const rows = data ?? [];
    if (rows.length === 0) return ok([]);

    // Hydrate viewed_by_me
    const storyIds = rows.map((r) => r.id);
    const { data: viewedData } = await (client as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            in: (c2: string, vals: string[]) => Promise<{ data: Array<{ story_id: string }> | null }>;
          };
        };
      };
    })
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', uid)
      .in('story_id', storyIds);

    const viewedSet = new Set((viewedData ?? []).map((v) => v.story_id));

    const groups = new Map<string, StoryGroup>();
    for (const row of rows) {
      const prof = row.profiles;
      const item: StoryItem = {
        id: row.id,
        author_id: row.author_id,
        author_username: prof?.username ?? 'member',
        author_display_name: prof?.display_name ?? 'Member',
        author_avatar_url: prof?.avatar_url ?? null,
        author_is_verified: Boolean(prof?.is_verified),
        storage_bucket: row.storage_bucket,
        storage_path: row.storage_path,
        media_url: getPublicMediaUrl(row.storage_bucket, row.storage_path),
        thumbnail_url: getPublicMediaUrl(row.storage_bucket, row.thumbnail_path),
        media_type: row.media_type,
        caption: row.caption,
        duration_sec: row.duration_sec || 6,
        created_at: row.created_at,
        expires_at: row.expires_at,
        viewed_by_me: viewedSet.has(row.id),
      };

      const existing = groups.get(row.author_id);
      if (existing) {
        existing.stories.push(item);
        if (!item.viewed_by_me) existing.has_unseen = true;
      } else {
        groups.set(row.author_id, {
          author_id: row.author_id,
          author_username: item.author_username,
          author_display_name: item.author_display_name,
          author_avatar_url: item.author_avatar_url,
          author_is_verified: item.author_is_verified,
          has_unseen: !item.viewed_by_me,
          stories: [item],
        });
      }
    }

    // Order each user's stories oldest-to-newest inside viewer, and unseen groups first (own story first if present)
    const result = Array.from(groups.values()).map((g) => ({
      ...g,
      stories: g.stories.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)),
    }));
    result.sort((a, b) => {
      if (a.author_id === uid) return -1;
      if (b.author_id === uid) return 1;
      if (a.has_unseen !== b.has_unseen) return a.has_unseen ? -1 : 1;
      const aTime = Date.parse(a.stories[a.stories.length - 1]?.created_at ?? '');
      const bTime = Date.parse(b.stories[b.stories.length - 1]?.created_at ?? '');
      return bTime - aTime;
    });

    return ok(result);
  },

  async createStory(file: File, caption?: string): Promise<ServiceResult<{ id: string }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const validation = validateAttachmentFile(file, 'stories');
    if (!validation.ok) return validation;

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to post a story.', 401);
    }

    const isVideo = file.type.startsWith('video/');
    let fileToUpload = file;
    let durationSec = 6;
    let thumbnailPath: string | null = null;

    if (isVideo) {
      const meta = await extractVideoMetadataAndThumbnail(file);
      durationSec = Math.min(Math.max(Math.round(meta.durationSec || 10), 3), 30);
      if (meta.thumbnailBlob) {
        const tp = buildAttachmentStoragePath(userData.user.id, 'webp');
        const { error: tErr } = await client.storage.from('stories').upload(tp, meta.thumbnailBlob, {
          contentType: 'image/webp',
          upsert: false,
        });
        if (!tErr) thumbnailPath = tp;
      }
    } else {
      const compressed = await compressImageFile(file, { maxDimension: 1280, quality: 0.82 });
      fileToUpload = compressed.file;
    }

    const ext = fileToUpload.type === 'image/webp' ? 'webp' : validation.data;
    const path = buildAttachmentStoragePath(userData.user.id, ext);

    const { error: uploadErr } = await client.storage.from('stories').upload(path, fileToUpload, {
      contentType: fileToUpload.type,
      upsert: false,
    });
    if (uploadErr) {
      return { ok: false, error: normalizeServiceError(uploadErr, 'Unable to upload story media.') };
    }

    const { data: row, error: dbErr } = await (client as unknown as {
      from: (t: string) => {
        insert: (r: Record<string, unknown>) => {
          select: (c: string) => { single: () => Promise<{ data: { id: string } | null; error: unknown }> };
        };
      };
    })
      .from('stories')
      .insert({
        author_id: userData.user.id,
        storage_bucket: 'stories',
        storage_path: path,
        thumbnail_path: thumbnailPath,
        media_type: isVideo ? 'video' : 'image',
        caption: caption?.trim().slice(0, 280) || null,
        duration_sec: durationSec,
      })
      .select('id')
      .single();

    if (dbErr || !row) {
      return { ok: false, error: normalizeServiceError(dbErr, 'Unable to publish story.') };
    }
    return ok(row);
  },

  async recordView(storyId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return ok(null);

    const { error } = await (client as unknown as {
      from: (t: string) => {
        upsert: (row: Record<string, unknown>, opts: { onConflict: string }) => Promise<{ error: unknown }>;
      };
    })
      .from('story_views')
      .upsert(
        { story_id: storyId, viewer_id: userData.user.id },
        { onConflict: 'story_id,viewer_id' },
      );

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to record view.') };
    return ok(null);
  },

  async reactToStory(storyId: string, reaction: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return fail('UNAUTHENTICATED', 'Sign in to react.', 401);

    const { error } = await (client as unknown as {
      from: (t: string) => {
        upsert: (row: Record<string, unknown>, opts: { onConflict: string }) => Promise<{ error: unknown }>;
      };
    })
      .from('story_reactions')
      .upsert(
        { story_id: storyId, user_id: userData.user.id, reaction: reaction.trim().slice(0, 16) },
        { onConflict: 'story_id,user_id' },
      );

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to react to story.') };
    return ok(null);
  },

  async deleteStory(storyId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await (client as unknown as {
      from: (t: string) => {
        delete: () => { eq: (c: string, v: string) => Promise<{ error: unknown }> };
      };
    })
      .from('stories')
      .delete()
      .eq('id', storyId);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete story.') };
    return ok(null);
  },
};
