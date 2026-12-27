/**
 * Locale-aware formatting helpers for dates, numbers, and currencies using Intl APIs.
 */

const LOCALE_MAP: Record<string, string> = {
  hi: 'hi-IN',
  'hi-in': 'hi-IN',
  en: 'en-IN',
  'en-in': 'en-IN',
  'en-us': 'en-US',
  'en-gb': 'en-GB',
};

export function resolveLocale(lang?: string): string {
  if (!lang) return 'en-IN';
  const normalized = lang.trim().toLowerCase();
  if (!normalized) return 'en-IN';
  return LOCALE_MAP[normalized] ?? lang.trim();
}

export function formatDateByLocale(
  value: string | Date | number,
  options?: { locale?: string; style?: 'short' | 'medium' | 'long' | 'datetime' },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const locale = resolveLocale(options?.locale);
  const style = options?.style ?? 'medium';

  const formatOptions: Intl.DateTimeFormatOptions =
    style === 'short'
      ? { day: 'numeric', month: 'short', year: '2-digit' }
      : style === 'long'
        ? { day: 'numeric', month: 'long', year: 'numeric' }
        : style === 'datetime'
          ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
          : { day: 'numeric', month: 'short', year: 'numeric' };

  try {
    return new Intl.DateTimeFormat(locale, formatOptions).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-IN', formatOptions).format(date);
  }
}

export function formatNumberByLocale(value: number, locale?: string): string {
  if (!Number.isFinite(value)) return '0';
  const resolved = resolveLocale(locale);
  try {
    return new Intl.NumberFormat(resolved).format(value);
  } catch {
    return new Intl.NumberFormat('en-IN').format(value);
  }
}

export function formatCurrencyByLocale(
  amount: number,
  options?: { locale?: string; currency?: string },
): string {
  const resolved = resolveLocale(options?.locale);
  const currency = options?.currency ?? 'INR';
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(resolved, {
      style: 'currency',
      currency,
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  }
}
