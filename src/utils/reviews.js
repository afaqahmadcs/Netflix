export const REVIEW_MIN_RATING = 1;
export const REVIEW_MAX_RATING = 5;
export const REVIEW_MIN_BODY_LENGTH = 5;
export const REVIEW_MAX_TITLE_LENGTH = 100;
export const REVIEW_MAX_BODY_LENGTH = 1500;

export const MODERATION_STATUS_META = {
  approved: { label: 'Published', tone: 'emerald' },
  pending: { label: 'Pending Review', tone: 'amber' },
  hidden: { label: 'Hidden', tone: 'neutral' },
};

/**
 * Validate a customer review form against public.reviews DB constraints.
 * Returns { ok: true, value } or { ok: false, errors: { rating?, title?, body? } }.
 */
export function validateReviewInput({ rating, title = '', body = '' } = {}) {
  const errors = {};
  const numericRating = Number(rating);
  if (
    !Number.isInteger(numericRating) ||
    numericRating < REVIEW_MIN_RATING ||
    numericRating > REVIEW_MAX_RATING
  ) {
    errors.rating = 'Please select a star rating from 1 to 5.';
  }

  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (cleanTitle.length > REVIEW_MAX_TITLE_LENGTH) {
    errors.title = `Headline must be ${REVIEW_MAX_TITLE_LENGTH} characters or fewer.`;
  }

  const cleanBody = typeof body === 'string' ? body.trim() : '';
  if (cleanBody.length < REVIEW_MIN_BODY_LENGTH) {
    errors.body = `Review must be at least ${REVIEW_MIN_BODY_LENGTH} characters.`;
  } else if (cleanBody.length > REVIEW_MAX_BODY_LENGTH) {
    errors.body = `Review must be ${REVIEW_MAX_BODY_LENGTH} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      rating: numericRating,
      title: cleanTitle || null,
      body: cleanBody,
    },
  };
}

/**
 * Compute aggregate rating stats using ONLY publicly approved reviews.
 * Pending/hidden reviews owned by the current user never skew the public average.
 */
export function computeReviewStats(reviews = []) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (!Array.isArray(reviews)) {
    return {
      approvedCount: 0,
      average: null,
      distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0, percent: 0 })),
    };
  }

  let approvedCount = 0;
  let sum = 0;
  for (const r of reviews) {
    if (!r || r.moderationStatus !== 'approved') continue;
    const score = Number(r.rating);
    if (!Number.isInteger(score) || score < 1 || score > 5) continue;
    approvedCount += 1;
    sum += score;
    counts[score] += 1;
  }

  const average = approvedCount > 0 ? Math.round((sum / approvedCount) * 10) / 10 : null;
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: counts[stars],
    percent: approvedCount > 0 ? Math.round((counts[stars] / approvedCount) * 100) : 0,
  }));

  return { approvedCount, average, distribution };
}

/**
 * Sort reviews without mutating input array.
 * Keeps the current user's own review pinned first only when `pinOwn` is true.
 */
export function sortReviews(reviews = [], sortBy = 'newest', currentUserId = '') {
  if (!Array.isArray(reviews)) return [];
  const copy = [...reviews];
  copy.sort((a, b) => {
    const aOwn = Boolean(currentUserId && a?.userId === currentUserId);
    const bOwn = Boolean(currentUserId && b?.userId === currentUserId);
    if (aOwn !== bOwn) return aOwn ? -1 : 1;

    if (sortBy === 'highest') {
      const diff = (Number(b?.rating) || 0) - (Number(a?.rating) || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === 'lowest') {
      const diff = (Number(a?.rating) || 0) - (Number(b?.rating) || 0);
      if (diff !== 0) return diff;
    }

    const aTime = new Date(a?.createdAt || 0).getTime() || 0;
    const bTime = new Date(b?.createdAt || 0).getTime() || 0;
    return bTime - aTime;
  });
  return copy;
}

/**
 * Privacy-safe display label (profiles table RLS restricts reads to own/admin).
 */
export function formatReviewerLabel(review, currentUserId = '') {
  if (currentUserId && review?.userId === currentUserId) {
    return 'You';
  }
  return 'Netflix Viewer';
}
