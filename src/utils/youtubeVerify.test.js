import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VERIFY_PRESERVATION_NOTICE,
  YOUTUBE_VERIFY_MAX_BATCH,
  assessManualReview,
  buildApprovalConfirmationSummary,
  buildDefaultApprovedIds,
  buildVerifyRequestPayload,
  canSafelyApplyRow,
  filterVerifyResults,
  formatVerifyReason,
  mapYouTubeVerifyError,
  mergeVerifySummaries,
  pruneSelectionToVisible,
  resolvePreservedYouTubeUrl,
  splitIntoVerifyBatches,
  summarizeVerifyResults,
} from './youtubeVerify.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';

test('buildVerifyRequestPayload handles unverified and selected modes with strict validation', () => {
  const unverified = buildVerifyRequestPayload({
    mode: 'unverified',
    dryRun: true,
    force: false,
    syncThumbnail: true,
  });
  assert.equal(unverified.ok, true);
  assert.deepEqual(unverified.payload, {
    action: 'verify_trailers',
    only_unverified: true,
    dry_run: true,
    force: false,
    sync_thumbnail: true,
  });

  const selected = buildVerifyRequestPayload({
    mode: 'selected',
    trailerIds: [UUID_1, UUID_1, 'not-a-uuid', UUID_2],
    dryRun: false,
  });
  assert.equal(selected.ok, true);
  assert.deepEqual(selected.payload.trailer_ids, [UUID_1, UUID_2]);
  assert.equal(selected.payload.dry_run, false);
  assert.equal('only_unverified' in selected.payload, false);

  const emptySel = buildVerifyRequestPayload({ mode: 'selected', trailerIds: ['bad'] });
  assert.equal(emptySel.ok, false);

  const tooMany = buildVerifyRequestPayload({
    mode: 'selected',
    trailerIds: Array.from(
      { length: YOUTUBE_VERIFY_MAX_BATCH + 1 },
      (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`
    ),
  });
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.error, /100/);
});

test('summarizeVerifyResults counts changes, region warnings, skips, and applicable IDs', () => {
  const summary = summarizeVerifyResults({
    dry_run: true,
    checked: 3,
    updated: 0,
    skipped_recent: 2,
    invalid_ids: 1,
    api_calls_made: 1,
    results: [
      {
        id: UUID_1,
        prev_status: 'unverified',
        next_status: 'embeddable',
        status_changed: true,
        would_update: true,
        region_restriction: { blocked: ['RU'] },
        official_verified: false,
      },
      {
        id: UUID_2,
        prev_status: 'embeddable',
        next_status: 'embeddable',
        status_changed: false,
        would_update: true,
        region_restriction: null,
        official_verified: false,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        prev_status: 'unverified',
        next_status: 'unverified',
        status_changed: false,
        would_update: false,
        region_restriction: null,
      },
    ],
  });

  assert.equal(summary.dryRun, true);
  assert.equal(summary.checked, 3);
  assert.equal(summary.skippedRecent, 2);
  assert.equal(summary.invalidIds, 1);
  assert.equal(summary.statusChanges, 1);
  assert.equal(summary.regionWarnings, 1);
  assert.deepEqual(summary.applicableIds, [UUID_1, UUID_2]);
});

test('mapYouTubeVerifyError maps auth, quota, cooldown, config, timeout, and network errors safely', () => {
  assert.equal(mapYouTubeVerifyError({ status: 401 }).code, 'UNAUTHORIZED');
  assert.equal(mapYouTubeVerifyError({ status: 403, code: 'ADMIN_REQUIRED' }).code, 'ADMIN_REQUIRED');

  const cooldown = mapYouTubeVerifyError({ status: 429, code: 'RATE_LIMITED', retryAfterSec: 7 });
  assert.equal(cooldown.code, 'RATE_LIMITED');
  assert.match(cooldown.message, /7s/);

  const quota = mapYouTubeVerifyError({ status: 429, code: 'YOUTUBE_QUOTA_EXHAUSTED' });
  assert.match(quota.message, /No trailer statuses were modified/i);

  assert.equal(mapYouTubeVerifyError({ status: 503, code: 'YOUTUBE_NOT_CONFIGURED' }).code, 'YOUTUBE_NOT_CONFIGURED');
  assert.equal(mapYouTubeVerifyError({ status: 504, code: 'YOUTUBE_TIMEOUT' }).code, 'YOUTUBE_TIMEOUT');
  assert.equal(mapYouTubeVerifyError({ name: 'FunctionsFetchError', message: 'Failed to send' }).code, 'NETWORK_ERROR');

  const leaky = mapYouTubeVerifyError({ status: 500, message: 'SECRET_KEY=AIza123 at line 99' });
  assert.doesNotMatch(leaky.message, /AIza|SECRET_KEY|line 99/i);
  assert.equal(mapYouTubeVerifyError(null).code, 'UNKNOWN_ERROR');
  assert.equal(mapYouTubeVerifyError([]).code, 'UNKNOWN_ERROR');
});

test('formatVerifyReason formats known and dynamic reasons clearly', () => {
  assert.equal(formatVerifyReason('verified_embeddable'), 'Public, processed & embeddable');
  assert.equal(formatVerifyReason('embed_disabled'), 'Embedding disabled by uploader');
  assert.equal(formatVerifyReason('privacy_private'), 'Not public (private)');
  assert.equal(formatVerifyReason('upload_rejected'), 'Upload status: rejected');
  assert.equal(formatVerifyReason(''), 'Checked');
});

test('splitIntoVerifyBatches splits 168 trailers safely into [100, 68] and deduplicates', () => {
  const ids = Array.from(
    { length: 168 },
    (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`
  );
  ids.push(ids[0]); // duplicate
  const batches = splitIntoVerifyBatches(ids);
  assert.equal(batches.length, 2);
  assert.deepEqual(batches.map((b) => b.length), [100, 68]);
});

test('pruneSelectionToVisible drops hidden IDs on filter changes', () => {
  assert.deepEqual(pruneSelectionToVisible([UUID_1, UUID_2], [UUID_2]), [UUID_2]);
  assert.deepEqual(pruneSelectionToVisible([UUID_1], []), []);
});

test('summarizeVerifyResults excludes inconclusive/ambiguous/errored rows from applicableIds', () => {
  const summary = summarizeVerifyResults({
    dry_run: true,
    checked: 4,
    results: [
      { id: UUID_1, prev_status: 'unverified', next_status: 'embeddable', status_changed: true, would_update: true, reason: 'verified_embeddable' },
      { id: UUID_2, prev_status: 'unverified', next_status: 'unverified', status_changed: false, would_update: true, reason: 'ambiguous_metadata' },
      { id: '33333333-3333-4333-8333-333333333333', prev_status: 'unverified', next_status: 'restricted', status_changed: true, would_update: true, update_error: 'db_update_failed' },
      { id: '44444444-4444-4444-8444-444444444444', prev_status: 'unverified', next_status: 'unavailable', status_changed: true, would_update: false, reason: 'video_not_found' },
    ],
  });
  assert.deepEqual(summary.applicableIds, [UUID_1]);
  assert.deepEqual(summary.categories, { embeddable: 1, restricted: 0, unavailable: 0, inconclusive: 3 });
});

test('mergeVerifySummaries combines multiple batches cleanly', () => {
  const b1 = summarizeVerifyResults({
    dry_run: true,
    checked: 1,
    api_calls_made: 1,
    skipped_recent: 2,
    results: [{ id: UUID_1, prev_status: 'unverified', next_status: 'embeddable', status_changed: true, would_update: true }],
  });
  const b2 = summarizeVerifyResults({
    dry_run: true,
    checked: 1,
    api_calls_made: 1,
    skipped_recent: 1,
    results: [{ id: UUID_2, prev_status: 'unverified', next_status: 'restricted', status_changed: true, would_update: true }],
  });
  const merged = mergeVerifySummaries([b1, b2]);
  assert.equal(merged.checked, 2);
  assert.equal(merged.skippedRecent, 3);
  assert.equal(merged.apiCallsMade, 2);
  assert.deepEqual(merged.applicableIds, [UUID_1, UUID_2]);
  assert.deepEqual(merged.categories, { embeddable: 1, restricted: 1, unavailable: 0, inconclusive: 0 });
});

test('Phase 5: unlisted and mismatched videos are flagged for manual review and excluded from default approval', () => {
  const trailerMap = new Map([
    ['u1', { id: 'u1', movie: { title: 'Raw' }, youtube_url: 'https://www.youtube.com/watch?v=FVO6mUQMon8', youtube_video_id: 'FVO6mUQMon8' }],
    ['u2', { id: 'u2', movie: { title: 'The West Wing' }, youtube_url: 'https://www.youtube.com/watch?v=S1-ip47WYWc', youtube_video_id: 'S1-ip47WYWc' }],
    ['u3', { id: 'u3', movie: { title: 'PAW Patrol' }, youtube_url: 'https://www.youtube.com/watch?v=L7jRlusWNzg', youtube_video_id: 'L7jRlusWNzg' }],
    ['u4', { id: 'u4', movie: { title: 'Pokémon' }, youtube_url: 'https://www.youtube.com/watch?v=kfgfQPA6oPI', youtube_video_id: 'kfgfQPA6oPI' }],
    ['u5', { id: 'u5', movie: { title: 'NCIS' }, youtube_url: 'https://www.youtube.com/watch?v=BhtDgn31XZo', youtube_video_id: 'BhtDgn31XZo' }],
    ['u6', { id: 'u6', movie: { title: 'Sesame Street' }, youtube_url: 'https://www.youtube.com/watch?v=inAuIHmGiug', youtube_video_id: 'inAuIHmGiug' }],
    ['u7', { id: 'u7', movie: { title: 'Facing El Chapo' }, youtube_url: 'https://www.youtube.com/watch?v=Rk0efhpa-5Y', youtube_video_id: 'Rk0efhpa-5Y' }],
    ['u8', { id: 'u8', movie: { title: 'Shrek' }, youtube_url: 'https://www.youtube.com/watch?v=ppDwfm6e498', youtube_video_id: 'ppDwfm6e498' }],
    ['u9', { id: 'u9', movie: { title: 'Jaws' }, youtube_url: 'https://www.youtube.com/watch?v=N9hzLQUGr34', youtube_video_id: 'N9hzLQUGr34' }],
    ['u10', { id: 'u10', movie: { title: 'Honey Trap' }, youtube_url: 'https://www.youtube.com/watch?v=SMxpJFKUWRs', youtube_video_id: 'SMxpJFKUWRs' }],
    ['u11', { id: 'u11', movie: { title: 'Extraction' }, youtube_url: 'https://www.youtube.com/watch?v=L6P3nI6VnlY', youtube_video_id: 'L6P3nI6VnlY' }],
    ['u12', { id: 'u12', movie: { title: 'Broken API Row' }, youtube_url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', youtube_video_id: 'aaaaaaaaaaa' }],
    ['u13', { id: 'u13', movie: { title: 'Ambiguous Row' }, youtube_url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', youtube_video_id: 'bbbbbbbbbbb' }],
  ]);

  const results = [
    { id: 'u1', youtube_video_id: 'FVO6mUQMon8', prev_status: 'unverified', next_status: 'unavailable', would_update: true, reason: 'privacy_unlisted', yt_title: 'WWE: Raw 25th Anniversary Trailer', channel_title: 'YouTube Movies' },
    { id: 'u2', youtube_video_id: 'S1-ip47WYWc', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'The West Wing- Bible Lesson', channel_title: 'BravadoVideos' },
    { id: 'u3', youtube_video_id: 'L7jRlusWNzg', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable_region_warning', region_restriction: { blocked: ['BY', 'RU'] }, yt_title: 'PAW Patrol – Opening Theme Song', channel_title: 'Mark1212 Indonesia' },
    { id: 'u4', youtube_video_id: 'kfgfQPA6oPI', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'Pokémon The TV Series - Viz/Pioneer DVD & VHS Commercial', channel_title: 'The Archivist' },
    { id: 'u5', youtube_video_id: 'BhtDgn31XZo', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable_region_warning', region_restriction: { blocked: ['BY', 'RU'] }, yt_title: 'NCIS - Trailer', channel_title: 'ncismelanie' },
    { id: 'u6', youtube_video_id: 'inAuIHmGiug', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'Sesame Street: Kids Favorite Songs Trailer', channel_title: '1217Bubby' },
    { id: 'u7', youtube_video_id: 'Rk0efhpa-5Y', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'FACING EL CHAPO Official Trailer (2026) Netflix 🚨', channel_title: 'The Pester Files' },
    { id: 'u8', youtube_video_id: 'ppDwfm6e498', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'Shrek | 25th Anniversary Trailer', channel_title: 'Universal Pictures' },
    { id: 'u9', youtube_video_id: 'N9hzLQUGr34', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'Jaws 50th Anniversary | Official Trailer | Experience It In IMAX®', channel_title: 'IMAX' },
    { id: 'u10', youtube_video_id: 'SMxpJFKUWRs', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: '「ハニートラップ」メイン予告編 - Netflix', channel_title: 'Netflix Japan' },
    { id: 'u11', youtube_video_id: 'L6P3nI6VnlY', prev_status: 'unverified', next_status: 'embeddable', would_update: true, reason: 'verified_embeddable', yt_title: 'Extraction | Official Trailer | Netflix', channel_title: 'Netflix' },
    { id: 'u12', youtube_video_id: 'aaaaaaaaaaa', prev_status: 'unverified', next_status: 'embeddable', would_update: false, api_error: true, reason: 'api_error' },
    { id: 'u13', youtube_video_id: 'bbbbbbbbbbb', prev_status: 'unverified', next_status: 'unverified', would_update: true, reason: 'ambiguous_metadata' },
  ];

  // Unlisted + mismatched + suspicious channels flagged; legit studio/trademark/Japanese titles NOT flagged
  assert.equal(assessManualReview(results[0], trailerMap.get('u1')).isUnlisted, true);
  assert.equal(assessManualReview(results[0], trailerMap.get('u1')).needsReview, true);
  for (const id of ['u2', 'u3', 'u4', 'u5', 'u6', 'u7']) {
    const r = results.find((item) => item.id === id);
    assert.equal(assessManualReview(r, trailerMap.get(id)).needsReview, true, `expected ${id} flagged`);
  }
  for (const id of ['u8', 'u9', 'u10', 'u11']) {
    const r = results.find((item) => item.id === id);
    assert.equal(assessManualReview(r, trailerMap.get(id)).needsReview, false, `did not expect ${id} flagged`);
  }

  // API error and inconclusive rows are never safely applicable
  assert.equal(canSafelyApplyRow(results[11]), false);
  assert.equal(canSafelyApplyRow(results[12]), false);

  // Default approved IDs keep ONLY clean, verified, non-unlisted, non-manual-review rows
  assert.deepEqual(buildDefaultApprovedIds(results, trailerMap).sort(), ['u10', 'u11', 'u8', 'u9'].sort());

  // Filter chips return exact subsets
  assert.deepEqual(filterVerifyResults(results, 'unlisted', trailerMap).map((r) => r.id), ['u1']);
  assert.deepEqual(filterVerifyResults(results, 'unavailable', trailerMap).map((r) => r.id), []);
  assert.deepEqual(filterVerifyResults(results, 'region_restricted', trailerMap).map((r) => r.id), ['u3', 'u5']);
  assert.equal(filterVerifyResults(results, 'manual_review', trailerMap).length, 7);
  assert.deepEqual(filterVerifyResults(results, 'errors', trailerMap).map((r) => r.id), ['u12', 'u13']);
});

test('Phase 5: confirmation summary separates status updates from thumbnails and counts preserved URLs', () => {
  const trailerMap = new Map([
    [UUID_1, { id: UUID_1, youtube_url: 'https://www.youtube.com/watch?v=L6P3nI6VnlY', youtube_video_id: 'L6P3nI6VnlY', thumbnail_url: 'https://i.ytimg.com/vi/L6P3nI6VnlY/maxresdefault.jpg' }],
    [UUID_2, { id: UUID_2, youtube_url: 'https://www.youtube.com/watch?v=FVO6mUQMon8', youtube_video_id: 'FVO6mUQMon8', thumbnail_url: 'https://i.ytimg.com/vi/FVO6mUQMon8/hqdefault.jpg' }],
  ]);

  const summary = {
    dryRun: true,
    results: [
      {
        id: UUID_1,
        youtube_video_id: 'L6P3nI6VnlY',
        prev_status: 'unverified',
        next_status: 'embeddable',
        status_changed: true,
        would_update: true,
        reason: 'verified_embeddable',
        thumbnail_url: 'https://i.ytimg.com/vi/L6P3nI6VnlY/hqdefault.jpg',
      },
      {
        id: UUID_2,
        youtube_video_id: 'FVO6mUQMon8',
        prev_status: 'unverified',
        next_status: 'unavailable',
        status_changed: true,
        would_update: true,
        reason: 'privacy_unlisted',
        thumbnail_url: 'https://i.ytimg.com/vi/FVO6mUQMon8/hqdefault.jpg',
      },
    ],
  };

  // Admin approves UUID_1 only, excludes unlisted UUID_2, does NOT approve thumbnail sync
  const statusOnly = buildApprovalConfirmationSummary({
    summary,
    approvedIds: [UUID_1],
    trailerById: trailerMap,
    syncThumbnail: false,
  });
  assert.equal(statusOnly.totalChecked, 2);
  assert.equal(statusOnly.selectedCount, 1);
  assert.equal(statusOnly.excludedCount, 1);
  assert.equal(statusOnly.statusChangeCount, 1);
  assert.equal(statusOnly.existingUrlsPreservedCount, 2);
  assert.equal(statusOnly.manualReviewCount, 1);
  assert.equal(statusOnly.thumbnailChangeCount, 0);

  // Separate thumbnail approval reveals the 1 maxresdefault replacement
  const withThumb = buildApprovalConfirmationSummary({
    summary,
    approvedIds: [UUID_1],
    trailerById: trailerMap,
    syncThumbnail: true,
  });
  assert.equal(withThumb.thumbnailChangeCount, 1);

  // Preserved YouTube URL is never overwritten
  assert.equal(resolvePreservedYouTubeUrl(summary.results[1], trailerMap.get(UUID_2)), 'https://www.youtube.com/watch?v=FVO6mUQMon8');
  assert.match(VERIFY_PRESERVATION_NOTICE, /Existing YouTube embed links and movie associations are preserved/i);
});

test('Phase 5: playback visibility and status-only update contracts preserve existing embeds and URLs', () => {
  const trailerPlayerSrc = fs.readFileSync(path.resolve(__dirname, '../components/customer/TrailerPlayer.jsx'), 'utf8');
  const catalogSrc = fs.readFileSync(path.resolve(__dirname, '../services/catalogService.js'), 'utf8');
  const adminPageSrc = fs.readFileSync(path.resolve(__dirname, '../pages/admin/AdminTrailersPage.jsx'), 'utf8');
  const adminSvcSrc = fs.readFileSync(path.resolve(__dirname, '../services/adminService.js'), 'utf8');

  // 1. Unverified embeds remain playable in TrailerPlayer (only restricted/unavailable show fallback)
  assert.match(trailerPlayerSrc, /const isBlockedStatus = status === 'restricted' \|\| status === 'unavailable';/);
  assert.match(trailerPlayerSrc, /buildYouTubeWatchUrl\(videoId\) : trailer\?\.youtubeUrl/);

  // 2. Catalog keeps all active trailers regardless of embed_status and preserves fallback youtube_url
  assert.match(catalogSrc, /filter\(\(t\) => t && t\.is_active !== false\)/);
  assert.match(catalogSrc, /buildYouTubeWatchUrl\(videoId\) : row\.youtube_url \|\| null/);

  // 3. Status-only apply in AdminTrailersPage only sets embed_status (never youtube_url/youtube_video_id/movie_id/title/is_active/is_primary/display_order)
  assert.match(adminPageSrc, /const patch = \{ embed_status: approved\.nextStatus \};/);
  assert.doesNotMatch(adminPageSrc, /patch\.youtube_url|patch\.youtube_video_id|patch\.movie_id|patch\.title|patch\.is_active|patch\.is_primary|patch\.display_order/);

  // 4. updateAdminTrailer leaves youtube_url, youtube_video_id, and movie_id untouched when only embed_status is passed
  const fnBlock = adminSvcSrc.slice(adminSvcSrc.indexOf('export async function updateAdminTrailer('), adminSvcSrc.indexOf('export async function deleteAdminTrailer('));
  assert.match(fnBlock, /if \(input\.youtube_url !== undefined \|\| input\.youtube_video_id !== undefined\)/);
  assert.doesNotMatch(fnBlock, /payload\.movie_id/);
});
