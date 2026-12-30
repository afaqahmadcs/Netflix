import { mapYouTubeDiscoverError } from '../utils/youtubeDiscover.js';

async function loadSupabaseClient() {
  const mod = await import('../lib/supabaseClient.js');
  return mod.requireSupabase();
}

async function parseInvokeError(error) {
  let code = error?.code || '';
  let status = error?.context?.status ?? null;
  let retryAfterSec = null;
  let message = error?.message || '';

  const ctx = error?.context;
  if (ctx && typeof ctx.headers?.get === 'function') {
    const rawRetry = ctx.headers.get('Retry-After');
    if (rawRetry) {
      const parsed = Number(rawRetry);
      if (Number.isFinite(parsed) && parsed > 0) retryAfterSec = parsed;
    }
  }
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (body && typeof body === 'object') {
        if (typeof body.code === 'string') code = body.code;
        if (typeof body.error === 'string') message = body.error;
      }
    } catch {
      // keep fallback metadata
    }
  }

  return mapYouTubeDiscoverError({
    name: error?.name,
    code,
    status,
    retryAfterSec,
    message,
  });
}

/**
 * Call the admin-only `youtube-discover` Edge Function through caller JWT + RLS.
 * Strictly read-only: never inserts, updates, or deletes trailer rows.
 * Never reads or sends YOUTUBE_API_KEY from the browser.
 */
export async function searchYouTubeTrailers({
  query,
  maxResults = 8,
  pageToken = null,
  signal,
} = {}) {
  const cleanQuery = String(query || '').trim();
  if (cleanQuery.length < 2 || cleanQuery.length > 120) {
    return {
      data: null,
      error: mapYouTubeDiscoverError({
        code: 'INVALID_QUERY',
        message: 'Search query must be between 2 and 120 characters.',
      }),
    };
  }

  try {
    const client = await loadSupabaseClient();

    // Defense-in-depth client check (Edge Function + RLS remain authoritative).
    const { data: isAdmin, error: adminErr } = await client.rpc('is_admin');
    if (adminErr || isAdmin !== true) {
      return {
        data: null,
        error: mapYouTubeDiscoverError({ status: 403, code: 'ADMIN_REQUIRED' }),
      };
    }

    const { data, error } = await client.functions.invoke('youtube-discover', {
      body: {
        action: 'search_videos',
        query: cleanQuery,
        max_results: Math.max(1, Math.min(15, Number(maxResults) || 8)),
        ...(pageToken ? { page_token: String(pageToken).trim() } : {}),
      },
      ...(signal ? { signal } : {}),
    });

    if (error) {
      return { data: null, error: await parseInvokeError(error) };
    }

    if (!data || typeof data !== 'object' || !Array.isArray(data.results)) {
      return { data: null, error: mapYouTubeDiscoverError({ code: 'INTERNAL_ERROR' }) };
    }

    return { data, error: null };
  } catch (err) {
    return { data: null, error: mapYouTubeDiscoverError(err) };
  }
}
