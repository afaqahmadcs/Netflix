import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.join(__dirname, 'index.ts');

// Load the exact production code directly from index.ts by writing a temp .ts
// copy with only the npm: specifier and Deno.serve stubbed (Node 26 runs .ts natively).
const rawSource = fs.readFileSync(indexPath, 'utf8');
const testableSource = rawSource
  .replace(
    /^import\s+\{\s*createClient[^;]+;\s*$/m,
    'type SupabaseClient = unknown; const createClient = () => { throw new Error("stub"); };',
  )
  .replace(/Deno\.serve\(/, 'const __unusedServe = (');

const tmpFile = path.join(os.tmpdir(), `netflix-ai-suite-${process.pid}-${Date.now()}.ts`);
fs.writeFileSync(tmpFile, testableSource, 'utf8');
let mod;
try {
  mod = await import(pathToFileURL(tmpFile).href);
} finally {
  try { fs.unlinkSync(tmpFile); } catch { /* ignore cleanup errors */ }
}

const {
  executeToolCallsForRound,
  canonicalizeToolKey,
  normalizeConversationHistory,
  parseSafeMinorAmount,
  formatMinorSimple,
  resolveLocalDateWindowUtc,
  getRemainingBudgetMs,
  classifyUpcomingScreening,
  mapShowtimeBookingStatus,
  runGeminiToolLoop,
  execSearchTitles,
  isUpcomingTitleRecord,
  execListCinemas,
  execGetShowtimes,
  execGetUpcomingEvents,
  buildGenerationConfigForModel,
  execSeatAvailabilitySummary,
  runReadOnlyTool,
  ALLOWED_TOOL_NAMES,
  GEMINI_TOOL_DECLARATIONS,
  sanitizeCurrentRouteForLlm,
  detectReplyLanguageDirective,
  formatLanguageDirectiveNote,
  SYSTEM_INSTRUCTION,
  callGemini,
  createDeadlineFetch,
  DeadlineExceededError,
  isValidIsoCurrencyCode,
  normalizeTriStateBoolean,
} = mod;

// ----------------------------------------------------------------------------
// Mock Supabase Query Builder (captures exact select/eq/ilike/or/limit calls)
// ----------------------------------------------------------------------------
function createMockSupabase({ tables = {}, rpcs = {} } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      const record = { table, select: '', filters: [], limit: null, orders: [] };
      calls.push(record);
      const builder = {
        select(sel) {
          record.select = sel;
          return builder;
        },
        eq(col, val) {
          record.filters.push({ op: 'eq', col, val });
          return builder;
        },
        in(col, vals) {
          record.filters.push({ op: 'in', col, val: vals });
          return builder;
        },
        ilike(col, val) {
          record.filters.push({ op: 'ilike', col, val });
          return builder;
        },
        gte(col, val) {
          record.filters.push({ op: 'gte', col, val });
          return builder;
        },
        lte(col, val) {
          record.filters.push({ op: 'lte', col, val });
          return builder;
        },
        or(expr) {
          record.filters.push({ op: 'or', expr });
          return builder;
        },
        order(col, opts) {
          record.orders.push({ col, opts });
          return builder;
        },
        async limit(n) {
          record.limit = n;
          const handler = tables[table];
          if (typeof handler === 'function') return handler(record);
          return { data: Array.isArray(handler) ? handler.slice(0, n) : [], error: null };
        },
        async range(from, to) {
          record.range = { from, to };
          const handler = tables[table];
          if (typeof handler === 'function') return handler(record);
          return { data: Array.isArray(handler) ? handler.slice(from, to + 1) : [], error: null };
        },
      };
      return builder;
    },
    async rpc(fnName, params) {
      calls.push({ rpc: fnName, params });
      const handler = rpcs[fnName];
      if (typeof handler === 'function') return handler(params);
      return { data: handler ?? [], error: null };
    },
  };
}

// ----------------------------------------------------------------------------
// F-01: Gemini Function Call / Function Response Cardinality Tests
// ----------------------------------------------------------------------------
test('F-01: executes 1 valid function call with 1:1 response and preserves thoughtSignature', async () => {
  const executed = [];
  const parts = [
    { functionCall: { name: 'search_titles', args: { query: 'Inception' } }, thoughtSignature: 'sig-1' },
  ];
  const responses = await executeToolCallsForRound(parts, async (name, args) => {
    executed.push({ name, args });
    return { ok: true, count: 1 };
  });
  assert.equal(executed.length, 1);
  assert.equal(responses.length, 1);
  assert.equal(responses[0].functionResponse.name, 'search_titles');
  assert.equal(responses[0].functionResponse.response.result.ok, true);
  assert.equal(parts[0].thoughtSignature, 'sig-1');
});

test('F-01: executes all 4 valid unique function calls in a round', async () => {
  const executed = [];
  const parts = [
    { functionCall: { name: 'search_titles', args: { query: 'a' } } },
    { functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } },
    { functionCall: { name: 'get_showtimes', args: { city: 'Tokyo' } } },
    { functionCall: { name: 'get_upcoming_events', args: { city: 'London' } } },
  ];
  const responses = await executeToolCallsForRound(parts, async (name) => {
    executed.push(name);
    return { ok: true };
  });
  assert.equal(executed.length, 4);
  assert.equal(responses.length, 4);
  for (const r of responses) {
    assert.equal(r.functionResponse.response.result.ok, true);
  }
});

test('F-01: 5+ unique calls execute max 4 and return structured errors for excess (1:1 cardinality)', async () => {
  const executed = [];
  const parts = [
    { functionCall: { name: 'search_titles', args: { query: '1' } } },
    { functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } },
    { functionCall: { name: 'get_showtimes', args: { city: 'Tokyo' } } },
    { functionCall: { name: 'get_upcoming_events', args: { city: 'Seoul' } } },
    { functionCall: { name: 'get_seat_availability_summary', args: { showtime_id: '11111111-1111-1111-1111-111111111111' } } },
    { functionCall: { name: 'list_cinemas', args: { city: 'Dubai' } } },
  ];
  const responses = await executeToolCallsForRound(parts, async (name) => {
    executed.push(name);
    return { ok: true };
  });
  assert.equal(executed.length, 4);
  assert.equal(responses.length, 6);
  assert.equal(responses[4].functionResponse.name, 'get_seat_availability_summary');
  assert.equal(responses[4].functionResponse.response.result.ok, false);
  assert.match(responses[4].functionResponse.response.result.error, /limit/i);
  assert.equal(responses[5].functionResponse.name, 'list_cinemas');
  assert.equal(responses[5].functionResponse.response.result.ok, false);
});

test('F-01: rejects unknown / write tools and standalone malformed functionCall: {}', async () => {
  const executed = [];
  const standaloneResponses = await executeToolCallsForRound(
    [{ functionCall: {} }],
    async (name) => {
      executed.push(name);
      return { ok: true };
    },
  );
  assert.equal(executed.length, 0);
  assert.equal(standaloneResponses.length, 1);
  assert.match(standaloneResponses[0].functionResponse.response.result.error, /missing tool name/i);

  const mixedResponses = await executeToolCallsForRound(
    [
      { functionCall: { name: 'create_booking_atomic', args: { showtime_id: 'x' } } },
      { functionCall: { name: 'unknown_tool', args: {} } },
    ],
    async (name) => {
      executed.push(name);
      return { ok: true };
    },
  );
  assert.equal(executed.length, 0);
  assert.equal(mixedResponses.length, 2);
  assert.match(mixedResponses[0].functionResponse.response.result.error, /unknown|disallowed/i);
  assert.match(mixedResponses[1].functionResponse.response.result.error, /unknown|disallowed/i);
});

test('F-01: standalone malformed { functionCall: {} } is routed through executeRound in runGeminiToolLoop', async () => {
  let executedRound = 0;
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'hi' }] }],
    deadlineMs: Date.now() + 10_000,
    callModel: async (contents) => {
      if (contents.length === 1) {
        return { ok: true, status: 200, parts: [{ functionCall: {} }] };
      }
      return { ok: true, status: 200, parts: [{ text: 'Recovered cleanly.' }] };
    },
    executeRound: async (parts) => {
      executedRound += 1;
      return executeToolCallsForRound(parts, async () => ({ ok: true }));
    },
  });
  assert.equal(executedRound, 1);
  assert.equal(res.ok, true);
  assert.equal(res.finalText, 'Recovered cleanly.');
});

test('F-01: rejects non-object tool arguments without executing', async () => {
  const executed = [];
  const parts = [
    { functionCall: { name: 'search_titles', args: ['bad'] } },
    { functionCall: { name: 'list_cinemas', args: 'Lahore' } },
    { functionCall: { name: 'get_showtimes', args: 42 } },
    { functionCall: { name: 'list_cinemas' } },
  ];
  const responses = await executeToolCallsForRound(parts, async (name) => {
    executed.push(name);
    return { ok: true };
  });
  assert.deepEqual(executed, ['list_cinemas']);
  assert.equal(responses.length, 4);
  assert.equal(responses[0].functionResponse.response.result.ok, false);
  assert.equal(responses[1].functionResponse.response.result.ok, false);
  assert.equal(responses[2].functionResponse.response.result.ok, false);
  assert.equal(responses[3].functionResponse.response.result.ok, true);
});

// ----------------------------------------------------------------------------
// F-02: Automated Query-Builder Tests (Country, City, Brand, !inner, Beyond-60)
// ----------------------------------------------------------------------------
test('F-02: list_cinemas pushes country, city, and brand filters into PostgREST !inner before limit', async () => {
  const client = createMockSupabase({ tables: { cinemas: [] } });
  const ctx = { client, userId: 'u1', cards: [] };

  const res = await execListCinemas(ctx, {
    country: 'PK',
    city: 'Lahore',
    brand: 'Cue',
    limit: 5,
  });

  assert.equal(res.ok, true);
  assert.equal(res.count, 0);
  const q = client.calls[0];
  assert.equal(q.table, 'cinemas');
  assert.match(q.select, /country:countries!inner/);
  assert.match(q.select, /city_ref:cities!inner/);
  assert.match(q.select, /brand:venue_brands!inner/);
  assert.deepEqual(
    q.filters.find((f) => f.col === 'country.iso_code'),
    { op: 'eq', col: 'country.iso_code', val: 'PK' },
  );
  assert.deepEqual(
    q.filters.find((f) => f.col === 'city_ref.name'),
    { op: 'ilike', col: 'city_ref.name', val: '%Lahore%' },
  );
  assert.deepEqual(
    q.filters.find((f) => f.col === 'brand.name'),
    { op: 'ilike', col: 'brand.name', val: '%Cue%' },
  );
  assert.equal(q.limit, 5);
});

test('F-02: get_showtimes filters city via 3-level !inner join before limit (finds records beyond row 60)', async () => {
  const allRows = Array.from({ length: 85 }, (_, i) => ({
    id: `00000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`,
    starts_at: '2027-01-05T14:00:00.000Z',
    ends_at: '2027-01-05T16:20:00.000Z',
    status: 'scheduled',
    currency_code: 'JPY',
    base_price_minor: 2400,
    event_label: null,
    episode_label: null,
    movie: { title: `Movie ${i + 1}`, slug: `movie-${i + 1}`, content_type: 'movie', status: 'published', cinema_available: true },
    hall: {
      name: 'IMAX 1',
      status: 'active',
      cinema: {
        name: i === 80 ? 'TOHO Tokyo' : 'Other Cinema',
        slug: i === 80 ? 'toho-tokyo' : 'other-cinema',
        timezone: 'Asia/Tokyo',
        status: 'active',
        currency_code: 'JPY',
        is_demo_venue: true,
        city_ref: { name: i === 80 ? 'Tokyo' : 'New York' },
        country: { name: i === 80 ? 'Japan' : 'USA', iso_code: 'JP', currency: { minor_unit_exponent: 0 } },
      },
    },
  }));

  const client = createMockSupabase({
    tables: {
      showtimes(record) {
        const cityF = record.filters.find((f) => f.col === 'hall.cinema.city_ref.name');
        const filtered = cityF
          ? allRows.filter((r) => r.hall.cinema.city_ref.name.toLowerCase().includes(cityF.val.replace(/%/g, '').toLowerCase()))
          : allRows;
        return { data: filtered.slice(0, record.limit), error: null };
      },
    },
  });
  const ctx = { client, userId: 'u1', cards: [] };
  const res = await execGetShowtimes(ctx, { city: 'Tokyo', limit: 3 });

  assert.equal(res.ok, true);
  assert.equal(res.count, 1);
  assert.equal(res.showtimes[0].city, 'Tokyo');
  assert.equal(res.showtimes[0].movie_title, 'Movie 81');
  const q = client.calls[0];
  assert.match(q.select, /city_ref:cities!inner/);
  assert.equal(q.limit, 3);
});

test('F-02: get_upcoming_events applies city !inner filter before limit and handles empty results', async () => {
  const client = createMockSupabase({ tables: { showtimes: [] } });
  const ctx = { client, userId: 'u1', cards: [] };
  const res = await execGetUpcomingEvents(ctx, { city: 'Lahore', limit: 20 });

  assert.equal(res.ok, true);
  assert.equal(res.count, 0);
  const q = client.calls[0];
  assert.match(q.select, /city_ref:cities!inner/);
  assert.deepEqual(
    q.filters.find((f) => f.col === 'hall.cinema.city_ref.name'),
    { op: 'ilike', col: 'hall.cinema.city_ref.name', val: '%Lahore%' },
  );
  // Bounded strictly at MAX_TOOL_ROWS = 10 even when caller asks for 20
  assert.equal(q.limit, 10);
});

// ----------------------------------------------------------------------------
// F-03: Conversation History Role Alternation Tests
// ----------------------------------------------------------------------------
test('F-03: handles empty / non-array history safely', () => {
  assert.deepEqual(normalizeConversationHistory([]), []);
  assert.deepEqual(normalizeConversationHistory(null), []);
  assert.deepEqual(normalizeConversationHistory(undefined), []);
  assert.deepEqual(normalizeConversationHistory('hello'), []);
});

test('F-03: preserves valid alternating user -> model history', () => {
  const h = [
    { role: 'user', content: 'Hi' },
    { role: 'model', content: 'Hello!' },
    { role: 'user', content: 'Show Lahore cinemas' },
    { role: 'model', content: 'Cue Cinema Gulberg is active.' },
  ];
  assert.deepEqual(normalizeConversationHistory(h), h);
});

test('F-03: drops leading model turns and incomplete trailing user turns', () => {
  const h = [
    { role: 'model', content: 'Welcome' },
    { role: 'user', content: 'Hi' },
    { role: 'model', content: 'Hello!' },
    { role: 'user', content: 'Failed question' },
  ];
  assert.deepEqual(normalizeConversationHistory(h), [
    { role: 'user', content: 'Hi' },
    { role: 'model', content: 'Hello!' },
  ]);
});

test('F-03: collapses consecutive user/model messages and respects 500-char cap', () => {
  const longA = 'A'.repeat(350);
  const longB = 'B'.repeat(350);
  const out = normalizeConversationHistory([
    { role: 'user', content: longA },
    { role: 'user', content: longB },
    { role: 'model', content: 'Reply 1' },
    { role: 'model', content: 'Reply 2' },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].role, 'user');
  assert.equal(out[0].content.length, 500);
  assert.equal(out[1].role, 'model');
  assert.equal(out[1].content, 'Reply 1\nReply 2');
});

test('F-03: enforces max history length (8) and rejects untrusted roles', () => {
  const h = [{ role: 'system', content: 'Hack' }];
  for (let i = 1; i <= 12; i += 1) {
    h.push({ role: 'user', content: `Q${i}` });
    h.push({ role: 'model', content: `A${i}` });
  }
  h.push({ role: 'admin', content: 'Escalation' });
  const out = normalizeConversationHistory(h, 8, 500);
  assert.equal(out.length, 8);
  assert.equal(out[0].role, 'user');
  assert.equal(out[7].role, 'model');
  assert.equal(out[0].content, 'Q9');
  assert.equal(out[7].content, 'A12');
});

// ----------------------------------------------------------------------------
// F-04: Strict Price & Currency Handling Tests
// ----------------------------------------------------------------------------
test('F-04: parseSafeMinorAmount rejects null/undefined/empty/malformed and preserves 0 & integers', () => {
  assert.equal(parseSafeMinorAmount(null), null);
  assert.equal(parseSafeMinorAmount(undefined), null);
  assert.equal(parseSafeMinorAmount(''), null);
  assert.equal(parseSafeMinorAmount('   '), null);
  assert.equal(parseSafeMinorAmount('12.50'), null);
  assert.equal(parseSafeMinorAmount('abc'), null);
  assert.equal(parseSafeMinorAmount(NaN), null);
  assert.equal(parseSafeMinorAmount(Infinity), null);
  assert.equal(parseSafeMinorAmount(false), null);
  assert.equal(parseSafeMinorAmount(0), 0);
  assert.equal(parseSafeMinorAmount('0'), 0);
  assert.equal(parseSafeMinorAmount(1500), 1500);
  assert.equal(parseSafeMinorAmount('2400'), 2400);
});

test('F-04: formatMinorSimple handles 0/2/3-decimal currencies and fails closed', () => {
  assert.equal(formatMinorSimple(null, 'PKR', 0), 'Unavailable');
  assert.equal(formatMinorSimple(undefined, 'USD', 2), 'Unavailable');
  assert.equal(formatMinorSimple('', 'USD', 2), 'Unavailable');
  assert.equal(formatMinorSimple('bad', 'USD', 2), 'Unavailable');
  assert.equal(formatMinorSimple(1500, 'XXX', undefined), 'Unavailable');
  assert.equal(formatMinorSimple(1500, null, 0), 'Unavailable');
  assert.equal(formatMinorSimple(0, 'PKR', 0), 'PKR 0');
  assert.equal(formatMinorSimple(18000, 'KRW', 0), 'KRW 18000');
  assert.equal(formatMinorSimple(1950, 'USD', 2), 'USD 19.50');
  assert.equal(formatMinorSimple(12345, 'BHD', 3), 'BHD 12.345');
  assert.equal(formatMinorSimple(12345, 'KWD', 3), 'KWD 12.345');
  assert.equal(formatMinorSimple(12345, 'KWD', undefined), 'Unavailable');
  assert.equal(formatMinorSimple(9007199254740991, 'BHD', 3), 'BHD 9007199254740.991');
  assert.equal(formatMinorSimple(2400, 'JPY', 0), 'JPY 2400');
  assert.equal(formatMinorSimple(100, 'ZZZ', 2), 'Unavailable');
  assert.equal(formatMinorSimple(100, 'XXX', 2), 'Unavailable');
  assert.equal(isValidIsoCurrencyCode('PKR'), true);
  assert.equal(isValidIsoCurrencyCode('USD'), true);
  assert.equal(isValidIsoCurrencyCode('JPY'), true);
  assert.equal(isValidIsoCurrencyCode('BHD'), true);
  assert.equal(isValidIsoCurrencyCode('ZZZ'), false);
  assert.equal(isValidIsoCurrencyCode('XXX'), false);
  assert.equal(isValidIsoCurrencyCode(''), false);
});

test('F-04: execSeatAvailabilitySummary never coerces null price_minor to 0 and uses DB exponent', async () => {
  const client = createMockSupabase({
    rpcs: {
      get_showtime_seat_map: [
        { section_code: 'vip', section_name: 'VIP', section_tier: 'vip', effective_state: 'available', price_minor: null, currency_code: 'BHD', is_held_by_me: false },
        { section_code: 'std', section_name: 'Standard', section_tier: 'standard', effective_state: 'available', price_minor: 0, currency_code: 'BHD', is_held_by_me: false },
        { section_code: 'std', section_name: 'Standard', section_tier: 'standard', effective_state: 'booked', price_minor: 4500, currency_code: 'BHD', is_held_by_me: false },
      ],
    },
    tables: {
      currencies: [{ code: 'BHD', minor_unit_exponent: 3 }],
    },
  });
  const res = await execSeatAvailabilitySummary(
    { client, userId: 'u1', cards: [] },
    { showtime_id: '11111111-1111-1111-1111-111111111111' },
  );
  assert.equal(res.ok, true);
  const vip = res.sections.find((s) => s.name === 'VIP');
  const std = res.sections.find((s) => s.name === 'Standard');
  assert.equal(vip.price_min, 'Unavailable');
  assert.equal(vip.price_max, 'Unavailable');
  assert.equal(std.price_min, 'BHD 0.000');
  assert.equal(std.price_max, 'BHD 4.500');
});

// ----------------------------------------------------------------------------
// F-05: Timezone-Aware Date Window Tests
// ----------------------------------------------------------------------------
test('F-05: resolves UTC, Asia/Tokyo, America/New_York (winter & summer DST), and invalid/missing TZ', () => {
  const utc = resolveLocalDateWindowUtc('2027-01-10', 'UTC');
  assert.equal(utc.startUtc, '2027-01-10T00:00:00.000Z');
  assert.equal(utc.endUtc, '2027-01-10T23:59:59.999Z');
  assert.equal(utc.fallbackApplied, false);

  // Asia/Tokyo is UTC+9 -> 2027-01-10 00:00 JST = 2027-01-09 15:00 UTC (date boundary crossing!)
  const tokyo = resolveLocalDateWindowUtc('2027-01-10', 'Asia/Tokyo');
  assert.equal(tokyo.startUtc, '2027-01-09T15:00:00.000Z');
  assert.equal(tokyo.endUtc, '2027-01-10T14:59:59.999Z');
  assert.equal(tokyo.timezoneUsed, 'Asia/Tokyo');

  // America/New_York winter (EST = UTC-5) vs summer (EDT = UTC-4)
  const nyWinter = resolveLocalDateWindowUtc('2027-01-15', 'America/New_York');
  assert.equal(nyWinter.startUtc, '2027-01-15T05:00:00.000Z');
  assert.equal(nyWinter.endUtc, '2027-01-16T04:59:59.999Z');

  const nySummer = resolveLocalDateWindowUtc('2027-07-15', 'America/New_York');
  assert.equal(nySummer.startUtc, '2027-07-15T04:00:00.000Z');
  assert.equal(nySummer.endUtc, '2027-07-16T03:59:59.999Z');

  // DST transition day (2027-03-14 spring forward in America/New_York: 23-hour day!)
  const nyDst = resolveLocalDateWindowUtc('2027-03-14', 'America/New_York');
  assert.equal(nyDst.startUtc, '2027-03-14T05:00:00.000Z');
  assert.equal(nyDst.endUtc, '2027-03-15T03:59:59.999Z');

  const missingTz = resolveLocalDateWindowUtc('2027-01-10', null);
  assert.equal(missingTz.timezoneUsed, 'UTC');
  assert.equal(missingTz.fallbackApplied, true);

  const invalidTz = resolveLocalDateWindowUtc('2027-01-10', 'Mars/Olympus_Mons');
  assert.equal(invalidTz.timezoneUsed, 'UTC');
  assert.equal(invalidTz.fallbackApplied, true);

  assert.equal(resolveLocalDateWindowUtc('2027-02-30', 'UTC'), null);
});

// ----------------------------------------------------------------------------
// F-06: Per-Round Tool-Call Deduplication Tests
// ----------------------------------------------------------------------------
test('F-06: deduplicates identical calls with different key order, clones objects, keeps 1:1 cardinality', async () => {
  assert.equal(
    canonicalizeToolKey('get_showtimes', { city: 'Lahore', limit: 5 }),
    canonicalizeToolKey('get_showtimes', { limit: 5, city: 'Lahore' }),
  );
  let execCount = 0;
  const parts = [
    { functionCall: { name: 'list_cinemas', args: { city: 'Lahore', limit: 5 } }, thoughtSignature: 'ts-1' },
    { functionCall: { name: 'list_cinemas', args: { limit: 5, city: 'Lahore' } } },
    { functionCall: { name: 'list_cinemas', args: { city: 'Tokyo', limit: 5 } } },
    { functionCall: { name: 'get_showtimes', args: { city: 'Lahore', limit: 5 } } },
  ];
  const responses = await executeToolCallsForRound(parts, async (name, args) => {
    execCount += 1;
    return { ok: true, name, items: [{ city: args.city }] };
  });

  // 3 unique calls executed; 1 duplicate reused
  assert.equal(execCount, 3);
  assert.equal(responses.length, 4);
  assert.equal(responses[1].functionResponse.response.result.reused_from_same_round, true);
  // Mutating response[0] must NOT mutate response[1]
  responses[0].functionResponse.response.result.items[0].city = 'MUTATED';
  assert.equal(responses[1].functionResponse.response.result.items[0].city, 'Lahore');
  assert.equal(parts[0].thoughtSignature, 'ts-1');
});

test('F-06: duplicate of already-executed call reuses result even after cap, unexecuted excess still errors', async () => {
  let execCount = 0;
  const parts = [
    { functionCall: { name: 'search_titles', args: { query: '1' } } },
    { functionCall: { name: 'search_titles', args: { query: '2' } } },
    { functionCall: { name: 'search_titles', args: { query: '3' } } },
    { functionCall: { name: 'search_titles', args: { query: '4' } } },
    { functionCall: { name: 'search_titles', args: { query: '1' } } }, // dup of executed call
    { functionCall: { name: 'search_titles', args: { query: '5' } } }, // new call past cap
  ];
  const responses = await executeToolCallsForRound(parts, async (_n, args) => {
    execCount += 1;
    return { ok: true, q: args.query };
  });
  assert.equal(execCount, 4);
  assert.equal(responses.length, 6);
  assert.equal(responses[4].functionResponse.response.result.ok, true);
  assert.equal(responses[4].functionResponse.response.result.reused_from_same_round, true);
  assert.equal(responses[5].functionResponse.response.result.ok, false);
  assert.match(responses[5].functionResponse.response.result.error, /limit/i);
});

// ----------------------------------------------------------------------------
// F-07: Shared Total Request Deadline Tests
// ----------------------------------------------------------------------------
test('F-07: runGeminiToolLoop enforces one shared deadline and never resets budget between rounds', async () => {
  let clock = 1_000;
  const budgets = [];
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'hi' }] }],
    deadlineMs: 29_000, // 28s total
    now: () => clock,
    callModel: async (_c, remainingMs) => {
      budgets.push(remainingMs);
      clock += 10_000;
      if (budgets.length === 1) {
        return { ok: true, status: 200, parts: [{ functionCall: { name: 'list_cinemas', args: {} } }] };
      }
      return { ok: true, status: 200, parts: [{ text: 'Done!' }] };
    },
    executeRound: async () => {
      clock += 5_000;
      return [{ functionResponse: { name: 'list_cinemas', response: { result: { ok: true } } } }];
    },
  });
  assert.equal(res.ok, true);
  assert.equal(res.finalText, 'Done!');
  assert.deepEqual(budgets, [28_000, 13_000]);
  assert.equal(getRemainingBudgetMs(29_000, 30_000), 0);
});

test('F-07: stops with 504 when deadline is exhausted before first call or after a tool round', async () => {
  const firstExpired = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'hi' }] }],
    deadlineMs: 1_500,
    now: () => 1_000, // only 500ms left < MIN_GEMINI_CALL_TIMEOUT_MS
    callModel: async () => {
      throw new Error('should not be called');
    },
    executeRound: async () => [],
  });
  assert.equal(firstExpired.ok, false);
  assert.equal(firstExpired.status, 504);
  assert.equal(firstExpired.code, 'REQUEST_DEADLINE_EXCEEDED');

  let clock = 0;
  const afterTool = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'hi' }] }],
    deadlineMs: 10_000,
    now: () => clock,
    callModel: async () => {
      clock += 9_500; // 500ms left right after first Gemini call
      return { ok: true, status: 200, parts: [{ functionCall: { name: 'list_cinemas', args: {} } }] };
    },
    executeRound: async () => {
      throw new Error('should not execute tool after deadline exhausted');
    },
  });
  assert.equal(afterTool.ok, false);
  assert.equal(afterTool.status, 504);
  assert.equal(afterTool.code, 'REQUEST_DEADLINE_EXCEEDED');
});

test('F-07: propagates timeout from first Gemini request cleanly', async () => {
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'hi' }] }],
    deadlineMs: Date.now() + 20_000,
    callModel: async () => ({
      ok: false,
      status: 504,
      errorCode: 'GEMINI_TIMEOUT',
      errorMessage: 'The AI request timed out. Please try again.',
    }),
    executeRound: async () => [],
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 504);
  assert.equal(res.code, 'GEMINI_TIMEOUT');
});

test('F-07: callGemini passes AbortSignal and clears timeout on success and abort', async () => {
  const originalFetch = globalThis.fetch;
  const originalClearTimeout = globalThis.clearTimeout;
  let clearedCount = 0;
  globalThis.clearTimeout = (id) => {
    clearedCount += 1;
    return originalClearTimeout(id);
  };

  try {
    let seenSignal = null;
    globalThis.fetch = async (_url, init) => {
      seenSignal = init?.signal ?? null;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const okRes = await callGemini('test-key', 'test-model', [{ role: 'user', parts: [{ text: 'hi' }] }], 5_000);
    assert.equal(okRes.ok, true);
    assert.ok(seenSignal instanceof AbortSignal);
    assert.equal(clearedCount, 1);

    let abortFired = false;
    globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        abortFired = true;
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      });
    });
    const abortRes = await callGemini('test-key', 'test-model', [{ role: 'user', parts: [{ text: 'hi' }] }], 15);
    assert.equal(abortRes.ok, false);
    assert.equal(abortRes.status, 504);
    assert.equal(abortRes.errorCode, 'GEMINI_TIMEOUT');
    assert.equal(abortFired, true);
    assert.equal(clearedCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

// ----------------------------------------------------------------------------
// F-08: Upcoming Event Semantics Tests
// ----------------------------------------------------------------------------
test('F-08: classifies event_label vs episode_label accurately and surfaces is_demo_venue', () => {
  assert.deepEqual(classifyUpcomingScreening({ event_label: 'Premiere' }), {
    entry_type: 'special_event',
    is_special_event: true,
    event_source: 'showtimes.event_label',
    event_is_dedicated_entity: false,
  });
  assert.deepEqual(classifyUpcomingScreening({ episode_label: 'S1 Finale' }), {
    entry_type: 'episodic_screening',
    is_special_event: false,
    event_source: 'showtimes.episode_label',
    event_is_dedicated_entity: false,
  });
  assert.deepEqual(classifyUpcomingScreening({ event_label: 'Gala', episode_label: 'S1 E1' }), {
    entry_type: 'special_event',
    is_special_event: true,
    event_source: 'showtimes.event_label',
    event_is_dedicated_entity: false,
  });
  assert.deepEqual(classifyUpcomingScreening({ event_label: null, episode_label: null }), {
    entry_type: 'movie_showtime',
    is_special_event: false,
    event_source: 'showtimes',
    event_is_dedicated_entity: false,
  });
});

test('F-08: execGetUpcomingEvents separates special_event vs episodic_screening and preserves demo flag', async () => {
  const client = createMockSupabase({
    tables: {
      showtimes: [
        {
          id: '22222222-2222-2222-2222-222222222222',
          starts_at: '2027-01-10T14:00:00Z',
          status: 'scheduled',
          currency_code: 'USD',
          base_price_minor: 1500,
          event_label: null,
          episode_label: 'Special Episode',
          movie: { title: 'Show A', slug: 'show-a', content_type: 'tv_show' },
          hall: { name: 'Hall 1', cinema: { name: 'Demo AMC', slug: 'demo-amc', timezone: 'America/New_York', currency_code: 'USD', is_demo_venue: true, city_ref: { name: 'New York' }, country: { name: 'USA', currency: { minor_unit_exponent: 2 } } } },
        },
        {
          id: '33333333-3333-3333-3333-333333333333',
          starts_at: '2027-01-11T14:00:00Z',
          status: 'scheduled',
          currency_code: 'GBP',
          base_price_minor: 1800,
          event_label: 'Opening Night Premiere',
          episode_label: null,
          movie: { title: 'Film B', slug: 'film-b', content_type: 'movie' },
          hall: { name: 'Hall 2', cinema: { name: 'Real Odeon', slug: 'real-odeon', timezone: 'Europe/London', currency_code: 'GBP', is_demo_venue: false, city_ref: { name: 'London' }, country: { name: 'UK', currency: { minor_unit_exponent: 2 } } } },
        },
        {
          id: '44444444-4444-4444-4444-444444444444',
          starts_at: '2027-01-12T14:00:00Z',
          status: 'sold_out',
          currency_code: 'PKR',
          base_price_minor: 1500,
          event_label: 'Anime Fan Night',
          episode_label: null,
          movie: { title: 'Anime C', slug: 'anime-c', content_type: 'anime' },
          hall: { name: 'Hall 3', cinema: { name: 'Cue Cinema', slug: 'cue-cinema', timezone: null, currency_code: 'PKR', city_ref: null, country: null } },
        },
      ],
      currencies: [
        { code: 'USD', minor_unit_exponent: 2 },
        { code: 'GBP', minor_unit_exponent: 2 },
        { code: 'PKR', minor_unit_exponent: 0 },
      ],
    },
  });
  const res = await execGetUpcomingEvents({ client, userId: 'u1', cards: [] }, {});
  assert.equal(res.count, 3);
  assert.equal(res.events[0].entry_type, 'episodic_screening');
  assert.equal(res.events[0].is_special_event, false);
  assert.equal(res.events[0].event_source, 'showtimes.episode_label');
  assert.equal(res.events[0].event_is_dedicated_entity, false);
  assert.equal(res.events[0].currency_code, 'USD');
  assert.equal(res.events[0].base_price, 'USD 15.00');
  assert.equal(res.events[0].is_demo_venue, true);

  assert.equal(res.events[1].entry_type, 'special_event');
  assert.equal(res.events[1].is_special_event, true);
  assert.equal(res.events[1].event_source, 'showtimes.event_label');
  assert.equal(res.events[1].currency_code, 'GBP');
  assert.equal(res.events[1].is_demo_venue, false);

  assert.equal(res.events[2].is_demo_venue, null);
  assert.equal(res.events[2].currency_code, 'PKR');
  assert.equal(res.events[2].is_bookable, false);
  assert.equal(res.events[2].status_allows_booking, false);
  assert.equal(res.events[2].select_seats_path, null);
});

// ----------------------------------------------------------------------------
// F-09 / B2-07: Precise Booking Availability Tests
// ----------------------------------------------------------------------------
test('F-09 / B2-07: separates showtime status from verified seat inventory', () => {
  const unchecked = mapShowtimeBookingStatus('scheduled');
  assert.equal(unchecked.status_allows_booking, true);
  assert.equal(unchecked.seat_availability_verified, false);
  assert.equal(unchecked.is_bookable, false);

  const available = mapShowtimeBookingStatus('scheduled', 12);
  assert.equal(available.status_allows_booking, true);
  assert.equal(available.seat_availability_verified, true);
  assert.equal(available.available_seats_count, 12);
  assert.equal(available.is_bookable, true);

  const zeroSeats = mapShowtimeBookingStatus('scheduled', 0);
  assert.equal(zeroSeats.status_allows_booking, true);
  assert.equal(zeroSeats.seat_availability_verified, true);
  assert.equal(zeroSeats.available_seats_count, 0);
  assert.equal(zeroSeats.is_bookable, false);

  const soldOut = mapShowtimeBookingStatus('sold_out');
  assert.equal(soldOut.status_allows_booking, false);
  assert.equal(soldOut.is_bookable, false);
  assert.equal(soldOut.availability_label, 'Sold Out');

  const cancelled = mapShowtimeBookingStatus('cancelled');
  assert.equal(cancelled.status_allows_booking, false);
  assert.equal(cancelled.is_bookable, false);
  assert.equal(cancelled.availability_label, 'Cancelled');

  const missing = mapShowtimeBookingStatus(undefined);
  assert.equal(missing.status_allows_booking, false);
  assert.equal(missing.is_bookable, false);
});

test('F-09: execGetShowtimes marks sold_out card and strips select_seats_path', async () => {
  const client = createMockSupabase({
    tables: {
      showtimes: [
        {
          id: '55555555-5555-5555-5555-555555555555',
          starts_at: '2027-01-10T14:00:00Z',
          status: 'sold_out',
          currency_code: 'PKR',
          base_price_minor: 1500,
          movie: { title: 'Oppenheimer', slug: 'oppenheimer-2023', content_type: 'movie' },
          hall: { name: 'IMAX', cinema: { name: 'Cue', slug: 'cue', timezone: 'Asia/Karachi', currency_code: 'PKR', is_demo_venue: true, city_ref: { name: 'Lahore' }, country: { name: 'Pakistan' } } },
        },
        {
          id: '66666666-6666-6666-6666-666666666666',
          starts_at: '2027-01-10T17:00:00Z',
          status: 'scheduled',
          currency_code: 'PKR',
          base_price_minor: 1500,
          movie: { title: 'Dune', slug: 'dune-2021', content_type: 'movie' },
          hall: { name: 'IMAX', cinema: { name: 'Cue', slug: 'cue', timezone: 'Asia/Karachi', currency_code: 'PKR', is_demo_venue: true, city_ref: { name: 'Lahore' }, country: { name: 'Pakistan' } } },
        },
      ],
      currencies: [{ code: 'PKR', minor_unit_exponent: 0 }],
    },
  });
  const ctx = { client, userId: 'u1', cards: [] };
  const res = await execGetShowtimes(ctx, {});
  assert.equal(res.showtimes[0].is_bookable, false);
  assert.equal(res.showtimes[0].status_allows_booking, false);
  assert.equal(res.showtimes[0].availability_label, 'Sold Out');
  assert.equal(res.showtimes[0].select_seats_path, null);
  assert.equal(ctx.cards[0].meta, 'Sold Out');
  assert.equal(ctx.cards[0].href, '/movies/oppenheimer-2023');

  assert.equal(res.showtimes[1].status_allows_booking, true);
  assert.equal(res.showtimes[1].seat_availability_verified, false);
  assert.equal(res.showtimes[1].is_bookable, false);
  assert.match(ctx.cards[1].meta, /Verify Seats/);
});

// ----------------------------------------------------------------------------
// B2-01: Complete Request Deadline (createDeadlineFetch & Tool Bounds) Tests
// ----------------------------------------------------------------------------
test('B2-01: createDeadlineFetch cancels stalled auth/DB fetch, rejects when expired, and clears timers', async () => {
  const originalClearTimeout = globalThis.clearTimeout;
  let cleared = 0;
  globalThis.clearTimeout = (id) => {
    cleared += 1;
    return originalClearTimeout(id);
  };
  try {
    // 1. Successful fetch within deadline
    const okFetch = createDeadlineFetch(Date.now() + 5_000, async (_url, init) => {
      assert.ok(init.signal instanceof AbortSignal);
      return new Response('ok', { status: 200 });
    });
    const okRes = await okFetch('https://example.test/auth/v1/user');
    assert.equal(okRes.status, 200);
    assert.equal(cleared, 1);

    // 2. Stalled auth/DB fetch exceeding deadline aborts via AbortSignal
    let aborted = false;
    const slowFetch = createDeadlineFetch(Date.now() + 20, async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        aborted = true;
        reject(init.signal.reason || new DOMException('aborted', 'AbortError'));
      });
    }));
    await assert.rejects(() => slowFetch('https://example.test/auth/v1/user'), DeadlineExceededError);
    assert.equal(aborted, true);
    assert.equal(cleared, 2);

    // 3. Already-expired deadline rejects immediately without calling baseFetch
    let called = false;
    const expiredFetch = createDeadlineFetch(Date.now() - 10, async () => {
      called = true;
      return new Response('no', { status: 200 });
    });
    await assert.rejects(() => expiredFetch('https://example.test/rest/v1/showtimes'), DeadlineExceededError);
    assert.equal(called, false);
  } finally {
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test('B2-01: executeToolCallsForRound halts subsequent DB calls when deadline expires mid-round', async () => {
  let clock = 0;
  let execCount = 0;
  const parts = [
    { functionCall: { name: 'search_titles', args: { query: 'a' } } },
    { functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } },
  ];
  const responses = await executeToolCallsForRound(
    parts,
    async () => {
      execCount += 1;
      clock += 1_500; // exhausts 1_000ms budget
      return { ok: true };
    },
    4,
    1_000,
    () => clock,
  );
  assert.equal(execCount, 1);
  assert.equal(responses.length, 2);
  assert.equal(responses[0].functionResponse.response.result.ok, true);
  assert.equal(responses[1].functionResponse.response.result.ok, false);
  assert.equal(responses[1].functionResponse.response.result.code, 'REQUEST_DEADLINE_EXCEEDED');
});

// ----------------------------------------------------------------------------
// B2-02: Deterministic Timezone Resolution & Strict Date Validation Tests
// ----------------------------------------------------------------------------
test('B2-02: rejects malformed date_from / date_to and inverted date ranges', async () => {
  const client = createMockSupabase({ tables: {} });
  const ctx = { client, userId: 'u1', cards: [] };

  const badFrom = await execGetShowtimes(ctx, { date_from: '2027-02-30' });
  assert.equal(badFrom.ok, false);
  assert.equal(badFrom.code, 'INVALID_DATE');

  const badTo = await execGetShowtimes(ctx, { date_to: 'not-a-date' });
  assert.equal(badTo.ok, false);
  assert.equal(badTo.code, 'INVALID_DATE');

  const inverted = await execGetShowtimes(ctx, { date_from: '2027-03-10', date_to: '2027-03-01' });
  assert.equal(inverted.ok, false);
  assert.equal(inverted.code, 'INVALID_DATE_RANGE');

  // Zero DB queries executed for invalid date inputs
  assert.equal(client.calls.length, 0);
});

test('B2-02: resolves exact city TZ, detects ambiguous TZs, surfaces TZ lookup error, and discloses global UTC fallback', async () => {
  // 1. Exact city resolution
  const exactClient = createMockSupabase({
    tables: {
      cinemas: [
        { slug: 'toho-tokyo', timezone: 'Asia/Tokyo', city_ref: { name: 'Tokyo', timezone: 'Asia/Tokyo' }, country: { default_timezone: 'Asia/Tokyo' } },
      ],
      showtimes: [],
    },
  });
  const tokyoRes = await execGetShowtimes({ client: exactClient, userId: 'u1', cards: [] }, { city: 'Tokyo', date_from: '2027-01-10', date_to: '2027-01-10' });
  assert.equal(tokyoRes.ok, true);
  assert.equal(tokyoRes.date_filter_timezone, 'Asia/Tokyo');
  assert.equal(tokyoRes.timezone_fallback_applied, false);
  const stCall = exactClient.calls.find((c) => c.table === 'showtimes');
  assert.equal(stCall.filters.find((f) => f.op === 'gte').val, '2027-01-09T15:00:00.000Z');
  assert.equal(stCall.filters.find((f) => f.op === 'lte').val, '2027-01-10T14:59:59.999Z');

  // 2. Ambiguous multi-timezone city/substring
  const ambigClient = createMockSupabase({
    tables: {
      cinemas: [
        { slug: 'cinema-ny', timezone: 'America/New_York', city_ref: { name: 'New York', timezone: 'America/New_York' }, country: { default_timezone: 'America/New_York' } },
        { slug: 'cinema-la', timezone: 'America/Los_Angeles', city_ref: { name: 'New Castle', timezone: 'America/Los_Angeles' }, country: { default_timezone: 'America/Los_Angeles' } },
      ],
    },
  });
  const ambigRes = await execGetShowtimes({ client: ambigClient, userId: 'u1', cards: [] }, { city: 'New', date_from: '2027-01-10' });
  assert.equal(ambigRes.ok, false);
  assert.equal(ambigRes.code, 'AMBIGUOUS_TIMEZONE');
  assert.deepEqual(ambigRes.matching_timezones, ['America/Los_Angeles', 'America/New_York']);

  // 3. Timezone query error must NOT fall back silently to UTC
  const errClient = createMockSupabase({
    tables: {
      cinemas: () => ({ data: null, error: { message: 'connection failed' } }),
    },
  });
  const errRes = await execGetShowtimes({ client: errClient, userId: 'u1', cards: [] }, { city: 'Lahore', date_from: '2027-01-10' });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.code, 'TIMEZONE_LOOKUP_FAILED');

  // 4. Global search discloses UTC fallback explicitly
  const globalClient = createMockSupabase({ tables: { showtimes: [] } });
  const globalRes = await execGetShowtimes({ client: globalClient, userId: 'u1', cards: [] }, { date_from: '2027-01-10', date_to: '2027-01-10' });
  assert.equal(globalRes.ok, true);
  assert.equal(globalRes.date_filter_timezone, 'UTC');
  assert.equal(globalRes.timezone_fallback_applied, true);
  assert.match(globalRes.date_filter_scope_note, /UTC/);
});

test('B2-02: America/New_York DST fall-back (2027-11-07) yields 25-hour UTC window', () => {
  const fallBack = resolveLocalDateWindowUtc('2027-11-07', 'America/New_York');
  assert.equal(fallBack.startUtc, '2027-11-07T04:00:00.000Z');
  assert.equal(fallBack.endUtc, '2027-11-08T04:59:59.999Z');
});

// ----------------------------------------------------------------------------
// B2-03 & B2-04: Currency Override & Lookup Failure Tests
// ----------------------------------------------------------------------------
test('B2-03 & B2-04: uses row currency_code exponent on overrides and reports DB lookup failure distinctly', async () => {
  const client = createMockSupabase({
    tables: {
      showtimes: [
        {
          id: '77777777-7777-7777-7777-777777777777',
          starts_at: '2027-01-10T10:00:00Z',
          status: 'scheduled',
          currency_code: 'KRW',
          base_price_minor: 18000,
          movie: { title: 'Parasite', slug: 'parasite', content_type: 'movie' },
          hall: { name: 'Hall 1', cinema: { name: 'US Special Venue', slug: 'us-special', timezone: 'America/New_York', currency_code: 'USD', is_demo_venue: true, city_ref: { name: 'New York' }, country: { name: 'USA' } } },
        },
      ],
      currencies: [{ code: 'KRW', minor_unit_exponent: 0 }],
    },
  });
  const okShowtimes = await execGetShowtimes({ client, userId: 'u1', cards: [] }, {});
  assert.equal(okShowtimes.ok, true);
  assert.equal(okShowtimes.showtimes[0].base_price, 'KRW 18000');
  assert.equal(okShowtimes.showtimes[0].currency_code, 'KRW');

  const failingClient = createMockSupabase({
    rpcs: {
      get_showtime_seat_map: [
        { section_code: 'std', section_name: 'Standard', section_tier: 'standard', effective_state: 'available', price_minor: 1500, currency_code: 'USD', is_held_by_me: false },
      ],
    },
    tables: {
      currencies: () => ({ data: null, error: { message: 'db down' } }),
    },
  });
  const failLookup = await execSeatAvailabilitySummary(
    { client: failingClient, userId: 'u1', cards: [] },
    { showtime_id: '11111111-1111-1111-1111-111111111111' },
  );
  assert.equal(failLookup.ok, true);
  assert.equal(failLookup.currency_lookup_status, 'lookup_failed');
  assert.equal(failLookup.sections[0].price_min, 'Unavailable');
});

// ----------------------------------------------------------------------------
// B2-05: Tool Execution Failure Handling Tests
// ----------------------------------------------------------------------------
test('B2-05: catches thrown tool errors, caches safe failure for duplicates, and still runs later independent call', async () => {
  const executed = [];
  const parts = [
    { functionCall: { name: 'search_titles', args: { query: 'boom' } } },
    { functionCall: { name: 'search_titles', args: { query: 'boom' } } },
    { functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } },
    { functionCall: { name: 'get_showtimes', args: { city: 'Tokyo' } } },
    { functionCall: { name: 'get_showtimes', args: { city: 'Tokyo' } } },
  ];
  const responses = await executeToolCallsForRound(parts, async (name, args) => {
    executed.push({ name, args });
    if (name === 'search_titles') {
      throw new Error('secret internal SQL stack trace');
    }
    if (name === 'get_showtimes') {
      return { ok: false, error: 'DB unavailable' };
    }
    return { ok: true, count: 1 };
  });

  assert.equal(executed.length, 3);
  assert.equal(responses.length, 5);
  assert.equal(responses[0].functionResponse.response.result.ok, false);
  assert.equal(responses[0].functionResponse.response.result.code, 'TOOL_EXECUTION_ERROR');
  assert.doesNotMatch(responses[0].functionResponse.response.result.error, /secret internal SQL/i);

  assert.equal(responses[1].functionResponse.response.result.ok, false);
  assert.equal(responses[1].functionResponse.response.result.code, 'TOOL_EXECUTION_ERROR');
  assert.equal(responses[1].functionResponse.response.result.reused_from_same_round, true);

  assert.equal(responses[2].functionResponse.response.result.ok, true);

  assert.equal(responses[3].functionResponse.response.result.ok, false);
  assert.equal(responses[4].functionResponse.response.result.reused_from_same_round, true);
});

// ----------------------------------------------------------------------------
// B2-08: Demo Venue Tri-State Consistency Tests
// ----------------------------------------------------------------------------
test('B2-08: normalizeTriStateBoolean preserves true/false and maps missing to null across tools', async () => {
  assert.equal(normalizeTriStateBoolean(true), true);
  assert.equal(normalizeTriStateBoolean(false), false);
  assert.equal(normalizeTriStateBoolean(undefined), null);
  assert.equal(normalizeTriStateBoolean(null), null);
  assert.equal(normalizeTriStateBoolean('true'), null);

  const client = createMockSupabase({
    tables: {
      cinemas: [
        { name: 'Cinema Missing Flag', slug: 'cinema-missing', currency_code: 'USD', halls: [] },
      ],
    },
  });
  const res = await execListCinemas({ client, userId: 'u1', cards: [] }, {});
  assert.equal(res.cinemas[0].is_demo_venue, null);
});

// ----------------------------------------------------------------------------
// B2-09: Malformed Gemini JSON Error Classification Test
// ----------------------------------------------------------------------------
test('B2-09: callGemini classifies malformed JSON as GEMINI_MALFORMED_RESPONSE (not network error)', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{not valid json', {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  try {
    const res = await callGemini('test-key', 'test-model', [{ role: 'user', parts: [{ text: 'hi' }] }], 5_000);
    assert.equal(res.ok, false);
    assert.equal(res.status, 502);
    assert.equal(res.errorCode, 'GEMINI_MALFORMED_RESPONSE');
    assert.doesNotMatch(res.errorMessage, /not valid json/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ----------------------------------------------------------------------------
// TZ-01: Paginated Timezone Resolution Regression Tests
// ----------------------------------------------------------------------------
function filterCityMockRows(allRows, record) {
  const ilikeF = record.filters.find((f) => f.op === 'ilike' && f.col === 'city_ref.name');
  let matched = allRows;
  if (ilikeF) {
    const pat = ilikeF.val.toLowerCase();
    if (pat.startsWith('%') && pat.endsWith('%')) {
      const needle = pat.slice(1, -1);
      matched = allRows.filter((r) => r.city_ref.name.toLowerCase().includes(needle));
    } else {
      matched = allRows.filter((r) => r.city_ref.name.toLowerCase() === pat);
    }
  }
  const sorted = [...matched].sort((a, b) => a.slug.localeCompare(b.slug) || a.id.localeCompare(b.id));
  const { from, to } = record.range;
  return { data: sorted.slice(from, to + 1), error: null };
}

test('TZ-01: paginates past 20 matching cinemas (same timezone on row 21 succeeds)', async () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({
    id: `id-${String(i + 1).padStart(3, '0')}`,
    slug: `cinema-${String(i + 1).padStart(2, '0')}`,
    timezone: 'America/New_York',
    city_ref: { name: 'New York', timezone: 'America/New_York' },
    country: { default_timezone: 'America/New_York' },
  }));
  const client = createMockSupabase({
    tables: {
      cinemas: (record) => filterCityMockRows(rows, record),
      showtimes: [],
    },
  });
  const res = await execGetShowtimes({ client, userId: 'u1', cards: [] }, { city: 'New York', date_from: '2027-01-10' });
  assert.equal(res.ok, true);
  assert.equal(res.date_filter_timezone, 'America/New_York');
  assert.equal(res.timezone_fallback_applied, false);
  const tzCalls = client.calls.filter((c) => c.table === 'cinemas');
  assert.equal(tzCalls.length, 2);
  assert.deepEqual(tzCalls.map((c) => c.range), [{ from: 0, to: 19 }, { from: 20, to: 39 }]);
  assert.deepEqual(tzCalls[0].orders.map((o) => o.col), ['slug', 'id']);
});

test('TZ-01: detects second timezone on row 21 and returns AMBIGUOUS_TIMEZONE', async () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({
    id: `id-${String(i + 1).padStart(3, '0')}`,
    slug: `cinema-${String(i + 1).padStart(2, '0')}`,
    timezone: i === 20 ? 'America/Los_Angeles' : 'America/New_York',
    city_ref: { name: 'Springfield', timezone: i === 20 ? 'America/Los_Angeles' : 'America/New_York' },
    country: { default_timezone: 'America/New_York' },
  }));
  const client = createMockSupabase({
    tables: {
      cinemas: (record) => filterCityMockRows(rows, record),
      showtimes: [],
    },
  });
  const res = await execGetShowtimes({ client, userId: 'u1', cards: [] }, { city: 'Springfield', date_from: '2027-01-10' });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'AMBIGUOUS_TIMEZONE');
  assert.deepEqual(res.matching_timezones, ['America/Los_Angeles', 'America/New_York']);
});

test('TZ-01: finds exact city match beyond 20 partial matches without hiding behind partials', async () => {
  const rows = [
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `p-${String(i + 1).padStart(3, '0')}`,
      slug: `a-partial-${String(i + 1).padStart(2, '0')}`,
      timezone: 'Europe/London',
      city_ref: { name: 'Yorkshire', timezone: 'Europe/London' },
      country: { default_timezone: 'Europe/London' },
    })),
    {
      id: 'exact-21',
      slug: 'z-york-cinema',
      timezone: 'America/Toronto',
      city_ref: { name: 'York', timezone: 'America/Toronto' },
      country: { default_timezone: 'America/Toronto' },
    },
  ];
  const client = createMockSupabase({
    tables: {
      cinemas: (record) => filterCityMockRows(rows, record),
      showtimes: [],
    },
  });
  const res = await execGetShowtimes({ client, userId: 'u1', cards: [] }, { city: 'York', date_from: '2027-01-10' });
  assert.equal(res.ok, true);
  assert.equal(res.date_filter_timezone, 'America/Toronto');
  assert.equal(res.timezone_fallback_applied, false);
});

test('TZ-01: stops safely on deadline expiration during pagination and never returns empty success', async () => {
  let clock = 0;
  const rows = Array.from({ length: 25 }, (_, i) => ({
    id: `id-${i}`,
    slug: `cinema-${String(i).padStart(2, '0')}`,
    timezone: 'America/New_York',
    city_ref: { name: 'Metro', timezone: 'America/New_York' },
    country: { default_timezone: 'America/New_York' },
  }));
  const client = createMockSupabase({
    tables: {
      cinemas: (record) => {
        clock += 600; // page 1 succeeds at t=600, page 2 fails budget check at t=600 >= 500
        return filterCityMockRows(rows, record);
      },
    },
  });
  const res = await execGetShowtimes(
    { client, userId: 'u1', cards: [], deadlineMs: 500, now: () => clock },
    { city: 'Metro', date_from: '2027-01-10' },
  );
  assert.equal(res.ok, false);
  assert.equal(res.code, 'REQUEST_DEADLINE_EXCEEDED');
  assert.equal(res.showtimes, undefined);
});

test('TZ-01: exceeding safety page cap returns TIMEZONE_RESOLUTION_INCOMPLETE (never empty success)', async () => {
  const rows = Array.from({ length: 501 }, (_, i) => ({
    id: `id-${String(i + 1).padStart(4, '0')}`,
    slug: `cinema-${String(i + 1).padStart(4, '0')}`,
    timezone: 'America/New_York',
    city_ref: { name: 'MegaCity', timezone: 'America/New_York' },
    country: { default_timezone: 'America/New_York' },
  }));
  const client = createMockSupabase({
    tables: {
      cinemas: (record) => filterCityMockRows(rows, record),
    },
  });
  const res = await execGetShowtimes({ client, userId: 'u1', cards: [] }, { city: 'MegaCity', date_from: '2027-01-10' });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'TIMEZONE_RESOLUTION_INCOMPLETE');
});

// ----------------------------------------------------------------------------
// DL-01: Request.signal & init.signal Composition Regression Tests
// ----------------------------------------------------------------------------
test('DL-01: preserves Request.signal, init.signal, both signals, pre-abort short-circuit, and listener cleanup', async () => {
  const originalClearTimeout = globalThis.clearTimeout;
  let clearedTimers = 0;
  globalThis.clearTimeout = (id) => {
    clearedTimers += 1;
    return originalClearTimeout(id);
  };

  function trackSignalListeners(sig) {
    const origAdd = sig.addEventListener.bind(sig);
    const origRem = sig.removeEventListener.bind(sig);
    let added = 0;
    let removed = 0;
    sig.addEventListener = (...args) => {
      added += 1;
      return origAdd(...args);
    };
    sig.removeEventListener = (...args) => {
      removed += 1;
      return origRem(...args);
    };
    return { getCounts: () => ({ added, removed }) };
  }

  try {
    // 1. Pre-aborted Request.signal must NEVER invoke baseFetch
    let called = false;
    const preReqAc = new AbortController();
    preReqAc.abort(new Error('req pre-aborted'));
    const preReq = new Request('https://example.test/a', { signal: preReqAc.signal });
    const dfPreReq = createDeadlineFetch(Date.now() + 5_000, async () => {
      called = true;
      return new Response('no', { status: 200 });
    });
    await assert.rejects(() => dfPreReq(preReq), /req pre-aborted/);
    assert.equal(called, false);

    // 2. Pre-aborted init.signal must NEVER invoke baseFetch
    const preInitAc = new AbortController();
    preInitAc.abort(new Error('init pre-aborted'));
    const dfPreInit = createDeadlineFetch(Date.now() + 5_000, async () => {
      called = true;
      return new Response('no', { status: 200 });
    });
    await assert.rejects(() => dfPreInit('https://example.test/b', { signal: preInitAc.signal }), /init pre-aborted/);
    assert.equal(called, false);

    // 3. Active Request.signal aborts underlying fetch & cleans up listener + timer
    const reqAc = new AbortController();
    const activeReq = new Request('https://example.test/c', { signal: reqAc.signal });
    const reqTracker = trackSignalListeners(activeReq.signal);
    const dfReq = createDeadlineFetch(Date.now() + 5_000, async (_input, init) => new Promise((_res, rej) => {
      init.signal.addEventListener('abort', () => rej(init.signal.reason));
      setTimeout(() => reqAc.abort(new Error('request aborted')), 10);
    }));
    await assert.rejects(() => dfReq(activeReq), /request aborted/);
    assert.equal(reqTracker.getCounts().added, 1);
    assert.equal(reqTracker.getCounts().removed, 1);

    // 4. Active init.signal aborts underlying fetch & cleans up
    const initAc = new AbortController();
    const initTracker = trackSignalListeners(initAc.signal);
    const dfInit = createDeadlineFetch(Date.now() + 5_000, async (_input, init) => new Promise((_res, rej) => {
      init.signal.addEventListener('abort', () => rej(init.signal.reason));
      setTimeout(() => initAc.abort(new Error('init aborted')), 10);
    }));
    await assert.rejects(() => dfInit('https://example.test/d', { signal: initAc.signal }), /init aborted/);
    assert.equal(initTracker.getCounts().added, 1);
    assert.equal(initTracker.getCounts().removed, 1);

    // 5. Both Request.signal and init.signal composed; success cleans up BOTH listeners and timer
    const bothReqAc = new AbortController();
    const bothInitAc = new AbortController();
    const bothReq = new Request('https://example.test/e', { signal: bothReqAc.signal });
    const bothReqTracker = trackSignalListeners(bothReq.signal);
    const bothInitTracker = trackSignalListeners(bothInitAc.signal);
    const dfBoth = createDeadlineFetch(Date.now() + 5_000, async () => new Response('ok', { status: 200 }));
    const okRes = await dfBoth(bothReq, { signal: bothInitAc.signal });
    assert.equal(okRes.status, 200);
    assert.equal(bothReqTracker.getCounts().added, 1);
    assert.equal(bothReqTracker.getCounts().removed, 1);
    assert.equal(bothInitTracker.getCounts().added, 1);
    assert.equal(bothInitTracker.getCounts().removed, 1);

    // 6. Both signals present, failure cleans up BOTH listeners and timer
    const failReqAc = new AbortController();
    const failInitAc = new AbortController();
    const failReq = new Request('https://example.test/f', { signal: failReqAc.signal });
    const failReqTracker = trackSignalListeners(failReq.signal);
    const failInitTracker = trackSignalListeners(failInitAc.signal);
    const dfFail = createDeadlineFetch(Date.now() + 5_000, async () => {
      throw new Error('network down');
    });
    await assert.rejects(() => dfFail(failReq, { signal: failInitAc.signal }), /network down/);
    assert.equal(failReqTracker.getCounts().added, 1);
    assert.equal(failReqTracker.getCounts().removed, 1);
    assert.equal(failInitTracker.getCounts().added, 1);
    assert.equal(failInitTracker.getCounts().removed, 1);
    assert.equal(clearedTimers, 4);
  } finally {
    globalThis.clearTimeout = originalClearTimeout;
  }
});

// ----------------------------------------------------------------------------
// DL-02: Gemini AbortError Classification Regression Tests
// ----------------------------------------------------------------------------
test('DL-02: callGemini classifies DOMException AbortError, plain Error AbortError, network error, and DeadlineExceededError', async () => {
  const originalFetch = globalThis.fetch;
  try {
    // 1. DOMException AbortError -> GEMINI_TIMEOUT
    globalThis.fetch = async () => {
      throw new DOMException('aborted', 'AbortError');
    };
    const r1 = await callGemini('secret-key', 'model-x', [{ role: 'user', parts: [{ text: 'hi' }] }], 5_000);
    assert.equal(r1.ok, false);
    assert.equal(r1.status, 504);
    assert.equal(r1.errorCode, 'GEMINI_TIMEOUT');
    assert.doesNotMatch(r1.errorMessage, /secret-key/);

    // 2. Plain Error with name='AbortError' -> GEMINI_TIMEOUT
    globalThis.fetch = async () => {
      const e = new Error('plain abort');
      e.name = 'AbortError';
      throw e;
    };
    const r2 = await callGemini('secret-key', 'model-x', [{ role: 'user', parts: [{ text: 'hi' }] }], 5_000);
    assert.equal(r2.ok, false);
    assert.equal(r2.status, 504);
    assert.equal(r2.errorCode, 'GEMINI_TIMEOUT');

    // 3. Genuine network failure -> GEMINI_NETWORK_ERROR
    globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const r3 = await callGemini('secret-key', 'model-x', [{ role: 'user', parts: [{ text: 'hi' }] }], 5_000);
    assert.equal(r3.ok, false);
    assert.equal(r3.status, 502);
    assert.equal(r3.errorCode, 'GEMINI_NETWORK_ERROR');

    // 4. DeadlineExceededError -> REQUEST_DEADLINE_EXCEEDED
    globalThis.fetch = async () => {
      throw new DeadlineExceededError();
    };
    const r4 = await callGemini('secret-key', 'model-x', [{ role: 'user', parts: [{ text: 'hi' }] }], 5_000);
    assert.equal(r4.ok, false);
    assert.equal(r4.status, 504);
    assert.equal(r4.errorCode, 'REQUEST_DEADLINE_EXCEEDED');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ----------------------------------------------------------------------------
// Phase 3D: Free-Tier Privacy Hardening Regression Tests
// ----------------------------------------------------------------------------
test('3D: get_my_bookings is completely removed from declarations, allowlist, and dispatch', async () => {
  const declaredNames = GEMINI_TOOL_DECLARATIONS.flatMap((t) => t.functionDeclarations.map((d) => d.name));
  assert.deepEqual(declaredNames.sort(), [
    'get_seat_availability_summary',
    'get_showtimes',
    'get_upcoming_events',
    'list_cinemas',
    'search_titles',
  ]);
  assert.equal(declaredNames.includes('get_my_bookings'), false);
  assert.equal(ALLOWED_TOOL_NAMES.has('get_my_bookings'), false);
  assert.equal(ALLOWED_TOOL_NAMES.size, 5);

  let called = false;
  const roundRes = await executeToolCallsForRound(
    [{ functionCall: { name: 'get_my_bookings', args: { limit: 5 } } }],
    async () => {
      called = true;
      return { ok: true };
    },
  );
  assert.equal(called, false);
  assert.equal(roundRes.length, 1);
  assert.equal(roundRes[0].functionResponse.response.result.ok, false);
  assert.match(roundRes[0].functionResponse.response.result.error, /unknown|disallowed/i);

  const client = createMockSupabase({ tables: {} });
  const directRes = await runReadOnlyTool({ client, userId: 'u1', cards: [] }, 'get_my_bookings', {});
  assert.equal(directRes.ok, false);
  assert.match(directRes.error, /unknown|disallowed/i);
  assert.equal(client.calls.length, 0);
});

test('3D: sanitizeCurrentRouteForLlm redacts booking UUIDs, reference codes, and query strings', () => {
  const uuid = 'e19fa892-935b-4671-8223-bb0c6195eb90';
  assert.equal(sanitizeCurrentRouteForLlm(`/booking/tickets/${uuid}`), '/booking/tickets/:id');
  assert.equal(sanitizeCurrentRouteForLlm(`/booking/confirmation/${uuid}`), '/booking/confirmation/:id');
  assert.equal(sanitizeCurrentRouteForLlm(`/booking/checkout/${uuid}`), '/booking/checkout/:id');
  assert.equal(sanitizeCurrentRouteForLlm('/booking/tickets/NF-2026-560A8E'), '/booking/tickets/:id');
  assert.equal(
    sanitizeCurrentRouteForLlm(`/movies/oppenheimer-2023/seats?showtime=${uuid}`),
    '/movies/oppenheimer-2023/seats',
  );
  assert.equal(sanitizeCurrentRouteForLlm(`/movies/${uuid}`), '/movies/:id');
  assert.equal(sanitizeCurrentRouteForLlm('/theaters'), '/theaters');
  assert.equal(sanitizeCurrentRouteForLlm('/movies/dune-2021'), '/movies/dune-2021');
  assert.equal(sanitizeCurrentRouteForLlm('/my-bookings'), '/my-bookings');
  assert.equal(sanitizeCurrentRouteForLlm('https://evil.example/steal'), '');
  assert.equal(sanitizeCurrentRouteForLlm('/../../etc/passwd'), '');
  assert.equal(sanitizeCurrentRouteForLlm(null), '');
});

// ----------------------------------------------------------------------------
// Phase 4I Task 3: Consistent User Language Matching Tests
// ----------------------------------------------------------------------------
test('4I-3: English inputs stay English even with Pakistani city names', () => {
  assert.equal(detectReplyLanguageDirective('Find cinemas near Lahore'), 'english');
  assert.equal(detectReplyLanguageDirective('Show upcoming showtimes in Karachi'), 'english');
  assert.equal(detectReplyLanguageDirective('Any special screenings tonight?'), 'english');
  assert.equal(detectReplyLanguageDirective('What is the ticket price at Main Hall?'), 'english');
  assert.match(formatLanguageDirectiveNote('english'), /English only/i);
  assert.doesNotMatch(SYSTEM_INSTRUCTION, /Lahore mein konsi movies lagi hain/i);
});

test('4I-3: detects Roman Urdu, Urdu script, and Pashto accurately', () => {
  assert.equal(detectReplyLanguageDirective('Lahore mein konsi movies lagi hain?'), 'roman_urdu');
  assert.equal(detectReplyLanguageDirective('aaj ke showtimes batao'), 'roman_urdu');
  assert.equal(detectReplyLanguageDirective('mujhe tickets chahiye'), 'roman_urdu');
  assert.equal(detectReplyLanguageDirective('لاہور میں کون سی فلمیں لگی ہیں؟'), 'urdu_script');
  assert.equal(detectReplyLanguageDirective('په لاهور کې کومې فلمونه دي؟'), 'pashto');
});

test('4I-3: mixed English + Roman Urdu matches the dominant language', () => {
  assert.equal(
    detectReplyLanguageDirective('Dune ke showtimes aaj kab hain batao'),
    'roman_urdu',
  );
  assert.equal(
    detectReplyLanguageDirective('Please show available upcoming showtimes in Lahore batao'),
    'english',
  );
});

test('4I-3: explicit language-switch requests override surrounding wording', () => {
  assert.equal(
    detectReplyLanguageDirective('Lahore ke cinemas batao, reply in English'),
    'english',
  );
  assert.equal(
    detectReplyLanguageDirective('Find cinemas near Lahore, Urdu mein jawab do'),
    'roman_urdu',
  );
  assert.equal(
    detectReplyLanguageDirective('Find cinemas near Lahore, Roman Urdu mein batao'),
    'roman_urdu',
  );
  assert.equal(
    detectReplyLanguageDirective('Find cinemas near Lahore, اردو میں جواب دیں'),
    'urdu_script',
  );
  assert.equal(
    detectReplyLanguageDirective('Find cinemas, reply in Pashto'),
    'pashto',
  );
});

test('4I-3: English current message overrides prior Roman Urdu history; short follow-ups inherit', () => {
  const romanHistory = [
    { role: 'user', content: 'Lahore mein cinemas batao' },
    { role: 'model', content: 'Cue Cinema Gulberg (Demo) available hai.' },
  ];
  assert.equal(
    detectReplyLanguageDirective('Show upcoming showtimes for Dune', romanHistory),
    'english',
  );
  assert.equal(detectReplyLanguageDirective('2?', romanHistory), 'roman_urdu');
  assert.equal(detectReplyLanguageDirective('2?', []), 'english');
});

test('4I-3: tool-result loop preserves the initial language directive across rounds', async () => {
  const lang = detectReplyLanguageDirective('Find cinemas near Lahore');
  const note = formatLanguageDirectiveNote(lang);
  const seenTurns = [];
  let round = 0;

  const res = await runGeminiToolLoop({
    initialContents: [
      { role: 'user', parts: [{ text: `${note}\nFind cinemas near Lahore` }] },
    ],
    deadlineMs: Date.now() + 10_000,
    callModel: async (contents) => {
      seenTurns.push(contents.length);
      round += 1;
      if (round === 1) {
        assert.match(contents[0].parts[0].text, /Response language: English only/);
        return {
          ok: true,
          status: 200,
          parts: [{ functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } }],
        };
      }
      // After English tool JSON response is appended, initial directive remains intact
      assert.match(contents[0].parts[0].text, /Response language: English only/);
      assert.equal(contents[contents.length - 1].parts[0].functionResponse.name, 'list_cinemas');
      return {
        ok: true,
        status: 200,
        parts: [{ text: 'Here is the active cinema in Lahore: Cue Cinema Gulberg (Demo).' }],
      };
    },
    executeRound: async () => [
      {
        functionResponse: {
          name: 'list_cinemas',
          response: { result: { ok: true, count: 1, cinemas: [{ name: 'Cue Cinema Gulberg (Demo)' }] } },
        },
      },
    ],
  });

  assert.equal(res.ok, true);
  assert.deepEqual(seenTurns, [1, 3]);
  assert.match(SYSTEM_INSTRUCTION, /Never switch languages because of city/i);
  assert.match(SYSTEM_INSTRUCTION, /do not translate proper nouns/i);
});

// ============================================================================
// Lookup Resilience — Cross-round cache, grounded final synthesis, clean errors
// ============================================================================

test('Lookups: cross-round duplicate tool calls reuse cached result without hitting DB again', async () => {
  let dbCalls = 0;
  let round = 0;
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'Show cinemas in Lahore and recheck.' }] }],
    deadlineMs: Date.now() + 10_000,
    callModel: async (contents) => {
      round += 1;
      if (round === 1) {
        return {
          ok: true,
          status: 200,
          parts: [{ functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } }],
        };
      }
      if (round === 2) {
        // Identical tool call repeated with different key order or same args in next round
        return {
          ok: true,
          status: 200,
          parts: [{ functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } }],
        };
      }
      const secondResp = contents[contents.length - 1].parts[0].functionResponse.response.result;
      assert.equal(secondResp.reused_from_earlier_round, true);
      assert.equal(secondResp.cinemas[0].name, 'Cue Cinema Gulberg');
      return { ok: true, status: 200, parts: [{ text: 'Cue Cinema Gulberg is in Lahore.' }] };
    },
    executeRound: (parts, sharedCache) =>
      executeToolCallsForRound(
        parts,
        async () => {
          dbCalls += 1;
          return { ok: true, count: 1, cinemas: [{ name: 'Cue Cinema Gulberg' }] };
        },
        4,
        Date.now() + 10_000,
        Date.now,
        sharedCache,
      ),
  });

  assert.equal(res.ok, true);
  assert.equal(dbCalls, 1);
  assert.match(res.finalText, /Cue Cinema Gulberg/);
});

test('Lookups: round-limit exhaustion with usable prior tool data runs tool-free final synthesis', async () => {
  const calls = [];
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'Compare every movie and showtime across Lahore.' }] }],
    maxRounds: 2,
    deadlineMs: Date.now() + 10_000,
    callModel: async (contents, _remainingMs, options) => {
      calls.push({ disableTools: Boolean(options?.disableTools), turns: contents.length });
      if (options?.disableTools) {
        return {
          ok: true,
          status: 200,
          parts: [{ text: 'I found Cue Cinema Gulberg for Lahore. Which movie would you like showtimes for?' }],
        };
      }
      return {
        ok: true,
        status: 200,
        parts: [{ functionCall: { name: 'list_cinemas', args: { city: `Lahore-${calls.length}` } } }],
      };
    },
    executeRound: async () => [
      {
        functionResponse: {
          name: 'list_cinemas',
          response: { result: { ok: true, count: 1, cinemas: [{ name: 'Cue Cinema Gulberg' }] } },
        },
      },
    ],
  });

  assert.equal(res.ok, true);
  assert.equal(calls[calls.length - 1].disableTools, true);
  assert.match(res.finalText, /Cue Cinema Gulberg/);
});

test('Lookups: round-limit exhaustion with prior data returns honest partial fallback when synthesis fails', async () => {
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'Show everything.' }] }],
    maxRounds: 1,
    deadlineMs: Date.now() + 10_000,
    callModel: async (_contents, _remainingMs, options) => {
      if (options?.disableTools) {
        return { ok: false, status: 502, errorCode: 'GEMINI_UPSTREAM_ERROR', errorMessage: 'Upstream error' };
      }
      return {
        ok: true,
        status: 200,
        parts: [{ functionCall: { name: 'search_titles', args: { query: 'Dune' } } }],
      };
    },
    executeRound: async () => [
      {
        functionResponse: {
          name: 'search_titles',
          response: { result: { ok: true, count: 1, titles: [{ title: 'Dune' }] } },
        },
      },
    ],
  });

  assert.equal(res.ok, true);
  assert.match(res.finalText, /specific movie, cinema, city, or date/i);
  assert.doesNotMatch(res.finalText, /Upstream error|GEMINI_/i);
});

test('Lookups: broad question with zero usable tool results returns 422 TOOL_ROUND_LIMIT clarification', async () => {
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'Tell me all details everywhere.' }] }],
    maxRounds: 1,
    deadlineMs: Date.now() + 10_000,
    callModel: async () => ({
      ok: true,
      status: 200,
      parts: [{ functionCall: { name: 'search_titles', args: { query: 'a' } } }],
    }),
    executeRound: async () => [
      {
        functionResponse: {
          name: 'search_titles',
          response: { result: { ok: false, error: 'Too broad' } },
        },
      },
    ],
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 422);
  assert.equal(res.code, 'TOOL_ROUND_LIMIT');
  assert.match(res.error, /specific movie, cinema, city, or date/i);
});

test('Lookups: timeout during final synthesis surfaces 504 REQUEST_DEADLINE_EXCEEDED', async () => {
  const res = await runGeminiToolLoop({
    initialContents: [{ role: 'user', parts: [{ text: 'Find all showtimes.' }] }],
    maxRounds: 1,
    deadlineMs: Date.now() + 10_000,
    callModel: async (_contents, _remainingMs, options) => {
      if (options?.disableTools) {
        return {
          ok: false,
          status: 504,
          errorCode: 'REQUEST_DEADLINE_EXCEEDED',
          errorMessage: 'The AI request exceeded its total time budget. Please try again.',
        };
      }
      return {
        ok: true,
        status: 200,
        parts: [{ functionCall: { name: 'list_cinemas', args: { city: 'Lahore' } } }],
      };
    },
    executeRound: async () => [
      {
        functionResponse: {
          name: 'list_cinemas',
          response: { result: { ok: true, count: 1, cinemas: [{ name: 'Cue Cinema Gulberg' }] } },
        },
      },
    ],
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 504);
  assert.equal(res.code, 'REQUEST_DEADLINE_EXCEEDED');
});

test('Lookups: callGemini omits tools and adds synthesis guidance when disableTools is true', async () => {
  const origFetch = globalThis.fetch;
  let capturedBody = null;
  globalThis.fetch = async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body || '{}'));
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Grounded summary.' }] } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };
  try {
    const out = await callGemini('test-key', 'gemini-3.5-flash-lite', [{ role: 'user', parts: [{ text: 'Hi' }] }], 5000, {
      disableTools: true,
    });
    assert.equal(out.ok, true);
    assert.equal('tools' in capturedBody, false);
    assert.match(capturedBody.systemInstruction.parts[0].text, /FINAL SYNTHESIS MODE/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ============================================================================
// Upcoming Release Filtering — strict date boundary, type, missing date, empty
// ============================================================================

test('Upcoming: classifier handles upcoming movies, released movies, missing dates, and exact boundary', () => {
  const today = '2026-12-30';
  assert.equal(isUpcomingTitleRecord({ status: 'upcoming', release_date: null }, today), true);
  assert.equal(isUpcomingTitleRecord({ status: 'published', release_date: '2026-12-31' }, today), true);
  assert.equal(isUpcomingTitleRecord({ status: 'published', release_date: '2026-12-30' }, today), false);
  assert.equal(isUpcomingTitleRecord({ status: 'published', release_date: '2026-12-29' }, today), false);
  assert.equal(isUpcomingTitleRecord({ status: 'published', release_date: null }, today), false);
  assert.equal(isUpcomingTitleRecord({ status: 'archived', release_date: '2027-05-01' }, today), false);
  assert.equal(isUpcomingTitleRecord({ status: 'draft', release_date: '2027-05-01' }, today), false);
});

test('Upcoming: search_titles filters upcoming movies only and excludes anime, series, and released titles', async () => {
  const today = '2026-12-30';
  const rows = [
    { id: '1', slug: 'future-film', title: 'Future Film', content_type: 'movie', status: 'published', release_date: '2027-02-14', release_year: 2027, language: 'English', cinema_available: false, movie_genres: [] },
    { id: '2', slug: 'tba-movie', title: 'TBA Upcoming Movie', content_type: 'movie', status: 'upcoming', release_date: null, release_year: 2027, language: 'English', cinema_available: false, movie_genres: [] },
    { id: '3', slug: 'today-movie', title: 'Released Today', content_type: 'movie', status: 'published', release_date: '2026-12-30', release_year: 2026, language: 'English', cinema_available: true, movie_genres: [] },
    { id: '4', slug: 'past-movie', title: 'Already Out', content_type: 'movie', status: 'published', release_date: '2026-12-01', release_year: 2026, language: 'English', cinema_available: true, movie_genres: [] },
    { id: '5', slug: 'future-anime', title: 'Future Anime', content_type: 'anime', status: 'upcoming', release_date: null, release_year: 2027, language: 'Japanese', cinema_available: false, movie_genres: [] },
    { id: '6', slug: 'future-series', title: 'From NEET to Peak', content_type: 'web_series', status: 'upcoming', release_date: null, release_year: 2027, language: 'Hindi', cinema_available: false, movie_genres: [] },
  ];
  const ops = [];
  const mockClient = {
    from: () => {
      const chain = {
        select: () => chain,
        in: (col, vals) => { ops.push(['in', col, vals]); return chain; },
        or: (expr) => { ops.push(['or', expr]); return chain; },
        eq: (col, val) => { ops.push(['eq', col, val]); return chain; },
        ilike: () => chain,
        order: () => chain,
        limit: () => chain,
        then: (resolve) => {
          const typeFilter = ops.find((o) => o[0] === 'eq' && o[1] === 'content_type')?.[2];
          const data = typeFilter ? rows.filter((r) => r.content_type === typeFilter) : rows;
          resolve({ data, error: null });
        },
      };
      return chain;
    },
  };

  const ctx = { client: mockClient, userId: 'u1', cards: [], deadlineMs: Date.now() + 5000 };
  const out = await execSearchTitles(ctx, { content_type: 'movie', upcoming_only: true }, today);

  assert.equal(out.ok, true);
  assert.equal(out.upcoming_only, true);
  assert.equal(out.as_of_date, today);
  assert.deepEqual(out.titles.map((t) => t.title), ['Future Film', 'TBA Upcoming Movie']);
  assert.equal(out.titles[0].release_date, '2027-02-14');
  assert.equal(out.titles[1].release_date, null);
  assert.equal(ctx.cards.every((c) => c.meta === 'Coming Soon'), true);
  assert.ok(ops.some((o) => o[0] === 'or' && o[1] === `status.eq.upcoming,release_date.gt.${today}`));
  assert.ok(ops.some((o) => o[0] === 'eq' && o[1] === 'content_type' && o[2] === 'movie'));
});

test('Upcoming: empty upcoming movie result returns count 0 with honest note (never substitutes released titles)', async () => {
  const today = '2026-12-30';
  const mockClient = {
    from: () => {
      const chain = {
        select: () => chain,
        in: () => chain,
        or: () => chain,
        eq: () => chain,
        ilike: () => chain,
        order: () => chain,
        limit: () => chain,
        then: (resolve) => resolve({
          data: [
            { id: '1', slug: 'old-movie', title: 'Old Movie', content_type: 'movie', status: 'published', release_date: '2025-05-01', release_year: 2025, movie_genres: [] },
            { id: '2', slug: 'nodate-movie', title: 'No Date Movie', content_type: 'movie', status: 'published', release_date: null, release_year: 2026, movie_genres: [] },
          ],
          error: null,
        }),
      };
      return chain;
    },
  };

  const ctx = { client: mockClient, userId: 'u1', cards: [], deadlineMs: Date.now() + 5000 };
  const out = await execSearchTitles(ctx, { content_type: 'movie', upcoming_only: true }, today);

  assert.equal(out.ok, true);
  assert.equal(out.count, 0);
  assert.deepEqual(out.titles, []);
  assert.equal(ctx.cards.length, 0);
  assert.match(out.note, /No upcoming movie releases are currently listed/i);
});

test('Upcoming: search_titles declaration exposes upcoming_only and SYSTEM_INSTRUCTION documents it', () => {
  const decl = GEMINI_TOOL_DECLARATIONS[0].functionDeclarations.find((d) => d.name === 'search_titles');
  assert.ok(decl);
  assert.ok(decl.parameters.properties.upcoming_only);
  assert.match(SYSTEM_INSTRUCTION, /upcoming_only=true/);
});

test('Speed: buildGenerationConfigForModel disables thinking only on supported flash models', () => {
  const g25 = buildGenerationConfigForModel('gemini-2.5-flash');
  assert.equal(g25.maxOutputTokens, 550);
  assert.deepEqual(g25.thinkingConfig, { thinkingBudget: 0 });

  const g25Lite = buildGenerationConfigForModel('gemini-2.5-flash-lite-preview-06-17');
  assert.deepEqual(g25Lite.thinkingConfig, { thinkingBudget: 0 });

  const g3Flash = buildGenerationConfigForModel('gemini-3-flash-preview');
  assert.deepEqual(g3Flash.thinkingConfig, { thinkingLevel: 'minimal' });

  const g20 = buildGenerationConfigForModel('gemini-2.0-flash');
  assert.equal('thinkingConfig' in g20, false);

  const g25Pro = buildGenerationConfigForModel('gemini-2.5-pro');
  assert.equal('thinkingConfig' in g25Pro, false);
});
