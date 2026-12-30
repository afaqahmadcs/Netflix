import { requireSupabase } from '../lib/supabaseClient';
import { normalizeDbError } from '../lib/dbErrors';
import { validateReviewInput } from '../utils/reviews';

function mapReview(row) {
  if (!row) return null;
  return {
    id: row.id,
    movieId: row.movie_id,
    userId: row.user_id,
    rating: Number(row.rating),
    title: row.title || null,
    body: row.body || '',
    moderationStatus: row.moderation_status || 'pending',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function throwNormalized(error, fallback) {
  const normalized = normalizeDbError(error, fallback);
  const err = new Error(normalized.message);
  err.code = normalized.code;
  throw err;
}

/**
 * Fetch reviews visible to the caller for a specific movie/series/anime.
 * RLS enforces: approved reviews + caller's own pending/hidden review (never other users' private profile data).
 */
export async function fetchMovieReviews(movieId, { limit = 50 } = {}) {
  if (!movieId) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('reviews')
    .select('id, movie_id, user_id, rating, title, body, moderation_status, created_at, updated_at')
    .eq('movie_id', movieId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throwNormalized(error, 'Unable to load reviews right now.');
  return (data || []).map(mapReview).filter(Boolean);
}

/**
 * Insert or update the signed-in user's single review for a title (UNIQUE(movie_id, user_id)).
 * Never sends moderation_status; database trigger enforces 'pending' for non-admins.
 */
export async function saveMyReview({ movieId, userId, existingReviewId = null, rating, title, body }) {
  if (!movieId || !userId) {
    throw new Error('You must be signed in to submit a review.');
  }
  const validation = validateReviewInput({ rating, title, body });
  if (!validation.ok) {
    const firstMsg = Object.values(validation.errors)[0] || 'Please check your review input.';
    const err = new Error(firstMsg);
    err.fieldErrors = validation.errors;
    throw err;
  }

  const client = requireSupabase();
  const payload = {
    rating: validation.value.rating,
    title: validation.value.title,
    body: validation.value.body,
  };

  if (existingReviewId) {
    const { data, error } = await client
      .from('reviews')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', existingReviewId)
      .eq('user_id', userId)
      .select('id, movie_id, user_id, rating, title, body, moderation_status, created_at, updated_at')
      .single();

    if (error) throwNormalized(error, 'Unable to update your review.');
    return mapReview(data);
  }

  const { data, error } = await client
    .from('reviews')
    .insert({
      movie_id: movieId,
      user_id: userId,
      ...payload,
    })
    .select('id, movie_id, user_id, rating, title, body, moderation_status, created_at, updated_at')
    .single();

  if (error) throwNormalized(error, 'Unable to submit your review.');
  return mapReview(data);
}

/**
 * Delete only the signed-in user's own review (RLS enforced).
 */
export async function deleteMyReview(reviewId, userId) {
  if (!reviewId || !userId) {
    throw new Error('Unable to remove this review.');
  }
  const client = requireSupabase();
  const { error } = await client
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .eq('user_id', userId);

  if (error) throwNormalized(error, 'Unable to delete your review.');
  return true;
}
