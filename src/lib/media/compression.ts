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
