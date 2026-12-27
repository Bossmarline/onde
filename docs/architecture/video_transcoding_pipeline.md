# CrowdSolve Video & Media Optimization Pipeline

CrowdSolve uses a **zero-AI, zero-paid-API, storage-first media pipeline** built directly on Supabase Storage, PostgreSQL metadata tables with Row Level Security (RLS), and pure browser-native media APIs.

## 1. Organized Storage Buckets

Raw image and video binaries are **never** stored inside PostgreSQL. Only structured metadata, dimensions, durations, checksums/MIME details, and storage paths live in `public.media_assets` and `public.videos`.

| Bucket | Public Read | Size Limit | Allowed MIME Types | Object Key Pattern |
| :--- | :---: | :---: | :--- | :--- |
| `post-images` | Yes | 15 MB | `jpeg`, `png`, `webp`, `gif`, `heic`, `heif`, `avif` | `{userId}/{assetId}/full.{ext}`, `preview.{ext}` |
| `image-thumbnails` | Yes | 5 MB | `webp`, `jpeg`, `png` | `{userId}/{assetId}/thumbnail.{ext}` |
| `post-videos` | Yes | 100 MB | `mp4`, `quicktime`, `webm` | `{userId}/{videoId}/optimized.{ext}` |
| `video-thumbnails` | Yes | 5 MB | `webp`, `jpeg`, `png` | `{userId}/{videoId}/thumbnail.{ext}` |
| `profile-media` | Yes | 5 MB | `webp`, `jpeg`, `png`, `gif` | `{userId}/{assetId}/full.{ext}` |

### Storage Security Model
- **Public read** serves published assets directly from CDN without signed-URL round trips.
- **Unpublished, private, followers-only, processing, and removed metadata** is strictly gated by PostgreSQL RLS on `public.videos` and `public.media_assets`.
- **Authenticated inserts/updates** require `(storage.foldername(name))[1] = auth.uid()::text`.
- **Deletes** require owner match or `public.is_owner_super_admin()`.
- No user can overwrite another user's objects.

## 2. Client-Side Validation & Optimization

1. **Magic-Byte Signature Inspection (`src/lib/media/signatureCheck.ts`)**:
   - Reads only the first 16 bytes via `file.slice(0, 16).arrayBuffer()`.
   - Verifies JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), GIF (`GIF8`), WebP (`RIFF....WEBP`), WebM (`1A 45 DF A3`), and ISO BMFF `ftyp` brands for MP4, QuickTime MOV, HEIC, HEIF, and AVIF.
   - Rejects spoofed extensions, empty files, and mismatched declared MIME types before any upload begins.

2. **Image Multi-Variant Optimization (`optimizeImageVariants`)**:
   - Decodes with EXIF orientation preservation (`createImageBitmap(file, { imageOrientation: 'from-image' })`).
   - Redraws to Canvas to strip embedded camera/GPS metadata.
   - Produces three aspect-ratio-preserving variants: **full** (<= 1920 px), **preview** (<= 1080 px), and **thumbnail** (<= 480 px).
   - Encodes to WebP with automatic JPEG fallback. Animated GIFs are preserved intact.

3. **Video Inspection & Safe Optimization (`tryClientCompressVideo`)**:
   - Extracts width, height, duration, and poster frame (`extractVideoMetadataAndThumbnail` / `captureVideoFrameAt`).
   - Enforces configurable duration, resolution, format, and size limits from `public.platform_settings`.
   - Avoids stalling or corrupting uploads with fragile real-time browser re-encoding on large (> 25 MB) or unsupported clips.
   - Honestly records `processing_mode`:
     - `passthrough_validated` — container validated and uploaded directly (default for MP4/MOV and large files).
     - `client_optimized` — small clip trimmed & re-encoded to WebM via `MediaRecorder` when smaller than source.
     - `server_transcoded` — reserved for future optional FFmpeg worker transcoding.

## 3. Upload Lifecycle State Machine

```text
  [Client Select]
        │
        ▼  (magic-byte + platform_settings check)
   UPLOADING ──► video row + media_assets row + media_processing_jobs row created
        │         (XMLHttpRequest upload with real progress % & AbortSignal)
        ├─── error / abort ──► FAILED (partial storage objects deleted)
        ▼
   PROCESSING ──► cover thumbnail uploaded & metadata finalized
        │
        ├─── error ──► FAILED (cleanup attempted)
        ▼
      READY ──► published_at stamped; now eligible for feeds & search
```

A video is **never** marked `READY` until both the video object and cover thumbnail upload complete and database finalization succeeds.

## 4. Deletion & Orphan Prevention

Deleting a video invokes `public.delete_video_with_media(p_video_id)`:
1. Verifies caller is the video owner or `public.is_owner_super_admin()`.
2. Gathers every distinct `{ bucket, path }` across `videos` and related `media_assets` (including `preview_path` and `thumbnail_path`).
3. Deletes `media_processing_jobs`, `media_assets`, and `videos` (cascading likes, comments, saves, views, shares).
4. Returns `{ deleted: true, paths }` so `videoService.deleteVideo` removes every backing storage object grouped by bucket.

## 5. Future Optional Server-Side HLS Transcoding

The schema already includes `hls_manifest_path`, `quality_variants` (`jsonb`), `processing_mode = 'server_transcoded'`, and `public.media_processing_jobs` so a future self-hosted open-source worker (e.g., FFmpeg on a private container or Fly/Cloud Run job) can:

1. Claim `queued` rows from `media_processing_jobs`.
2. Download `post-videos/{uid}/{vid}/optimized.{ext}`.
3. Generate multi-bitrate H.264/AAC HLS renditions (360p, 720p, 1080p) and fast-start MP4.
4. Upload segments + `master.m3u8` back to storage.
5. Update `videos.hls_manifest_path`, `videos.quality_variants`, `processing_mode = 'server_transcoded'`, and `processing_status = 'READY'`.

No code change to the frontend feed contracts is required because `VideoFeedItem` already exposes `hls_manifest_path` and `quality_variants`.
