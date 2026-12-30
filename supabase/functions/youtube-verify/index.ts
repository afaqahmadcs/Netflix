// ============================================================================
// NETFLIX / CINEVERSE — Admin-Only YouTube Trailer Verification Edge Function
// ============================================================================
// Runtime: Supabase Edge Functions (Deno)
// Auth:    Gateway verify_jwt = true + caller-scoped Supabase client + is_admin() RPC
// Safety:
//   - NEVER reads or uses SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEYS.
//   - Sends YOUTUBE_API_KEY exclusively via the `x-goog-api-key` HTTP header (never in URL).
//   - NEVER modifies embed_status on API errors, timeouts, quota failures, or ambiguous responses.
//   - NEVER modifies trailer_type, title, or auto-labels any trailer as "Official".
//   - All database reads/writes execute strictly through the caller's JWT & RLS policies.
// ============================================================================

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const YOUTUBE_BATCH_SIZE = 50;
export const MAX_TRAILERS_PER_REQUEST = 100;
export const FRESHNESS_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MAX_REQUEST_BODY_BYTES = 16 * 1024;
export const YOUTUBE_CALL_TIMEOUT_MS = 12_000;
export const TOTAL_DEADLINE_MS = 25_000;
export const BATCH_COOLDOWN_MS = 10_000;
export const LOOKUP_RPM_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
]);
const VALID_EMBED_STATUSES = new Set(['unverified', 'embeddable', 'restricted', 'unavailable']);

export interface YouTubeVideoItem {
  id?: unknown;
  snippet?: {
    title?: unknown;
    channelId?: unknown;
    channelTitle?: unknown;
    thumbnails?: Record<string, { url?: unknown } | undefined>;
  };
  status?: {
    uploadStatus?: unknown;
    privacyStatus?: unknown;
    embeddable?: unknown;
  };
  contentDetails?: {
    duration?: unknown;
    regionRestriction?: {
      allowed?: unknown;
      blocked?: unknown;
    };
  };
}

export interface TrailerRow {
  id: string;
  movie_id?: string | null;
  title?: string | null;
  youtube_video_id: string;
  embed_status: string;
  thumbnail_url?: string | null;
  last_checked_at?: string | null;
  is_active?: boolean;
}

export interface ClassificationResult {
  nextStatus: 'unverified' | 'embeddable' | 'restricted' | 'unavailable';
  shouldUpdate: boolean;
  reason: string;
  ytTitle: string | null;
  channelId: string | null;
  channelTitle: string | null;
  durationIso: string | null;
  thumbnailUrl: string | null;
  regionRestriction: { allowed?: string[]; blocked?: string[] } | null;
}

export type YouTubeFetchOutcome =
  | { ok: true; itemsById: Map<string, YouTubeVideoItem> }
  | { ok: false; status: number; code: string; error: string };

// ----------------------------------------------------------------------------
// Pure Helpers (Exported for Deterministic Tests)
// ----------------------------------------------------------------------------

export function isValidYouTubeVideoId(value: unknown): value is string {
  return typeof value === 'string' && YOUTUBE_ID_RE.test(value.trim());
}

export function extractYouTubeVideoId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!ALLOWED_YT_HOSTS.has(parsed.hostname.toLowerCase())) return null;

    let candidate: string | null = null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
      candidate = parsed.pathname.split('/')[2] || null;
    }
    return candidate && YOUTUBE_ID_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function chunkArray<T>(items: T[], size = YOUTUBE_BATCH_SIZE): T[][] {
  const safeSize = Math.max(1, Math.min(YOUTUBE_BATCH_SIZE, Math.floor(size)));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    out.push(items.slice(i, i + safeSize));
  }
  return out;
}

export function isRecentlyChecked(
  lastCheckedAt: string | null | undefined,
  nowMs = Date.now(),
  windowMs = FRESHNESS_WINDOW_MS,
): boolean {
  if (!lastCheckedAt || typeof lastCheckedAt !== 'string') return false;
  const parsedMs = new Date(lastCheckedAt).getTime();
  if (!Number.isFinite(parsedMs)) return false;
  const ageMs = nowMs - parsedMs;
  return ageMs >= 0 && ageMs < windowMs;
}

export function pickBestThumbnailUrl(
  thumbnails: Record<string, { url?: unknown } | undefined> | undefined,
): string | null {
  if (!thumbnails || typeof thumbnails !== 'object') return null;
  // Intentionally avoid `maxres` because older videos frequently 404 on maxresdefault.jpg.
  for (const key of ['standard', 'high', 'medium', 'default']) {
    const url = thumbnails[key]?.url;
    if (typeof url === 'string' && /^https:\/\/(i|i9|img)\.ytimg\.com\//i.test(url.trim())) {
      return url.trim();
    }
  }
  return null;
}

function sanitizeRegionRestriction(
  raw: { allowed?: unknown; blocked?: unknown } | undefined,
): { allowed?: string[]; blocked?: string[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const out: { allowed?: string[]; blocked?: string[] } = {};
  if (Array.isArray(raw.allowed)) {
    const list = raw.allowed
      .filter((c): c is string => typeof c === 'string' && /^[A-Z]{2}$/.test(c.trim()))
      .slice(0, 20);
    if (list.length > 0) out.allowed = list;
  }
  if (Array.isArray(raw.blocked)) {
    const list = raw.blocked
      .filter((c): c is string => typeof c === 'string' && /^[A-Z]{2}$/.test(c.trim()))
      .slice(0, 20);
    if (list.length > 0) out.blocked = list;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Conservative, truthful classification from a definitive HTTP 200 videos.list item.
 * - NEVER changes trailer_type or labels anything "Official".
 * - Keeps previous status when response fields are missing/ambiguous.
 * - Flags regionRestriction for admin review without marking globally unavailable.
 */
export function classifyYouTubeVideoItem(
  item: YouTubeVideoItem | undefined,
  previousStatus: string,
): ClassificationResult {
  const safePrev = VALID_EMBED_STATUSES.has(previousStatus)
    ? (previousStatus as ClassificationResult['nextStatus'])
    : 'unverified';

  if (!item) {
    return {
      nextStatus: 'unavailable',
      shouldUpdate: true,
      reason: 'video_not_found',
      ytTitle: null,
      channelId: null,
      channelTitle: null,
      durationIso: null,
      thumbnailUrl: null,
      regionRestriction: null,
    };
  }

  const ytTitle = typeof item.snippet?.title === 'string' ? item.snippet.title.trim() || null : null;
  const channelId = typeof item.snippet?.channelId === 'string' ? item.snippet.channelId.trim() || null : null;
  const channelTitle =
    typeof item.snippet?.channelTitle === 'string' ? item.snippet.channelTitle.trim() || null : null;
  const durationIso =
    typeof item.contentDetails?.duration === 'string' ? item.contentDetails.duration.trim() || null : null;
  const thumbnailUrl = pickBestThumbnailUrl(item.snippet?.thumbnails);
  const regionRestriction = sanitizeRegionRestriction(item.contentDetails?.regionRestriction);

  const privacy = typeof item.status?.privacyStatus === 'string' ? item.status.privacyStatus.toLowerCase() : '';
  const upload = typeof item.status?.uploadStatus === 'string' ? item.status.uploadStatus.toLowerCase() : '';
  const embeddable = item.status?.embeddable;

  if (privacy && privacy !== 'public') {
    return {
      nextStatus: 'unavailable',
      shouldUpdate: true,
      reason: `privacy_${privacy}`,
      ytTitle,
      channelId,
      channelTitle,
      durationIso,
      thumbnailUrl,
      regionRestriction,
    };
  }

  if (upload && upload !== 'processed') {
    return {
      nextStatus: 'unavailable',
      shouldUpdate: true,
      reason: `upload_${upload}`,
      ytTitle,
      channelId,
      channelTitle,
      durationIso,
      thumbnailUrl,
      regionRestriction,
    };
  }

  if (embeddable === false) {
    return {
      nextStatus: 'restricted',
      shouldUpdate: true,
      reason: 'embed_disabled',
      ytTitle,
      channelId,
      channelTitle,
      durationIso,
      thumbnailUrl,
      regionRestriction,
    };
  }

  if (embeddable === true) {
    return {
      nextStatus: 'embeddable',
      shouldUpdate: true,
      reason: regionRestriction?.blocked?.length ? 'verified_embeddable_region_warning' : 'verified_embeddable',
      ytTitle,
      channelId,
      channelTitle,
      durationIso,
      thumbnailUrl,
      regionRestriction,
    };
  }

  // Missing/ambiguous embeddable flag: never guess or overwrite status.
  return {
    nextStatus: safePrev,
    shouldUpdate: false,
    reason: 'ambiguous_metadata',
    ytTitle,
    channelId,
    channelTitle,
    durationIso,
    thumbnailUrl,
    regionRestriction,
  };
}

// ----------------------------------------------------------------------------
// YouTube Data API v3 Batched Fetch (Header Auth Only)
// ----------------------------------------------------------------------------

function isAbortLike(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  return false;
}

export async function fetchYouTubeVideosBatch(
  apiKey: string,
  videoIds: string[],
  remainingMs = YOUTUBE_CALL_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch,
): Promise<YouTubeFetchOutcome> {
  const uniqueIds = [...new Set(videoIds.filter((id) => isValidYouTubeVideoId(id)).map((id) => id.trim()))];
  if (uniqueIds.length === 0) {
    return { ok: true, itemsById: new Map() };
  }

  const batches = chunkArray(uniqueIds, YOUTUBE_BATCH_SIZE);
  const itemsById = new Map<string, YouTubeVideoItem>();

  for (const batch of batches) {
    const timeoutMs = Math.max(1, Math.min(YOUTUBE_CALL_TIMEOUT_MS, remainingMs));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const url =
        `https://www.googleapis.com/youtube/v3/videos` +
        `?part=snippet,status,contentDetails&id=${encodeURIComponent(batch.join(','))}`;

      const res = await fetchImpl(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'x-goog-api-key': apiKey,
        },
      });

      if (!res.ok) {
        if (res.status === 429) {
          return {
            ok: false,
            status: 429,
            code: 'YOUTUBE_QUOTA_EXHAUSTED',
            error: 'YouTube API quota or rate limit reached. No trailer statuses were modified.',
          };
        }
        if (res.status === 403) {
          return {
            ok: false,
            status: 502,
            code: 'YOUTUBE_ACCESS_OR_QUOTA_ERROR',
            error: 'YouTube API rejected the request (check key restrictions or daily quota). No trailer statuses were modified.',
          };
        }
        return {
          ok: false,
          status: 502,
          code: 'YOUTUBE_UPSTREAM_ERROR',
          error: 'Unable to reach YouTube Data API right now. No trailer statuses were modified.',
        };
      }

      let payload: Record<string, unknown>;
      try {
        payload = (await res.json()) as Record<string, unknown>;
      } catch (jsonErr) {
        if (isAbortLike(jsonErr, controller.signal)) {
          return {
            ok: false,
            status: 504,
            code: 'YOUTUBE_TIMEOUT',
            error: 'YouTube verification timed out. No trailer statuses were modified.',
          };
        }
        return {
          ok: false,
          status: 502,
          code: 'YOUTUBE_MALFORMED_RESPONSE',
          error: 'YouTube Data API returned an invalid response. No trailer statuses were modified.',
        };
      }

      if (!Array.isArray(payload?.items)) {
        return {
          ok: false,
          status: 502,
          code: 'YOUTUBE_MALFORMED_RESPONSE',
          error: 'YouTube Data API response is missing items array. No trailer statuses were modified.',
        };
      }

      for (const rawItem of payload.items) {
        const item = rawItem as YouTubeVideoItem;
        if (typeof item?.id === 'string' && isValidYouTubeVideoId(item.id)) {
          itemsById.set(item.id.trim(), item);
        }
      }
    } catch (err) {
      if (isAbortLike(err, controller.signal)) {
        return {
          ok: false,
          status: 504,
          code: 'YOUTUBE_TIMEOUT',
          error: 'YouTube verification timed out. No trailer statuses were modified.',
        };
      }
      return {
        ok: false,
        status: 502,
        code: 'YOUTUBE_NETWORK_ERROR',
        error: 'Network error while contacting YouTube Data API. No trailer statuses were modified.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: true, itemsById };
}

// ----------------------------------------------------------------------------
// Orchestrator (Exported for Full End-to-End Mock Tests Without Network/DB)
// ----------------------------------------------------------------------------

export async function runVerifyTrailersWorkflow(params: {
  trailers: TrailerRow[];
  apiKey: string;
  dryRun?: boolean;
  force?: boolean;
  syncThumbnail?: boolean;
  nowMs?: number;
  deadlineMs?: number;
  fetchImpl?: typeof fetch;
  updateRow: (
    trailerId: string,
    patch: { embed_status: string; last_checked_at: string; thumbnail_url?: string },
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dryRun = params.dryRun === true;
  const force = params.force === true;
  const syncThumbnail = params.syncThumbnail === true;
  const deadlineMs = params.deadlineMs ?? nowMs + TOTAL_DEADLINE_MS;

  const skippedRecent: Array<{ id: string; youtube_video_id: string; last_checked_at: string | null }> = [];
  const invalidIds: Array<{ id: string; youtube_video_id: string; reason: string }> = [];
  const toCheck: TrailerRow[] = [];

  for (const row of params.trailers) {
    if (!force && isRecentlyChecked(row.last_checked_at, nowMs)) {
      skippedRecent.push({
        id: row.id,
        youtube_video_id: row.youtube_video_id,
        last_checked_at: row.last_checked_at || null,
      });
      continue;
    }
    if (!isValidYouTubeVideoId(row.youtube_video_id)) {
      invalidIds.push({
        id: row.id,
        youtube_video_id: String(row.youtube_video_id || ''),
        reason: 'invalid_youtube_video_id',
      });
      continue;
    }
    toCheck.push(row);
  }

  if (toCheck.length === 0) {
    return {
      ok: true as const,
      status: 200,
      body: {
        dry_run: dryRun,
        checked: 0,
        updated: 0,
        skipped_recent: skippedRecent.length,
        invalid_ids: invalidIds.length,
        api_calls_made: 0,
        results: [],
        skipped_details: skippedRecent,
        invalid_details: invalidIds,
      },
    };
  }

  const uniqueVideoIds = [...new Set(toCheck.map((r) => r.youtube_video_id.trim()))];
  const apiCallsPlanned = Math.ceil(uniqueVideoIds.length / YOUTUBE_BATCH_SIZE);
  const remainingMs = Math.max(0, deadlineMs - Date.now());
  if (remainingMs < 500) {
    return {
      ok: false as const,
      status: 504,
      code: 'REQUEST_DEADLINE_EXCEEDED',
      error: 'Verification exceeded time budget before calling YouTube. No trailer statuses were modified.',
    };
  }

  const ytOutcome = await fetchYouTubeVideosBatch(
    params.apiKey,
    uniqueVideoIds,
    remainingMs,
    params.fetchImpl,
  );

  // Critical safety rule: NEVER mutate any row on API error, timeout, or quota failure.
  if (!ytOutcome.ok) {
    return {
      ok: false as const,
      status: ytOutcome.status,
      code: ytOutcome.code,
      error: ytOutcome.error,
    };
  }

  let updatedCount = 0;
  const results = [];

  for (const row of toCheck) {
    const vid = row.youtube_video_id.trim();
    const item = ytOutcome.itemsById.get(vid);
    const cls = classifyYouTubeVideoItem(item, row.embed_status);

    const patch: { embed_status: string; last_checked_at: string; thumbnail_url?: string } = {
      embed_status: cls.nextStatus,
      last_checked_at: nowIso,
    };

    if (
      syncThumbnail &&
      cls.thumbnailUrl &&
      (!row.thumbnail_url || /maxresdefault\.jpg/i.test(row.thumbnail_url))
    ) {
      patch.thumbnail_url = cls.thumbnailUrl;
    }

    let applied = false;
    let updateError: string | null = null;
    if (!dryRun && cls.shouldUpdate) {
      const upd = await params.updateRow(row.id, patch);
      if (upd.ok) {
        applied = true;
        updatedCount += 1;
      } else {
        updateError = upd.error || 'update_failed';
      }
    }

    results.push({
      id: row.id,
      youtube_video_id: vid,
      prev_status: row.embed_status,
      next_status: cls.nextStatus,
      status_changed: cls.nextStatus !== row.embed_status,
      would_update: cls.shouldUpdate,
      updated: applied,
      update_error: updateError,
      reason: cls.reason,
      yt_title: cls.ytTitle,
      channel_id: cls.channelId,
      channel_title: cls.channelTitle,
      duration_iso: cls.durationIso,
      thumbnail_url: cls.thumbnailUrl,
      region_restriction: cls.regionRestriction,
      // Explicitly never auto-marked official from channel metadata.
      official_verified: false,
    });
  }

  return {
    ok: true as const,
    status: 200,
    body: {
      dry_run: dryRun,
      checked: toCheck.length,
      updated: updatedCount,
      skipped_recent: skippedRecent.length,
      invalid_ids: invalidIds.length,
      api_calls_made: apiCallsPlanned,
      results,
      skipped_details: skippedRecent,
      invalid_details: invalidIds,
    },
  };
}

// ----------------------------------------------------------------------------
// CORS, Rate Limiter & HTTP Handler
// ----------------------------------------------------------------------------

const lastBatchByAdmin = new Map<string, number>();
const lookupLogByAdmin = new Map<string, number[]>();

function getAllowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  const raw = Deno.env.get('AI_ALLOWED_ORIGINS') || '';
  const allowList = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowList.includes(origin) ? origin : null;
}

function buildCorsHeaders(allowOrigin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
    headers['Access-Control-Expose-Headers'] = 'Retry-After';
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      ...extraHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

function checkBatchCooldown(adminId: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
  const prev = lastBatchByAdmin.get(adminId);
  if (prev && nowMs - prev < BATCH_COOLDOWN_MS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((BATCH_COOLDOWN_MS - (nowMs - prev)) / 1000)) };
  }
  lastBatchByAdmin.set(adminId, nowMs);
  return { allowed: true, retryAfterSec: 0 };
}

function checkLookupRate(adminId: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
  const recent = (lookupLogByAdmin.get(adminId) || []).filter((ts) => nowMs - ts < RATE_WINDOW_MS);
  if (recent.length >= LOOKUP_RPM_LIMIT) {
    const oldest = recent[0];
    lookupLogByAdmin.set(adminId, recent);
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - nowMs) / 1000)) };
  }
  recent.push(nowMs);
  lookupLogByAdmin.set(adminId, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export async function authorizeAdminCaller(client: Pick<SupabaseClient, 'auth' | 'rpc'>) {
  const { data: authData, error: authErr } = await client.auth.getUser();
  if (authErr || !authData?.user?.id) {
    return { ok: false as const, status: 401, code: 'UNAUTHORIZED', error: 'Authentication required.' };
  }
  const { data: isAdmin, error: adminErr } = await client.rpc('is_admin');
  if (adminErr || isAdmin !== true) {
    return { ok: false as const, status: 403, code: 'ADMIN_REQUIRED', error: 'Admin privileges required.' };
  }
  return { ok: true as const, userId: authData.user.id };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  const allowOrigin = getAllowedOrigin(origin);
  const corsHeaders = buildCorsHeaders(allowOrigin);

  if (origin && !allowOrigin) {
    return jsonResponse({ error: 'Origin not allowed.', code: 'ORIGIN_NOT_ALLOWED' }, 403, corsHeaders);
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() || '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim() || '';
  const youtubeApiKey = Deno.env.get('YOUTUBE_API_KEY')?.trim() || '';

  if (!supabaseUrl || !supabaseAnonKey || !youtubeApiKey) {
    return jsonResponse(
      { error: 'YouTube verification service is not configured yet.', code: 'YOUTUBE_NOT_CONFIGURED' },
      503,
      corsHeaders,
    );
  }

  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing Bearer authorization token.', code: 'UNAUTHORIZED' }, 401, corsHeaders);
  }

  // Strictly caller-scoped client — ZERO service-role key anywhere in this function.
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const authCheck = await authorizeAdminCaller(userClient);
  if (!authCheck.ok) {
    return jsonResponse({ error: authCheck.error, code: authCheck.code }, authCheck.status, corsHeaders);
  }

  const contentLength = Number(req.headers.get('Content-Length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse({ error: 'Request payload too large.', code: 'PAYLOAD_TOO_LARGE' }, 413, corsHeaders);
  }

  let bodyText: string;
  try {
    bodyText = await req.text();
  } catch {
    return jsonResponse({ error: 'Unable to read request body.', code: 'INVALID_BODY' }, 400, corsHeaders);
  }
  if (new TextEncoder().encode(bodyText).length > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse({ error: 'Request payload too large.', code: 'PAYLOAD_TOO_LARGE' }, 413, corsHeaders);
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(bodyText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Invalid JSON request object.', code: 'INVALID_JSON' }, 400, corsHeaders);
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Malformed JSON payload.', code: 'INVALID_JSON' }, 400, corsHeaders);
  }

  const action = typeof payload.action === 'string' ? payload.action.trim() : '';

  if (action === 'lookup_video') {
    const rl = checkLookupRate(authCheck.userId);
    if (!rl.allowed) {
      return jsonResponse(
        { error: 'Rate limit exceeded. Please wait before looking up another video.', code: 'RATE_LIMITED' },
        429,
        corsHeaders,
        { 'Retry-After': String(rl.retryAfterSec) },
      );
    }

    const videoId = extractYouTubeVideoId(payload.youtube_url_or_id);
    if (!videoId) {
      return jsonResponse(
        { error: 'Provide a valid YouTube URL or 11-character video ID.', code: 'INVALID_VIDEO_ID' },
        400,
        corsHeaders,
      );
    }

    const yt = await fetchYouTubeVideosBatch(youtubeApiKey, [videoId], YOUTUBE_CALL_TIMEOUT_MS);
    if (!yt.ok) {
      return jsonResponse({ error: yt.error, code: yt.code }, yt.status, corsHeaders);
    }

    const cls = classifyYouTubeVideoItem(yt.itemsById.get(videoId), 'unverified');
    return jsonResponse(
      {
        video_id: videoId,
        suggested_embed_status: cls.nextStatus,
        reason: cls.reason,
        yt_title: cls.ytTitle,
        channel_id: cls.channelId,
        channel_title: cls.channelTitle,
        duration_iso: cls.durationIso,
        thumbnail_url: cls.thumbnailUrl,
        region_restriction: cls.regionRestriction,
        official_verified: false,
      },
      200,
      corsHeaders,
    );
  }

  if (action === 'verify_trailers') {
    const rl = checkBatchCooldown(authCheck.userId);
    if (!rl.allowed) {
      return jsonResponse(
        { error: 'Please wait a few seconds before starting another verification batch.', code: 'RATE_LIMITED' },
        429,
        corsHeaders,
        { 'Retry-After': String(rl.retryAfterSec) },
      );
    }

    const rawIds = Array.isArray(payload.trailer_ids) ? payload.trailer_ids : null;
    if (rawIds && rawIds.length > MAX_TRAILERS_PER_REQUEST) {
      return jsonResponse(
        { error: `Maximum ${MAX_TRAILERS_PER_REQUEST} trailers per verification request.`, code: 'TOO_MANY_IDS' },
        400,
        corsHeaders,
      );
    }
    const trailerIds = rawIds
      ? [...new Set(rawIds.filter((id): id is string => typeof id === 'string' && UUID_RE.test(id.trim())).map((id) => id.trim()))]
      : null;

    if (rawIds && trailerIds && trailerIds.length === 0) {
      return jsonResponse(
        { error: 'No valid trailer UUIDs provided.', code: 'INVALID_TRAILER_IDS' },
        400,
        corsHeaders,
      );
    }

    const onlyUnverified = payload.only_unverified === true;
    const dryRun = payload.dry_run === true;
    const force = payload.force === true;
    const syncThumbnail = payload.sync_thumbnail === true;

    let query = userClient
      .from('trailers')
      .select('id, movie_id, title, youtube_video_id, embed_status, thumbnail_url, last_checked_at, is_active')
      .order('last_checked_at', { ascending: true, nullsFirst: true })
      .limit(MAX_TRAILERS_PER_REQUEST);

    if (trailerIds && trailerIds.length > 0) {
      query = query.in('id', trailerIds);
    } else if (onlyUnverified) {
      query = query.eq('embed_status', 'unverified').eq('is_active', true);
    }

    const { data: rows, error: fetchErr } = await query;
    if (fetchErr) {
      return jsonResponse(
        { error: 'Unable to load trailer records for verification.', code: 'DB_READ_ERROR' },
        500,
        corsHeaders,
      );
    }

    const outcome = await runVerifyTrailersWorkflow({
      trailers: (rows || []) as TrailerRow[],
      apiKey: youtubeApiKey,
      dryRun,
      force,
      syncThumbnail,
      updateRow: async (trailerId, patch) => {
        const { error } = await userClient.from('trailers').update(patch).eq('id', trailerId);
        return error ? { ok: false, error: 'db_update_failed' } : { ok: true };
      },
    });

    if (!outcome.ok) {
      return jsonResponse({ error: outcome.error, code: outcome.code }, outcome.status, corsHeaders);
    }
    return jsonResponse(outcome.body as Record<string, unknown>, outcome.status, corsHeaders);
  }

  return jsonResponse(
    { error: 'Unsupported action. Use "verify_trailers" or "lookup_video".', code: 'INVALID_ACTION' },
    400,
    corsHeaders,
  );
});
