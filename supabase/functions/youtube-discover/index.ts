// ============================================================================
// NETFLIX / CINEVERSE — Admin-Only YouTube Trailer Discovery Edge Function
// ============================================================================
// Runtime: Supabase Edge Functions (Deno)
// Auth:    Gateway verify_jwt = true + caller-scoped Supabase client + auth.getUser() + is_admin() RPC
// Safety:
//   - NEVER reads or uses SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEYS.
//   - Sends YOUTUBE_API_KEY exclusively via the `x-goog-api-key` HTTP header (never in URL).
//   - NEVER modifies or deletes existing trailer rows (strictly read-only discovery).
//   - NEVER automatically marks any result as "Official Trailer" (official_verified: false).
//   - Protects daily YouTube quota (search.list = 100 units/call) with TTL cache, cooldown,
//     per-admin RPM limit, and daily fresh-search cap.
// ============================================================================

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 120;
export const DEFAULT_MAX_RESULTS = 8;
export const MAX_RESULTS_LIMIT = 15;
export const MAX_REQUEST_BODY_BYTES = 8 * 1024;
export const YOUTUBE_CALL_TIMEOUT_MS = 12_000;
export const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_CACHE_ENTRIES = 100;
export const SEARCH_COOLDOWN_MS = 8_000; // 8s cooldown between fresh searches
export const SEARCH_RPM_LIMIT = 6;
export const MAX_FRESH_SEARCHES_PER_DAY = 30; // <= 3,000 quota units/day per warm instance
const RATE_WINDOW_MS = 60_000;
const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;

export const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PAGE_TOKEN_RE = /^[A-Za-z0-9_-]{1,32}$/;

interface SearchSnippetItem {
  id?: { kind?: unknown; videoId?: unknown };
  snippet?: {
    title?: unknown;
    description?: unknown;
    channelId?: unknown;
    channelTitle?: unknown;
    publishedAt?: unknown;
    thumbnails?: Record<string, { url?: unknown } | undefined>;
  };
}

interface VideoDetailItem {
  id?: unknown;
  snippet?: {
    title?: unknown;
    description?: unknown;
    channelId?: unknown;
    channelTitle?: unknown;
    publishedAt?: unknown;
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

export interface DiscoveredVideo {
  video_id: string;
  youtube_url: string;
  yt_title: string;
  description: string | null;
  channel_id: string | null;
  channel_title: string | null;
  published_at: string | null;
  thumbnail_url: string | null;
  duration_iso: string | null;
  suggested_embed_status: 'unverified' | 'embeddable' | 'restricted' | 'unavailable';
  verification_reason: string;
  region_restriction: { allowed?: string[]; blocked?: string[] } | null;
  official_verified: false;
}

export interface DiscoverSearchBody {
  query: string;
  results: DiscoveredVideo[];
  next_page_token: string | null;
  total_results_estimate: number | null;
  cached: boolean;
  api_calls_made: number;
  quota_units_estimated: number;
}

interface CacheEntry {
  expiresAt: number;
  body: DiscoverSearchBody;
}

// ----------------------------------------------------------------------------
// Pure Helpers (Exported for Deterministic Tests)
// ----------------------------------------------------------------------------

export function sanitizeSearchQuery(raw: unknown): { ok: true; query: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Search query must be a non-empty string.' };
  }
  // Remove control characters and collapse excessive whitespace.
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length < MIN_QUERY_LENGTH) {
    return { ok: false, error: `Search query must be at least ${MIN_QUERY_LENGTH} characters.` };
  }
  if (cleaned.length > MAX_QUERY_LENGTH) {
    return { ok: false, error: `Search query must be at most ${MAX_QUERY_LENGTH} characters.` };
  }
  if (!/[A-Za-z0-9\p{L}\p{N}]/u.test(cleaned)) {
    return { ok: false, error: 'Search query must include letters or numbers.' };
  }
  return { ok: true, query: cleaned };
}

export function clampMaxResults(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_MAX_RESULTS;
  return Math.max(1, Math.min(MAX_RESULTS_LIMIT, Math.floor(num)));
}

export function sanitizePageToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return PAGE_TOKEN_RE.test(trimmed) ? trimmed : null;
}

export function pickSafeThumbnailUrl(
  thumbnails: Record<string, { url?: unknown } | undefined> | undefined,
  videoId: string,
): string | null {
  if (thumbnails && typeof thumbnails === 'object') {
    for (const key of ['high', 'medium', 'standard', 'default']) {
      const url = thumbnails[key]?.url;
      if (typeof url === 'string' && /^https:\/\/(i|i9|img)\.ytimg\.com\//i.test(url.trim())) {
        return url.trim();
      }
    }
  }
  return YOUTUBE_ID_RE.test(videoId) ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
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

export function classifyDetailStatus(detail: VideoDetailItem | undefined): {
  status: DiscoveredVideo['suggested_embed_status'];
  reason: string;
} {
  if (!detail) {
    return { status: 'unverified', reason: 'details_unavailable' };
  }
  const privacy = typeof detail.status?.privacyStatus === 'string' ? detail.status.privacyStatus.toLowerCase() : '';
  const upload = typeof detail.status?.uploadStatus === 'string' ? detail.status.uploadStatus.toLowerCase() : '';
  const embeddable = detail.status?.embeddable;

  if (privacy && privacy !== 'public') {
    return { status: 'unavailable', reason: `privacy_${privacy}` };
  }
  if (upload && upload !== 'processed') {
    return { status: 'unavailable', reason: `upload_${upload}` };
  }
  if (embeddable === false) {
    return { status: 'restricted', reason: 'embed_disabled' };
  }
  if (embeddable === true) {
    const reg = sanitizeRegionRestriction(detail.contentDetails?.regionRestriction);
    return {
      status: 'embeddable',
      reason: reg?.blocked?.length ? 'verified_embeddable_region_warning' : 'verified_embeddable',
    };
  }
  return { status: 'unverified', reason: 'ambiguous_metadata' };
}

export function mapSearchError(status: number, bodyText: string): { status: number; code: string; error: string } {
  const isQuota =
    status === 429 ||
    /quotaExceeded|dailyLimitExceeded|rateLimitExceeded|userRateLimitExceeded/i.test(bodyText);

  if (isQuota) {
    return {
      status: 429,
      code: 'YOUTUBE_QUOTA_EXHAUSTED',
      error: 'YouTube API quota or rate limit reached. Try again later.',
    };
  }
  if (status === 403 || status === 401) {
    return {
      status: 502,
      code: 'YOUTUBE_ACCESS_OR_QUOTA_ERROR',
      error: 'YouTube API rejected the discovery request. Check key restrictions and quota.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      code: 'YOUTUBE_BAD_REQUEST',
      error: 'YouTube API rejected the search parameters.',
    };
  }
  return {
    status: 502,
    code: 'YOUTUBE_UPSTREAM_ERROR',
    error: 'YouTube discovery service is temporarily unavailable.',
  };
}

export function buildCacheKey(query: string, maxResults: number, pageToken: string | null): string {
  return `${query.toLowerCase()}|${maxResults}|${pageToken || ''}`;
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

export async function fetchYouTubeWithTimeout(
  url: string,
  apiKey: string,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; code: string; error: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1_000, timeoutMs));
  try {
    // Strictly send YOUTUBE_API_KEY via header — NEVER in query string.
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const text = await res.text();
    if (!res.ok) {
      const mapped = mapSearchError(res.status, text);
      return { ok: false, ...mapped };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        status: 502,
        code: 'YOUTUBE_MALFORMED_RESPONSE',
        error: 'Received invalid response data from YouTube API.',
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 502,
        code: 'YOUTUBE_MALFORMED_RESPONSE',
        error: 'Received unexpected payload structure from YouTube API.',
      };
    }

    return { ok: true, data: parsed as Record<string, unknown> };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      code: isAbort ? 'YOUTUBE_TIMEOUT' : 'YOUTUBE_NETWORK_ERROR',
      error: isAbort
        ? 'YouTube search request timed out. Please try again.'
        : 'Unable to reach YouTube Data API right now.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runYouTubeDiscovery(params: {
  query: string;
  maxResults?: number;
  pageToken?: string | null;
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  cache?: Map<string, CacheEntry>;
  nowMs?: number;
}): Promise<
  | { ok: true; status: 200; body: DiscoverSearchBody }
  | { ok: false; status: number; code: string; error: string }
> {
  const validQuery = sanitizeSearchQuery(params.query);
  if (!validQuery.ok) {
    return { ok: false, status: 400, code: 'INVALID_QUERY', error: validQuery.error };
  }

  const maxResults = clampMaxResults(params.maxResults);
  const pageToken = sanitizePageToken(params.pageToken);
  const nowMs = params.nowMs ?? Date.now();
  const cacheKey = buildCacheKey(validQuery.query, maxResults, pageToken);

  if (params.cache) {
    const hit = params.cache.get(cacheKey);
    if (hit && hit.expiresAt > nowMs) {
      return {
        ok: true,
        status: 200,
        body: {
          ...hit.body,
          cached: true,
          api_calls_made: 0,
          quota_units_estimated: 0,
        },
      };
    }
    if (hit) params.cache.delete(cacheKey);
  }

  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: validQuery.query,
    maxResults: String(maxResults),
    safeSearch: 'moderate',
  });
  if (pageToken) searchParams.set('pageToken', pageToken);

  const searchUrl = `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`;
  const timeoutMs = params.timeoutMs ?? YOUTUBE_CALL_TIMEOUT_MS;
  const searchRes = await fetchYouTubeWithTimeout(searchUrl, params.apiKey, timeoutMs, params.fetchImpl);
  if (!searchRes.ok) {
    return searchRes;
  }

  const rawItems = Array.isArray(searchRes.data.items)
    ? (searchRes.data.items as SearchSnippetItem[])
    : [];

  const uniqueVideoIds: string[] = [];
  const snippetById = new Map<string, SearchSnippetItem>();
  for (const item of rawItems) {
    const vid = typeof item?.id?.videoId === 'string' ? item.id.videoId.trim() : '';
    if (!YOUTUBE_ID_RE.test(vid) || snippetById.has(vid)) continue;
    uniqueVideoIds.push(vid);
    snippetById.set(vid, item);
  }

  let apiCallsMade = 1;
  let quotaUnitsEstimated = 100; // search.list costs 100 units
  const detailById = new Map<string, VideoDetailItem>();

  // Optional videos.list enrichment (1 unit total for up to 15 IDs)
  if (uniqueVideoIds.length > 0) {
    const detailParams = new URLSearchParams({
      part: 'snippet,status,contentDetails',
      id: uniqueVideoIds.join(','),
      maxResults: String(uniqueVideoIds.length),
    });
    const detailUrl = `https://www.googleapis.com/youtube/v3/videos?${detailParams.toString()}`;
    const detailRes = await fetchYouTubeWithTimeout(detailUrl, params.apiKey, timeoutMs, params.fetchImpl);
    apiCallsMade += 1;
    quotaUnitsEstimated += 1;
    if (detailRes.ok && Array.isArray(detailRes.data.items)) {
      for (const item of detailRes.data.items as VideoDetailItem[]) {
        const vid = typeof item?.id === 'string' ? item.id.trim() : '';
        if (YOUTUBE_ID_RE.test(vid)) detailById.set(vid, item);
      }
    }
  }

  const results: DiscoveredVideo[] = uniqueVideoIds.map((vid) => {
    const sr = snippetById.get(vid);
    const dt = detailById.get(vid);
    const statusInfo = classifyDetailStatus(dt);

    const ytTitle =
      (typeof dt?.snippet?.title === 'string' && dt.snippet.title.trim()) ||
      (typeof sr?.snippet?.title === 'string' && sr.snippet.title.trim()) ||
      vid;
    const descriptionRaw =
      (typeof dt?.snippet?.description === 'string' && dt.snippet.description.trim()) ||
      (typeof sr?.snippet?.description === 'string' && sr.snippet.description.trim()) ||
      '';
    const channelId =
      (typeof dt?.snippet?.channelId === 'string' && dt.snippet.channelId.trim()) ||
      (typeof sr?.snippet?.channelId === 'string' && sr.snippet.channelId.trim()) ||
      null;
    const channelTitle =
      (typeof dt?.snippet?.channelTitle === 'string' && dt.snippet.channelTitle.trim()) ||
      (typeof sr?.snippet?.channelTitle === 'string' && sr.snippet.channelTitle.trim()) ||
      null;
    const publishedAt =
      (typeof dt?.snippet?.publishedAt === 'string' && dt.snippet.publishedAt.trim()) ||
      (typeof sr?.snippet?.publishedAt === 'string' && sr.snippet.publishedAt.trim()) ||
      null;
    const thumbnailUrl = pickSafeThumbnailUrl(dt?.snippet?.thumbnails || sr?.snippet?.thumbnails, vid);
    const durationIso =
      typeof dt?.contentDetails?.duration === 'string' ? dt.contentDetails.duration.trim() || null : null;
    const regionRestriction = sanitizeRegionRestriction(dt?.contentDetails?.regionRestriction);

    return {
      video_id: vid,
      youtube_url: `https://www.youtube.com/watch?v=${vid}`,
      yt_title: ytTitle,
      description: descriptionRaw ? descriptionRaw.slice(0, 320) : null,
      channel_id: channelId,
      channel_title: channelTitle,
      published_at: publishedAt,
      thumbnail_url: thumbnailUrl,
      duration_iso: durationIso,
      suggested_embed_status: statusInfo.status,
      verification_reason: statusInfo.reason,
      region_restriction: regionRestriction,
      // Explicitly never auto-marked official based on YouTube metadata.
      official_verified: false,
    };
  });

  const nextTokenRaw = typeof searchRes.data.nextPageToken === 'string' ? searchRes.data.nextPageToken : null;
  const pageInfo = searchRes.data.pageInfo as { totalResults?: unknown } | undefined;
  const totalEstimate = Number.isFinite(Number(pageInfo?.totalResults))
    ? Number(pageInfo?.totalResults)
    : null;

  const body: DiscoverSearchBody = {
    query: validQuery.query,
    results,
    next_page_token: sanitizePageToken(nextTokenRaw),
    total_results_estimate: totalEstimate,
    cached: false,
    api_calls_made: apiCallsMade,
    quota_units_estimated: quotaUnitsEstimated,
  };

  if (params.cache) {
    if (params.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = params.cache.keys().next().value;
      if (oldestKey) params.cache.delete(oldestKey);
    }
    params.cache.set(cacheKey, {
      expiresAt: nowMs + SEARCH_CACHE_TTL_MS,
      body,
    });
  }

  return { ok: true, status: 200, body };
}

// ----------------------------------------------------------------------------
// CORS, Quota Guards & HTTP Handler
// ----------------------------------------------------------------------------

const searchCache = new Map<string, CacheEntry>();
const lastSearchByAdmin = new Map<string, number>();
const searchLogByAdmin = new Map<string, number[]>();
let dailySearchTimestamps: number[] = [];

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

function checkFreshSearchLimits(adminId: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number; code?: string; error?: string } {
  const prev = lastSearchByAdmin.get(adminId);
  if (prev && nowMs - prev < SEARCH_COOLDOWN_MS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((SEARCH_COOLDOWN_MS - (nowMs - prev)) / 1000)),
      code: 'RATE_LIMITED',
      error: 'Please wait a few seconds before running another YouTube search.',
    };
  }

  const recentMinute = (searchLogByAdmin.get(adminId) || []).filter((ts) => nowMs - ts < RATE_WINDOW_MS);
  if (recentMinute.length >= SEARCH_RPM_LIMIT) {
    const oldest = recentMinute[0];
    searchLogByAdmin.set(adminId, recentMinute);
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - nowMs) / 1000)),
      code: 'RATE_LIMITED',
      error: 'Search rate limit reached. Please wait a minute before searching again.',
    };
  }

  dailySearchTimestamps = dailySearchTimestamps.filter((ts) => nowMs - ts < DAY_WINDOW_MS);
  if (dailySearchTimestamps.length >= MAX_FRESH_SEARCHES_PER_DAY) {
    return {
      allowed: false,
      retryAfterSec: 3600,
      code: 'YOUTUBE_QUOTA_GUARD',
      error: 'Daily discovery search budget reached to protect YouTube API quota.',
    };
  }

  lastSearchByAdmin.set(adminId, nowMs);
  recentMinute.push(nowMs);
  searchLogByAdmin.set(adminId, recentMinute);
  dailySearchTimestamps.push(nowMs);
  return { allowed: true, retryAfterSec: 0 };
}

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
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
        { error: 'YouTube discovery service is not configured yet.', code: 'YOUTUBE_NOT_CONFIGURED' },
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

    const action = typeof payload.action === 'string' ? payload.action.trim() : 'search_videos';
    if (action !== 'search_videos') {
      return jsonResponse(
        { error: 'Unsupported action. Use "search_videos".', code: 'INVALID_ACTION' },
        400,
        corsHeaders,
      );
    }

    const validQuery = sanitizeSearchQuery(payload.query);
    if (!validQuery.ok) {
      return jsonResponse({ error: validQuery.error, code: 'INVALID_QUERY' }, 400, corsHeaders);
    }
    const maxResults = clampMaxResults(payload.max_results);
    const pageToken = sanitizePageToken(payload.page_token);
    const cacheKey = buildCacheKey(validQuery.query, maxResults, pageToken);

    // Serve cache hit without burning cooldown or quota units.
    const cachedHit = searchCache.get(cacheKey);
    if (cachedHit && cachedHit.expiresAt > Date.now()) {
      return jsonResponse(
        {
          ...cachedHit.body,
          cached: true,
          api_calls_made: 0,
          quota_units_estimated: 0,
        } as unknown as Record<string, unknown>,
        200,
        corsHeaders,
      );
    }

    const rl = checkFreshSearchLimits(authCheck.userId);
    if (!rl.allowed) {
      return jsonResponse(
        { error: rl.error || 'Rate limit exceeded.', code: rl.code || 'RATE_LIMITED' },
        429,
        corsHeaders,
        { 'Retry-After': String(rl.retryAfterSec) },
      );
    }

    const outcome = await runYouTubeDiscovery({
      query: validQuery.query,
      maxResults,
      pageToken,
      apiKey: youtubeApiKey,
      cache: searchCache,
    });

    if (!outcome.ok) {
      return jsonResponse({ error: outcome.error, code: outcome.code }, outcome.status, corsHeaders);
    }
    return jsonResponse(outcome.body as unknown as Record<string, unknown>, 200, corsHeaders);
  });
}
