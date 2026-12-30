import {
  buildVerifyRequestPayload,
  mapYouTubeVerifyError,
  summarizeVerifyResults,
} from '../utils/youtubeVerify.js';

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

  return mapYouTubeVerifyError({
    name: error?.name,
    code,
    status,
    retryAfterSec,
    message,
  });
}

/**
 * Invoke the admin-only `youtube-verify` Edge Function through caller JWT + RLS.
 * Never passes API keys from the client; never logs tokens or provider responses.
 */
export async function verifyTrailersWithYouTube({
  mode = 'unverified',
  trailerIds = [],
  dryRun = true,
  force = false,
  syncThumbnail = false,
  signal,
} = {}) {
  const built = buildVerifyRequestPayload({
    mode,
    trailerIds,
    dryRun,
    force,
    syncThumbnail,
  });
  if (!built.ok) {
    return {
      data: null,
      error: mapYouTubeVerifyError({ code: 'VALIDATION_ERROR', message: built.error }),
    };
  }

  try {
    const client = await loadSupabaseClient();

    // Defense-in-depth client check (server Edge Function + RLS remain authoritative)
    const { data: isAdmin, error: adminErr } = await client.rpc('is_admin');
    if (adminErr || isAdmin !== true) {
      return {
        data: null,
        error: mapYouTubeVerifyError({ status: 403, code: 'ADMIN_REQUIRED' }),
      };
    }

    const { data, error } = await client.functions.invoke('youtube-verify', {
      body: built.payload,
      ...(signal ? { signal } : {}),
    });

    if (error) {
      return { data: null, error: await parseInvokeError(error) };
    }

    if (!data || typeof data !== 'object') {
      return { data: null, error: mapYouTubeVerifyError({ code: 'INTERNAL_ERROR' }) };
    }

    return { data: summarizeVerifyResults(data), error: null };
  } catch (err) {
    return { data: null, error: mapYouTubeVerifyError(err) };
  }
}
