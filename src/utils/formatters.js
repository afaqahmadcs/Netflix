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
