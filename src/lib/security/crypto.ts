/**
 * Browser Web Crypto API helper for AES-GCM + PBKDF2 SHA-256 local JSON encryption.
 * Safe for client-side caching/export of sensitive drafts; uses zero third-party deps.
 */

const ENVELOPE_VERSION = 1;
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

interface EncryptedEnvelope {
  v: number;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function requireSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (SubtleCrypto) is not available in this environment.');
  }
  return subtle;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const subtle = requireSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptLocalJson(data: unknown, passphrase: string): Promise<string> {
  if (!passphrase) {
    throw new Error('Passphrase is required for encryption.');
  }
  const subtle = requireSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);

  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext,
  );

  const envelope: EncryptedEnvelope = {
    v: ENVELOPE_VERSION,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ciphertext)),
  };

  return JSON.stringify(envelope);
}

export async function decryptLocalJson<T = unknown>(payload: string, passphrase: string): Promise<T> {
  if (!passphrase) {
    throw new Error('Passphrase is required for decryption.');
  }
  const subtle = requireSubtleCrypto();
  const envelope = JSON.parse(payload) as Partial<EncryptedEnvelope>;

  if (
    envelope.v !== ENVELOPE_VERSION ||
    envelope.alg !== 'AES-GCM' ||
    envelope.kdf !== 'PBKDF2-SHA256' ||
    typeof envelope.iter !== 'number' ||
    typeof envelope.salt !== 'string' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.ct !== 'string'
  ) {
    throw new Error('Invalid encrypted payload format.');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const key = await deriveAesKey(passphrase, salt, envelope.iter);

  const plaintext = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ct as BufferSource,
  );

  const decoded = new TextDecoder().decode(plaintext);
  return JSON.parse(decoded) as T;
}
