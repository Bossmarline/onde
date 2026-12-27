/**
 * Strict SSRF & external URL safety guard.
 * Blocks dangerous schemes, embedded credentials, loopback/private/link-local/metadata IPs,
 * internal hostnames, and non-standard ports outside 80/443.
 */

export interface UrlValidationResult {
  valid: boolean;
  normalized?: string;
  reason?: string;
}

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const ALLOWED_PORTS = new Set(['', '80', '443']);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

const BLOCKED_HOSTNAME_SUFFIXES = ['.local', '.localhost', '.internal', '.home.arpa'];

function isPrivateOrReservedIpv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;

  const octets = match.slice(1).map((part) => Number(part));
  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a = -1, b = -1] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // multicast & reserved

  return false;
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const normalized = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!normalized.includes(':')) return false;

  if (normalized === '::' || normalized === '::1' || normalized === '0:0:0:0:0:0:0:1') {
    return true;
  }

  // IPv4-mapped IPv6 addresses, e.g. ::ffff:127.0.0.1
  const v4MappedMatch = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(normalized);
  if (v4MappedMatch && v4MappedMatch[1]) {
    return isPrivateOrReservedIpv4(v4MappedMatch[1]);
  }

  // Unique local addresses fc00::/7 (fc.. or fd..)
  if (/^f[cd][0-9a-f]{2}:/.test(normalized) || normalized === 'fc00::' || normalized === 'fd00::') {
    return true;
  }

  // Link-local addresses fe80::/10 (fe80..febf)
  if (/^fe[89ab][0-9a-f]:/.test(normalized) || normalized.startsWith('fe80:')) {
    return true;
  }

  return false;
}

export function validateExternalUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, reason: 'URL is empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid URL syntax.' };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { valid: false, reason: `Disallowed URL scheme: ${parsed.protocol}` };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs with embedded credentials are not allowed.' };
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    return { valid: false, reason: `Disallowed port: ${parsed.port}` };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname) {
    return { valid: false, reason: 'URL is missing a hostname.' };
  }

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return { valid: false, reason: 'Internal or loopback hostnames are not allowed.' };
  }

  if (BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
    return { valid: false, reason: 'Internal network domain suffixes are not allowed.' };
  }

  if (isPrivateOrReservedIpv4(hostname)) {
    return { valid: false, reason: 'Private or reserved IPv4 addresses are not allowed.' };
  }

  if (isPrivateOrReservedIpv6(hostname)) {
    return { valid: false, reason: 'Private or reserved IPv6 addresses are not allowed.' };
  }

  // Require decimal-encoded IPv4 not to be obfuscated (e.g. single integer or hex/octal IP like 0x7f000001 or 2130706433)
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    return { valid: false, reason: 'Obfuscated numeric IP hostnames are not allowed.' };
  }

  return { valid: true, normalized: parsed.toString() };
}

export function isSafeExternalUrl(raw: string): boolean {
  return validateExternalUrl(raw).valid;
}
