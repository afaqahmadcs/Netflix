/**
 * NETFLIX AI Frontend Service
 * Communicates strictly with the `ai-chat` Supabase Edge Function.
 *
 * Verified backend contract (`supabase/functions/ai-chat/index.ts`):
 *   Request  (POST): { message: string, history: Array<{ role: 'user'|'model', content: string }>, currentRoute: string }
 *   Response (200):  { reply: string, cards: AiResultCard[], notice: string }
 *   Errors   (4xx/5xx): { error: string, code: string }
 *
 * Security & privacy:
 * - Reuses the existing Supabase client so the caller's session JWT is attached automatically.
 * - Never sends user IDs, access tokens, booking IDs, or personal booking data in the request body.
 * - Never reads or uses a Gemini API key or Supabase service-role key.
 * - Never logs message contents, tokens, or response payloads.
 * - Never retries automatically.
 */

import {
  AI_MAX_MESSAGE_CHARS,
  buildChatHistoryPayload,
  isSafeInternalHref,
  mapAiError,
  sanitizeClientRoute,
} from '../utils/aiChat.js';

const AI_FUNCTION_NAME = 'ai-chat';
const AI_REQUEST_TIMEOUT_MS = 28_000;
const MAX_CARDS = 8;
const MAX_CARD_TITLE_CHARS = 120;
const MAX_CARD_SUBTITLE_CHARS = 160;
const MAX_CARD_META_CHARS = 80;
const MAX_NOTICE_CHARS = 280;

// Defensively exclude 'booking' cards (backend removed personal booking lookup in Phase 3D).
const ALLOWED_CARD_TYPES = new Set(['movie', 'cinema', 'showtime', 'event']);

function createNormalizedError(mapped) {
  const err = new Error(mapped.message);
  err.code = mapped.code;
  err.status = mapped.status;
  err.retryable = mapped.retryable;
  err.requiresAuth = mapped.requiresAuth;
  err.retryAfterSec = mapped.retryAfterSec;
  return err;
}

function throwMappedError(rawError) {
  throw createNormalizedError(mapAiError(rawError));
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeCards(rawCards) {
  if (!Array.isArray(rawCards) || rawCards.length === 0) return [];
  const normalized = [];

  for (const card of rawCards) {
    if (normalized.length >= MAX_CARDS) break;
    if (!isPlainObject(card)) continue;

    const type = typeof card.type === 'string' ? card.type.trim().toLowerCase() : '';
    if (!ALLOWED_CARD_TYPES.has(type)) continue;

    const title = typeof card.title === 'string' ? card.title.trim().slice(0, MAX_CARD_TITLE_CHARS) : '';
    if (!title) continue;

    const href = typeof card.href === 'string' ? card.href.trim() : '';
    if (!isSafeInternalHref(href)) continue;

    const subtitle =
      typeof card.subtitle === 'string'
        ? card.subtitle.trim().slice(0, MAX_CARD_SUBTITLE_CHARS)
        : '';

    const meta =
      typeof card.meta === 'string' ? card.meta.trim().slice(0, MAX_CARD_META_CHARS) : '';

    normalized.push(
      meta
        ? { type, title, subtitle, href, meta }
        : { type, title, subtitle, href }
    );
  }

  return normalized;
}

function normalizeAiResponse(data) {
  if (!isPlainObject(data)) {
    throwMappedError({ code: 'GEMINI_MALFORMED_RESPONSE', status: 502 });
  }

  const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (!reply) {
    throwMappedError({ code: 'GEMINI_EMPTY_RESPONSE', status: 502 });
  }

  const cards = normalizeCards(data.cards);
  const notice =
    typeof data.notice === 'string' ? data.notice.trim().slice(0, MAX_NOTICE_CHARS) : '';

  return { reply, cards, notice };
}

async function extractInvokeError(error, signal) {
  if (signal?.aborted) {
    return { code: 'ABORTED_BY_USER' };
  }

  const name = typeof error?.name === 'string' ? error.name : '';

  // @supabase/functions-js wraps fetch AbortError/TimeoutError inside FunctionsFetchError
  if (name === 'FunctionsFetchError') {
    const causeName = typeof error?.context?.name === 'string' ? error.context.name : '';
    if (causeName === 'AbortError' || causeName === 'TimeoutError') {
      return { name: 'AbortError', code: 'REQUEST_DEADLINE_EXCEEDED', status: 504 };
    }
    return error;
  }

  if (name === 'FunctionsRelayError') {
    const status = Number(error?.context?.status);
    return {
      code: 'GEMINI_UPSTREAM_ERROR',
      status: Number.isInteger(status) && status >= 400 ? status : 502,
    };
  }

  if (name === 'FunctionsHttpError' && error?.context) {
    const res = error.context;
    const status = typeof res.status === 'number' ? res.status : null;
    let bodyCode = '';
    try {
      if (typeof res.clone === 'function') {
        const parsed = await res.clone().json();
        if (isPlainObject(parsed) && typeof parsed.code === 'string') {
          bodyCode = parsed.code;
        }
      } else if (typeof res.json === 'function') {
        const parsed = await res.json();
        if (isPlainObject(parsed) && typeof parsed.code === 'string') {
          bodyCode = parsed.code;
        }
      }
    } catch {
      // Ignore unreadable or non-JSON error bodies; mapAiError falls back safely by status
    }

    return {
      status,
      code: bodyCode,
      headers: res.headers,
    };
  }

  return error;
}

let cachedSupabaseClientPromise = null;

async function invokeDefaultSupabaseFunction(functionName, options) {
  // Dynamic import keeps this module testable in Node without Vite's import.meta.env;
  // caching the promise avoids repeated module-resolution hops on subsequent turns.
  if (!cachedSupabaseClientPromise) {
    cachedSupabaseClientPromise = import('../lib/supabaseClient.js').then((mod) =>
      mod.requireSupabase()
    );
  }
  const client = await cachedSupabaseClientPromise;
  return client.functions.invoke(functionName, options);
}

/**
 * Send a read-only chat turn to the `ai-chat` Supabase Edge Function.
 *
 * @param {object} params
 * @param {string} params.message - User question (trimmed, 1..500 chars).
 * @param {Array} [params.history] - Prior UI chat messages (sanitized via Task 1 utility).
 * @param {string} [params.currentRoute] - Browser pathname (sanitized via Task 1 utility).
 * @param {AbortSignal} [params.signal] - Optional caller cancellation signal.
 * @param {object} [deps] - Optional internal test hook (`{ invokeFn }`). Never sent to backend.
 * @returns {Promise<{ reply: string, cards: Array<{type: string, title: string, subtitle: string, href: string, meta?: string}>, notice: string }>}
 */
export async function sendAiChatMessage(
  { message, history = [], currentRoute = '', signal } = {},
  { invokeFn } = {}
) {
  if (typeof message !== 'string') {
    throwMappedError({ code: 'EMPTY_MESSAGE', status: 400 });
  }

  const cleanMessage = message.trim();
  if (!cleanMessage) {
    throwMappedError({ code: 'EMPTY_MESSAGE', status: 400 });
  }
  if (cleanMessage.length > AI_MAX_MESSAGE_CHARS) {
    throwMappedError({ code: 'MESSAGE_TOO_LONG', status: 400 });
  }

  if (signal?.aborted) {
    throwMappedError({ code: 'ABORTED_BY_USER' });
  }

  const sanitizedHistory = buildChatHistoryPayload(history);
  const sanitizedRoute = sanitizeClientRoute(currentRoute);

  const body = {
    message: cleanMessage,
    history: sanitizedHistory,
    currentRoute: sanitizedRoute,
  };

  const invoke =
    typeof invokeFn === 'function' ? invokeFn : invokeDefaultSupabaseFunction;

  const invokeOptions = {
    body,
    timeout: AI_REQUEST_TIMEOUT_MS,
    ...(signal ? { signal } : {}),
  };

  let result;
  try {
    result = await invoke(AI_FUNCTION_NAME, invokeOptions);
  } catch (err) {
    if (signal?.aborted) {
      throwMappedError({ code: 'ABORTED_BY_USER' });
    }
    throwMappedError(await extractInvokeError(err, signal));
  }

  if (result?.error) {
    throwMappedError(await extractInvokeError(result.error, signal));
  }

  return normalizeAiResponse(result?.data);
}
