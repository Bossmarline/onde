/**
 * Pure browser-side image compression and responsive variant generation.
 * Zero AI dependencies — uses standard Canvas APIs.
 */

export interface CompressedImageResult {
  file: File;
  width: number;
  height: number;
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



