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
  .replace(/Deno\.serve\(/, 'const __unusedServe = (');

const tmpFile = path.join(os.tmpdir(), `netflix-yt-verify-${process.pid}-${Date.now()}.ts`);
fs.writeFileSync(tmpFile, testableSource, 'utf8');
let mod;
try {
  mod = await import(pathToFileURL(tmpFile).href);
} finally {
  try { fs.unlinkSync(tmpFile); } catch { /* ignore cleanup errors */ }
}

const {
  YOUTUBE_BATCH_SIZE,
  FRESHNESS_WINDOW_MS,
  extractYouTubeVideoId,
  isValidYouTubeVideoId,
  chunkArray,
  isRecentlyChecked,
  pickBestThumbnailUrl,
  classifyYouTubeVideoItem,
  fetchYouTubeVideosBatch,
  runVerifyTrailersWorkflow,
  authorizeAdminCaller,
} = mod;

test('extractYouTubeVideoId accepts valid IDs/URLs and rejects unsafe hosts/paths', () => {
  assert.equal(isValidYouTubeVideoId('EOwTdTZA8D8'), true);
  assert.equal(isValidYouTubeVideoId('short'), false);
  assert.equal(extractYouTubeVideoId('EOwTdTZA8D8'), 'EOwTdTZA8D8');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=EOwTdTZA8D8'), 'EOwTdTZA8D8');
  assert.equal(extractYouTubeVideoId('https://youtu.be/EOwTdTZA8D8'), 'EOwTdTZA8D8');
  assert.equal(extractYouTubeVideoId('https://www.youtube-nocookie.com/embed/EOwTdTZA8D8'), 'EOwTdTZA8D8');
  assert.equal(extractYouTubeVideoId('https://evil.example/watch?v=EOwTdTZA8D8'), null);
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
});

test('chunkArray batches video IDs strictly at max 50 per request', () => {
  const ids = Array.from({ length: 123 }, (_, i) => `VID${String(i).padStart(8, '0')}`);
  const chunks = chunkArray(ids, YOUTUBE_BATCH_SIZE);
  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks.map((c) => c.length), [50, 50, 23]);
  // Never exceeds 50 even if caller passes a larger size
  assert.equal(chunkArray(ids, 200)[0].length, 50);
});

test('isRecentlyChecked enforces 24-hour freshness window safely', () => {
  const now = Date.parse('2026-12-30T10:00:00Z');
  assert.equal(isRecentlyChecked(null, now), false);
  assert.equal(isRecentlyChecked('not-a-date', now), false);
  assert.equal(isRecentlyChecked(new Date(now - 2 * 3600_000).toISOString(), now), true);
  assert.equal(isRecentlyChecked(new Date(now - FRESHNESS_WINDOW_MS + 1000).toISOString(), now), true);
  assert.equal(isRecentlyChecked(new Date(now - FRESHNESS_WINDOW_MS).toISOString(), now), false);
  assert.equal(isRecentlyChecked(new Date(now + 60_000).toISOString(), now), false);
});

test('pickBestThumbnailUrl avoids maxresdefault and only allows ytimg https URLs', () => {
  const picked = pickBestThumbnailUrl({
    maxres: { url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/maxresdefault.jpg' },
    standard: { url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/sddefault.jpg' },
    high: { url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/hqdefault.jpg' },
  });
  assert.equal(picked, 'https://i.ytimg.com/vi/EOwTdTZA8D8/sddefault.jpg');

  const blocked = pickBestThumbnailUrl({
    high: { url: 'https://evil.example/thumb.jpg' },
  });
  assert.equal(blocked, null);
});

test('classifyYouTubeVideoItem maps missing/private/restricted/embeddable truthfully and preserves ambiguous', () => {
  assert.equal(classifyYouTubeVideoItem(undefined, 'unverified').nextStatus, 'unavailable');
  assert.equal(classifyYouTubeVideoItem(undefined, 'unverified').reason, 'video_not_found');

  assert.equal(
    classifyYouTubeVideoItem({ status: { privacyStatus: 'private', uploadStatus: 'processed', embeddable: true } }, 'unverified').nextStatus,
    'unavailable',
  );
  assert.equal(
    classifyYouTubeVideoItem({ status: { privacyStatus: 'public', uploadStatus: 'rejected', embeddable: true } }, 'unverified').nextStatus,
    'unavailable',
  );
  assert.equal(
    classifyYouTubeVideoItem({ status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: false } }, 'unverified').nextStatus,
    'restricted',
  );

  const good = classifyYouTubeVideoItem(
    {
      id: 'EOwTdTZA8D8',
      snippet: { title: 'Official Trailer', channelId: 'UC123', channelTitle: 'Official Trailers Channel' },
      status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true },
      contentDetails: { duration: 'PT2M15S', regionRestriction: { blocked: ['RU', 'INVALID'] } },
    },
    'unverified',
  );
  assert.equal(good.nextStatus, 'embeddable');
  assert.equal(good.reason, 'verified_embeddable_region_warning');
  assert.deepEqual(good.regionRestriction, { blocked: ['RU'] });

  const ambiguous = classifyYouTubeVideoItem({ status: { privacyStatus: 'public', uploadStatus: 'processed' } }, 'unverified');
  assert.equal(ambiguous.nextStatus, 'unverified');
  assert.equal(ambiguous.shouldUpdate, false);
});

test('fetchYouTubeVideosBatch sends key via x-goog-api-key header (never URL) and batches 50 unique IDs', async () => {
  const seen = [];
  const ids = Array.from({ length: 65 }, (_, i) => `VID${String(i).padStart(8, '0')}`);
  ids.push(ids[0]); // duplicate should be deduplicated

  const mockFetch = async (url, init) => {
    seen.push({ url: String(url), headers: init?.headers || {} });
    const parsed = new URL(String(url));
    assert.equal(parsed.searchParams.has('key'), false);
    assert.equal(init?.headers?.['x-goog-api-key'], 'test-yt-key');
    const batch = parsed.searchParams.get('id').split(',');
    assert.ok(batch.length <= 50);
    return new Response(
      JSON.stringify({ items: batch.map((id) => ({ id, status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true } })) }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const out = await fetchYouTubeVideosBatch('test-yt-key', ids, 5000, mockFetch);
  assert.equal(out.ok, true);
  assert.equal(seen.length, 2);
  assert.equal(out.itemsById.size, 65);
});

test('fetchYouTubeVideosBatch fails closed on 429 quota, 403, timeout, and malformed JSON', async () => {
  const res429 = await fetchYouTubeVideosBatch('k', ['EOwTdTZA8D8'], 5000, async () => new Response('quota', { status: 429 }));
  assert.equal(res429.ok, false);
  assert.equal(res429.code, 'YOUTUBE_QUOTA_EXHAUSTED');

  const res403 = await fetchYouTubeVideosBatch('k', ['EOwTdTZA8D8'], 5000, async () => new Response('forbidden', { status: 403 }));
  assert.equal(res403.ok, false);
  assert.equal(res403.code, 'YOUTUBE_ACCESS_OR_QUOTA_ERROR');

  const resBadJson = await fetchYouTubeVideosBatch('k', ['EOwTdTZA8D8'], 5000, async () => new Response('{oops', { status: 200 }));
  assert.equal(resBadJson.ok, false);
  assert.equal(resBadJson.code, 'YOUTUBE_MALFORMED_RESPONSE');

  const resMissingItems = await fetchYouTubeVideosBatch('k', ['EOwTdTZA8D8'], 5000, async () => new Response('{}', { status: 200 }));
  assert.equal(resMissingItems.ok, false);
  assert.equal(resMissingItems.code, 'YOUTUBE_MALFORMED_RESPONSE');

  const resTimeout = await fetchYouTubeVideosBatch(
    'k',
    ['EOwTdTZA8D8'],
    5000,
    async () => { throw new DOMException('aborted', 'AbortError'); },
  );
  assert.equal(resTimeout.ok, false);
  assert.equal(resTimeout.status, 504);
  assert.equal(resTimeout.code, 'YOUTUBE_TIMEOUT');
});

test('runVerifyTrailersWorkflow supports dry_run, 24h freshness skip, official_verified=false, and zero writes on API errors', async () => {
  const nowMs = Date.parse('2026-12-30T10:00:00Z');
  const trailers = [
    { id: 't1', youtube_video_id: 'EOwTdTZA8D8', embed_status: 'unverified', last_checked_at: null, thumbnail_url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/maxresdefault.jpg' },
    { id: 't2', youtube_video_id: 'abc12345678', embed_status: 'embeddable', last_checked_at: new Date(nowMs - 3600_000).toISOString() },
    { id: 't3', youtube_video_id: 'bad', embed_status: 'unverified', last_checked_at: null },
  ];

  // 1) dry_run = true -> zero DB updates
  const dryUpdates = [];
  const dryRes = await runVerifyTrailersWorkflow({
    trailers,
    apiKey: 'k',
    dryRun: true,
    syncThumbnail: true,
    nowMs,
    fetchImpl: async () => new Response(
      JSON.stringify({
        items: [{
          id: 'EOwTdTZA8D8',
          snippet: { title: 'Official Trailer', channelTitle: 'Sony Pictures Entertainment', thumbnails: { high: { url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/hqdefault.jpg' } } },
          status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true },
        }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
    updateRow: async (id, patch) => { dryUpdates.push({ id, patch }); return { ok: true }; },
  });
  assert.equal(dryRes.ok, true);
  assert.equal(dryUpdates.length, 0);
  assert.equal(dryRes.body.skipped_recent, 1);
  assert.equal(dryRes.body.invalid_ids, 1);
  assert.equal(dryRes.body.results[0].next_status, 'embeddable');
  assert.equal(dryRes.body.results[0].official_verified, false);

  // 2) API error -> ZERO DB updates
  const errUpdates = [];
  const errRes = await runVerifyTrailersWorkflow({
    trailers: [trailers[0]],
    apiKey: 'k',
    dryRun: false,
    nowMs,
    fetchImpl: async () => new Response('quota', { status: 429 }),
    updateRow: async (id, patch) => { errUpdates.push({ id, patch }); return { ok: true }; },
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.code, 'YOUTUBE_QUOTA_EXHAUSTED');
  assert.equal(errUpdates.length, 0);

  // 3) Live update with syncThumbnail replaces broken maxresdefault.jpg
  const liveUpdates = [];
  const liveRes = await runVerifyTrailersWorkflow({
    trailers: [trailers[0]],
    apiKey: 'k',
    dryRun: false,
    syncThumbnail: true,
    nowMs,
    fetchImpl: async () => new Response(
      JSON.stringify({
        items: [{
          id: 'EOwTdTZA8D8',
          snippet: { thumbnails: { high: { url: 'https://i.ytimg.com/vi/EOwTdTZA8D8/hqdefault.jpg' } } },
          status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true },
        }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
    updateRow: async (id, patch) => { liveUpdates.push({ id, patch }); return { ok: true }; },
  });
  assert.equal(liveRes.ok, true);
  assert.equal(liveRes.body.updated, 1);
  assert.equal(liveUpdates[0].patch.embed_status, 'embeddable');
  assert.equal(liveUpdates[0].patch.thumbnail_url, 'https://i.ytimg.com/vi/EOwTdTZA8D8/hqdefault.jpg');
});

test('authorizeAdminCaller enforces 401 unauthenticated and 403 non-admin before API usage', async () => {
  const unauth = await authorizeAdminCaller({
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    rpc: async () => { throw new Error('must not call rpc'); },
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

test('security contract: no service_role usage and no query-string API key in source', () => {
  assert.doesNotMatch(rawSource, /Deno\.env\.get\(['"]SUPABASE_SERVICE_ROLE_KEY['"]\)/);
  assert.doesNotMatch(rawSource, /Deno\.env\.get\(['"]SUPABASE_SECRET_KEYS['"]\)/);
  assert.doesNotMatch(rawSource, /[?&]key=/);
  assert.match(rawSource, /'x-goog-api-key':\s*apiKey/);
  assert.match(rawSource, /authorizeAdminCaller/);
});
