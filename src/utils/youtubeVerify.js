export const YOUTUBE_VERIFY_MAX_BATCH = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REASON_LABELS = {
  verified_embeddable: 'Public, processed & embeddable',
  verified_embeddable_region_warning: 'Embeddable (region restrictions apply)',
  embed_disabled: 'Embedding disabled by uploader',
  video_not_found: 'Video not found or deleted',
  ambiguous_metadata: 'Incomplete YouTube status (kept unchanged)',
  privacy_unlisted: 'Unlisted video (direct embed may still work — manual review)',
};

const MISMATCH_CONTENT_RE =
  /\b(bible lesson|opening theme|theme song|dvd\s*&\s*vhs|vhs commercial|commercial|kids favorite songs)\b/i;

const KNOWN_OFFICIAL_CHANNEL_RE =
  /\b(netflix|prime video|hbo|max|disney|sony|warner|universal|paramount|lionsgate|crunchyroll|aniplex|tms|viz|vizmedia|bbc|hotstar|jiostudios|jiohotstar|applause|youtube movies|fox|foxconnect|fx|amc|showtime|apple|hulu|peacock|cartoon network|marvel|dc|a24|searchlight|focus|mgm|columbia|dreamworks|pixar|illumination|toho|ghibli|kadokawa|muse|shonen|funimation|adult swim|cbs|nbc|abc|pbs|nat geo|national geographic|history|discovery|syfy|starz|tnt|tbs|usa network|channel 4|itv|sky|tubi|pluto|rotten tomatoes|fandango|ign|imdb|kino|mubi|neon|ifc|yash raj|dharma|red chillies|t-series|zee|eros|balaji|tips|pen|excel|maddock|geo|ary|hum|harpal|official|studio|studios|pictures|films|entertainment|media|saga|imax|lego)\b/i;

const TITLE_STOP_WORDS = new Set([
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
  'special',
  'edition',
]);

export const VERIFY_PRESERVATION_NOTICE =
  'Verification updates trailer status only. Existing YouTube embed links and movie associations are preserved.';

function extractAsciiTokens(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !TITLE_STOP_WORDS.has(word));
}

function hasPromoEmoji(text) {
  // Ignore trademark/copyright symbols such as ® ™ © so legit studio titles pass cleanly.
  const stripped = String(text || '').replace(/[®™©]/g, '');
  return /\p{Extended_Pictographic}/u.test(stripped);
}

export function isUnlistedResult(row) {
  return Boolean(row && row.reason === 'privacy_unlisted');
}

export function hasRegionRestriction(row) {
  const reg = row?.region_restriction;
  return Boolean(
    reg &&
      ((Array.isArray(reg.blocked) && reg.blocked.length > 0) ||
        (Array.isArray(reg.allowed) && reg.allowed.length > 0))
  );
}

export function isErrorOrInconclusiveRow(row) {
  if (!row || typeof row !== 'object') return true;
  return Boolean(
    row.update_error ||
      row.api_error ||
      row.reason === 'ambiguous_metadata' ||
      row.would_update !== true ||
      !['embeddable', 'restricted', 'unavailable'].includes(row.next_status)
  );
}

/**
 * Guard ensuring API errors, inconclusive results, and invalid statuses are never applied.
 */
export function canSafelyApplyRow(row) {
  return !isErrorOrInconclusiveRow(row) && typeof row.id === 'string' && Boolean(row.id.trim());
}

/**
 * Conservative manual-review detector (never modifies DB titles or marks anything Official).
 * Flags unlisted videos, clear non-trailer content, suspicious personal uploaders, and mismatches.
 */
export function assessManualReview(row, localTrailer = null) {
  if (!row || typeof row !== 'object') {
    return { needsReview: true, isUnlisted: false, reasons: ['Missing verification result'] };
  }

  const reasons = [];
  const unlisted = isUnlistedResult(row);
  if (unlisted) {
    reasons.push('Unlisted video — direct embed may still work; kept for manual review');
  }

  const ytTitle = typeof row.yt_title === 'string' ? row.yt_title.trim() : '';
  const channelTitle = typeof row.channel_title === 'string' ? row.channel_title.trim() : '';
  const movieTitle = String(localTrailer?.movie?.title || localTrailer?.title || '').trim();

  if (ytTitle && MISMATCH_CONTENT_RE.test(ytTitle)) {
    reasons.push('YouTube title suggests non-trailer or unrelated content');
  }

  if (ytTitle && hasPromoEmoji(ytTitle) && !KNOWN_OFFICIAL_CHANNEL_RE.test(channelTitle)) {
    reasons.push('Promotional emoji in title from unverified uploader — verify channel relevance');
  }

  if (movieTitle && channelTitle && !KNOWN_OFFICIAL_CHANNEL_RE.test(channelTitle)) {
    const chNorm = channelTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    const movieNorm = movieTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (movieNorm.length >= 4 && chNorm.includes(movieNorm) && chNorm !== movieNorm) {
      reasons.push('Uploader channel appears personal/unofficial — verify relevance');
    }
  }

  if (movieTitle && ytTitle) {
    const movieTokens = extractAsciiTokens(movieTitle);
    const ytTokens = extractAsciiTokens(ytTitle);
    if (movieTokens.length >= 2 && ytTokens.length >= 2) {
      const ytSet = new Set(ytTokens);
      const overlap = movieTokens.filter((t) => ytSet.has(t)).length;
      if (overlap === 0) {
        reasons.push('Low title match with catalog title — verify this is the right video');
      }
    }
  }

  return {
    needsReview: reasons.length > 0,
    isUnlisted: unlisted,
    reasons,
  };
}

export function isEligibleThumbnailSync(row, localTrailer) {
  if (!row || !localTrailer) return false;
  if (typeof row.thumbnail_url !== 'string' || !/^https:\/\/(i|i9|img)\.ytimg\.com\//i.test(row.thumbnail_url)) {
    return false;
  }
  return !localTrailer.thumbnail_url || /maxresdefault\.jpg/i.test(localTrailer.thumbnail_url);
}

/**
 * Default approved IDs exclude API errors, inconclusive results, unlisted videos, and
 * manual-review items so admins never accidentally hide or approve questionable embeds.
 */
export function buildDefaultApprovedIds(results = [], trailerById = null) {
  const approved = [];
  for (const row of Array.isArray(results) ? results : []) {
    if (!canSafelyApplyRow(row)) continue;
    const local = trailerById?.get?.(row.id) || null;
    const review = assessManualReview(row, local);
    if (review.isUnlisted || review.needsReview) continue;
    approved.push(row.id.trim());
  }
  return [...new Set(approved)];
}

/**
 * Filter preview results by category chip.
 */
export function filterVerifyResults(results = [], filterKey = 'all', trailerById = null) {
  const list = Array.isArray(results) ? results : [];
  if (!filterKey || filterKey === 'all') return list;
  return list.filter((row) => {
    const local = trailerById?.get?.(row.id) || null;
    const review = assessManualReview(row, local);
    switch (filterKey) {
      case 'embeddable':
        return row?.next_status === 'embeddable' && !isErrorOrInconclusiveRow(row);
      case 'unavailable':
        return row?.next_status === 'unavailable' && !review.isUnlisted;
      case 'region_restricted':
        return hasRegionRestriction(row);
      case 'unlisted':
        return review.isUnlisted;
      case 'manual_review':
        return review.needsReview;
      case 'errors':
        return isErrorOrInconclusiveRow(row);
      default:
        return true;
    }
  });
}

/**
 * Compute explicit pre-Apply confirmation counts with status and thumbnail updates separated.
 */
export function buildApprovalConfirmationSummary({
  summary,
  approvedIds = [],
  trailerById = null,
  syncThumbnail = false,
} = {}) {
  const results = Array.isArray(summary?.results) ? summary.results : [];
  const allowedSet = new Set(
    (Array.isArray(approvedIds) ? approvedIds : []).filter((id) => typeof id === 'string' && id.trim())
  );

  const approvedRows = [];
  let statusChangeCount = 0;
  let manualReviewCount = 0;
  let unlistedCount = 0;
  let errorCount = 0;
  let thumbnailChangeCount = 0;

  for (const row of results) {
    if (!row || typeof row !== 'object') continue;
    const local = trailerById?.get?.(row.id) || null;
    const review = assessManualReview(row, local);
    if (review.needsReview) manualReviewCount += 1;
    if (review.isUnlisted) unlistedCount += 1;
    if (isErrorOrInconclusiveRow(row)) errorCount += 1;

    if (allowedSet.has(row.id) && canSafelyApplyRow(row)) {
      approvedRows.push(row);
      if (row.next_status !== row.prev_status) statusChangeCount += 1;
      if (syncThumbnail && isEligibleThumbnailSync(row, local)) {
        thumbnailChangeCount += 1;
      }
    }
  }

  return {
    totalChecked: results.length,
    selectedCount: approvedRows.length,
    excludedCount: Math.max(0, results.length - approvedRows.length),
    statusChangeCount,
    existingUrlsPreservedCount: results.length,
    manualReviewCount,
    unlistedCount,
    errorCount,
    thumbnailChangeCount,
    approvedTransitions: approvedRows.map((row) => ({
      id: row.id,
      prevStatus: row.prev_status,
      nextStatus: row.next_status,
      reason: row.reason,
      thumbnailUrl: row.thumbnail_url || null,
    })),
  };
}

/**
 * Resolve the preserved watch/embed link for display without altering stored metadata.
 */
export function resolvePreservedYouTubeUrl(row, localTrailer = null) {
  if (localTrailer?.youtube_url && /^https?:\/\//i.test(localTrailer.youtube_url)) {
    return localTrailer.youtube_url.trim();
  }
  const vid = (localTrailer?.youtube_video_id || row?.youtube_video_id || '').trim();
  return vid ? `https://www.youtube.com/watch?v=${vid}` : null;
}

export function formatVerifyReason(reason) {
  if (!reason || typeof reason !== 'string') return 'Checked';
  if (REASON_LABELS[reason]) return REASON_LABELS[reason];
  if (reason.startsWith('privacy_')) {
    return `Not public (${reason.slice('privacy_'.length)})`;
  }
  if (reason.startsWith('upload_')) {
    return `Upload status: ${reason.slice('upload_'.length)}`;
  }
  return reason.replace(/_/g, ' ');
}

/**
 * Build and validate a request payload matching supabase/functions/youtube-verify/index.ts.
 */
export function buildVerifyRequestPayload({
  mode = 'unverified',
  trailerIds = [],
  dryRun = true,
  force = false,
  syncThumbnail = false,
} = {}) {
  const base = {
    action: 'verify_trailers',
    dry_run: Boolean(dryRun),
    force: Boolean(force),
    sync_thumbnail: Boolean(syncThumbnail),
  };

  if (mode === 'selected') {
    const raw = Array.isArray(trailerIds) ? trailerIds : [];
    const clean = [
      ...new Set(
        raw
          .filter((id) => typeof id === 'string' && UUID_RE.test(id.trim()))
          .map((id) => id.trim())
      ),
    ];
    if (clean.length === 0) {
      return { ok: false, error: 'Select at least one valid trailer to verify.' };
    }
    if (clean.length > YOUTUBE_VERIFY_MAX_BATCH) {
      return {
        ok: false,
        error: `You can verify up to ${YOUTUBE_VERIFY_MAX_BATCH} trailers per batch.`,
      };
    }
    return {
      ok: true,
      payload: {
        ...base,
        trailer_ids: clean,
      },
    };
  }

  return {
    ok: true,
    payload: {
      ...base,
      only_unverified: true,
    },
  };
}

/**
 * Split any list of trailer UUIDs into unique, valid chunks of max 100.
 */
export function splitIntoVerifyBatches(trailerIds = [], maxBatch = YOUTUBE_VERIFY_MAX_BATCH) {
  const safeMax = Math.max(1, Math.min(YOUTUBE_VERIFY_MAX_BATCH, Math.floor(maxBatch)));
  const raw = Array.isArray(trailerIds) ? trailerIds : [];
  const unique = [
    ...new Set(
      raw
        .filter((id) => typeof id === 'string' && UUID_RE.test(id.trim()))
        .map((id) => id.trim())
    ),
  ];
  const batches = [];
  for (let i = 0; i < unique.length; i += safeMax) {
    batches.push(unique.slice(i, i + safeMax));
  }
  return batches;
}

/**
 * Keep only selected IDs that remain present in the current visible filtered rows.
 */
export function pruneSelectionToVisible(selectedIds = [], visibleIds = []) {
  const allowed = new Set(Array.isArray(visibleIds) ? visibleIds : []);
  return (Array.isArray(selectedIds) ? selectedIds : []).filter((id) => allowed.has(id));
}

/**
 * Merge multiple sequential batch summaries into one unified preview/apply summary.
 */
export function mergeVerifySummaries(summaries = []) {
  const valid = (Array.isArray(summaries) ? summaries : []).filter(Boolean);
  if (valid.length === 0) return summarizeVerifyResults({});
  return valid.reduce(
    (acc, s) => ({
      dryRun: acc.dryRun && Boolean(s.dryRun),
      checked: acc.checked + (Number(s.checked) || 0),
      updated: acc.updated + (Number(s.updated) || 0),
      skippedRecent: acc.skippedRecent + (Number(s.skippedRecent) || 0),
      invalidIds: acc.invalidIds + (Number(s.invalidIds) || 0),
      apiCallsMade: acc.apiCallsMade + (Number(s.apiCallsMade) || 0),
      statusChanges: acc.statusChanges + (Number(s.statusChanges) || 0),
      regionWarnings: acc.regionWarnings + (Number(s.regionWarnings) || 0),
      categories: {
        embeddable: acc.categories.embeddable + (Number(s.categories?.embeddable) || 0),
        restricted: acc.categories.restricted + (Number(s.categories?.restricted) || 0),
        unavailable: acc.categories.unavailable + (Number(s.categories?.unavailable) || 0),
        inconclusive: acc.categories.inconclusive + (Number(s.categories?.inconclusive) || 0),
      },
      applicableIds: [...new Set([...acc.applicableIds, ...(s.applicableIds || [])])],
      results: [...acc.results, ...(s.results || [])],
      skippedDetails: [...acc.skippedDetails, ...(s.skippedDetails || [])],
      invalidDetails: [...acc.invalidDetails, ...(s.invalidDetails || [])],
      batchErrors: [...acc.batchErrors, ...(s.batchErrors || [])],
    }),
    {
      dryRun: true,
      checked: 0,
      updated: 0,
      skippedRecent: 0,
      invalidIds: 0,
      apiCallsMade: 0,
      statusChanges: 0,
      regionWarnings: 0,
      categories: { embeddable: 0, restricted: 0, unavailable: 0, inconclusive: 0 },
      applicableIds: [],
      results: [],
      skippedDetails: [],
      invalidDetails: [],
      batchErrors: [],
    }
  );
}

/**
 * Summarize a youtube-verify Edge Function response for the dry-run preview modal.
 */
export function summarizeVerifyResults(response) {
  const results = Array.isArray(response?.results) ? response.results : [];
  let statusChanges = 0;
  let regionWarnings = 0;
  const categories = { embeddable: 0, restricted: 0, unavailable: 0, inconclusive: 0 };
  const applicableIds = [];

  for (const row of results) {
    if (!row || typeof row !== 'object') continue;
    if (row.status_changed) statusChanges += 1;
    if (
      row.region_restriction &&
      ((Array.isArray(row.region_restriction.blocked) && row.region_restriction.blocked.length > 0) ||
        (Array.isArray(row.region_restriction.allowed) && row.region_restriction.allowed.length > 0))
    ) {
      regionWarnings += 1;
    }

    const isDefinitive =
      row.would_update === true &&
      row.reason !== 'ambiguous_metadata' &&
      !row.update_error &&
      (row.next_status === 'embeddable' ||
        row.next_status === 'restricted' ||
        row.next_status === 'unavailable');

    if (isDefinitive) {
      categories[row.next_status] += 1;
      if (typeof row.id === 'string' && row.id.trim()) {
        applicableIds.push(row.id.trim());
      }
    } else {
      categories.inconclusive += 1;
    }
  }

  return {
    dryRun: Boolean(response?.dry_run),
    checked: Number(response?.checked) || 0,
    updated: Number(response?.updated) || 0,
    skippedRecent: Number(response?.skipped_recent) || 0,
    invalidIds: Number(response?.invalid_ids) || 0,
    apiCallsMade: Number(response?.api_calls_made) || 0,
    statusChanges,
    regionWarnings,
    categories,
    applicableIds,
    results,
    skippedDetails: Array.isArray(response?.skipped_details) ? response.skipped_details : [],
    invalidDetails: Array.isArray(response?.invalid_details) ? response.invalid_details : [],
    batchErrors: [],
  };
}

/**
 * Map youtube-verify Edge Function or network errors into safe admin-facing messages.
 * Never leaks secrets, stack traces, or raw provider payloads.
 */
export function mapYouTubeVerifyError(error) {
  if (!error || typeof error !== 'object' || Array.isArray(error)) {
    return {
      code: 'UNKNOWN_ERROR',
      status: null,
      message: 'Unable to run YouTube verification right now. Please try again.',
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
      message: 'Administrator access is required to run YouTube verification.',
      retryAfterSec: null,
    };
  }

  if (status === 429 || code === 'RATE_LIMITED' || code === 'YOUTUBE_QUOTA_EXHAUSTED') {
    const suffix = retryAfterSec ? ` Try again in about ${retryAfterSec}s.` : ' Please wait a moment and try again.';
    return {
      code: code || 'RATE_LIMITED',
      status: 429,
      message:
        code === 'YOUTUBE_QUOTA_EXHAUSTED'
          ? 'YouTube API quota or rate limit reached. No trailer statuses were modified.'
          : `Verification cooldown active.${suffix}`,
      retryAfterSec,
    };
  }

  if (code === 'YOUTUBE_NOT_CONFIGURED' || status === 503) {
    return {
      code: 'YOUTUBE_NOT_CONFIGURED',
      status: 503,
      message:
        'YouTube verification Edge Function is not deployed or YOUTUBE_API_KEY secret is missing.',
      retryAfterSec: null,
    };
  }

  if (code === 'YOUTUBE_ACCESS_OR_QUOTA_ERROR') {
    return {
      code,
      status: status ?? 502,
      message: 'YouTube API rejected the request (check key restrictions or daily quota). No trailer statuses were modified.',
      retryAfterSec: null,
    };
  }

  if (code === 'YOUTUBE_TIMEOUT' || status === 504 || code === 'REQUEST_DEADLINE_EXCEEDED') {
    return {
      code: code || 'YOUTUBE_TIMEOUT',
      status: 504,
      message: 'YouTube verification timed out. No trailer statuses were modified.',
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
        'Unable to reach the youtube-verify Edge Function. Confirm it is deployed and check your connection.',
      retryAfterSec: null,
    };
  }

  if (code === 'VALIDATION_ERROR') {
    return {
      code,
      status: 400,
      message: typeof error.message === 'string' && error.message.trim()
        ? error.message.trim()
        : 'Invalid verification request.',
      retryAfterSec: null,
    };
  }

  return {
    code: code || 'INTERNAL_ERROR',
    status,
    message: 'YouTube verification failed without changing any trailer statuses. Please try again.',
    retryAfterSec: null,
  };
}
