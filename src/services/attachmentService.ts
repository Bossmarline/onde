import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type StorageBucketName = 'avatars' | 'challenge-images' | 'solution-attachments' | 'attachments';

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function validateAttachmentFile(
  file: { type: string; size: number },
  bucket: StorageBucketName = 'solution-attachments',
): ServiceResult<string> {
  const isImageOnly = bucket === 'avatars' || bucket === 'challenge-images';
  const maxBytes = bucket === 'avatars' ? MAX_AVATAR_BYTES : MAX_ATTACHMENT_BYTES;

  if (isImageOnly && !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return fail('INVALID_FILE_TYPE', 'Only JPEG, PNG, and WebP images are allowed.', 400);
  }
  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return fail(
      'INVALID_FILE_TYPE',
      'Only JPEG, PNG, WebP images and PDF documents are allowed.',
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

    if (bucket === 'avatars' || bucket === 'challenge-images') {
      const { data } = client.storage.from(bucket).getPublicUrl(path);
      return ok({ path, publicUrl: data.publicUrl });
    }
    return ok({ path });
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
