/**
 * Client-side magic-byte file signature validator for images.
 * Reads only the first 16 bytes so files are inspected instantaneously
 * without loading them into memory or trusting user-supplied extensions.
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
  return mime;
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);
const AVIF_BRANDS = new Set(['avif', 'avis']);

function isCompatibleMime(declared: string, detected: string): boolean {
  if (!declared) return true;
  if (declared === detected) return true;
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
    return { valid: false, reason: 'File is too small to contain a valid header.' };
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
  // PDF: %PDF-
  else if (bytes.length >= 5 && readAscii(bytes, 0, 5) === '%PDF-') {
    detectedMime = 'application/pdf';
  }
  // ISO BMFF image formats (HEIC / HEIF / AVIF): 'ftyp' box at offset 4
  else if (bytes.length >= 12 && readAscii(bytes, 4, 8) === 'ftyp') {
    const brand = readAscii(bytes, 8, 12).toLowerCase();
    if (AVIF_BRANDS.has(brand)) {
      detectedMime = 'image/avif';
    } else if (HEIC_BRANDS.has(brand)) {
      detectedMime = brand === 'mif1' || brand === 'msf1' ? 'image/heif' : 'image/heic';
    } else {
      return {
        valid: false,
        reason: 'Unsupported media container. Upload a valid JPEG, PNG, WebP, GIF, or AVIF image.',
      };
    }
  }

  if (!detectedMime) {
    return {
      valid: false,
      reason: 'Unsupported or corrupted file format. Upload a valid JPEG, PNG, WebP, GIF, or PDF file.',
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

