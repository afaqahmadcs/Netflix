import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeReviewStats,
  formatReviewerLabel,
  sortReviews,
  validateReviewInput,
} from './reviews.js';

test('validateReviewInput accepts valid ratings, optional headline, and trims text', () => {
  const res = validateReviewInput({
    rating: 5,
    title: '  Incredible finale  ',
    body: '  Loved the pacing and score from start to finish.  ',
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.value, {
    rating: 5,
    title: 'Incredible finale',
    body: 'Loved the pacing and score from start to finish.',
  });

  const noTitle = validateReviewInput({ rating: 3, title: '   ', body: 'Solid watch!' });
  assert.equal(noTitle.ok, true);
  assert.equal(noTitle.value.title, null);
});

test('validateReviewInput rejects invalid ratings, short body, and excessive lengths', () => {
  const badRating = validateReviewInput({ rating: 0, body: 'Good movie.' });
  assert.equal(badRating.ok, false);
  assert.ok(badRating.errors.rating);

  const fracRating = validateReviewInput({ rating: 4.5, body: 'Good movie.' });
  assert.equal(fracRating.ok, false);
  assert.ok(fracRating.errors.rating);

  const shortBody = validateReviewInput({ rating: 4, body: '  ok ' });
  assert.equal(shortBody.ok, false);
  assert.ok(shortBody.errors.body);

  const longTitle = validateReviewInput({
    rating: 4,
    title: 'a'.repeat(101),
    body: 'Long enough body text.',
  });
  assert.equal(longTitle.ok, false);
  assert.ok(longTitle.errors.title);

  const longBody = validateReviewInput({
    rating: 4,
    body: 'b'.repeat(1501),
  });
  assert.equal(longBody.ok, false);
  assert.ok(longBody.errors.body);
});

test('computeReviewStats counts only approved reviews and builds 5->1 distribution', () => {
  const stats = computeReviewStats([
    { rating: 5, moderationStatus: 'approved' },
    { rating: 5, moderationStatus: 'approved' },
    { rating: 4, moderationStatus: 'approved' },
    { rating: 2, moderationStatus: 'approved' },
    { rating: 1, moderationStatus: 'pending' },
    { rating: 1, moderationStatus: 'hidden' },
  ]);
  assert.equal(stats.approvedCount, 4);
  assert.equal(stats.average, 4);
  assert.deepEqual(stats.distribution, [
    { stars: 5, count: 2, percent: 50 },
    { stars: 4, count: 1, percent: 25 },
    { stars: 3, count: 0, percent: 0 },
    { stars: 2, count: 1, percent: 25 },
    { stars: 1, count: 0, percent: 0 },
  ]);

  const empty = computeReviewStats([]);
  assert.equal(empty.approvedCount, 0);
  assert.equal(empty.average, null);
});

test('sortReviews pins own review first and supports newest, highest, lowest', () => {
  const rows = [
    { id: '1', userId: 'u2', rating: 2, createdAt: '2026-12-03T00:00:00Z' },
    { id: '2', userId: 'u1', rating: 4, createdAt: '2026-12-01T00:00:00Z' },
    { id: '3', userId: 'u3', rating: 5, createdAt: '2026-12-02T00:00:00Z' },
  ];

  assert.deepEqual(
    sortReviews(rows, 'newest', 'u1').map((r) => r.id),
    ['2', '1', '3']
  );
  assert.deepEqual(
    sortReviews(rows, 'highest', 'u1').map((r) => r.id),
    ['2', '3', '1']
  );
  assert.deepEqual(
    sortReviews(rows, 'lowest', 'u1').map((r) => r.id),
    ['2', '1', '3']
  );
  // Input array is never mutated
  assert.deepEqual(
    rows.map((r) => r.id),
    ['1', '2', '3']
  );
});

test('formatReviewerLabel protects viewer privacy', () => {
  assert.equal(formatReviewerLabel({ userId: 'abc' }, 'abc'), 'You');
  assert.equal(formatReviewerLabel({ userId: 'xyz' }, 'abc'), 'Netflix Viewer');
  assert.equal(formatReviewerLabel({ userId: 'xyz' }, ''), 'Netflix Viewer');
});
