import { getSupabaseClient } from '@/lib/supabase';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function validateAttachmentFile(file: { type: string; size: number }): ServiceResult<string> {
  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return fail(
      'INVALID_FILE_TYPE',
      'Only JPEG, PNG, WebP images and PDF documents are allowed.',
      400,
    );
  }
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    return fail('INVALID_FILE_SIZE', 'File size must be between 1 byte and 5 MB.', 400);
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
  async uploadAttachment(file: File): Promise<ServiceResult<{ path: string }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const validation = validateAttachmentFile(file);
    if (!validation.ok) return validation;

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to upload attachments.', 401);
    }

    const path = buildAttachmentStoragePath(userData.user.id, validation.data);
    const { error } = await client.storage.from('attachments').upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Upload failed.') };
    return ok({ path });
  },

  async removeAttachment(path: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.storage.from('attachments').remove([path]);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to remove file.') };
    return ok(null);
  },
};
