import test from 'node:test';
import assert from 'node:assert/strict';
import {
  YOUTUBE_VERIFY_MAX_BATCH,
  buildVerifyRequestPayload,
  formatVerifyReason,
  mapYouTubeVerifyError,
  mergeVerifySummaries,
  pruneSelectionToVisible,
  splitIntoVerifyBatches,
  summarizeVerifyResults,
} from './youtubeVerify.js';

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
