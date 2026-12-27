import type { RealtimeChannel } from '@supabase/supabase-js';
import { envConfig, getSupabaseClient } from '@/lib/supabase';
import {
  extractVideoMetadataAndThumbnail,
  optimizeImageVariants,
  tryClientCompressVideo,
} from '@/lib/media/compression';
import { validateFileSignature } from '@/lib/media/signatureCheck';
import type {
  MediaProcessingStatusDb,
  ProblemVisibilityDb,
  VideoKindDb,
  VideoModerationStatusDb,
  VideoProcessingModeDb,
  VideoShareChannelDb,
} from '@/types/database';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

export type VideoKind = VideoKindDb;
export type VideoFeedMode = 'for_you' | 'following' | 'trending' | 'latest';
export type MediaProcessingStatus = MediaProcessingStatusDb;

export interface UploadLimitsConfig {
  max_video_mb: number;
  max_video_duration_sec: number;
  max_reel_duration_sec: number;
  max_image_mb: number;
  max_video_resolution: number;
  allowed_video_formats: string[];
  allowed_image_formats: string[];
}

export const DEFAULT_UPLOAD_LIMITS: UploadLimitsConfig = {
  max_video_mb: 100,
  max_video_duration_sec: 600,
  max_reel_duration_sec: 180,
  max_image_mb: 15,
  max_video_resolution: 1920,
  allowed_video_formats: ['video/mp4', 'video/quicktime', 'video/webm'],
  allowed_image_formats: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'image/avif',
  ],
};

export interface VideoFeedItem {
  id: string;
  user_id: string;
  kind: VideoKind;
  title: string;
  description: string;
  category_id: string | null;
  category_slug: string | null;
  hashtags: string[];
  media_asset_id: string | null;
  storage_bucket: string;
  storage_path: string;
  video_url: string | null;
  thumbnail_bucket: string;
  thumbnail_path: string | null;
  thumbnail_url: string | null;
  hls_manifest_path: string | null;
  quality_variants: unknown[];
  mime_type: string;
  file_size: number;
  original_file_size: number;
  width: number | null;
  height: number | null;
  duration_sec: number;
  trim_start_sec: number;
  trim_end_sec: number | null;
  aspect_ratio: string | null;
  processing_status: MediaProcessingStatus;
  processing_error: string | null;
  processing_mode: VideoProcessingModeDb;
  visibility: ProblemVisibilityDb;
  moderation_status: VideoModerationStatusDb;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  saves_count: number;
  views_count: number;
  watch_time_total_sec: number;
  completion_count: number;
  is_featured: boolean;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  is_following: boolean;
  liked_by_me: boolean;
  saved_by_me: boolean;
  score: number;
}

export interface VideoCommentItem {
  id: string;
  video_id: string;
  user_id: string;
  parent_comment_id: string | null;
  content: string;
  is_hidden: boolean;
  likes_count: number;
  created_at: string;
  updated_at: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  liked_by_me: boolean;
}

export interface VideoUploadInput {
  file: File;
  kind: VideoKind;
  title: string;
  description?: string;
  categoryId?: string | null;
  categorySlug?: string | null;
  hashtags?: string[];
  visibility?: ProblemVisibilityDb;
  customThumbnailBlob?: Blob | null;
  trimStartSec?: number;
  trimEndSec?: number | null;
}

export interface VideoUploadProgress {
  stage: 'validating' | 'optimizing' | 'uploading_video' | 'uploading_thumbnail' | 'finalizing' | 'ready' | 'failed';
  percent: number;
  message: string;
}

export interface OptimizedImageUploadResult {
  assetId: string;
  bucket: string;
  storagePath: string;
  previewPath: string | null;
  thumbnailPath: string | null;
  fullUrl: string | null;
  previewUrl: string | null;
  thumbnailUrl: string | null;
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
  format: string;
}

export interface UserVideoStats {
  total_videos: number;
  total_reels: number;
  total_views: number;
}

export interface AdminVideoRow {
  id: string;
  user_id: string;
  kind: VideoKind;
  title: string;
  category_slug: string | null;
  storage_bucket: string;
  storage_path: string;
  thumbnail_bucket: string;
  thumbnail_path: string | null;
  mime_type: string;
  file_size: number;
  original_file_size: number;
  duration_sec: number;
  processing_status: MediaProcessingStatus;
  processing_error: string | null;
  processing_mode: VideoProcessingModeDb;
  visibility: ProblemVisibilityDb;
  moderation_status: VideoModerationStatusDb;
  is_featured: boolean;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  saves_count: number;
  views_count: number;
  created_at: string;
  published_at: string | null;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
}

export interface AdminMediaPipelineStats {
  total_videos: number;
  total_reels: number;
  ready_count: number;
  processing_count: number;
  uploading_count: number;
  failed_count: number;
  flagged_count: number;
  removed_count: number;
  total_views: number;
  total_likes: number;
  total_comments: number;
  total_shares: number;
  total_saves: number;
  total_watch_time_sec: number;
  storage_bytes_videos: number;
  original_bytes_videos: number;
  storage_bytes_images: number;
  storage_bytes_total: number;
  original_bytes_total: number;
  bytes_saved: number;
  total_media_assets: number;
  queued_jobs: number;
  failed_jobs: number;
  limits: UploadLimitsConfig;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function encodeStoragePath(storagePath: string): string {
  return storagePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function computeAspectRatio(width: number | null, height: number | null): string | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9:16';
  if (Math.abs(ratio - 4 / 5) < 0.08) return '4:5';
  if (Math.abs(ratio - 1) < 0.08) return '1:1';
  if (Math.abs(ratio - 4 / 3) < 0.08) return '4:3';
  if (Math.abs(ratio - 16 / 9) < 0.08) return '16:9';
  return `${width}:${height}`;
}

function sanitizeHashtags(raw?: string[]): string[] {
  if (!raw || raw.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of raw) {
    const clean = tag.replace(/^#+/, '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (clean && clean.length <= 40 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 20) break;
    }
  }
  return out;
}

function resolveBucketPublicUrl(bucket: string, path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || path.startsWith('blob:') || path.startsWith('/')) {
    return path;
  }
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = client.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl || null;
}

function mapFeedRow(row: Record<string, unknown>): VideoFeedItem {
  const storageBucket = String(row.storage_bucket ?? 'post-videos');
  const storagePath = String(row.storage_path ?? '');
  const thumbnailBucket = String(row.thumbnail_bucket ?? 'video-thumbnails');
  const thumbnailPath = row.thumbnail_path ? String(row.thumbnail_path) : null;

  return {
    id: String(row.id ?? ''),
    user_id: String(row.user_id ?? ''),
    kind: row.kind === 'reel' ? 'reel' : 'video',
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    category_id: row.category_id ? String(row.category_id) : null,
    category_slug: row.category_slug ? String(row.category_slug) : null,
    hashtags: Array.isArray(row.hashtags) ? row.hashtags.map(String) : [],
    media_asset_id: row.media_asset_id ? String(row.media_asset_id) : null,
    storage_bucket: storageBucket,
    storage_path: storagePath,
    video_url: resolveBucketPublicUrl(storageBucket, storagePath),
    thumbnail_bucket: thumbnailBucket,
    thumbnail_path: thumbnailPath,
    thumbnail_url: resolveBucketPublicUrl(thumbnailBucket, thumbnailPath),
    hls_manifest_path: row.hls_manifest_path ? String(row.hls_manifest_path) : null,
    quality_variants: Array.isArray(row.quality_variants) ? row.quality_variants : [],
    mime_type: String(row.mime_type ?? 'video/mp4'),
    file_size: Number(row.file_size ?? 0),
    original_file_size: Number(row.original_file_size ?? 0),
    width: row.width !== null && row.width !== undefined ? Number(row.width) : null,
    height: row.height !== null && row.height !== undefined ? Number(row.height) : null,
    duration_sec: Number(row.duration_sec ?? 0),
    trim_start_sec: Number(row.trim_start_sec ?? 0),
    trim_end_sec: row.trim_end_sec !== null && row.trim_end_sec !== undefined ? Number(row.trim_end_sec) : null,
    aspect_ratio: row.aspect_ratio ? String(row.aspect_ratio) : null,
    processing_status: String(row.processing_status ?? 'READY') as MediaProcessingStatus,
    processing_error: row.processing_error ? String(row.processing_error) : null,
    processing_mode: String(row.processing_mode ?? 'client_optimized') as VideoProcessingModeDb,
    visibility: String(row.visibility ?? 'public') as ProblemVisibilityDb,
    moderation_status: String(row.moderation_status ?? 'approved') as VideoModerationStatusDb,
    likes_count: Number(row.likes_count ?? 0),
    comments_count: Number(row.comments_count ?? 0),
    shares_count: Number(row.shares_count ?? 0),
    saves_count: Number(row.saves_count ?? 0),
    views_count: Number(row.views_count ?? 0),
    watch_time_total_sec: Number(row.watch_time_total_sec ?? 0),
    completion_count: Number(row.completion_count ?? 0),
    is_featured: Boolean(row.is_featured),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
    published_at: row.published_at ? String(row.published_at) : null,
    author_username: String(row.author_username ?? 'creator'),
    author_display_name: String(row.author_display_name ?? 'Creator'),
    author_avatar_url: row.author_avatar_url ? String(row.author_avatar_url) : null,
    author_is_verified: Boolean(row.author_is_verified),
    is_following: Boolean(row.is_following),
    liked_by_me: Boolean(row.liked_by_me),
    saved_by_me: Boolean(row.saved_by_me),
    score: Number(row.score ?? 0),
  };
}

function uploadBlobWithProgress(params: {
  bucket: string;
  storagePath: string;
  body: Blob | File;
  contentType: string;
  accessToken: string;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { bucket, storagePath, body, contentType, accessToken, onProgress, signal } = params;
  const baseUrl = envConfig.supabaseUrl.replace(/\/+$/, '');
  const endpoint = `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeStoragePath(storagePath)}`;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload cancelled.', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();

    const onAbort = () => {
      xhr.abort();
    };

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };

    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', envConfig.supabaseAnonKey);
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
        return;
      }
      let message = `Upload failed (HTTP ${xhr.status}).`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        if (parsed.message) message = parsed.message;
        else if (parsed.error) message = parsed.error;
      } catch {
        // Keep safe HTTP status fallback message
      }
      reject(new Error(message));
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Network error during file upload. Please check your connection and try again.'));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException('Upload cancelled.', 'AbortError'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    xhr.send(body);
  });
}

type DynamicResult<T = unknown> = Promise<{ data: T | null; error: unknown }>;
type DynamicDb = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: unknown) => {
        maybeSingle: () => DynamicResult<Record<string, unknown>>;
        is: (col2: string, val2: unknown) => {
          order: (col3: string, opts: { ascending: boolean }) => {
            limit: (n: number) => DynamicResult<Array<Record<string, unknown>>>;
          };
        };
      };
      in: (col: string, vals: string[]) => {
        eq: (col2: string, val2: unknown) => DynamicResult<Array<Record<string, unknown>>>;
      } & DynamicResult<Array<Record<string, unknown>>>;
    };
    insert: (row: Record<string, unknown>) => {
      select: (cols: string) => {
        single: () => DynamicResult<Record<string, unknown>>;
      };
    };
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: unknown) => DynamicResult<unknown>;
    };
    delete: () => {
      eq: (col: string, val: unknown) => DynamicResult<unknown>;
    };
  };
  rpc: (fn: string, args?: Record<string, unknown>) => DynamicResult<unknown>;
};

export const videoService = {
  async getUploadLimits(): Promise<ServiceResult<UploadLimitsConfig>> {
    const client = getSupabaseClient();
    if (!client) return ok(DEFAULT_UPLOAD_LIMITS);
    const db = client as unknown as DynamicDb;

    const { data, error } = await db
      .from('platform_settings')
      .select(
        'max_video_mb, max_video_duration_sec, max_reel_duration_sec, max_image_mb, max_video_resolution, allowed_video_formats, allowed_image_formats',
      )
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return ok(DEFAULT_UPLOAD_LIMITS);
    }

    return ok({
      max_video_mb: Number(data.max_video_mb ?? DEFAULT_UPLOAD_LIMITS.max_video_mb),
      max_video_duration_sec: Number(
        data.max_video_duration_sec ?? DEFAULT_UPLOAD_LIMITS.max_video_duration_sec,
      ),
      max_reel_duration_sec: Number(
        data.max_reel_duration_sec ?? DEFAULT_UPLOAD_LIMITS.max_reel_duration_sec,
      ),
      max_image_mb: Number(data.max_image_mb ?? DEFAULT_UPLOAD_LIMITS.max_image_mb),
      max_video_resolution: Number(
        data.max_video_resolution ?? DEFAULT_UPLOAD_LIMITS.max_video_resolution,
      ),
      allowed_video_formats: Array.isArray(data.allowed_video_formats)
        ? data.allowed_video_formats.map(String)
        : DEFAULT_UPLOAD_LIMITS.allowed_video_formats,
      allowed_image_formats: Array.isArray(data.allowed_image_formats)
        ? data.allowed_image_formats.map(String)
        : DEFAULT_UPLOAD_LIMITS.allowed_image_formats,
    });
  },

  async uploadOptimizedImageSet(
    file: File,
    opts?: {
      bucket?: 'post-images' | 'profile-media';
      mediaType?: 'image' | 'avatar' | 'cover' | 'thumbnail';
      postId?: string | null;
      visibility?: ProblemVisibilityDb;
      maxFull?: number;
      maxPreview?: number;
      maxThumb?: number;
      quality?: number;
    },
  ): Promise<ServiceResult<OptimizedImageUploadResult>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const sig = await validateFileSignature(file);
    if (!sig.valid || !sig.detectedMime?.startsWith('image/')) {
      return fail(
        'INVALID_IMAGE_SIGNATURE',
        sig.reason ?? 'Only valid JPEG, PNG, WebP, GIF, HEIC, HEIF, or AVIF images are allowed.',
        400,
      );
    }

    const limitsRes = await this.getUploadLimits();
    const limits = limitsRes.ok ? limitsRes.data : DEFAULT_UPLOAD_LIMITS;
    const targetBucket = opts?.bucket ?? 'post-images';
    const maxBytes =
      targetBucket === 'profile-media'
        ? Math.min(5, limits.max_image_mb) * 1024 * 1024
        : limits.max_image_mb * 1024 * 1024;

    if (file.size <= 0 || file.size > maxBytes) {
      return fail(
        'FILE_TOO_LARGE',
        `Image size must be under ${Math.round(maxBytes / (1024 * 1024))} MB.`,
        400,
      );
    }

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to upload images.', 401);
    }

    const userId = userData.user.id;
    const assetId = makeUuid();
    const optimized = await optimizeImageVariants(file, {
      maxFull: opts?.maxFull ?? (targetBucket === 'profile-media' ? 1280 : 1920),
      maxPreview: opts?.maxPreview ?? 1080,
      maxThumb: opts?.maxThumb ?? 480,
      quality: opts?.quality ?? 0.82,
    });

    const fullExt = MIME_TO_EXT[optimized.full.type] ?? MIME_TO_EXT[sig.detectedMime] ?? 'webp';
    const previewExt = MIME_TO_EXT[optimized.preview.type] ?? 'webp';
    const thumbExt = MIME_TO_EXT[optimized.thumbnail.type] ?? 'webp';

    const fullPath = `${userId}/${assetId}/full.${fullExt}`;
    const previewPath = targetBucket === 'post-images' ? `${userId}/${assetId}/preview.${previewExt}` : null;
    const thumbPath = targetBucket === 'post-images' ? `${userId}/${assetId}/thumbnail.${thumbExt}` : null;

    const uploaded: Array<{ bucket: string; path: string }> = [];
    const cleanupUploaded = async () => {
      const byBucket = new Map<string, string[]>();
      for (const item of uploaded) {
        const list = byBucket.get(item.bucket) ?? [];
        list.push(item.path);
        byBucket.set(item.bucket, list);
      }
      for (const [b, paths] of byBucket.entries()) {
        await client.storage.from(b).remove(paths).catch(() => undefined);
      }
    };

    const fullUp = await client.storage.from(targetBucket).upload(fullPath, optimized.full, {
      contentType: optimized.full.type || sig.detectedMime,
      upsert: false,
    });
    if (fullUp.error) {
      return { ok: false, error: normalizeServiceError(fullUp.error, 'Image upload failed.') };
    }
    uploaded.push({ bucket: targetBucket, path: fullPath });

    if (previewPath) {
      const prevUp = await client.storage.from(targetBucket).upload(previewPath, optimized.preview, {
        contentType: optimized.preview.type || 'image/webp',
        upsert: false,
      });
      if (!prevUp.error) {
        uploaded.push({ bucket: targetBucket, path: previewPath });
      }
    }

    if (thumbPath) {
      const thumbUp = await client.storage.from('image-thumbnails').upload(thumbPath, optimized.thumbnail, {
        contentType: optimized.thumbnail.type || 'image/webp',
        upsert: false,
      });
      if (!thumbUp.error) {
        uploaded.push({ bucket: 'image-thumbnails', path: thumbPath });
      }
    }

    const db = client as unknown as DynamicDb;
    const { data: assetRow, error: dbErr } = await db
      .from('media_assets')
      .insert({
        id: assetId,
        user_id: userId,
        post_id: opts?.postId ?? null,
        media_type: opts?.mediaType ?? 'image',
        bucket_name: targetBucket,
        storage_path: fullPath,
        preview_path: uploaded.some((u) => u.path === previewPath) ? previewPath : null,
        thumbnail_path: uploaded.some((u) => u.bucket === 'image-thumbnails' && u.path === thumbPath)
          ? thumbPath
          : null,
        original_filename: file.name.slice(0, 180),
        optimized_filename: optimized.full.name.slice(0, 180),
        mime_type: optimized.full.type || sig.detectedMime,
        file_size: Math.max(1, optimized.optimizedSize),
        original_file_size: Math.max(1, optimized.originalSize),
        width: optimized.width > 0 ? optimized.width : null,
        height: optimized.height > 0 ? optimized.height : null,
        format: optimized.format,
        aspect_ratio: computeAspectRatio(optimized.width || null, optimized.height || null),
        processing_status: 'READY',
        visibility: opts?.visibility ?? 'public',
      })
      .select('id')
      .single();

    if (dbErr || !assetRow) {
      await cleanupUploaded();
      return { ok: false, error: normalizeServiceError(dbErr, 'Unable to record uploaded image metadata.') };
    }

    const storedPreview = uploaded.some((u) => u.path === previewPath) ? previewPath : null;
    const storedThumb = uploaded.some((u) => u.bucket === 'image-thumbnails' && u.path === thumbPath)
      ? thumbPath
      : null;

    return ok({
      assetId,
      bucket: targetBucket,
      storagePath: fullPath,
      previewPath: storedPreview,
      thumbnailPath: storedThumb,
      fullUrl: resolveBucketPublicUrl(targetBucket, fullPath),
      previewUrl: resolveBucketPublicUrl(targetBucket, storedPreview),
      thumbnailUrl: resolveBucketPublicUrl('image-thumbnails', storedThumb),
      width: optimized.width,
      height: optimized.height,
      originalSize: optimized.originalSize,
      optimizedSize: optimized.optimizedSize,
      format: optimized.format,
    });
  },

  async createAndUploadVideo(
    input: VideoUploadInput,
    options?: {
      onProgress?: (progress: VideoUploadProgress) => void;
      signal?: AbortSignal;
    },
  ): Promise<ServiceResult<VideoFeedItem>> {
    const client = getSupabaseClient();
    if (!client || !envConfig.isSupabaseConfigured) return notConfiguredResult();

    const onProgress = options?.onProgress;
    const signal = options?.signal;

    const title = input.title.trim();
    if (!title) {
      return fail('INVALID_TITLE', 'Please add a title before publishing.', 400);
    }

    onProgress?.({ stage: 'validating', percent: 3, message: 'Validating file format & limits...' });

    const sig = await validateFileSignature(input.file);
    if (!sig.valid || !sig.detectedMime?.startsWith('video/')) {
      return fail(
        'INVALID_VIDEO_SIGNATURE',
        sig.reason ?? 'Please upload a valid MP4, MOV, or WebM video file.',
        400,
      );
    }

    const limitsRes = await this.getUploadLimits();
    const limits = limitsRes.ok ? limitsRes.data : DEFAULT_UPLOAD_LIMITS;
    const maxBytes = limits.max_video_mb * 1024 * 1024;
    if (input.file.size > maxBytes) {
      return fail(
        'VIDEO_TOO_LARGE',
        `Video exceeds the maximum upload size of ${limits.max_video_mb} MB.`,
        400,
      );
    }

    const normalizedAllowed = limits.allowed_video_formats.map((m) => m.toLowerCase());
    if (!normalizedAllowed.includes(sig.detectedMime.toLowerCase())) {
      return fail(
        'VIDEO_FORMAT_DISALLOWED',
        `Format ${sig.detectedMime} is currently disabled by platform upload rules.`,
        400,
      );
    }

    const meta = await extractVideoMetadataAndThumbnail(input.file);
    const maxDuration =
      input.kind === 'reel' ? limits.max_reel_duration_sec : limits.max_video_duration_sec;
    if (meta.durationSec > 0 && meta.durationSec > maxDuration + 1) {
      const label = input.kind === 'reel' ? 'Reels' : 'Videos';
      return fail(
        'VIDEO_TOO_LONG',
        `${label} must be ${Math.round(maxDuration)} seconds or shorter (yours is ${Math.round(meta.durationSec)}s).`,
        400,
      );
    }

    if (signal?.aborted) {
      return fail('UPLOAD_CANCELLED', 'Upload cancelled.', 499);
    }

    const [{ data: userData, error: authErr }, { data: sessionData }] = await Promise.all([
      client.auth.getUser(),
      client.auth.getSession(),
    ]);
    const accessToken = sessionData.session?.access_token;
    if (authErr || !userData.user || !accessToken) {
      return fail('UNAUTHENTICATED', 'Please sign in to upload videos.', 401);
    }

    const userId = userData.user.id;
    onProgress?.({ stage: 'optimizing', percent: 8, message: 'Preparing optimized video...' });

    let optimizedFile = input.file;
    let processingMode: VideoProcessingModeDb = 'passthrough_validated';
    let optimizationNote: string;
    try {
      const opt = await tryClientCompressVideo(input.file, {
        maxDimension: Math.min(1280, limits.max_video_resolution),
        trimStartSec: input.trimStartSec,
        trimEndSec: input.trimEndSec ?? undefined,
        signal,
        onProgress: (pct) => {
          const scaled = Math.round(8 + pct * 0.1);
          onProgress?.({ stage: 'optimizing', percent: scaled, message: 'Inspecting & optimizing video...' });
        },
      });
      optimizedFile = opt.file;
      processingMode = opt.mode;
      optimizationNote = opt.note;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return fail('UPLOAD_CANCELLED', 'Upload cancelled.', 499);
      }
      optimizationNote = 'Fallback to validated original video.';
    }

    const videoId = makeUuid();
    const assetId = makeUuid();
    const finalMime = optimizedFile.type || sig.detectedMime;
    const ext = MIME_TO_EXT[finalMime] ?? MIME_TO_EXT[sig.detectedMime] ?? 'mp4';
    const videoPath = `${userId}/${videoId}/optimized.${ext}`;
    const thumbBlob = input.customThumbnailBlob ?? meta.thumbnailBlob;
    const thumbExt = thumbBlob?.type === 'image/jpeg' ? 'jpg' : 'webp';
    const thumbPath = thumbBlob ? `${userId}/${videoId}/thumbnail.${thumbExt}` : null;
    const aspectRatio = computeAspectRatio(meta.width || null, meta.height || null);
    const hashtags = sanitizeHashtags(input.hashtags);
    const visibility = input.visibility ?? 'public';

    const db = client as unknown as DynamicDb;

    // Step 1: Create media_assets row in UPLOADING state
    const { error: assetInsertErr } = await db
      .from('media_assets')
      .insert({
        id: assetId,
        user_id: userId,
        media_type: input.kind === 'reel' ? 'reel' : 'video',
        bucket_name: 'post-videos',
        storage_path: videoPath,
        thumbnail_path: thumbPath,
        original_filename: input.file.name.slice(0, 180),
        optimized_filename: optimizedFile.name.slice(0, 180),
        mime_type: finalMime,
        file_size: Math.max(1, optimizedFile.size),
        original_file_size: Math.max(1, input.file.size),
        width: meta.width > 0 ? meta.width : null,
        height: meta.height > 0 ? meta.height : null,
        duration_sec: meta.durationSec > 0 ? meta.durationSec : null,
        format: ext,
        aspect_ratio: aspectRatio,
        processing_status: 'UPLOADING',
        visibility,
      })
      .select('id')
      .single();

    if (assetInsertErr) {
      return { ok: false, error: normalizeServiceError(assetInsertErr, 'Unable to initialize media asset record.') };
    }

    // Step 2: Create videos row in UPLOADING state (never READY before upload finishes!)
    const { error: videoInsertErr } = await db
      .from('videos')
      .insert({
        id: videoId,
        user_id: userId,
        kind: input.kind,
        title: title.slice(0, 200),
        description: (input.description ?? '').trim(),
        category_id: input.categoryId ?? null,
        category_slug: input.categorySlug ?? null,
        hashtags,
        media_asset_id: assetId,
        storage_bucket: 'post-videos',
        storage_path: videoPath,
        thumbnail_bucket: 'video-thumbnails',
        thumbnail_path: null,
        mime_type: finalMime,
        file_size: optimizedFile.size,
        original_file_size: input.file.size,
        width: meta.width > 0 ? meta.width : null,
        height: meta.height > 0 ? meta.height : null,
        duration_sec: Math.max(0, meta.durationSec),
        trim_start_sec: Math.max(0, input.trimStartSec ?? 0),
        trim_end_sec: input.trimEndSec ?? null,
        aspect_ratio: aspectRatio,
        processing_status: 'UPLOADING',
        processing_mode: processingMode,
        visibility,
      })
      .select('id')
      .single();

    if (videoInsertErr) {
      await db.from('media_assets').delete().eq('id', assetId);
      return { ok: false, error: normalizeServiceError(videoInsertErr, 'Unable to initialize video record.') };
    }

    // Link media_assets.video_id and enqueue tracking job
    await db.from('media_assets').update({ video_id: videoId }).eq('id', assetId);
    const { data: jobRow } = await db
      .from('media_processing_jobs')
      .insert({
        media_asset_id: assetId,
        video_id: videoId,
        user_id: userId,
        job_type: input.kind === 'reel' ? 'reel_upload_pipeline' : 'video_upload_pipeline',
        status: 'processing',
        attempts: 1,
        metadata: { optimizationNote, processingMode },
      })
      .select('id')
      .single();
    const jobId = jobRow ? String(jobRow.id) : null;

    const uploadedFiles: Array<{ bucket: string; path: string }> = [];
    const markFailed = async (message: string, jobStatus: 'failed' | 'cancelled' = 'failed') => {
      onProgress?.({ stage: 'failed', percent: 0, message });
      await Promise.all([
        db
          .from('videos')
          .update({ processing_status: 'FAILED', processing_error: message.slice(0, 300) })
          .eq('id', videoId),
        db
          .from('media_assets')
          .update({ processing_status: 'FAILED', processing_error: message.slice(0, 300) })
          .eq('id', assetId),
        jobId
          ? db
              .from('media_processing_jobs')
              .update({ status: jobStatus, error_message: message.slice(0, 300) })
              .eq('id', jobId)
          : Promise.resolve({ data: null, error: null }),
      ]);
      for (const f of uploadedFiles) {
        await client.storage.from(f.bucket).remove([f.path]).catch(() => undefined);
      }
    };

    try {
      // Step 3: Upload video binary with real XHR progress (18% -> 82%)
      onProgress?.({ stage: 'uploading_video', percent: 18, message: 'Uploading video...' });
      await uploadBlobWithProgress({
        bucket: 'post-videos',
        storagePath: videoPath,
        body: optimizedFile,
        contentType: finalMime,
        accessToken,
        signal,
        onProgress: (pct) => {
          onProgress?.({
            stage: 'uploading_video',
            percent: Math.round(18 + pct * 0.64),
            message: `Uploading video (${pct}%)...`,
          });
        },
      });
      uploadedFiles.push({ bucket: 'post-videos', path: videoPath });

      // Transition to PROCESSING while uploading thumbnail & finalizing metadata
      await Promise.all([
        db.from('videos').update({ processing_status: 'PROCESSING' }).eq('id', videoId),
        db.from('media_assets').update({ processing_status: 'PROCESSING' }).eq('id', assetId),
      ]);

      // Step 4: Upload thumbnail (82% -> 94%)
      let finalThumbPath: string | null = null;
      if (thumbBlob && thumbPath) {
        onProgress?.({ stage: 'uploading_thumbnail', percent: 84, message: 'Uploading cover thumbnail...' });
        await uploadBlobWithProgress({
          bucket: 'video-thumbnails',
          storagePath: thumbPath,
          body: thumbBlob,
          contentType: thumbBlob.type || 'image/webp',
          accessToken,
          signal,
          onProgress: (pct) => {
            onProgress?.({
              stage: 'uploading_thumbnail',
              percent: Math.round(84 + pct * 0.1),
              message: 'Uploading cover thumbnail...',
            });
          },
        });
        uploadedFiles.push({ bucket: 'video-thumbnails', path: thumbPath });
        finalThumbPath = thumbPath;
      }

      // Step 5: Mark READY ONLY after both uploads & metadata succeed
      onProgress?.({ stage: 'finalizing', percent: 96, message: 'Publishing...' });
      const nowIso = new Date().toISOString();
      const { error: readyErr } = await db
        .from('videos')
        .update({
          thumbnail_path: finalThumbPath,
          processing_status: 'READY',
          processing_error: null,
          published_at: nowIso,
        })
        .eq('id', videoId);

      if (readyErr) {
        await markFailed('Could not finalize video publication.');
        return { ok: false, error: normalizeServiceError(readyErr, 'Could not finalize video publication.') };
      }

      await Promise.all([
        db
          .from('media_assets')
          .update({ thumbnail_path: finalThumbPath, processing_status: 'READY', processing_error: null })
          .eq('id', assetId),
        jobId
          ? db.from('media_processing_jobs').update({ status: 'completed' }).eq('id', jobId)
          : Promise.resolve({ data: null, error: null }),
      ]);

      onProgress?.({ stage: 'ready', percent: 100, message: 'Published!' });
      return this.getVideoById(videoId);
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const msg = isAbort
        ? 'Upload cancelled by user.'
        : err instanceof Error
          ? err.message
          : 'Video upload failed.';
      await markFailed(msg, isAbort ? 'cancelled' : 'failed');
      return fail(isAbort ? 'UPLOAD_CANCELLED' : 'UPLOAD_FAILED', msg, isAbort ? 499 : 500);
    }
  },

  async getReelsFeed(params?: {
    category?: string | null;
    mode?: VideoFeedMode;
    limit?: number;
    offset?: number;
    excludeIds?: string[];
  }): Promise<ServiceResult<VideoFeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('get_reels_feed', {
      p_category: params?.category ?? null,
      p_mode: params?.mode ?? 'for_you',
      p_limit: params?.limit ?? 10,
      p_offset: params?.offset ?? 0,
      p_exclude_ids: params?.excludeIds ?? [],
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load reels feed.') };
    const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    return ok(rows.map(mapFeedRow));
  },

  async getVideosFeed(params?: {
    kind?: VideoKind | 'all' | null;
    category?: string | null;
    mode?: VideoFeedMode;
    limit?: number;
    offset?: number;
  }): Promise<ServiceResult<VideoFeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('get_videos_feed', {
      p_kind: params?.kind && params.kind !== 'all' ? params.kind : null,
      p_category: params?.category ?? null,
      p_mode: params?.mode ?? 'for_you',
      p_limit: params?.limit ?? 18,
      p_offset: params?.offset ?? 0,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load videos feed.') };
    const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    return ok(rows.map(mapFeedRow));
  },

  async getVideoById(videoId: string): Promise<ServiceResult<VideoFeedItem>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('get_video_by_id', { p_video_id: videoId });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load video.') };
    if (!data || typeof data !== 'object') {
      return fail('NOT_FOUND', 'Video not found or unavailable.', 404);
    }
    return ok(mapFeedRow(data as Record<string, unknown>));
  },

  async getUserVideos(userId: string, kind?: VideoKind | null, limit = 24): Promise<ServiceResult<VideoFeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('get_user_videos', {
      p_user_id: userId,
      p_kind: kind ?? null,
      p_limit: limit,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load user videos.') };
    const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    return ok(rows.map(mapFeedRow));
  },

  async getUserVideoStats(userId: string): Promise<ServiceResult<UserVideoStats>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('get_user_video_stats', { p_user_id: userId });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load video stats.') };
    const obj = (data ?? {}) as Record<string, unknown>;
    return ok({
      total_videos: Number(obj.total_videos ?? 0),
      total_reels: Number(obj.total_reels ?? 0),
      total_views: Number(obj.total_views ?? 0),
    });
  },

  async toggleLike(videoId: string): Promise<ServiceResult<{ liked: boolean; likes_count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('toggle_video_like', { p_video_id: videoId });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update like.') };
    const obj = (data ?? {}) as Record<string, unknown>;
    return ok({
      liked: Boolean(obj.liked),
      likes_count: Number(obj.likes_count ?? 0),
    });
  },

  async toggleSave(videoId: string): Promise<ServiceResult<{ saved: boolean; saves_count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('toggle_save_video', { p_video_id: videoId });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to save video.') };
    const obj = (data ?? {}) as Record<string, unknown>;
    return ok({
      saved: Boolean(obj.saved),
      saves_count: Number(obj.saves_count ?? 0),
    });
  },

  async recordView(
    videoId: string,
    sessionKey: string,
    watchSec: number,
    completed = false,
  ): Promise<ServiceResult<{ recorded: boolean; qualified: boolean; views_count: number; deduplicated: boolean }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('record_video_view', {
      p_video_id: videoId,
      p_session_key: sessionKey,
      p_watch_sec: Math.max(0, Number.isFinite(watchSec) ? watchSec : 0),
      p_completed: completed,
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to record view.') };
    const obj = (data ?? {}) as Record<string, unknown>;
    return ok({
      recorded: Boolean(obj.recorded),
      qualified: Boolean(obj.qualified),
      views_count: Number(obj.views_count ?? 0),
      deduplicated: Boolean(obj.deduplicated),
    });
  },

  async recordShare(
    videoId: string,
    channel: VideoShareChannelDb = 'link',
  ): Promise<ServiceResult<{ shared: boolean; shares_count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('record_video_share', {
      p_video_id: videoId,
      p_channel: channel,
    });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to record share.') };
    const obj = (data ?? {}) as Record<string, unknown>;
    return ok({
      shared: Boolean(obj.shared),
      shares_count: Number(obj.shares_count ?? 0),
    });
  },

  async listComments(videoId: string, limit = 60): Promise<ServiceResult<VideoCommentItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data: rows, error } = await db
      .from('video_comments')
      .select('id, video_id, user_id, parent_comment_id, content, is_hidden, likes_count, created_at, updated_at')
      .eq('video_id', videoId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to load comments.') };
    const comments = rows ?? [];
    if (comments.length === 0) return ok([]);

    const userIds = Array.from(new Set(comments.map((c) => String(c.user_id))));
    const commentIds = comments.map((c) => String(c.id));

    const [{ data: profiles }, { data: authData }] = await Promise.all([
      db.from('profiles').select('id, username, display_name, avatar_url, is_verified').in('id', userIds),
      client.auth.getUser(),
    ]);

    const profileMap = new Map<string, Record<string, unknown>>();
    for (const p of profiles ?? []) {
      profileMap.set(String(p.id), p);
    }

    const likedSet = new Set<string>();
    if (authData.user && commentIds.length > 0) {
      const { data: likes } = await db
        .from('video_comment_likes')
        .select('comment_id')
        .in('comment_id', commentIds)
        .eq('user_id', authData.user.id);
      for (const l of likes ?? []) {
        likedSet.add(String(l.comment_id));
      }
    }

    return ok(
      comments.map((c) => {
        const p = profileMap.get(String(c.user_id));
        return {
          id: String(c.id),
          video_id: String(c.video_id),
          user_id: String(c.user_id),
          parent_comment_id: c.parent_comment_id ? String(c.parent_comment_id) : null,
          content: String(c.content ?? ''),
          is_hidden: Boolean(c.is_hidden),
          likes_count: Number(c.likes_count ?? 0),
          created_at: String(c.created_at ?? ''),
          updated_at: String(c.updated_at ?? ''),
          author_username: String(p?.username ?? 'member'),
          author_display_name: String(p?.display_name ?? 'Member'),
          author_avatar_url: p?.avatar_url ? String(p.avatar_url) : null,
          author_is_verified: Boolean(p?.is_verified),
          liked_by_me: likedSet.has(String(c.id)),
        };
      }),
    );
  },

  async addComment(
    videoId: string,
    content: string,
    parentCommentId?: string | null,
  ): Promise<ServiceResult<VideoCommentItem>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const trimmed = content.trim();
    if (!trimmed) return fail('EMPTY_COMMENT', 'Comment cannot be empty.', 400);
    if (trimmed.length > 2000) return fail('COMMENT_TOO_LONG', 'Comment must be 2000 characters or fewer.', 400);

    const { data: authData, error: authErr } = await client.auth.getUser();
    if (authErr || !authData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to comment.', 401);
    }

    const db = client as unknown as DynamicDb;
    const { data: inserted, error } = await db
      .from('video_comments')
      .insert({
        video_id: videoId,
        user_id: authData.user.id,
        parent_comment_id: parentCommentId ?? null,
        content: trimmed,
      })
      .select('id, video_id, user_id, parent_comment_id, content, is_hidden, likes_count, created_at, updated_at')
      .single();

    if (error || !inserted) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to post comment.') };
    }

    const { data: profile } = await db
      .from('profiles')
      .select('id, username, display_name, avatar_url, is_verified')
      .eq('id', authData.user.id)
      .maybeSingle();

    return ok({
      id: String(inserted.id),
      video_id: String(inserted.video_id),
      user_id: String(inserted.user_id),
      parent_comment_id: inserted.parent_comment_id ? String(inserted.parent_comment_id) : null,
      content: String(inserted.content ?? ''),
      is_hidden: Boolean(inserted.is_hidden),
      likes_count: Number(inserted.likes_count ?? 0),
      created_at: String(inserted.created_at ?? ''),
      updated_at: String(inserted.updated_at ?? ''),
      author_username: String(profile?.username ?? 'member'),
      author_display_name: String(profile?.display_name ?? 'Member'),
      author_avatar_url: profile?.avatar_url ? String(profile.avatar_url) : null,
      author_is_verified: Boolean(profile?.is_verified),
      liked_by_me: false,
    });
  },

  async deleteComment(commentId: string): Promise<ServiceResult<{ deleted: boolean }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { error } = await db.from('video_comments').delete().eq('id', commentId);
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete comment.') };
    return ok({ deleted: true });
  },

  async toggleCommentLike(commentId: string): Promise<ServiceResult<{ liked: boolean; likes_count: number }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('toggle_video_comment_like', { p_comment_id: commentId });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to update comment like.') };
    const obj = (data ?? {}) as Record<string, unknown>;
    return ok({
      liked: Boolean(obj.liked),
      likes_count: Number(obj.likes_count ?? 0),
    });
  },

  async deleteVideo(videoId: string): Promise<ServiceResult<{ deleted: boolean }>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const db = client as unknown as DynamicDb;

    const { data, error } = await db.rpc('delete_video_with_media', { p_video_id: videoId });
    if (error) return { ok: false, error: normalizeServiceError(error, 'Unable to delete video.') };

    const obj = (data ?? {}) as { deleted?: boolean; paths?: Array<{ bucket: string; path: string }> };
    if (obj.deleted && Array.isArray(obj.paths) && obj.paths.length > 0) {
      const byBucket = new Map<string, string[]>();
      for (const item of obj.paths) {
        if (item?.bucket && item?.path) {
          const list = byBucket.get(item.bucket) ?? [];
          list.push(item.path);
          byBucket.set(item.bucket, list);
        }
      }
      await Promise.all(
        Array.from(byBucket.entries()).map(([bucket, paths]) =>
          client.storage.from(bucket).remove(paths).catch(() => undefined),
        ),
      );
    }

    return ok({ deleted: Boolean(obj.deleted) });
  },

  async searchVideos(
    query: string,
    kind?: VideoKind | 'all' | null,
    limit = 20,
  ): Promise<ServiceResult<VideoFeedItem[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const trimmed = query.trim();
    if (!trimmed) return ok([]);

    const db = client as unknown as DynamicDb;
    const { data, error } = await db.rpc('search_videos', {
      p_query: trimmed,
      p_kind: kind && kind !== 'all' ? kind : null,
      p_limit: limit,
    });

    if (error) return { ok: false, error: normalizeServiceError(error, 'Video search failed.') };
    const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    return ok(rows.map(mapFeedRow));
  },

  subscribeToVideoComments(
    videoId: string,
    cb: (event: 'INSERT' | 'UPDATE' | 'DELETE', payload: Record<string, unknown>) => void,
  ): () => void {
    const client = getSupabaseClient();
    if (!client || !videoId) return () => undefined;

    const channel: RealtimeChannel = client
      .channel(`video-comments-${videoId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'video_comments',
          filter: `video_id=eq.${videoId}`,
        },
        (payload) => {
          const ev = payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
          const row = (ev === 'DELETE' ? payload.old : payload.new) as Record<string, unknown>;
          cb(ev, row ?? {});
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  },
};
