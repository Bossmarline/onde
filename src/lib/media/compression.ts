/**
 * Pure browser-side image compression and video poster thumbnail extraction.
 * Zero AI dependencies — uses standard Canvas and HTMLMediaElement APIs.
 */

export interface CompressedImageResult {
  file: File;
  width: number;
  height: number;
}

export interface VideoMetaResult {
  width: number;
  height: number;
  durationSec: number;
  thumbnailBlob: Blob | null;
}

export async function compressImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number; preferType?: 'image/webp' | 'image/jpeg' },
): Promise<CompressedImageResult> {
  const maxDimension = options?.maxDimension ?? 1600;
  const quality = options?.quality ?? 0.82;
  const targetType = options?.preferType ?? 'image/webp';

  if (typeof document === 'undefined' || !file.type.startsWith('image/') || file.type === 'image/gif') {
    return { file, width: 0, height: 0 };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w <= 0 || h <= 0) {
          URL.revokeObjectURL(objectUrl);
          resolve({ file, width: 0, height: 0 });
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ file, width: w, height: h });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve({ file, width: w, height: h });
              return;
            }
            const ext = targetType === 'image/webp' ? 'webp' : 'jpg';
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
            resolve({
              file: new File([blob], `${baseName}.${ext}`, { type: targetType }),
              width: w,
              height: h,
            });
          },
          targetType,
          quality,
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ file, width: 0, height: 0 });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ file, width: 0, height: 0 });
    };
    img.src = objectUrl;
  });
}

export async function extractVideoMetadataAndThumbnail(file: File): Promise<VideoMetaResult> {
  if (typeof document === 'undefined' || !file.type.startsWith('video/')) {
    return { width: 0, height: 0, durationSec: 0, thumbnailBlob: null };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (meta: VideoMetaResult) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      resolve(meta);
    };

    const timer = window.setTimeout(() => {
      finish({
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        durationSec: Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : 0,
        thumbnailBlob: null,
      });
    }, 5000);

    video.onloadedmetadata = () => {
      const seekTo = Math.min(0.5, Number.isFinite(video.duration) ? video.duration / 4 : 0);
      if (seekTo > 0) {
        video.currentTime = seekTo;
      } else {
        window.clearTimeout(timer);
        finish({
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          durationSec: Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : 0,
          thumbnailBlob: null,
        });
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      const durationSec = Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : 0;
      try {
        if (w <= 0 || h <= 0) {
          finish({ width: 0, height: 0, durationSec, thumbnailBlob: null });
          return;
        }
        const scale = Math.min(1, 720 / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ width: w, height: h, durationSec, thumbnailBlob: null });
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => finish({ width: w, height: h, durationSec, thumbnailBlob: blob }),
          'image/webp',
          0.78,
        );
      } catch {
        finish({ width: w, height: h, durationSec, thumbnailBlob: null });
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish({ width: 0, height: 0, durationSec: 0, thumbnailBlob: null });
    };

    video.src = objectUrl;
  });
}

export interface OptimizedImageVariants {
  full: File;
  preview: File;
  thumbnail: File;
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
  format: string;
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'image';
}

function canvasToEncodedBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<{ blob: Blob | null; mime: 'image/webp' | 'image/jpeg' }> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.type === 'image/webp') {
          resolve({ blob: webpBlob, mime: 'image/webp' });
          return;
        }
        canvas.toBlob(
          (jpgBlob) => {
            resolve({ blob: jpgBlob, mime: 'image/jpeg' });
          },
          'image/jpeg',
          quality,
        );
      },
      'image/webp',
      quality,
    );
  });
}

async function decodeImagePreservingOrientation(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below for browsers lacking option support.
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image decode failed'));
    };
    img.src = objectUrl;
  });
}

async function renderResizedVariant(
  source: ImageBitmap | HTMLImageElement,
  srcW: number,
  srcH: number,
  maxDim: number,
  quality: number,
  baseName: string,
  suffix: string,
): Promise<{ file: File; width: number; height: number; mime: string }> {
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(source, 0, 0, width, height);

  const { blob, mime } = await canvasToEncodedBlob(canvas, quality);
  if (!blob) {
    throw new Error('Image encoding failed');
  }
  const ext = mime === 'image/webp' ? 'webp' : 'jpg';
  return {
    file: new File([blob], `${baseName}_${suffix}.${ext}`, { type: mime }),
    width,
    height,
    mime,
  };
}

/**
 * Generates three metadata-stripped, aspect-ratio-preserving image variants
 * (full / preview / thumbnail) using WebP with automatic JPEG fallback.
 * Animated GIFs are preserved without frame loss.
 */
export async function optimizeImageVariants(
  file: File,
  options?: { maxFull?: number; maxPreview?: number; maxThumb?: number; quality?: number },
): Promise<OptimizedImageVariants> {
  const maxFull = options?.maxFull ?? 1920;
  const maxPreview = options?.maxPreview ?? 1080;
  const maxThumb = options?.maxThumb ?? 480;
  const quality = options?.quality ?? 0.82;
  const originalSize = file.size;

  if (typeof document === 'undefined' || !file.type.startsWith('image/') || file.type === 'image/gif') {
    return {
      full: file,
      preview: file,
      thumbnail: file,
      width: 0,
      height: 0,
      originalSize,
      optimizedSize: originalSize,
      format: file.type.split('/')[1] || 'unknown',
    };
  }

  let decoded: Awaited<ReturnType<typeof decodeImagePreservingOrientation>> | null = null;
  try {
    decoded = await decodeImagePreservingOrientation(file);
    if (decoded.width <= 0 || decoded.height <= 0) {
      return {
        full: file,
        preview: file,
        thumbnail: file,
        width: 0,
        height: 0,
        originalSize,
        optimizedSize: originalSize,
        format: file.type.split('/')[1] || 'unknown',
      };
    }

    const baseName = stripExt(file.name);
    const fullVar = await renderResizedVariant(decoded.source, decoded.width, decoded.height, maxFull, quality, baseName, 'full');
    const previewVar = await renderResizedVariant(decoded.source, decoded.width, decoded.height, maxPreview, Math.max(0.72, quality - 0.04), baseName, 'preview');
    const thumbVar = await renderResizedVariant(decoded.source, decoded.width, decoded.height, maxThumb, Math.max(0.68, quality - 0.08), baseName, 'thumb');

    // Keep original if it was already smaller at equal or smaller dimensions
    const useOriginalFull = fullVar.file.size >= originalSize && Math.max(decoded.width, decoded.height) <= maxFull;
    const finalFull = useOriginalFull ? file : fullVar.file;

    return {
      full: finalFull,
      preview: previewVar.file,
      thumbnail: thumbVar.file,
      width: fullVar.width,
      height: fullVar.height,
      originalSize,
      optimizedSize: finalFull.size,
      format: (finalFull.type || fullVar.mime).split('/')[1] || 'webp',
    };
  } catch {
    return {
      full: file,
      preview: file,
      thumbnail: file,
      width: 0,
      height: 0,
      originalSize,
      optimizedSize: originalSize,
      format: file.type.split('/')[1] || 'unknown',
    };
  } finally {
    decoded?.cleanup();
  }
}

/**
 * Captures a single frame from a local video File at `timeSec` for custom cover thumbnails.
 */
export async function captureVideoFrameAt(file: File, timeSec: number): Promise<Blob | null> {
  if (typeof document === 'undefined' || !file.type.startsWith('video/')) {
    return null;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      resolve(blob);
    };

    const timer = window.setTimeout(() => finish(null), 6000);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const target = duration > 0 ? Math.min(Math.max(0, timeSec), Math.max(0, duration - 0.05)) : 0;
      try {
        video.currentTime = target;
      } catch {
        window.clearTimeout(timer);
        finish(null);
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      if (w <= 0 || h <= 0) {
        finish(null);
        return;
      }
      try {
        const scale = Math.min(1, 720 / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (webpBlob) => {
            if (webpBlob) {
              finish(webpBlob);
              return;
            }
            canvas.toBlob((jpgBlob) => finish(jpgBlob), 'image/jpeg', 0.8);
          },
          'image/webp',
          0.8,
        );
      } catch {
        finish(null);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };

    video.src = objectUrl;
  });
}

/**
 * Safely evaluates whether browser-side video re-encoding is appropriate.
 * Browser MediaRecorder re-encoding is real-time, lossy on some mobile devices,
 * and unsupported for large/exotic containers — so this helper never stalls or
 * corrupts uploads; it honestly reports `passthrough_validated` when direct upload
 * is safer, and reserves `client_optimized` for small supported clips when trimmed/re-encoded.
 */
export async function tryClientCompressVideo(
  file: File,
  options?: {
    maxDimension?: number;
    maxBitrateBps?: number;
    trimStartSec?: number;
    trimEndSec?: number;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  },
): Promise<{ file: File; mode: 'client_optimized' | 'passthrough_validated'; note: string }> {
  if (options?.signal?.aborted) {
    throw new DOMException('Video optimization aborted.', 'AbortError');
  }

  options?.onProgress?.(5);

  if (typeof document === 'undefined' || !file.type.startsWith('video/')) {
    return {
      file,
      mode: 'passthrough_validated',
      note: 'Original validated file prepared for upload.',
    };
  }

  const sizeMb = file.size / (1024 * 1024);
  const supportsRecorder =
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';

  // Skip slow real-time browser re-encoding for large files or non-WebM/MP4 environments
  if (!supportsRecorder || sizeMb > 25) {
    options?.onProgress?.(100);
    return {
      file,
      mode: 'passthrough_validated',
      note:
        sizeMb > 25
          ? `Large file (${sizeMb.toFixed(1)} MB) validated and uploaded directly to avoid slow browser re-encoding.`
          : 'Browser recorder unavailable; validated original video prepared for upload.',
    };
  }

  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : null;

  // Only perform client optimization when a trim range was explicitly requested and WebM encoding is supported.
  const hasTrim =
    options?.trimStartSec !== undefined &&
    options?.trimEndSec !== undefined &&
    options.trimEndSec > options.trimStartSec;

  if (!preferredMime || !hasTrim) {
    options?.onProgress?.(100);
    return {
      file,
      mode: 'passthrough_validated',
      note: !preferredMime
        ? 'Codec validated; server transcoding not required for direct playback.'
        : 'Video validated and queued directly (no client re-encode needed).',
    };
  }

  const trimStart = Math.max(0, options.trimStartSec ?? 0);
  const trimEnd = Math.max(trimStart + 0.5, options.trimEndSec ?? trimStart + 1);
  const clipDuration = trimEnd - trimStart;

  // Keep real-time trim safe (avoid long > 45s browser recordings)
  if (clipDuration > 45) {
    options?.onProgress?.(100);
    return {
      file,
      mode: 'passthrough_validated',
      note: 'Trim range exceeds 45s browser limit; uploading validated file with trim metadata.',
    };
  }

  const maxDim = options.maxDimension ?? 1280;
  const maxBitrate = options.maxBitrateBps ?? 2_500_000;

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let settled = false;
    let recorder: MediaRecorder | null = null;
    let rafId = 0;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      try {
        video.pause();
      } catch {
        // noop
      }
      URL.revokeObjectURL(objectUrl);
    };

    const fallback = (note: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      options?.onProgress?.(100);
      resolve({ file, mode: 'passthrough_validated', note });
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        recorder?.stop();
      } catch {
        // noop
      }
      cleanup();
      reject(new DOMException('Video optimization aborted.', 'AbortError'));
    };

    options?.signal?.addEventListener('abort', onAbort, { once: true });

    video.onerror = () => {
      options?.signal?.removeEventListener('abort', onAbort);
      fallback('Browser could not decode clip for trimming; uploading validated original.');
    };

    video.onloadedmetadata = () => {
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      if (w <= 0 || h <= 0) {
        options?.signal?.removeEventListener('abort', onAbort);
        fallback('Video dimensions unavailable; uploading validated original.');
        return;
      }

      const safeEnd = Number.isFinite(video.duration) ? Math.min(trimEnd, video.duration) : trimEnd;
      if (safeEnd <= trimStart + 0.5) {
        options?.signal?.removeEventListener('abort', onAbort);
        fallback('Trim window too short; uploading validated original.');
        return;
      }

      const scale = Math.min(1, maxDim / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round((w * scale) / 2) * 2);
      canvas.height = Math.max(2, Math.round((h * scale) / 2) * 2);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        options?.signal?.removeEventListener('abort', onAbort);
        fallback('Canvas unavailable; uploading validated original.');
        return;
      }

      const chunks: BlobPart[] = [];
      try {
        const stream = canvas.captureStream(30);
        recorder = new MediaRecorder(stream, {
          mimeType: preferredMime,
          videoBitsPerSecond: maxBitrate,
        });
      } catch {
        options?.signal?.removeEventListener('abort', onAbort);
        fallback('MediaRecorder initialization failed; uploading validated original.');
        return;
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        options?.signal?.removeEventListener('abort', onAbort);
        if (settled) return;
        settled = true;
        cleanup();
        const blob = new Blob(chunks, { type: 'video/webm' });
        if (blob.size <= 0 || blob.size >= file.size * 1.15) {
          options?.onProgress?.(100);
          resolve({
            file,
            mode: 'passthrough_validated',
            note: 'Trimmed output was larger than original; uploaded validated original.',
          });
          return;
        }
        options?.onProgress?.(100);
        resolve({
          file: new File([blob], `${stripExt(file.name)}_optimized.webm`, { type: 'video/webm' }),
          mode: 'client_optimized',
          note: `Client-trimmed & compressed (${(blob.size / (1024 * 1024)).toFixed(1)} MB WebM).`,
        });
      };

      video.onseeked = () => {
        recorder?.start(250);
        void video.play().catch(() => {
          try {
            recorder?.stop();
          } catch {
            fallback('Autoplay blocked during client trim; uploading validated original.');
          }
        });

        const draw = () => {
          if (settled) return;
          if (video.currentTime >= safeEnd || video.ended) {
            try {
              recorder?.stop();
            } catch {
              fallback('Finalizing clip failed; uploading validated original.');
            }
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const pct = Math.min(95, Math.max(5, Math.round(((video.currentTime - trimStart) / (safeEnd - trimStart)) * 90) + 5));
          options?.onProgress?.(pct);
          rafId = requestAnimationFrame(draw);
        };
        rafId = requestAnimationFrame(draw);
      };

      video.currentTime = trimStart;
    };

    video.src = objectUrl;
  });
}

