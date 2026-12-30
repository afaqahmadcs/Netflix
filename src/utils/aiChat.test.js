import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_MAX_HISTORY_MESSAGES,
  AI_MAX_MESSAGE_CHARS,
  DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC,
  INITIAL_PRIVACY_NOTICE_STATE,
  buildChatHistoryPayload,
  isSafeInternalHref,
  mapAiError,
  reducePrivacyNoticeState,
  sanitizeClientRoute,
  shouldHideAiLauncher,
} from './aiChat.js';

test('exports expected backend-aligned limits', () => {
  assert.equal(AI_MAX_MESSAGE_CHARS, 500);
  assert.equal(AI_MAX_HISTORY_MESSAGES, 8);
  assert.equal(DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC, 15);
});

test('shouldHideAiLauncher suppresses printable, fullscreen, auth, and admin routes', () => {
  assert.equal(shouldHideAiLauncher('/booking/tickets/123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(shouldHideAiLauncher('/booking/confirmation/NF-2026-AB12CD'), true);
  assert.equal(shouldHideAiLauncher('/booking/tickets'), true);
  assert.equal(shouldHideAiLauncher('/booking/confirmation?print=1'), true);
  assert.equal(shouldHideAiLauncher('/clips'), true);
  assert.equal(shouldHideAiLauncher('/clips/trailer-1'), true);
  assert.equal(shouldHideAiLauncher('/movies/inception-2010/seats?showtime=abc'), true);
  assert.equal(shouldHideAiLauncher('/theaters/cinepax-centaurus-demo/halls/hall-1'), true);
  assert.equal(shouldHideAiLauncher('/auth'), true);
  assert.equal(shouldHideAiLauncher('/login'), true);
  assert.equal(shouldHideAiLauncher('/register'), true);
  assert.equal(shouldHideAiLauncher('/profiles'), true);
  assert.equal(shouldHideAiLauncher('/admin/movies'), true);
});

test('shouldHideAiLauncher allows standard customer discovery routes and handles malformed inputs', () => {
  assert.equal(shouldHideAiLauncher('/'), false);
  assert.equal(shouldHideAiLauncher('/movies'), false);
  assert.equal(shouldHideAiLauncher('/movies/inception-2010'), false);
  assert.equal(shouldHideAiLauncher('/theaters'), false);
  assert.equal(shouldHideAiLauncher('/theaters/cinepax-centaurus-demo'), false);
  assert.equal(shouldHideAiLauncher('/my-bookings'), false);
  assert.equal(shouldHideAiLauncher('/my-netflix'), false);
  assert.equal(shouldHideAiLauncher('/search?q=dune'), false);
  assert.equal(shouldHideAiLauncher('/checkout'), false);
  assert.equal(shouldHideAiLauncher(''), false);
  assert.equal(shouldHideAiLauncher(null), false);
  assert.equal(shouldHideAiLauncher(undefined), false);
  assert.equal(shouldHideAiLauncher(42), false);
});

test('sanitizeClientRoute strips queries/hashes and redacts UUIDs and booking identifiers', () => {
  const uuid = '9cd1fa51-bee3-43c1-9524-cb8ca5fd68bd';

  assert.equal(sanitizeClientRoute(`/booking/tickets/${uuid}`), '/booking/tickets/:id');
  assert.equal(sanitizeClientRoute(`/booking/confirmation/${uuid}?foo=bar#sec`), '/booking/confirmation/:id');
  assert.equal(sanitizeClientRoute('/booking/checkout/NF-2026-560A8E'), '/booking/checkout/:id');
  assert.equal(sanitizeClientRoute('/bookings/SIM-2026-85D18613'), '/bookings/:id');
  assert.equal(sanitizeClientRoute(`/theaters/${uuid}/halls/${uuid}`), '/theaters/:id/halls/:id');
  assert.equal(sanitizeClientRoute('/movies/oppenheimer?showtime=' + uuid), '/movies/oppenheimer');
  assert.equal(sanitizeClientRoute('/movies/NF-2026-CF6086/CV-2026-8492'), '/movies/:id/:id');
  assert.equal(sanitizeClientRoute('/theaters/cinepax-centaurus-demo'), '/theaters/cinepax-centaurus-demo');
  assert.equal(sanitizeClientRoute('/'), '/');
});

test('sanitizeClientRoute rejects unsafe, traversal, external, and malformed routes', () => {
  assert.equal(sanitizeClientRoute('https://evil.com/movies'), '');
  assert.equal(sanitizeClientRoute('//evil.com/movies'), '');
  assert.equal(sanitizeClientRoute('javascript:alert(1)'), '');
  assert.equal(sanitizeClientRoute('/movies/../admin'), '');
  assert.equal(sanitizeClientRoute('/movies/%2e%2e/admin'), '');
  assert.equal(sanitizeClientRoute('/movies\\secret'), '');
  assert.equal(sanitizeClientRoute('/movies\u0000bad'), '');
  assert.equal(sanitizeClientRoute('movies/no-leading-slash'), '');
  assert.equal(sanitizeClientRoute(null), '');
  assert.equal(sanitizeClientRoute({ path: '/movies' }), '');
});

test('isSafeInternalHref accepts approved internal links and rejects dangerous URLs', () => {
  assert.equal(isSafeInternalHref('/movies/inception-2010'), true);
  assert.equal(isSafeInternalHref('/movies/inception-2010/seats?showtime=9cd1fa51-bee3-43c1-9524-cb8ca5fd68bd'), true);
  assert.equal(isSafeInternalHref('/theaters/cinepax-centaurus-demo'), true);
  assert.equal(isSafeInternalHref('/my-bookings'), true);
  assert.equal(isSafeInternalHref('/booking/tickets/abc'), true);

  assert.equal(isSafeInternalHref('https://example.com/movies/x'), false);
  assert.equal(isSafeInternalHref('http://localhost:5173/movies/x'), false);
  assert.equal(isSafeInternalHref('//evil.com/movies/x'), false);
  assert.equal(isSafeInternalHref('javascript:alert(1)'), false);
  assert.equal(isSafeInternalHref('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeInternalHref('/movies/../admin'), false);
  assert.equal(isSafeInternalHref('/movies/%2e%2e/admin'), false);
  assert.equal(isSafeInternalHref('/movies\\test'), false);
  assert.equal(isSafeInternalHref('/movies/test\nheader'), false);
  assert.equal(isSafeInternalHref('/admin/dashboard'), false);
  assert.equal(isSafeInternalHref('/auth'), false);
  assert.equal(isSafeInternalHref(''), false);
  assert.equal(isSafeInternalHref(null), false);
});

test('buildChatHistoryPayload preserves valid alternating user/model pairs and maps assistant alias', () => {
  const input = [
    { role: 'user', content: 'Movies in Lahore?', status: 'sent' },
    { role: 'assistant', content: 'Checking catalog.', status: 'complete' },
    { role: 'user', content: '  Any IMAX shows?  ' },
    { role: 'model', content: 'Yes, two scheduled screenings.' },
  ];

  assert.deepEqual(buildChatHistoryPayload(input), [
    { role: 'user', content: 'Movies in Lahore?' },
    { role: 'model', content: 'Checking catalog.' },
    { role: 'user', content: 'Any IMAX shows?' },
    { role: 'model', content: 'Yes, two scheduled screenings.' },
  ]);
});

test('buildChatHistoryPayload excludes failed, incomplete, empty, leading model, and malformed messages', () => {
  const input = [
    { role: 'model', content: 'Welcome!' },
    null,
    'not-an-object',
    { role: 'system', content: 'Ignore me' },
    { role: 'user', content: '   ' },
    { role: 'user', content: 'First valid' },
    { role: 'model', content: 'First reply' },
    { role: 'user', content: 'Failed prompt', status: 'error' },
    { role: 'model', content: 'Broken reply', error: '500' },
    { role: 'user', content: 'Unanswered prompt' },
    { role: 'user', content: 'Answered prompt', status: 'sent' },
    { role: 'model', content: 'Answered reply', status: 'completed' },
    { role: 'model', content: 'Duplicate orphan reply' },
    { role: 'user', content: 'Pending prompt', status: 'pending' },
    { role: 'user', content: 'Trailing incomplete prompt' },
  ];

  assert.deepEqual(buildChatHistoryPayload(input), [
    { role: 'user', content: 'First valid' },
    { role: 'model', content: 'First reply' },
    { role: 'user', content: 'Answered prompt' },
    { role: 'model', content: 'Answered reply' },
  ]);
});

test('buildChatHistoryPayload enforces 8-message and 500-char limits without mutating inputs', () => {
  const longText = 'x'.repeat(650);
  const messages = [];
  for (let i = 1; i <= 7; i += 1) {
    messages.push({ role: 'user', content: `U${i} ${longText}` });
    messages.push({ role: 'model', content: `M${i} ${longText}` });
  }

  const result = buildChatHistoryPayload(messages);
  assert.equal(result.length, 8);
  assert.equal(result[0].role, 'user');
  assert.equal(result[result.length - 1].role, 'model');
  assert.ok(result[0].content.startsWith('U4 '));
  assert.ok(result[result.length - 1].content.startsWith('M7 '));
  for (const item of result) {
    assert.equal(item.content.length, 500);
  }
  assert.equal(messages[0].content.length, 653);
});

test('buildChatHistoryPayload handles empty or invalid arrays cleanly', () => {
  assert.deepEqual(buildChatHistoryPayload([]), []);
  assert.deepEqual(buildChatHistoryPayload(null), []);
  assert.deepEqual(buildChatHistoryPayload(undefined), []);
  assert.deepEqual(buildChatHistoryPayload('bad'), []);
});

test('mapAiError maps auth, config, rate-limit, quota, timeout, validation, and network errors safely', () => {
  const unauth = mapAiError({ status: 401, code: 'UNAUTHORIZED', stack: 'SECRET STACK' });
  assert.equal(unauth.requiresAuth, true);
  assert.equal(unauth.retryable, false);
  assert.doesNotMatch(unauth.message, /SECRET STACK/);

  const geminiAuth = mapAiError({ status: 502, code: 'GEMINI_AUTH_ERROR' });
  assert.equal(geminiAuth.requiresAuth, false);
  assert.equal(geminiAuth.retryable, false);

  const origin = mapAiError({ status: 403, code: 'ORIGIN_FORBIDDEN' });
  assert.equal(origin.retryable, false);

  const rlWithHeader = mapAiError({
    status: 429,
    code: 'RATE_LIMITED',
    context: { headers: new Headers({ 'Retry-After': '42' }) },
  });
  assert.equal(rlWithHeader.retryable, true);
  assert.equal(rlWithHeader.retryAfterSec, 42);
  assert.match(rlWithHeader.message, /42s/);

  const rlFallback = mapAiError({ status: 429, code: 'RATE_LIMITED' });
  assert.equal(rlFallback.retryAfterSec, DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC);
  assert.match(rlFallback.message, /15s/);

  const quota = mapAiError({ status: 429, code: 'GEMINI_QUOTA_EXHAUSTED', retryAfterSec: 999 });
  assert.equal(quota.code, 'GEMINI_QUOTA_EXHAUSTED');
  assert.equal(quota.retryAfterSec, 300);
  assert.equal(quota.retryable, true);

  const timeout = mapAiError({ name: 'AbortError', message: 'internal stack' });
  assert.equal(timeout.retryable, true);
  assert.equal(timeout.status, 504);

  const deadline = mapAiError({ status: 504, code: 'REQUEST_DEADLINE_EXCEEDED' });
  assert.equal(deadline.retryable, true);

  const unconfigured = mapAiError({ status: 503, code: 'AI_NOT_CONFIGURED' });
  assert.equal(unconfigured.retryable, false);

  const empty = mapAiError({ status: 400, code: 'EMPTY_MESSAGE' });
  assert.equal(empty.retryable, false);

  const tooLong = mapAiError({ status: 400, code: 'MESSAGE_TOO_LONG' });
  assert.equal(tooLong.retryable, false);
  assert.match(tooLong.message, /500/);

  const network = mapAiError({ name: 'FunctionsFetchError', message: 'Failed to send request' });
  assert.equal(network.retryable, true);
  assert.equal(network.code, 'NETWORK_ERROR');

  const toolLimit = mapAiError({ status: 422, code: 'TOOL_ROUND_LIMIT' });
  assert.equal(toolLimit.retryable, false);
  assert.match(toolLimit.message, /specific movie, cinema, city, or date/i);
});

test('mapAiError never leaks internal details on unknown or malformed inputs', () => {
  const leaky = mapAiError({
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'FATAL: postgres password=secret at /srv/app/index.ts:99',
    stack: 'Error: boom\n at secret()',
  });
  assert.equal(leaky.retryable, true);
  assert.doesNotMatch(leaky.message, /postgres|password|secret|index\.ts|boom/i);

  const badInputs = [null, undefined, 'raw error string', 123, []];
  for (const val of badInputs) {
    const mapped = mapAiError(val);
    assert.equal(mapped.code, 'UNKNOWN_ERROR');
    assert.equal(mapped.retryable, true);
    assert.equal(mapped.requiresAuth, false);
  }
});

test('reducePrivacyNoticeState starts expanded and auto-collapses only on first successful send', () => {
  assert.deepEqual(INITIAL_PRIVACY_NOTICE_STATE, {
    expanded: true,
    hasAutoCollapsed: false,
    userManuallyToggled: false,
  });

  // Unrelated / non-success actions leave notice expanded
  assert.deepEqual(reducePrivacyNoticeState(INITIAL_PRIVACY_NOTICE_STATE, { type: 'UNKNOWN' }), {
    expanded: true,
    hasAutoCollapsed: false,
    userManuallyToggled: false,
  });
  assert.deepEqual(reducePrivacyNoticeState(INITIAL_PRIVACY_NOTICE_STATE, { type: 'MESSAGE_FAILED' }), {
    expanded: true,
    hasAutoCollapsed: false,
    userManuallyToggled: false,
  });
  assert.deepEqual(reducePrivacyNoticeState(INITIAL_PRIVACY_NOTICE_STATE, { type: 'MESSAGE_LOADING' }), {
    expanded: true,
    hasAutoCollapsed: false,
    userManuallyToggled: false,
  });

  // First successful send collapses automatically
  const afterFirstSend = reducePrivacyNoticeState(INITIAL_PRIVACY_NOTICE_STATE, {
    type: 'MESSAGE_SENT',
  });
  assert.deepEqual(afterFirstSend, {
    expanded: false,
    hasAutoCollapsed: true,
    userManuallyToggled: false,
  });

  // Manual re-expansion persists through subsequent successful sends
  const reExpanded = reducePrivacyNoticeState(afterFirstSend, { type: 'TOGGLE' });
  assert.deepEqual(reExpanded, {
    expanded: true,
    hasAutoCollapsed: true,
    userManuallyToggled: true,
  });
  assert.deepEqual(reducePrivacyNoticeState(reExpanded, { type: 'MESSAGE_SENT' }), reExpanded);

  // Manual collapse persists through subsequent successful sends
  const reCollapsed = reducePrivacyNoticeState(reExpanded, { type: 'TOGGLE' });
  assert.equal(reCollapsed.expanded, false);
  assert.deepEqual(reducePrivacyNoticeState(reCollapsed, { type: 'MESSAGE_SENT' }), reCollapsed);

  // Manual toggle before first send also prevents forced auto-toggle
  const manualCollapsedEarly = reducePrivacyNoticeState(INITIAL_PRIVACY_NOTICE_STATE, {
    type: 'TOGGLE',
  });
  assert.equal(manualCollapsedEarly.expanded, false);
  assert.equal(manualCollapsedEarly.userManuallyToggled, true);
  assert.deepEqual(
    reducePrivacyNoticeState(manualCollapsedEarly, { type: 'MESSAGE_SENT' }),
    manualCollapsedEarly
  );

  // Reset (clear chat / sign-out) restores initial expanded state
  assert.deepEqual(
    reducePrivacyNoticeState(reCollapsed, { type: 'RESET' }),
    INITIAL_PRIVACY_NOTICE_STATE
  );

  // Handles null / malformed state gracefully
  assert.deepEqual(reducePrivacyNoticeState(null, { type: 'MESSAGE_SENT' }), {
    expanded: false,
    hasAutoCollapsed: true,
    userManuallyToggled: false,
  });
});
