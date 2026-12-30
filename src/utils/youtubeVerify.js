export const YOUTUBE_VERIFY_MAX_BATCH = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REASON_LABELS = {
  verified_embeddable: 'Public, processed & embeddable',
  verified_embeddable_region_warning: 'Embeddable (region restrictions apply)',
  embed_disabled: 'Embedding disabled by uploader',
  video_not_found: 'Video not found or deleted',
  ambiguous_metadata: 'Incomplete YouTube status (kept unchanged)',
};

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
