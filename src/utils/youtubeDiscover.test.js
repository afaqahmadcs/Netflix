import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assessDiscoveryCandidate,
  buildDiscoveryQuery,
  buildExistingTrailerIndex,
  buildNewTrailerPayload,
  findDuplicateTrailer,
  formatIsoDuration,
  formatPublishDate,
  mapYouTubeDiscoverError,
  normalizeYouTubeUrlForDuplicateCheck,
} from './youtubeDiscover.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('buildDiscoveryQuery prepares editable movie trailer queries and bounds length', () => {
  assert.equal(buildDiscoveryQuery('Inception', 'trailer'), 'Inception trailer');
  assert.equal(buildDiscoveryQuery('Inception', 'official_trailer'), 'Inception official trailer');
  assert.equal(buildDiscoveryQuery('Inception', 'teaser'), 'Inception teaser');
  assert.equal(buildDiscoveryQuery('', 'trailer'), '');
  assert.equal(buildDiscoveryQuery('A'.repeat(200), 'trailer').length, 120);
});

test('normalizeYouTubeUrlForDuplicateCheck normalizes all supported YouTube formats', () => {
  assert.deepEqual(normalizeYouTubeUrlForDuplicateCheck('EOwTdTZA8D8'), {
    videoId: 'EOwTdTZA8D8',
    normalizedUrl: 'https://www.youtube.com/watch?v=EOwTdTZA8D8',
  });
  assert.deepEqual(normalizeYouTubeUrlForDuplicateCheck('https://youtu.be/EOwTdTZA8D8?t=30'), {
    videoId: 'EOwTdTZA8D8',
    normalizedUrl: 'https://www.youtube.com/watch?v=EOwTdTZA8D8',
  });
  assert.deepEqual(normalizeYouTubeUrlForDuplicateCheck('https://www.youtube-nocookie.com/embed/EOwTdTZA8D8?rel=0'), {
    videoId: 'EOwTdTZA8D8',
    normalizedUrl: 'https://www.youtube.com/watch?v=EOwTdTZA8D8',
  });
  assert.deepEqual(normalizeYouTubeUrlForDuplicateCheck('https://evil.example/watch?v=EOwTdTZA8D8'), {
    videoId: null,
    normalizedUrl: null,
  });
});

test('findDuplicateTrailer detects duplicates by video ID and normalized URL with movie info', () => {
  const existing = [
    {
      id: 'tr-1',
      movie_id: 'mv-1',
      youtube_video_id: 'EOwTdTZA8D8',
      youtube_url: 'https://www.youtube.com/watch?v=EOwTdTZA8D8',
      movie: { title: '28 Years Later: The Bone Temple' },
    },
    {
      id: 'tr-2',
      movie_id: 'mv-2',
      youtube_video_id: '',
      youtube_url: 'https://youtu.be/L6P3nI6VnlY?si=abc',
      movie: { title: 'Extraction' },
    },
  ];
  const index = buildExistingTrailerIndex(existing);

  const byId = findDuplicateTrailer({ video_id: 'EOwTdTZA8D8' }, index);
  assert.equal(byId.isDuplicate, true);
  assert.equal(byId.matchedBy, 'video_id');
  assert.equal(byId.existingTrailer.movie.title, '28 Years Later: The Bone Temple');

  const byUrl = findDuplicateTrailer(
    { video_id: 'zzzzzzzzzzz', youtube_url: 'https://www.youtube.com/watch?v=L6P3nI6VnlY' },
    index,
  );
  assert.equal(byUrl.isDuplicate, true);
  assert.equal(byUrl.matchedBy, 'url');
  assert.equal(byUrl.existingTrailer.movie.title, 'Extraction');

  const fresh = findDuplicateTrailer({ video_id: 'abcdefghijk', youtube_url: 'https://www.youtube.com/watch?v=abcdefghijk' }, index);
  assert.equal(fresh.isDuplicate, false);
});

test('assessDiscoveryCandidate flags invalid, restricted, unlisted, and suspicious videos', () => {
  const invalid = assessDiscoveryCandidate({ video_id: 'bad' }, 'Inception');
  assert.equal(invalid.isInvalid, true);
  assert.equal(invalid.needsReview, true);

  const reaction = assessDiscoveryCandidate(
    {
      video_id: 'abcdefghijk',
      yt_title: 'Inception Ending Explained & Reaction Review',
      channel_title: 'Movie Breakdown',
      suggested_embed_status: 'embeddable',
    },
    'Inception',
  );
  assert.equal(reaction.needsReview, true);
  assert.match(reaction.warnings[0], /non-trailer/i);

  const unlisted = assessDiscoveryCandidate(
    {
      video_id: 'YbHEsgbU6qg',
      yt_title: 'Dr. Hassan Official Trailer',
      channel_title: 'JioHotstar',
      suggested_embed_status: 'unavailable',
      verification_reason: 'privacy_unlisted',
    },
    'Dr. Hassan',
  );
  assert.equal(unlisted.needsReview, true);
  assert.match(unlisted.warnings[0], /unlisted/i);

  const mismatch = assessDiscoveryCandidate(
    {
      video_id: '12345678901',
      yt_title: 'Cooking Pasta Easy Recipe',
      channel_title: 'Kitchen Tips',
      suggested_embed_status: 'embeddable',
    },
    'All Quiet on the Western Front',
  );
  assert.equal(mismatch.needsReview, true);
  assert.match(mismatch.warnings[0], /title overlap/i);

  const clean = assessDiscoveryCandidate(
    {
      video_id: 'L6P3nI6VnlY',
      yt_title: 'Extraction | Official Trailer | Netflix',
      channel_title: 'Netflix',
      suggested_embed_status: 'embeddable',
    },
    'Extraction',
  );
  assert.equal(clean.needsReview, false);
  assert.equal(clean.isInvalid, false);
});

test('buildNewTrailerPayload preserves existing primary order, associates correct movie, and never auto-marks Official', () => {
  const built = buildNewTrailerPayload({
    movieId: 'movie-uuid-123',
    title: 'Inception — Teaser',
    videoId: 'YoHD9XEInc0',
  });
  assert.equal(built.ok, true);
  assert.equal(built.payload.movie_id, 'movie-uuid-123');
  assert.equal(built.payload.youtube_video_id, 'YoHD9XEInc0');
  assert.equal(built.payload.youtube_url, 'https://www.youtube.com/watch?v=YoHD9XEInc0');
  assert.equal(built.payload.trailer_type, 'clip'); // never auto-sets official_trailer
  assert.equal(built.payload.embed_status, 'unverified');
  assert.equal(built.payload.is_primary, false); // preserves existing primary ordering
  assert.equal(built.payload.is_active, true);

  assert.equal(buildNewTrailerPayload({ movieId: '', title: 'X', videoId: 'YoHD9XEInc0' }).ok, false);
  assert.equal(buildNewTrailerPayload({ movieId: 'm1', title: 'X', videoId: 'bad' }).ok, false);
});

test('formatIsoDuration and formatPublishDate handle valid and invalid inputs safely', () => {
  assert.equal(formatIsoDuration('PT2M23S'), '2:23');
  assert.equal(formatIsoDuration('PT1H3M5S'), '1:03:05');
  assert.equal(formatIsoDuration('bad'), '');
  assert.match(formatPublishDate('2026-01-15T00:00:00Z'), /2026/);
  assert.equal(formatPublishDate('not-a-date'), '');
});

test('mapYouTubeDiscoverError maps auth, quota, cooldown, config, timeout, and network safely', () => {
  assert.equal(mapYouTubeDiscoverError({ status: 401 }).code, 'UNAUTHORIZED');
  assert.equal(mapYouTubeDiscoverError({ status: 403, code: 'ADMIN_REQUIRED' }).code, 'ADMIN_REQUIRED');
  assert.match(mapYouTubeDiscoverError({ code: 'YOUTUBE_QUOTA_EXHAUSTED' }).message, /quota exceeded/i);
  assert.match(mapYouTubeDiscoverError({ code: 'YOUTUBE_QUOTA_GUARD' }).message, /budget|cap/i);
  assert.match(mapYouTubeDiscoverError({ status: 429, retryAfterSec: 6 }).message, /6s/);
  assert.match(mapYouTubeDiscoverError({ status: 503, code: 'YOUTUBE_NOT_CONFIGURED' }).message, /youtube-discover/);
  assert.equal(mapYouTubeDiscoverError({ status: 504, code: 'YOUTUBE_TIMEOUT' }).code, 'YOUTUBE_TIMEOUT');
  assert.equal(mapYouTubeDiscoverError({ name: 'FunctionsFetchError', message: 'Failed to send' }).code, 'NETWORK_ERROR');

  const leaky = mapYouTubeDiscoverError({ status: 500, message: 'AIzaSySECRET_KEY trace' });
  assert.doesNotMatch(leaky.message, /AIza|SECRET_KEY|trace/i);
});

test('security and preservation contract: no frontend API key, explicit confirm before insert, no destructive mutations', () => {
  const serviceSrc = fs.readFileSync(path.resolve(__dirname, '../services/youtubeDiscoverService.js'), 'utf8');
  const pageSrc = fs.readFileSync(path.resolve(__dirname, '../pages/admin/AdminDiscoverTrailersPage.jsx'), 'utf8');
  const modalSrc = fs.readFileSync(path.resolve(__dirname, '../components/admin/DiscoverAddTrailerModal.jsx'), 'utf8');

  // Never expose YOUTUBE_API_KEY or call googleapis directly from frontend
  for (const src of [serviceSrc, pageSrc, modalSrc]) {
    assert.equal(/VITE_YOUTUBE/i.test(src), false);
    assert.equal(/googleapis\.com/i.test(src), false);
    assert.equal(/service_role/i.test(src), false);
  }

  // Strictly insert-only: never updates or deletes existing trailer rows
  assert.equal(/updateAdminTrailer|deleteAdminTrailer/.test(pageSrc), false);
  assert.match(pageSrc, /createAdminTrailer\(insertPayload\)/);

  // Explicit two-step admin confirmation before insert
  assert.match(modalSrc, /Confirm Insert/);
  assert.match(modalSrc, /setConfirmStep\(true\)/);
  assert.match(modalSrc, /setTrailerType\('clip'\)/);
});
