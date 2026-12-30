import test from 'node:test';
import assert from 'node:assert/strict';
import { sendAiChatMessage } from './aiChatService.js';
import { DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC } from '../utils/aiChat.js';

function makeHttpError(status, payload, headersInit = {}) {
  const response = new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...headersInit },
  });
  return { name: 'FunctionsHttpError', context: response };
}

test('sends valid request and returns normalized reply, cards, and notice', async () => {
  const calls = [];
  const invokeFn = async (fnName, options) => {
    calls.push({ fnName, options });
    return {
      data: {
        reply: '  Here are matching titles.  ',
        cards: [
          {
            type: 'movie',
            title: 'Sample Title A',
            subtitle: 'movie · 2024 · English',
            href: '/movies/sample-title-a',
            meta: 'In Theaters',
            extraIgnoredField: 'should-not-leak',
          },
          {
            type: 'showtime',
            title: 'Sample Title B',
            subtitle: 'Venue · Hall 1',
            href: '/movies/sample-title-b/seats?showtime=abc',
            meta: 'Verify Seats · $12.00',
          },
          // Should be filtered out: personal booking card type, unsafe href, unknown type
          {
            type: 'booking',
            title: 'Private Ticket',
            subtitle: 'NF-2026-SECRET',
            href: '/booking/tickets/123',
          },
          {
            type: 'cinema',
            title: 'Bad Link Cinema',
            subtitle: 'City',
            href: 'javascript:alert(1)',
          },
          {
            type: 'unknown',
            title: 'Ignored',
            subtitle: 'Ignored',
            href: '/movies/ignored',
          },
        ],
        notice: '  AI answers use live Supabase data.  ',
        unexpectedServerMeta: { sql: 'SELECT 1' },
      },
      error: null,
    };
  };

  const result = await sendAiChatMessage(
    {
      message: '  Show me movies in Lahore  ',
      history: [
        { role: 'model', content: 'Welcome!' },
        { role: 'user', content: 'Hi', status: 'sent' },
        { role: 'assistant', content: 'Hello!', status: 'complete' },
        { role: 'user', content: 'Failed msg', status: 'error' },
      ],
      currentRoute: '/booking/tickets/9cd1fa51-bee3-43c1-9524-cb8ca5fd68bd?token=secret#qr',
    },
    { invokeFn }
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].fnName, 'ai-chat');
  assert.equal(calls[0].options.timeout, 28_000);
  assert.deepEqual(Object.keys(calls[0].options.body).sort(), [
    'currentRoute',
    'history',
    'message',
  ]);
  assert.equal(calls[0].options.body.message, 'Show me movies in Lahore');
  assert.deepEqual(calls[0].options.body.history, [
    { role: 'user', content: 'Hi' },
    { role: 'model', content: 'Hello!' },
  ]);
  assert.equal(calls[0].options.body.currentRoute, '/booking/tickets/:id');

  // Ensure no sensitive auth/booking keys ever appear in request body
  const rawBody = JSON.stringify(calls[0].options.body);
  assert.doesNotMatch(rawBody, /userId|access_token|token|9cd1fa51|secret|bookingRef/i);

  assert.equal(result.reply, 'Here are matching titles.');
  assert.equal(result.notice, 'AI answers use live Supabase data.');
  assert.equal(result.cards.length, 2);
  assert.deepEqual(result.cards[0], {
    type: 'movie',
    title: 'Sample Title A',
    subtitle: 'movie · 2024 · English',
    href: '/movies/sample-title-a',
    meta: 'In Theaters',
  });
  assert.deepEqual(result.cards[1], {
    type: 'showtime',
    title: 'Sample Title B',
    subtitle: 'Venue · Hall 1',
    href: '/movies/sample-title-b/seats?showtime=abc',
    meta: 'Verify Seats · $12.00',
  });
  assert.equal('unexpectedServerMeta' in result, false);
});

test('handles successful response with empty or missing cards and missing notice', async () => {
  const invokeFn = async () => ({
    data: { reply: 'No upcoming screenings found for that query.' },
    error: null,
  });

  const result = await sendAiChatMessage({ message: 'Any screenings?' }, { invokeFn });
  assert.deepEqual(result, {
    reply: 'No upcoming screenings found for that query.',
    cards: [],
    notice: '',
  });
});

test('rejects missing or malformed reply payloads safely', async () => {
  const badPayloads = [null, undefined, 'plain text', [], {}, { reply: '   ' }, { reply: 123 }];

  for (const data of badPayloads) {
    await assert.rejects(
      () =>
        sendAiChatMessage(
          { message: 'Hello' },
          { invokeFn: async () => ({ data, error: null }) }
        ),
      (err) => {
        assert.ok(
          err.code === 'GEMINI_MALFORMED_RESPONSE' || err.code === 'GEMINI_EMPTY_RESPONSE'
        );
        assert.equal(err.retryable, true);
        return true;
      }
    );
  }
});

test('validates message locally and never invokes backend on invalid inputs', async () => {
  let called = 0;
  const invokeFn = async () => {
    called += 1;
    return { data: { reply: 'ok' }, error: null };
  };

  for (const badMsg of ['', '   \n\t  ', null, undefined, 42]) {
    await assert.rejects(
      () => sendAiChatMessage({ message: badMsg }, { invokeFn }),
      (err) => err.code === 'EMPTY_MESSAGE' && err.status === 400
    );
  }

  await assert.rejects(
    () => sendAiChatMessage({ message: 'a'.repeat(501) }, { invokeFn }),
    (err) => err.code === 'MESSAGE_TOO_LONG' && err.status === 400
  );

  assert.equal(called, 0);
});

test('maps 401 unauthorized and 429 rate-limit errors without leaking internals or retrying', async () => {
  let authCalls = 0;
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => {
            authCalls += 1;
            return {
              data: null,
              error: makeHttpError(401, {
                code: 'UNAUTHORIZED',
                error: 'JWT detail postgres=secret',
              }),
            };
          },
        }
      ),
    (err) => {
      assert.equal(err.code, 'UNAUTHORIZED');
      assert.equal(err.status, 401);
      assert.equal(err.requiresAuth, true);
      assert.equal(err.retryable, false);
      assert.doesNotMatch(err.message, /postgres|secret|JWT detail/i);
      return true;
    }
  );
  assert.equal(authCalls, 1);

  let rlCalls = 0;
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => {
            rlCalls += 1;
            return {
              data: null,
              error: makeHttpError(
                429,
                { code: 'RATE_LIMITED', error: 'too many requests' },
                { 'Retry-After': '30' }
              ),
            };
          },
        }
      ),
    (err) => {
      assert.equal(err.code, 'RATE_LIMITED');
      assert.equal(err.status, 429);
      assert.equal(err.retryable, true);
      assert.equal(err.retryAfterSec, 30);
      return true;
    }
  );
  assert.equal(rlCalls, 1);

  // Fallback cooldown when Retry-After header is absent / unexposed by CORS
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => ({
            data: null,
            error: makeHttpError(429, { code: 'GEMINI_QUOTA_EXHAUSTED' }),
          }),
        }
      ),
    (err) => {
      assert.equal(err.code, 'GEMINI_QUOTA_EXHAUSTED');
      assert.equal(err.retryAfterSec, DEFAULT_AI_RATE_LIMIT_COOLDOWN_SEC);
      return true;
    }
  );
});

test('distinguishes SDK-wrapped timeout from ordinary network failure and respects AbortSignal', async () => {
  // Pre-aborted signal never calls invokeFn
  let calls = 0;
  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi', signal: preAborted.signal },
        {
          invokeFn: async () => {
            calls += 1;
            return { data: { reply: 'ok' }, error: null };
          },
        }
      ),
    (err) => err.code === 'ABORTED_BY_USER' && err.retryable === false
  );
  assert.equal(calls, 0);

  // SDK timeout wraps fetch AbortError inside FunctionsFetchError
  const timeoutErr = new DOMException('The operation was aborted', 'AbortError');
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => ({
            data: null,
            error: { name: 'FunctionsFetchError', context: timeoutErr },
          }),
        }
      ),
    (err) => {
      assert.equal(err.code, 'REQUEST_DEADLINE_EXCEEDED');
      assert.equal(err.status, 504);
      assert.equal(err.retryable, true);
      return true;
    }
  );

  // Ordinary fetch failure stays NETWORK_ERROR
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => ({
            data: null,
            error: {
              name: 'FunctionsFetchError',
              context: new TypeError('Failed to fetch'),
            },
          }),
        }
      ),
    (err) => {
      assert.equal(err.code, 'NETWORK_ERROR');
      assert.equal(err.retryable, true);
      return true;
    }
  );

  // Caller abort during in-flight request resolves to ABORTED_BY_USER
  const controller = new AbortController();
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi', signal: controller.signal },
        {
          invokeFn: async () => {
            controller.abort();
            throw new DOMException('Aborted', 'AbortError');
          },
        }
      ),
    (err) => err.code === 'ABORTED_BY_USER' && err.retryable === false
  );
});

test('handles FunctionsRelayError and thrown internal errors without leaking details or retrying', async () => {
  let relayCalls = 0;
  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => {
            relayCalls += 1;
            return {
              data: null,
              error: {
                name: 'FunctionsRelayError',
                context: new Response('relay boom', { status: 502 }),
              },
            };
          },
        }
      ),
    (err) => {
      assert.equal(err.code, 'GEMINI_UPSTREAM_ERROR');
      assert.equal(err.status, 502);
      assert.equal(err.retryable, true);
      assert.doesNotMatch(err.message, /relay boom/);
      return true;
    }
  );
  assert.equal(relayCalls, 1);

  await assert.rejects(
    () =>
      sendAiChatMessage(
        { message: 'Hi' },
        {
          invokeFn: async () => {
            throw new Error('SECRET internal url https://private.internal/db');
          },
        }
      ),
    (err) => {
      assert.equal(err.retryable, true);
      assert.doesNotMatch(err.message, /SECRET|private\.internal/i);
      return true;
    }
  );
});
