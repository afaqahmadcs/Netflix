/**
 * Merge non-empty class name strings cleanly.
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

/**
 * Format numeric amounts consistently in Pakistani Rupees (PKR / Rs).
 * Example: formatCurrency(1500) -> "Rs 1,500"
 * Example: formatCurrency(1500, { code: true }) -> "PKR 1,500"
 */
export function formatCurrency(amount, { code = false } = {}) {
  const numeric = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('en-PK', {
    maximumFractionDigits: 0,
  }).format(numeric);
  return code ? `PKR ${formatted}` : `Rs ${formatted}`;
}

const CURRENCY_FORMAT_DEFAULTS = {
  PKR: { locale: 'en-PK', exponent: 0 },
  KRW: { locale: 'ko-KR', exponent: 0 },
  JPY: { locale: 'ja-JP', exponent: 0 },
  AED: { locale: 'en-AE', exponent: 2 },
  SAR: { locale: 'en-SA', exponent: 2 },
  GBP: { locale: 'en-GB', exponent: 2 },
  EUR: { locale: 'de-DE', exponent: 2 },
  USD: { locale: 'en-US', exponent: 2 },
  CAD: { locale: 'en-CA', exponent: 2 },
  AUD: { locale: 'en-AU', exponent: 2 },
  SGD: { locale: 'en-SG', exponent: 2 },
  INR: { locale: 'en-IN', exponent: 2 },
  TRY: { locale: 'tr-TR', exponent: 2 },
};

const ISO_CURRENCY_RE = /^[A-Z]{3}$/;

const INVALID_MONEY_DISPLAY = '—';

/**
 * Format an integer minor-unit monetary value using ISO 4217 rules.
 * Supports PKR, AED, GBP, USD, CAD, and KRW (plus any valid ISO 4217 code).
 * Fails closed: returns "—" for invalid, missing, fractional, unsafe, or non-ISO inputs.
 *
 * Examples:
 *   formatMoneyMinor(1500, 'PKR', 0)  -> "Rs 1,500"
 *   formatMoneyMinor(4550, 'AED', 2)  -> "AED 45.50"
 *   formatMoneyMinor(1650, 'USD', 2)  -> "$16.50"
 *   formatMoneyMinor(15000, 'KRW', 0) -> "₩15,000"
 */
export function formatMoneyMinor(amountMinor, currencyCode, exponent) {
  if (typeof currencyCode !== 'string') return INVALID_MONEY_DISPLAY;
  const safeCode = currencyCode.trim().toUpperCase();
  if (!ISO_CURRENCY_RE.test(safeCode)) return INVALID_MONEY_DISPLAY;

  let numeric;
  if (typeof amountMinor === 'number') {
    numeric = amountMinor;
  } else if (typeof amountMinor === 'string') {
    const trimmed = amountMinor.trim();
    if (!trimmed) return INVALID_MONEY_DISPLAY;
    numeric = Number(trimmed);
  } else {
    return INVALID_MONEY_DISPLAY;
  }

  if (!Number.isSafeInteger(numeric)) return INVALID_MONEY_DISPLAY;

  const meta = CURRENCY_FORMAT_DEFAULTS[safeCode];
  const safeExponent =
    exponent === 0 || exponent === 2 ? exponent : (meta?.exponent ?? 2);

  const safeMinor = numeric === 0 ? 0 : numeric;
  const majorAmount = safeMinor === 0 ? 0 : safeMinor / 10 ** safeExponent;
  const locale = meta?.locale || 'en-US';

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCode,
      minimumFractionDigits: safeExponent,
      maximumFractionDigits: safeExponent,
    }).format(majorAmount);
  } catch {
    return INVALID_MONEY_DISPLAY;
  }
}

/**
 * Format duration in minutes as "2h 24m".
 * Returns empty string when minutes are missing or invalid.
 */
export function formatDuration(minutes) {
  const total = Number(minutes);
  if (!Number.isFinite(total) || total <= 0) return '';
  const rounded = Math.round(total);
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (!hrs) return `${mins}m`;
  if (!mins) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export const CONTENT_TYPE_LABELS = {
  movie: 'Movie',
  web_series: 'Web Series',
  tv_show: 'TV Show',
  documentary: 'Documentary',
  anime: 'Anime',
  special: 'Special',
};

export const TRAILER_TYPE_LABELS = {
  official_trailer: 'Official Trailer',
  teaser: 'Teaser',
  clip: 'Clip',
  featurette: 'Featurette',
  recap: 'Recap',
};

export const EMBED_STATUS_META = {
  embeddable: { label: 'Verified Playable', variant: 'success' },
  unverified: { label: 'Unverified', variant: 'warning' },
  restricted: { label: 'Restricted Embed', variant: 'danger' },
  unavailable: { label: 'Unavailable', variant: 'danger' },
};

export function formatContentType(type) {
  if (!type) return 'Title';
  return CONTENT_TYPE_LABELS[type] || String(type).replace(/_/g, ' ');
}

export function formatTrailerType(type) {
  if (!type) return 'Trailer';
  return TRAILER_TYPE_LABELS[type] || String(type).replace(/_/g, ' ');
}

/**
 * Format an ISO date string into a readable cinema schedule label.
 */
export function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
