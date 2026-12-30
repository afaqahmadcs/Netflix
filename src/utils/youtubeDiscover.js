import {
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  isValidYouTubeVideoId,
} from './youtube.js';

export const DISCOVERY_KEYWORD_PRESETS = [
  { key: 'trailer', label: 'Trailer', suffix: 'trailer' },
  { key: 'official_trailer', label: 'Official Trailer', suffix: 'official trailer' },
  { key: 'teaser', label: 'Teaser', suffix: 'teaser' },
  { key: 'clip', label: 'Clip', suffix: 'clip' },
];

export const DISCOVERY_MAX_RESULTS_OPTIONS = [4, 8, 12];

// Note: 'official_trailer' is intentionally NOT the default so admins review channel/title manually.
export const DISCOVERY_TRAILER_TYPE_OPTIONS = [
  { value: 'clip', label: 'Clip' },
  { value: 'teaser', label: 'Teaser' },
  { value: 'featurette', label: 'Featurette' },
  { value: 'recap', label: 'Recap' },
  { value: 'official_trailer', label: 'Official Trailer (manual confirmation)' },
];

const VALID_TRAILER_TYPES = new Set(DISCOVERY_TRAILER_TYPE_OPTIONS.map((o) => o.value));
const VALID_EMBED_STATUSES = new Set(['unverified', 'embeddable', 'restricted', 'unavailable']);

const SUSPICIOUS_DISCOVERY_RE =
  /\b(bible lesson|opening theme|theme song|dvd\s*&\s*vhs|vhs commercial|commercial|reaction|review|ending explained|explained|recap|full movie|free full|fan made|fan-made|parody|spoilers|breakdown)\b/i;

const KNOWN_OFFICIAL_CHANNEL_RE =
  /\b(netflix|prime video|hbo|max|disney|sony|warner|universal|paramount|lionsgate|crunchyroll|aniplex|tms|viz|vizmedia|bbc|hotstar|jiostudios|jiohotstar|applause|youtube movies|fox|foxconnect|fx|amc|showtime|apple|hulu|peacock|cartoon network|marvel|dc|a24|searchlight|focus|mgm|columbia|dreamworks|pixar|illumination|toho|ghibli|kadokawa|muse|shonen|funimation|adult swim|cbs|nbc|abc|pbs|nat geo|national geographic|history|discovery|syfy|starz|tnt|tbs|usa network|channel 4|itv|sky|tubi|pluto|rotten tomatoes|fandango|ign|imdb|kino|mubi|neon|ifc|yash raj|dharma|red chillies|t-series|zee|eros|balaji|tips|pen|excel|maddock|geo|ary|hum|harpal|official|studio|studios|pictures|films|entertainment|media|saga|imax|lego)\b/i;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'your',
  'our',
  'that',
  'this',
  'season',
  'part',
  'official',
  'trailer',
  'teaser',
  'movie',
  'series',
  'film',
  'netflix',
  'hd',
  '4k',
  'new',
]);

function extractAsciiTokens(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function hasPromoEmoji(text) {
  return /\p{Extended_Pictographic}/u.test(String(text || '').replace(/[®™©]/g, ''));
}

export function buildDiscoveryQuery(movieTitle, presetKey = 'trailer') {
  const cleanTitle = String(movieTitle || '').trim();
  if (!cleanTitle) return '';
  const preset = DISCOVERY_KEYWORD_PRESETS.find((p) => p.key === presetKey) || DISCOVERY_KEYWORD_PRESETS[0];
  return `${cleanTitle} ${preset.suffix}`.trim().slice(0, 120);
}

/**
 * Normalize a raw YouTube URL or 11-char ID into canonical ID + watch URL for duplicate checks.
 */
export function normalizeYouTubeUrlForDuplicateCheck(rawUrlOrId) {
  if (typeof rawUrlOrId !== 'string') return { videoId: null, normalizedUrl: null };
  const trimmed = rawUrlOrId.trim();
  if (!trimmed) return { videoId: null, normalizedUrl: null };

  const videoId = isValidYouTubeVideoId(trimmed) ? trimmed : extractYouTubeVideoId(trimmed);
  if (!videoId) return { videoId: null, normalizedUrl: null };

  return {
    videoId,
    normalizedUrl: buildYouTubeWatchUrl(videoId),
  };
}

/**
 * Build fast lookup Maps keyed by both `youtube_video_id` and normalized YouTube URL.
 */
export function buildExistingTrailerIndex(trailers = []) {
  const byVideoId = new Map();
  const byNormalizedUrl = new Map();

  for (const row of Array.isArray(trailers) ? trailers : []) {
    if (!row || typeof row !== 'object') continue;
    const idCheck = normalizeYouTubeUrlForDuplicateCheck(row.youtube_video_id);
    const urlCheck = normalizeYouTubeUrlForDuplicateCheck(row.youtube_url);
    const videoId = idCheck.videoId || urlCheck.videoId;
    const normalizedUrl = urlCheck.normalizedUrl || idCheck.normalizedUrl;

    if (videoId && !byVideoId.has(videoId)) {
      byVideoId.set(videoId, row);
    }
    if (normalizedUrl && !byNormalizedUrl.has(normalizedUrl)) {
      byNormalizedUrl.set(normalizedUrl, row);
    }
    if (typeof row.youtube_url === 'string' && row.youtube_url.trim()) {
      const rawLower = row.youtube_url.trim().toLowerCase();
      if (!byNormalizedUrl.has(rawLower)) {
        byNormalizedUrl.set(rawLower, row);
      }
    }
  }

  return { byVideoId, byNormalizedUrl };
}

/**
 * Check whether a discovered YouTube candidate already exists in CINEVERSE trailers.
 */
export function findDuplicateTrailer(candidate, existingIndex) {
  if (!candidate || !existingIndex) {
    return { isDuplicate: false, matchedBy: null, existingTrailer: null };
  }

  const fromId = normalizeYouTubeUrlForDuplicateCheck(candidate.video_id || candidate.youtube_video_id);
  const fromUrl = normalizeYouTubeUrlForDuplicateCheck(candidate.youtube_url);
  const vid = fromId.videoId || fromUrl.videoId;
  const normUrl = fromUrl.normalizedUrl || fromId.normalizedUrl;

  if (vid && existingIndex.byVideoId?.has(vid)) {
    return {
      isDuplicate: true,
      matchedBy: 'video_id',
      existingTrailer: existingIndex.byVideoId.get(vid),
    };
  }
  if (normUrl && existingIndex.byNormalizedUrl?.has(normUrl)) {
    return {
      isDuplicate: true,
      matchedBy: 'url',
      existingTrailer: existingIndex.byNormalizedUrl.get(normUrl),
    };
  }
  if (typeof candidate.youtube_url === 'string' && candidate.youtube_url.trim()) {
    const rawLower = candidate.youtube_url.trim().toLowerCase();
    if (existingIndex.byNormalizedUrl?.has(rawLower)) {
      return {
        isDuplicate: true,
        matchedBy: 'url',
        existingTrailer: existingIndex.byNormalizedUrl.get(rawLower),
      };
    }
  }

  return { isDuplicate: false, matchedBy: null, existingTrailer: null };
}

/**
 * Conservative quality/mismatch review check for discovered candidates.
 * Never assumes any result is Official; flags suspicious videos for manual review.
 */
export function assessDiscoveryCandidate(candidate, movieTitle = '') {
  const warnings = [];
  if (!candidate || typeof candidate !== 'object') {
    return { needsReview: true, isInvalid: true, warnings: ['Invalid video candidate'] };
  }

  const videoId = normalizeYouTubeUrlForDuplicateCheck(candidate.video_id).videoId;
  if (!videoId) {
    return { needsReview: true, isInvalid: true, warnings: ['Invalid YouTube video ID'] };
  }

  const ytTitle = String(candidate.yt_title || '').trim();
  const channelTitle = String(candidate.channel_title || '').trim();
  const cleanMovie = String(movieTitle || '').trim();

  if (candidate.suggested_embed_status === 'restricted') {
    warnings.push('Embedding disabled by uploader — Watch on YouTube fallback only');
  } else if (candidate.suggested_embed_status === 'unavailable') {
    warnings.push(
      candidate.verification_reason === 'privacy_unlisted'
        ? 'Unlisted video — verify direct embed playback before adding'
        : 'Video appears unavailable or non-public'
    );
  }

  if (ytTitle && SUSPICIOUS_DISCOVERY_RE.test(ytTitle)) {
    warnings.push('Title suggests non-trailer content (reaction, review, theme, or commercial)');
  }

  if (ytTitle && hasPromoEmoji(ytTitle) && !KNOWN_OFFICIAL_CHANNEL_RE.test(channelTitle)) {
    warnings.push('Promotional emoji in title from unverified channel — review manually');
  }

  if (cleanMovie && ytTitle) {
    const movieTokens = extractAsciiTokens(cleanMovie);
    const ytTokens = extractAsciiTokens(ytTitle);
    if (movieTokens.length >= 2 && ytTokens.length >= 2) {
      const ytSet = new Set(ytTokens);
      const overlap = movieTokens.filter((t) => ytSet.has(t)).length;
      if (overlap === 0) {
        warnings.push('Low title overlap with selected CINEVERSE movie — verify relevance');
      }
    }
  }

  return {
    needsReview: warnings.length > 0,
    isInvalid: false,
    warnings,
  };
}

export function formatIsoDuration(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return '';
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  if (hours === 0 && mins === 0 && secs === 0) return '';
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatPublishDate(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Build a validated INSERT payload compatible with `createAdminTrailer` and `public.trailers`.
 * - Never overwrites existing trailers (`is_primary` is strictly `false`).
 * - Never auto-marks videos as `official_trailer`.
 * - Defaults `embed_status` safely to `'unverified'`.
 */
export function buildNewTrailerPayload({
  movieId,
  title,
  videoId,
  trailerType = 'clip',
  thumbnailUrl = null,
  initialEmbedStatus = 'unverified',
  displayOrder = 0,
} = {}) {
  const cleanMovieId = String(movieId || '').trim();
  if (!cleanMovieId) return { ok: false, error: 'Select a valid CINEVERSE movie first.' };

  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return { ok: false, error: 'Trailer display title cannot be empty.' };

  const norm = normalizeYouTubeUrlForDuplicateCheck(videoId);
  if (!norm.videoId) return { ok: false, error: 'Invalid YouTube video ID.' };

  const safeType = VALID_TRAILER_TYPES.has(trailerType) ? trailerType : 'clip';
  const safeStatus = VALID_EMBED_STATUSES.has(initialEmbedStatus)
    ? initialEmbedStatus
    : 'unverified';
  const safeThumb =
    typeof thumbnailUrl === 'string' && /^https:\/\/(i|i9|img)\.ytimg\.com\//i.test(thumbnailUrl.trim())
      ? thumbnailUrl.trim()
      : buildYouTubeThumbnailUrl(norm.videoId, 'hqdefault');

  return {
    ok: true,
    payload: {
      movie_id: cleanMovieId,
      title: cleanTitle.slice(0, 180),
      youtube_url: norm.normalizedUrl,
      youtube_video_id: norm.videoId,
      trailer_type: safeType,
      thumbnail_url: safeThumb,
      embed_status: safeStatus,
      display_order: Number.isInteger(Number(displayOrder)) ? Number(displayOrder) : 0,
      is_primary: false, // Strictly preserves existing primary trailer ordering.
      is_active: true,
    },
  };
}

/**
 * Map discovery Edge Function or network errors into safe admin-facing messages.
 * Never leaks secrets, stack traces, or raw upstream responses.
 */
export function mapYouTubeDiscoverError(error) {
  if (!error || typeof error !== 'object' || Array.isArray(error)) {
    return {
      code: 'UNKNOWN_ERROR',
      status: null,
      message: 'Unable to run YouTube discovery right now. Please try again.',
      retryAfterSec: null,
    };
  }

  const code = typeof error.code === 'string' ? error.code : '';
  const status = Number.isFinite(Number(error.status)) ? Number(error.status) : null;
  const retryAfterSec =
    Number.isFinite(Number(error.retryAfterSec)) && Number(error.retryAfterSec) > 0
      ? Math.ceil(Number(error.retryAfterSec))
      : null;

  if (status === 401 || code === 'UNAUTHORIZED') {
    return {
      code: 'UNAUTHORIZED',
      status: 401,
      message: 'Your session has expired. Please sign in again.',
      retryAfterSec: null,
    };
  }

  if (status === 403 || code === 'ADMIN_REQUIRED') {
    return {
      code: 'ADMIN_REQUIRED',
      status: 403,
      message: 'Administrator access is required to search YouTube.',
      retryAfterSec: null,
    };
  }

  if (code === 'YOUTUBE_QUOTA_EXHAUSTED' || code === 'YOUTUBE_QUOTA_GUARD') {
    return {
      code,
      status: 429,
      message:
        code === 'YOUTUBE_QUOTA_GUARD'
          ? 'Daily discovery search cap reached to protect YouTube API quota. Existing trailers remain untouched.'
          : 'YouTube API quota exceeded. Please wait for the daily quota reset. Existing trailers remain untouched.',
      retryAfterSec,
    };
  }

  if (status === 429 || code === 'RATE_LIMITED') {
    const wait = retryAfterSec ? ` Try again in about ${retryAfterSec}s.` : ' Please wait a moment and try again.';
    return {
      code: 'RATE_LIMITED',
      status: 429,
      message: `Search cooldown active to protect YouTube quota.${wait}`,
      retryAfterSec,
    };
  }

  if (code === 'YOUTUBE_NOT_CONFIGURED' || status === 503) {
    return {
      code: 'YOUTUBE_NOT_CONFIGURED',
      status: 503,
      message:
        'YouTube discovery Edge Function (youtube-discover) is not deployed yet or YOUTUBE_API_KEY secret is missing.',
      retryAfterSec: null,
    };
  }

  if (code === 'YOUTUBE_ACCESS_OR_QUOTA_ERROR') {
    return {
      code,
      status: status ?? 502,
      message: 'YouTube API rejected the search request. Check API key restrictions or quota.',
      retryAfterSec: null,
    };
  }

  if (code === 'YOUTUBE_TIMEOUT' || status === 504) {
    return {
      code: 'YOUTUBE_TIMEOUT',
      status: 504,
      message: 'YouTube search timed out. Please try again.',
      retryAfterSec: null,
    };
  }

  if (code === 'INVALID_QUERY' || code === 'VALIDATION_ERROR') {
    return {
      code,
      status: 400,
      message:
        typeof error.message === 'string' && error.message.trim()
          ? error.message.trim()
          : 'Enter a valid search query (2–120 characters).',
      retryAfterSec: null,
    };
  }

  if (
    code === 'NETWORK_ERROR' ||
    error.name === 'FunctionsFetchError' ||
    /failed to fetch|failed to send|network/i.test(String(error.message || ''))
  ) {
    return {
      code: 'NETWORK_ERROR',
      status: status ?? null,
      message:
        'Unable to reach the youtube-discover Edge Function. It may not be deployed yet — no existing trailers were changed.',
      retryAfterSec: null,
    };
  }

  return {
    code: code || 'INTERNAL_ERROR',
    status,
    message: 'YouTube search failed safely. No trailer records were modified.',
    retryAfterSec: null,
  };
}
