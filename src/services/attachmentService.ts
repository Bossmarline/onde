import { getSupabaseClient } from '@/lib/supabase';
import { compressImageFile, extractVideoMetadataAndThumbnail } from '@/lib/media/compression';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type StorageBucketName =
  | 'avatars'
  | 'challenge-images'
  | 'solution-attachments'
  | 'attachments'
  | 'post-media'
  | 'stories'
  | 'message-media';

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'application/pdf',
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_POST_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_STORY_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_MESSAGE_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};

export interface PostMediaRecord {
  id: string;
  problem_id?: string;
  solution_id?: string;
  storage_bucket: string;
  storage_path: string;
  media_type: 'image' | 'video' | 'document';
  mime_type: string;
  width?: number | null;
  height?: number | null;
  duration_sec?: number | null;
  thumbnail_path?: string | null;
  alt_text?: string | null;
  sort_order: number;
}

export interface UploadedMessageMedia {
  path: string;
  thumbnailPath: string | null;
  mediaType: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  signedUrl: string | null;
  thumbnailSignedUrl: string | null;
}

export function validateAttachmentFile(
  file: { type: string; size: number },
  bucket: StorageBucketName = 'solution-attachments',
): ServiceResult<string> {
  const isImageOnly = bucket === 'avatars' || bucket === 'challenge-images';
  const isStory = bucket === 'stories';
  const isPostMedia = bucket === 'post-media';
  const isMessageMedia = bucket === 'message-media';

  const maxBytes =
    bucket === 'avatars'
      ? MAX_AVATAR_BYTES
      : isPostMedia
        ? MAX_POST_MEDIA_BYTES
        : isMessageMedia
          ? MAX_MESSAGE_MEDIA_BYTES
          : isStory
            ? MAX_STORY_MEDIA_BYTES
            : MAX_ATTACHMENT_BYTES;

  if (isImageOnly && !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return fail('INVALID_FILE_TYPE', 'Only JPEG, PNG, WebP, and GIF images are allowed.', 400);
  }
  if (
    (isStory || isMessageMedia) &&
    !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type) &&
    !(ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(file.type)
  ) {
    const label = isMessageMedia ? 'Messages' : 'Stories';
    return fail('INVALID_FILE_TYPE', `${label} support JPEG, PNG, WebP, GIF images and MP4/WebM videos.`, 400);
  }

  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return fail(
      'INVALID_FILE_TYPE',
      'Only JPEG, PNG, WebP, GIF images, MP4/WebM videos, and PDF documents are allowed.',
      400,
    );
  }
  if (file.size <= 0 || file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return fail('INVALID_FILE_SIZE', `File size must be between 1 byte and ${mb} MB.`, 400);
  }
  return ok(ext);
}

/**
 * Generates an unpredictable owner-scoped storage key so user-supplied filenames
 * are never trusted inside bucket paths.
 */
export function buildAttachmentStoragePath(userId: string, ext: string): string {
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${userId}/${randomId}.${ext}`;
}

/**
 * Generates a participant-scoped storage key matching Migration 009 RLS on `message-media`:
 *   {conversationId}/{userId}/{uuid}.{ext}
 */
export function buildConversationMediaPath(conversationId: string, userId: string, ext: string): string {
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${conversationId}/${userId}/${randomId}.${ext}`;
}

export function getPublicMediaUrl(bucket: string, storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath) || storagePath.startsWith('blob:') || storagePath.startsWith('/')) {
    return storagePath;
  }
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = client.storage.from(bucket).getPublicUrl(storagePath);
  return data.publicUrl || null;
}

export async function getSignedMediaUrl(
  bucket: StorageBucketName,
  storagePath: string | null | undefined,
  expiresInSec = 3600,
): Promise<string | null> {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath) || storagePath.startsWith('blob:') || storagePath.startsWith('/')) {
    return storagePath;
  }
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.storage.from(bucket).createSignedUrl(storagePath, expiresInSec);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function getSignedMediaUrls(
  bucket: StorageBucketName,
  storagePaths: string[],
  expiresInSec = 3600,
): Promise<Record<string, string>> {
  const unique = Array.from(
    new Set(
      storagePaths.filter(
        (p) => Boolean(p) && !/^https?:\/\//i.test(p) && !p.startsWith('blob:') && !p.startsWith('/'),
      ),
    ),
  );
  if (unique.length === 0) return {};
  const client = getSupabaseClient();
  if (!client) return {};
  const { data, error } = await client.storage.from(bucket).createSignedUrls(unique, expiresInSec);
  if (error || !data) return {};
  const map: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl) {
      map[item.path] = item.signedUrl;
    }
  }
  return map;
}

export const attachmentService = {
  async uploadToBucket(
    file: File,
    bucket: StorageBucketName,
  ): Promise<ServiceResult<{ path: string; publicUrl?: string }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const validation = validateAttachmentFile(file, bucket);
    if (!validation.ok) return validation;

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to upload files.', 401);
    }

    const path = buildAttachmentStoragePath(userData.user.id, validation.data);
    const { error } = await client.storage.from(bucket).upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Upload failed.') };

    if (bucket === 'avatars' || bucket === 'challenge-images' || bucket === 'post-media' || bucket === 'stories') {
      const { data } = client.storage.from(bucket).getPublicUrl(path);
      return ok({ path, publicUrl: data.publicUrl });
    }
    return ok({ path });
  },

  async uploadPostMedia(
    problemId: string,
    file: File,
    sortOrder: number,
    onProgress?: (pct: number) => void,
  ): Promise<ServiceResult<PostMediaRecord>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const validation = validateAttachmentFile(file, 'post-media');
    if (!validation.ok) return validation;

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to upload media.', 401);
    }

    onProgress?.(10);

    let fileToUpload = file;
    let width: number | null = null;
    let height: number | null = null;
    let durationSec: number | null = null;
    let thumbnailPath: string | null = null;
    let mediaType: 'image' | 'video' | 'document' = 'document';

    if (file.type.startsWith('image/')) {
      mediaType = 'image';
      const compressed = await compressImageFile(file);
      fileToUpload = compressed.file;
      width = compressed.width || null;
      height = compressed.height || null;
      onProgress?.(35);
    } else if (file.type.startsWith('video/')) {
      mediaType = 'video';
      const meta = await extractVideoMetadataAndThumbnail(file);
      width = meta.width || null;
      height = meta.height || null;
      durationSec = meta.durationSec || null;
      onProgress?.(30);

      if (meta.thumbnailBlob) {
        const thumbPath = buildAttachmentStoragePath(userData.user.id, 'webp');
        const { error: thumbErr } = await client.storage.from('post-media').upload(thumbPath, meta.thumbnailBlob, {
          contentType: 'image/webp',
          upsert: false,
        });
        if (!thumbErr) thumbnailPath = thumbPath;
      }
      onProgress?.(45);
    }

    const finalExt = MIME_TO_EXT[fileToUpload.type] ?? validation.data;
    const storagePath = buildAttachmentStoragePath(userData.user.id, finalExt);

    const { error: uploadErr } = await client.storage.from('post-media').upload(storagePath, fileToUpload, {
      contentType: fileToUpload.type,
      upsert: false,
    });
    if (uploadErr) {
      return { ok: false, error: normalizeServiceError(uploadErr, 'Media upload failed. Check storage migration 007.') };
    }
    onProgress?.(80);

    const { data: inserted, error: dbErr } = await (client as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => {
          select: (cols: string) => {
            single: () => Promise<{ data: PostMediaRecord | null; error: unknown }>;
          };
        };
      };
    })
      .from('post_media')
      .insert({
        problem_id: problemId,
        uploader_id: userData.user.id,
        storage_bucket: 'post-media',
        storage_path: storagePath,
        media_type: mediaType,
        mime_type: fileToUpload.type,
        size_bytes: fileToUpload.size,
        width,
        height,
        duration_sec: durationSec,
        thumbnail_path: thumbnailPath,
        alt_text: file.name.slice(0, 120),
        sort_order: sortOrder,
      })
      .select('*')
      .single();

    if (dbErr || !inserted) {
      return { ok: false, error: normalizeServiceError(dbErr, 'Uploaded file could not be linked to post.') };
    }

    onProgress?.(100);
    return ok(inserted);
  },

  async uploadSolutionMedia(
    solutionId: string,
    file: File,
    sortOrder = 0,
    onProgress?: (pct: number) => void,
  ): Promise<ServiceResult<PostMediaRecord>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const validation = validateAttachmentFile(file, 'post-media');
    if (!validation.ok) return validation;

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to upload media.', 401);
    }

    onProgress?.(10);
    let fileToUpload = file;
    let width: number | null = null;
    let height: number | null = null;
    let durationSec: number | null = null;
    let thumbnailPath: string | null = null;
    let mediaType: 'image' | 'video' | 'document' = 'document';

    if (file.type.startsWith('image/')) {
      mediaType = 'image';
      const compressed = await compressImageFile(file);
      fileToUpload = compressed.file;
      width = compressed.width || null;
      height = compressed.height || null;
      onProgress?.(35);
    } else if (file.type.startsWith('video/')) {
      mediaType = 'video';
      const meta = await extractVideoMetadataAndThumbnail(file);
      width = meta.width || null;
      height = meta.height || null;
      durationSec = meta.durationSec || null;
      onProgress?.(30);
      if (meta.thumbnailBlob) {
        const thumbPath = buildAttachmentStoragePath(userData.user.id, 'webp');
        const { error: thumbErr } = await client.storage.from('post-media').upload(thumbPath, meta.thumbnailBlob, {
          contentType: 'image/webp',
          upsert: false,
        });
        if (!thumbErr) thumbnailPath = thumbPath;
      }
      onProgress?.(45);
    }

    const finalExt = MIME_TO_EXT[fileToUpload.type] ?? validation.data;
    const storagePath = buildAttachmentStoragePath(userData.user.id, finalExt);

    const { error: uploadErr } = await client.storage.from('post-media').upload(storagePath, fileToUpload, {
      contentType: fileToUpload.type,
      upsert: false,
    });
    if (uploadErr) {
      return { ok: false, error: normalizeServiceError(uploadErr, 'Solution media upload failed.') };
    }
    onProgress?.(80);

    const { data: inserted, error: dbErr } = await client
      .from('solution_media')
      .insert({
        solution_id: solutionId,
        uploader_id: userData.user.id,
        storage_bucket: 'post-media',
        storage_path: storagePath,
        media_type: mediaType,
        mime_type: fileToUpload.type,
        size_bytes: fileToUpload.size,
        width,
        height,
        duration_sec: durationSec,
        thumbnail_path: thumbnailPath,
        alt_text: file.name.slice(0, 120),
        sort_order: sortOrder,
      })
      .select('*')
      .single();

    if (dbErr || !inserted) {
      return { ok: false, error: normalizeServiceError(dbErr, 'Unable to link media to solution. Apply Migration 009.') };
    }

    onProgress?.(100);
    return ok(inserted);
  },

  async uploadMessageMedia(
    conversationId: string,
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<ServiceResult<UploadedMessageMedia>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const validation = validateAttachmentFile(file, 'message-media');
    if (!validation.ok) return validation;

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to send media.', 401);
    }

    onProgress?.(10);
    let fileToUpload = file;
    let thumbnailPath: string | null = null;
    const mediaType: 'image' | 'video' = file.type.startsWith('video/') ? 'video' : 'image';

    if (mediaType === 'image') {
      const compressed = await compressImageFile(file, { maxDimension: 1440, quality: 0.8 });
      fileToUpload = compressed.file;
      onProgress?.(40);
    } else {
      const meta = await extractVideoMetadataAndThumbnail(file);
      onProgress?.(30);
      if (meta.thumbnailBlob) {
        const thumbPath = buildConversationMediaPath(conversationId, userData.user.id, 'webp');
        const { error: thumbErr } = await client.storage.from('message-media').upload(thumbPath, meta.thumbnailBlob, {
          contentType: 'image/webp',
          upsert: false,
        });
        if (!thumbErr) thumbnailPath = thumbPath;
      }
      onProgress?.(50);
    }

    const finalExt = MIME_TO_EXT[fileToUpload.type] ?? validation.data;
    const path = buildConversationMediaPath(conversationId, userData.user.id, finalExt);

    const { error: uploadErr } = await client.storage.from('message-media').upload(path, fileToUpload, {
      contentType: fileToUpload.type,
      upsert: false,
    });
    if (uploadErr) {
      return {
        ok: false,
        error: normalizeServiceError(uploadErr, 'Unable to upload chat media. Ensure Migration 009 is applied.'),
      };
    }

    onProgress?.(85);
    const [signedUrl, thumbnailSignedUrl] = await Promise.all([
      getSignedMediaUrl('message-media', path, 3600),
      thumbnailPath ? getSignedMediaUrl('message-media', thumbnailPath, 3600) : Promise.resolve(null),
    ]);
    onProgress?.(100);

    return ok({
      path,
      thumbnailPath,
      mediaType,
      mimeType: fileToUpload.type,
      sizeBytes: fileToUpload.size,
      signedUrl,
      thumbnailSignedUrl,
    });
  },

  async uploadAttachment(file: File): Promise<ServiceResult<{ path: string }>> {
    return this.uploadToBucket(file, 'solution-attachments');
  },

  async removeFromBucket(path: string, bucket: StorageBucketName): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to remove file.') };
    return ok(null);
  },

  async removeAttachment(path: string): Promise<ServiceResult<null>> {
    return this.removeFromBucket(path, 'solution-attachments');
  },
};
