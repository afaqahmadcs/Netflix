/**
 * Pure utilities for NETFLIX AI frontend chat validation, privacy sanitization,
 * navigation safety, history normalization, and safe error mapping.
 *
 * Matches the backend contract in `supabase/functions/ai-chat/index.ts`.
 * No React, DOM, or browser-only dependencies.
 */

export const AI_MAX_MESSAGE_CHARS = 500;
export const AI_MAX_HISTORY_MESSAGES = 8;
export const DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC = 15;

export const INITIAL_PRIVACY_NOTICE_STATE = {
  expanded: true,
  hasAutoCollapsed: false,
  userManuallyToggled: false,
};

/**
 * Pure state transitions for the NETFLIX AI privacy notice:
 * - Starts expanded for every new chat.
 * - Auto-collapses once after the first successfully sent message (unless manually toggled).
 * - Never collapses on open, typing, loading, or failed sends.
 * - Preserves manual expand/collapse choices across all subsequent messages.
 * - Resets to expanded on clear-chat, sign-out, or account switch.
 */
export function reducePrivacyNoticeState(state, action) {
  const current = isPlainObject(state)
    ? {
        expanded: typeof state.expanded === 'boolean' ? state.expanded : true,
        hasAutoCollapsed: state.hasAutoCollapsed === true,
        userManuallyToggled: state.userManuallyToggled === true,
      }
    : { ...INITIAL_PRIVACY_NOTICE_STATE };

  const type = typeof action?.type === 'string' ? action.type.trim().toUpperCase() : '';

  if (type === 'TOGGLE') {
    return {
      expanded: !current.expanded,
      hasAutoCollapsed: current.hasAutoCollapsed,
      userManuallyToggled: true,
    };
  }

  if (type === 'MESSAGE_SENT') {
    if (current.hasAutoCollapsed || current.userManuallyToggled) {
      return current;
    }
    return {
      expanded: false,
      hasAutoCollapsed: true,
      userManuallyToggled: false,
    };
  }

  if (type === 'RESET') {
    return { ...INITIAL_PRIVACY_NOTICE_STATE };
  }

  return current;
}

const MAX_CLIENT_ROUTE_CHARS = 160;
const MAX_RETRY_AFTER_SEC = 300;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const ENCODED_TRAVERSAL_RE = /%2e%2e/i;
const UUID_GLOBAL_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const BOOKING_REF_GLOBAL_RE = /\b(?:NF|SIM|CV)-\d{4}-[A-Z0-9]{4,12}\b/gi;
const SENSITIVE_BOOKING_ROUTE_RE =
  /^(\/booking\/(?:tickets|confirmation|checkout)|\/bookings)\/[^/]+(\/.*)?$/i;
const SAFE_ROUTE_PATH_RE = /^\/[A-Za-z0-9\-._~:/]*$/;
const INTERNAL_HREF_RE =
  /^\/(?:movies|theaters|booking|my-bookings)(?:[/?#][A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]*)?$/;

const SUPPRESSED_EXACT_OR_PREFIX_RE =
  /^\/(?:booking\/(?:tickets|confirmation)|clips|auth|login|register|profiles|admin)(?:\/|$)/i;
const SUPPRESSED_SEAT_ROUTE_RE = /^\/movies\/[^/]+\/seats(?:\/|$)/i;
const SUPPRESSED_HALL_PREVIEW_RE = /^\/theaters\/[^/]+\/halls\/[^/]+(?:\/|$)/i;

const INVALID_HISTORY_STATUSES = new Set([
  'pending',
  'loading',
  'streaming',
  'error',
  'failed',
  'cancelled',
  'canceled',
  'aborted',
  'incomplete',
]);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function stripQueryAndHash(rawPath) {
  const clean = String(rawPath || '').trim();
  const idx = clean.search(/[?#]/);
  return idx === -1 ? clean : clean.slice(0, idx);
}

function normalizePathname(rawPathname) {
  if (typeof rawPathname !== 'string') return '';
  const pathOnly = stripQueryAndHash(rawPathname).trim();
  if (!pathOnly) return '';
  if (!pathOnly.startsWith('/') || pathOnly.startsWith('//')) return '';
  if (pathOnly.includes('\\') || CONTROL_CHARS_RE.test(pathOnly)) return '';
  if (pathOnly.includes('..') || ENCODED_TRAVERSAL_RE.test(pathOnly)) return '';
  return pathOnly;
}

/**
 * Determine whether the floating AI launcher should be suppressed for a route.
 * Explicitly hides on printable ticket/confirmation pages plus fullscreen,
 * auth, profile-picker, and admin routes.
 */
export function shouldHideAiLauncher(pathname) {
  const clean = normalizePathname(pathname);
  if (!clean) return false;
  return (
    SUPPRESSED_EXACT_OR_PREFIX_RE.test(clean) ||
    SUPPRESSED_SEAT_ROUTE_RE.test(clean) ||
    SUPPRESSED_HALL_PREVIEW_RE.test(clean)
  );
}

/**
 * Sanitize the current browser pathname before sending to the AI Edge Function.
 * - Drops query strings and hash fragments (prevents ?showtime=<uuid> leaks).
 * - Rejects external, protocol-relative, backslash, traversal, or malformed paths.
 * - Redacts booking ticket/confirmation/checkout IDs, booking refs, and UUIDs to `:id`.
 */
export function sanitizeClientRoute(pathname) {
  const pathOnly = normalizePathname(pathname);
  if (!pathOnly || !SAFE_ROUTE_PATH_RE.test(pathOnly)) return '';

  let sanitized = pathOnly;
  const bookingMatch = sanitized.match(SENSITIVE_BOOKING_ROUTE_RE);
  if (bookingMatch) {
    const rest = bookingMatch[2] || '';
    sanitized = `${bookingMatch[1]}/:id${rest}`;
  }

  sanitized = sanitized
    .replace(UUID_GLOBAL_RE, ':id')
    .replace(BOOKING_REF_GLOBAL_RE, ':id');

  return sanitized.slice(0, MAX_CLIENT_ROUTE_CHARS);
}

/**
 * Validate clickable internal card links returned by the AI Edge Function.
 * Only permits relative paths under approved public customer routes.
 * Rejects external URLs, protocol-relative URLs, javascript:/data: URIs,
 * backslashes, control characters, and path traversal.
 */
export function isSafeInternalHref(href) {
  if (typeof href !== 'string') return false;
  const clean = href.trim();
  if (!clean) return false;
  if (!clean.startsWith('/') || clean.startsWith('//')) return false;
  if (clean.includes('\\') || CONTROL_CHARS_RE.test(clean)) return false;
  if (clean.includes('..') || ENCODED_TRAVERSAL_RE.test(clean)) return false;
  return INTERNAL_HREF_RE.test(clean);
}

/**
 * Normalize UI chat messages into the strict backend `history` contract:
 *   Array<{ role: 'user' | 'model', content: string }>
 * - Keeps only completed, non-empty, non-failed messages.
 * - Maps `'assistant'` role alias to `'model'` for UI convenience.
 * - Enforces strict alternating `user -> model` pairs (drops leading `model`
 *   entries, drops unanswered earlier `user` entries, drops extra consecutive
 *   `model` entries, and drops any trailing incomplete `user` turn).
 * - Clamps each entry to `AI_MAX_MESSAGE_CHARS` (500) and total length to
 *   `AI_MAX_HISTORY_MESSAGES` (8).
 */
export function buildChatHistoryPayload(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return [];

  const paired = [];

  for (const entry of messages) {
    if (!isPlainObject(entry)) continue;

    const status =
      typeof entry.status === 'string' ? entry.status.trim().toLowerCase() : '';
    if (status && INVALID_HISTORY_STATUSES.has(status)) continue;
    if (entry.error || entry.failed === true || entry.isError === true) continue;

    const rawRole = typeof entry.role === 'string' ? entry.role.trim().toLowerCase() : '';
    const role = rawRole === 'assistant' ? 'model' : rawRole;
    if (role !== 'user' && role !== 'model') continue;

    if (typeof entry.content !== 'string') continue;
    const content = entry.content.trim().slice(0, AI_MAX_MESSAGE_CHARS);
    if (!content) continue;

    if (paired.length === 0) {
      if (role === 'user') {
        paired.push({ role, content });
      }
      continue;
    }

    const last = paired[paired.length - 1];
    if (role === 'user') {
      if (last.role === 'user') {
        // Replace unanswered earlier user message so alternation stays clean
        paired[paired.length - 1] = { role, content };
      } else {
        paired.push({ role, content });
      }
    } else if (last.role === 'user') {
      paired.push({ role, content });
    }
    // Skip orphan consecutive model replies
  }

  // Trailing user turn has no completed model reply yet
  if (paired.length > 0 && paired[paired.length - 1].role === 'user') {
    paired.pop();
  }

  const trimmed =
    paired.length > AI_MAX_HISTORY_MESSAGES
      ? paired.slice(-AI_MAX_HISTORY_MESSAGES)
      : paired;

  // Ensure capped slice still begins on 'user' and ends on 'model'
  while (trimmed.length > 0 && trimmed[0].role === 'model') {
    trimmed.shift();
  }
  while (trimmed.length > 0 && trimmed[trimmed.length - 1].role === 'user') {
    trimmed.pop();
  }

  return trimmed;
}

function parseRetryAfterSec(error) {
  const candidates = [
    error?.retryAfterSec,
    error?.retryAfter,
    error?.headers?.get?.('Retry-After'),
    error?.context?.headers?.get?.('Retry-After'),
  ];

  for (const raw of candidates) {
    if (raw === null || raw === undefined || raw === '') continue;
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      return Math.min(MAX_RETRY_AFTER_SEC, Math.max(1, Math.ceil(num)));
    }
  }
  return DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC;
}

function extractStatus(error) {
  const raw = error?.status ?? error?.context?.status;
  const num = Number(raw);
  return Number.isInteger(num) && num >= 0 && num <= 599 ? num : null;
}

function extractCode(error) {
  const raw = error?.code;
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toUpperCase();
  return /^[A-Z0-9_]{2,64}$/.test(clean) ? clean : '';
}

function isAbortLike(error) {
  const name = typeof error?.name === 'string' ? error.name : '';
  const code = extractCode(error);
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    code === 'TIMEOUT' ||
    code === 'GEMINI_TIMEOUT' ||
    code === 'REQUEST_DEADLINE_EXCEEDED'
  );
}

function isNetworkLike(error, status) {
  if (status === 0) return true;
  const name = typeof error?.name === 'string' ? error.name : '';
  const code = extractCode(error);
  if (name === 'FunctionsFetchError' || code === 'GEMINI_NETWORK_ERROR') return true;
  if (name === 'TypeError' && typeof error?.message === 'string') {
    return /fetch|network|load failed/i.test(error.message);
  }
  return false;
}

/**
 * Map HTTP, Supabase Functions, network, timeout, and unexpected errors into a
 * safe, user-facing descriptor without leaking stack traces or server internals.
 */
export function mapAiError(error) {
  if (!error || typeof error !== 'object' || Array.isArray(error)) {
    return {
      code: 'UNKNOWN_ERROR',
      status: null,
      message: 'Something went wrong while contacting NETFLIX AI. Please try again.',
      retryable: true,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  const status = extractStatus(error);
  const code = extractCode(error);

  if (code === 'ABORTED_BY_USER' || code === 'CANCELLED') {
    return {
      code: 'ABORTED_BY_USER',
      status,
      message: 'Request cancelled.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  // Server-side Gemini auth failure is distinct from user session expiry
  if (code === 'GEMINI_AUTH_ERROR') {
    return {
      code,
      status: status ?? 502,
      message: 'The AI service is temporarily unavailable due to a configuration issue.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (status === 401 || code === 'UNAUTHORIZED') {
    return {
      code: code || 'UNAUTHORIZED',
      status: 401,
      message: 'Please sign in to use NETFLIX AI.',
      retryable: false,
      requiresAuth: true,
      retryAfterSec: null,
    };
  }

  if (status === 403 || code === 'ORIGIN_FORBIDDEN') {
    return {
      code: code || 'ORIGIN_FORBIDDEN',
      status: 403,
      message: 'This website origin is not currently allowed to use NETFLIX AI.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (
    status === 429 ||
    code === 'RATE_LIMITED' ||
    code === 'GEMINI_QUOTA_EXHAUSTED'
  ) {
    const retryAfterSec = parseRetryAfterSec(error);
    const isQuota = code === 'GEMINI_QUOTA_EXHAUSTED';
    return {
      code: isQuota ? 'GEMINI_QUOTA_EXHAUSTED' : 'RATE_LIMITED',
      status: 429,
      message: isQuota
        ? `The free-tier AI quota is temporarily reached. Please wait ${retryAfterSec}s and try again.`
        : `Too many requests. Please wait ${retryAfterSec}s before sending another message.`,
      retryable: true,
      requiresAuth: false,
      retryAfterSec,
    };
  }

  if (isAbortLike(error) || status === 504) {
    return {
      code: code || 'REQUEST_DEADLINE_EXCEEDED',
      status: status ?? 504,
      message: 'NETFLIX AI took too long to respond. Please try again.',
      retryable: true,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (
    status === 503 ||
    code === 'AI_NOT_CONFIGURED' ||
    code === 'GEMINI_MODEL_UNAVAILABLE' ||
    code === 'SUPABASE_NOT_CONFIGURED' ||
    code === 'SERVER_CONFIG_ERROR'
  ) {
    return {
      code: code || 'AI_NOT_CONFIGURED',
      status: status ?? 503,
      message: 'NETFLIX AI is temporarily unavailable. Please try again later.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (code === 'EMPTY_MESSAGE') {
    return {
      code,
      status: status ?? 400,
      message: 'Please enter a message before sending.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (code === 'MESSAGE_TOO_LONG') {
    return {
      code,
      status: status ?? 400,
      message: `Messages must be ${AI_MAX_MESSAGE_CHARS} characters or fewer.`,
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (status === 413 || code === 'PAYLOAD_TOO_LARGE') {
    return {
      code: code || 'PAYLOAD_TOO_LARGE',
      status: 413,
      message: 'Your conversation message is too large to send. Please shorten it.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (status === 400 || code === 'INVALID_JSON' || code === 'INVALID_BODY') {
    return {
      code: code || 'INVALID_JSON',
      status: status ?? 400,
      message: 'Unable to send that request. Please try rephrasing your message.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (code === 'TOOL_ROUND_LIMIT') {
    return {
      code,
      status: status ?? 422,
      message: 'That request was too broad to look up in one step. Try naming a specific movie, cinema, city, or date.',
      retryable: false,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (isNetworkLike(error, status)) {
    return {
      code: code || 'NETWORK_ERROR',
      status: status ?? null,
      message: 'Unable to reach NETFLIX AI. Check your internet connection and try again.',
      retryable: true,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  if (
    code === 'GEMINI_EMPTY_RESPONSE' ||
    code === 'GEMINI_MALFORMED_RESPONSE' ||
    code === 'GEMINI_UPSTREAM_ERROR'
  ) {
    return {
      code,
      status: status ?? 502,
      message: 'NETFLIX AI returned an incomplete response. Please try again.',
      retryable: true,
      requiresAuth: false,
      retryAfterSec: null,
    };
  }

  return {
    code: code || 'INTERNAL_ERROR',
    status,
    message: 'Something went wrong while contacting NETFLIX AI. Please try again.',
    retryable: true,
    requiresAuth: false,
    retryAfterSec: null,
  };
}
