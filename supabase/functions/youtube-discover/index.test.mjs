import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.join(__dirname, 'index.ts');

const rawSource = fs.readFileSync(indexPath, 'utf8');
const testableSource = rawSource
  .replace(
    /^import\s+\{\s*createClient[^;]+;\s*$/m,
    'type SupabaseClient = unknown; const createClient = () => { throw new Error("stub"); };',
  )
  .replace(/if\s*\(\s*typeof\s+Deno\s*!==\s*'undefined'[\s\S]*$/m, '');

const tmpFile = path.join(os.tmpdir(), `netflix-yt-discover-${process.pid}-${Date.now()}.ts`);
fs.writeFileSync(tmpFile, testableSource, 'utf8');
let mod;
try {
  mod = await import(pathToFileURL(tmpFile).href);
} finally {
  try { fs.unlinkSync(tmpFile); } catch { /* ignore cleanup errors */ }
}

const {
  DEFAULT_MAX_RESULTS,
  MAX_RESULTS_LIMIT,
  authorizeAdminCaller,
  clampMaxResults,
  classifyDetailStatus,
  runYouTubeDiscovery,
  sanitizePageToken,
  sanitizeSearchQuery,
} = mod;

test('sanitizeSearchQuery validates, trims, strips control chars, and enforces length', () => {
  assert.deepEqual(sanitizeSearchQuery('  Inception\n\ttrailer  '), { ok: true, query: 'Inception trailer' });
  assert.equal(sanitizeSearchQuery('').ok, false);
  assert.equal(sanitizeSearchQuery('a').ok, false);
  assert.equal(sanitizeSearchQuery('!!!???').ok, false);
  assert.equal(sanitizeSearchQuery('x'.repeat(121)).ok, false);
  assert.equal(sanitizeSearchQuery(null).ok, false);
});

test('clampMaxResults and sanitizePageToken bound query parameters strictly', () => {
  assert.equal(clampMaxResults(undefined), DEFAULT_MAX_RESULTS);
  assert.equal(clampMaxResults(-5), 1);
  assert.equal(clampMaxResults(99), MAX_RESULTS_LIMIT);
  assert.equal(clampMaxResults(8), 8);
  assert.equal(sanitizePageToken('CAoQAA'), 'CAoQAA');
  assert.equal(sanitizePageToken('bad token!'), null);
  assert.equal(sanitizePageToken(''), null);
});

test('authorizeAdminCaller enforces 401 unauthenticated and 403 non-admin before API calls', async () => {
  const unauth = await authorizeAdminCaller({
    auth: { getUser: async () => ({ data: { user: null }, error: { message: 'no user' } }) },
    rpc: async () => ({ data: true, error: null }),
  });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.status, 401);

  const nonAdmin = await authorizeAdminCaller({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
    rpc: async () => ({ data: false, error: null }),
  });
  assert.equal(nonAdmin.ok, false);
  assert.equal(nonAdmin.status, 403);
  assert.equal(nonAdmin.code, 'ADMIN_REQUIRED');

  const admin = await authorizeAdminCaller({
    auth: { getUser: async () => ({ data: { user: { id: 'a1' } }, error: null }) },
    rpc: async () => ({ data: true, error: null }),
  });
  assert.equal(admin.ok, true);
  assert.equal(admin.userId, 'a1');
});

test('runYouTubeDiscovery sends key via header, enriches with videos.list, caches repeated queries, and never auto-marks Official', async () => {
  const calls = [];
  const cache = new Map();
  const fakeFetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers || {} });
    assert.equal(String(url).includes('key='), false, 'API key must NEVER appear in query string');
    assert.equal(init?.headers?.['x-goog-api-key'], 'test-secret-key');

    if (String(url).includes('/youtube/v3/search?')) {
      return new Response(
        JSON.stringify({
          nextPageToken: 'CBQQAA',
          pageInfo: { totalResults: 120 },
          items: [
            {
              id: { kind: 'youtube#video', videoId: 'EOwTdTZA8D8' },
              snippet: {
                title: '28 Years Later Official Trailer',
                description: 'Search snippet desc',
                channelId: 'ch1',
                channelTitle: 'Sony Pictures Entertainment',
                publishedAt: '2026-01-10T12:00:00Z',
                thumbnails: { high: { url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/hqdefault.jpg' } },
              },
            },
            {
              id: { kind: 'youtube#video', videoId: 'not-valid' },
              snippet: { title: 'Invalid ID' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        items: [
          {
            id: 'EOwTdTZA8D8',
            snippet: {
              title: '28 Years Later Official Trailer',
              channelId: 'ch1',
              channelTitle: 'Sony Pictures Entertainment',
            },
            status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true },
            contentDetails: {
              duration: 'PT2M25S',
              regionRestriction: { blocked: ['RU'] },
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const first = await runYouTubeDiscovery({
    query: '28 Years Later trailer',
    maxResults: 6,
    apiKey: 'test-secret-key',
    fetchImpl: fakeFetch,
    cache,
    nowMs: 1_000_000,
  });

  assert.equal(first.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(first.body.cached, false);
  assert.equal(first.body.api_calls_made, 2);
  assert.equal(first.body.quota_units_estimated, 101);
  assert.equal(first.body.next_page_token, 'CBQQAA');
  assert.equal(first.body.results.length, 1);
  assert.equal(first.body.results[0].duration_iso, 'PT2M25S');
  assert.equal(first.body.results[0].suggested_embed_status, 'embeddable');
  assert.equal(first.body.results[0].official_verified, false);
  assert.deepEqual(first.body.results[0].region_restriction, { blocked: ['RU'] });

  // Repeat identical query -> served strictly from cache with zero API calls
  const second = await runYouTubeDiscovery({
    query: '  28 years later trailer ',
    maxResults: 6,
    apiKey: 'test-secret-key',
    fetchImpl: fakeFetch,
    cache,
    nowMs: 1_005_000,
  });
  assert.equal(second.ok, true);
  assert.equal(calls.length, 2, 'must reuse cache instead of burning 100 units again');
  assert.equal(second.body.cached, true);
  assert.equal(second.body.api_calls_made, 0);
  assert.equal(second.body.quota_units_estimated, 0);
});

test('runYouTubeDiscovery handles quota exhaustion, upstream errors, timeouts, and malformed JSON safely', async () => {
  const quota = await runYouTubeDiscovery({
    query: 'Inception trailer',
    apiKey: 'test-key',
    fetchImpl: async () => new Response('{"error":{"errors":[{"reason":"quotaExceeded"}]}}', { status: 403 }),
  });
  assert.equal(quota.ok, false);
  assert.equal(quota.status, 429);
  assert.equal(quota.code, 'YOUTUBE_QUOTA_EXHAUSTED');

  const malformed = await runYouTubeDiscovery({
    query: 'Inception trailer',
    apiKey: 'test-key',
    fetchImpl: async () => new Response('not-json', { status: 200 }),
  });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.code, 'YOUTUBE_MALFORMED_RESPONSE');

  const timeout = await runYouTubeDiscovery({
    query: 'Inception trailer',
    apiKey: 'test-key',
    fetchImpl: async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    },
  });
  assert.equal(timeout.ok, false);
  assert.equal(timeout.status, 504);
  assert.equal(timeout.code, 'YOUTUBE_TIMEOUT');
});

test('classifyDetailStatus reports restricted, unlisted, and ambiguous statuses conservatively', () => {
  assert.equal(
    classifyDetailStatus({ status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: false } }).status,
    'restricted',
  );
  assert.equal(
    classifyDetailStatus({ status: { privacyStatus: 'unlisted', uploadStatus: 'processed', embeddable: true } }).reason,
    'privacy_unlisted',
  );
  assert.equal(classifyDetailStatus(undefined).status, 'unverified');
});

test('security contract: no service_role usage and no query-string API key in source', () => {
  const src = fs.readFileSync(path.resolve(__dirname, 'index.ts'), 'utf8');
  assert.equal(/SERVICE_ROLE_KEY/i.test(src.replace(/\/\/.*$/gm, '')), false);
  assert.equal(/SECRET_KEYS/i.test(src.replace(/\/\/.*$/gm, '')), false);
  assert.equal(/[?&]key=/.test(src), false);
  assert.match(src, /'x-goog-api-key':\s*apiKey/);
});
