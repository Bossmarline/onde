/**
 * Client-side magic-byte file signature validator.
 * Reads only the first 16 bytes so large videos are inspected instantaneously
 * without loading them into memory or trusting user-supplied file extensions.
 */

export interface FileSignatureResult {
  valid: boolean;
  detectedMime?: string;
  reason?: string;
}

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end && i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b !== undefined) out += String.fromCharCode(b);
  }
  return out;
}

function normalizeDeclaredMime(rawMime: string): string {
  const mime = rawMime.trim().toLowerCase();
  if (mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'video/x-m4v') return 'video/mp4';
  return mime;
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);
const AVIF_BRANDS = new Set(['avif', 'avis']);
const QUICKTIME_BRANDS = new Set(['qt  ', 'moov']);
const MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'mp71',
  'avc1',
  'dash',
  'M4V ',
  'M4A ',
  'mmp4',
  'f4v ',
]);

function isCompatibleMime(declared: string, detected: string): boolean {
  if (!declared) return true;
  if (declared === detected) return true;
  // MP4 and QuickTime share the ISO BMFF ftyp container; browsers often label MOV/MP4 interchangeably.
  if (
    (declared === 'video/mp4' && detected === 'video/quicktime') ||
    (declared === 'video/quicktime' && detected === 'video/mp4')
  ) {
    return true;
  }
  if (
    (declared === 'image/heic' && detected === 'image/heif') ||
    (declared === 'image/heif' && detected === 'image/heic')
  ) {
    return true;
  }
  return false;
}

export async function validateFileSignature(file: File): Promise<FileSignatureResult> {
  if (!file || file.size <= 0) {
    return { valid: false, reason: 'File is empty.' };
  }

  let bytes: Uint8Array;
  try {
    const headerBuffer = await file.slice(0, 16).arrayBuffer();
    bytes = new Uint8Array(headerBuffer);
  } catch {
    return { valid: false, reason: 'Unable to read file header for validation.' };
  }

  if (bytes.length < 4) {
    return { valid: false, reason: 'File is too small to contain a valid media header.' };
  }

  const declared = normalizeDeclaredMime(file.type || '');
  let detectedMime: string | undefined;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    detectedMime = 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    detectedMime = 'image/png';
  }
  // GIF: 47 49 46 38 (GIF87a / GIF89a)
  else if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    detectedMime = 'image/gif';
  }
  // WebP: RIFF....WEBP
  else if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 12) === 'WEBP'
  ) {
    detectedMime = 'image/webp';
  }
  // WebM / Matroska EBML header: 1A 45 DF A3
  else if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    detectedMime = 'video/webm';
  }
  // ISO BMFF (MP4 / QuickTime / HEIC / HEIF / AVIF): 'ftyp' box at offset 4
  else if (bytes.length >= 12 && readAscii(bytes, 4, 8) === 'ftyp') {
    const brand = readAscii(bytes, 8, 12);
    const brandLower = brand.toLowerCase();
    if (AVIF_BRANDS.has(brandLower)) {
      detectedMime = 'image/avif';
    } else if (HEIC_BRANDS.has(brandLower)) {
      detectedMime = brandLower === 'mif1' || brandLower === 'msf1' ? 'image/heif' : 'image/heic';
    } else if (QUICKTIME_BRANDS.has(brandLower)) {
      detectedMime = 'video/quicktime';
    } else if (MP4_BRANDS.has(brand) || MP4_BRANDS.has(brandLower) || brandLower.startsWith('iso') || brandLower.startsWith('mp4')) {
      detectedMime = 'video/mp4';
    } else {
      // Unrecognized ftyp brand — reject if declared as non-media
      return {
        valid: false,
        reason: `Unrecognized media container brand (${brand.trim() || 'unknown'}).`,
      };
    }
  }

  if (!detectedMime) {
    return {
      valid: false,
      reason: 'Unsupported or corrupted file format. Upload a valid JPEG, PNG, WebP, GIF, HEIC, AVIF, MP4, MOV, or WebM file.',
    };
  }

  if (!isCompatibleMime(declared, detectedMime)) {
    return {
      valid: false,
      detectedMime,
      reason: `File content (${detectedMime}) does not match declared type (${declared}).`,
    };
  }

  return { valid: true, detectedMime };
}
