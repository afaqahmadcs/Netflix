import { requireSupabase, supabase } from '../lib/supabaseClient';
import { normalizeDbError } from '../lib/dbErrors';
import { buildHomepageSections, fetchPublishedCatalog } from './catalogService';

function throwNormalized(error, fallback) {
  const normalized = normalizeDbError(error, fallback);
  const err = new Error(normalized.message);
  err.code = normalized.code;
  throw err;
}

/**
 * Return current authenticated Supabase user, or null if signed out / unconfigured.
 */
export async function getCurrentUser() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data?.user || null;
}

/**
 * Load signed-in user's saved watchlist IDs, liked title IDs, and recent trailer history IDs.
 * Strictly read-only against Supabase; never invents local records.
 */
export async function fetchUserEngagement(userId) {
  if (!userId) {
    return { watchlistIds: [], likedIds: [], historyRows: [] };
  }
  const client = requireSupabase();
  const [watchlistRes, likesRes, historyRes] = await Promise.all([
    client
      .from('watchlist')
      .select('movie_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    client
      .from('title_likes')
      .select('movie_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    client
      .from('trailer_history')
      .select('id, movie_id, trailer_id, watched_at')
      .eq('user_id', userId)
      .order('watched_at', { ascending: false })
      .limit(30),
  ]);

  if (watchlistRes.error) throwNormalized(watchlistRes.error, 'Failed to load My List.');
  if (likesRes.error) throwNormalized(likesRes.error, 'Failed to load liked titles.');
  if (historyRes.error) throwNormalized(historyRes.error, 'Failed to load trailer history.');

  return {
    watchlistIds: (watchlistRes.data || []).map((r) => r.movie_id),
    likedIds: (likesRes.data || []).map((r) => r.movie_id),
    historyRows: historyRes.data || [],
  };
}

export async function toggleWatchlistItem(userId, movieId, currentlySaved) {
  const client = requireSupabase();
  if (currentlySaved) {
    const { error } = await client
      .from('watchlist')
      .delete()
      .eq('user_id', userId)
      .eq('movie_id', movieId);
    if (error) throwNormalized(error, 'Failed to remove title from My List.');
    return false;
  }
  const { error } = await client
    .from('watchlist')
    .insert({ user_id: userId, movie_id: movieId });
  if (error) throwNormalized(error, 'Failed to save title to My List.');
  return true;
}

export async function toggleTitleLike(userId, movieId, currentlyLiked) {
  const client = requireSupabase();
  if (currentlyLiked) {
    const { error } = await client
      .from('title_likes')
      .delete()
      .eq('user_id', userId)
      .eq('movie_id', movieId);
    if (error) throwNormalized(error, 'Failed to remove like.');
    return false;
  }
  const { error } = await client
    .from('title_likes')
    .insert({ user_id: userId, movie_id: movieId });
  if (error) throwNormalized(error, 'Failed to like title.');
  return true;
}

export async function recordTrailerHistoryView(userId, movieId, trailerId) {
  if (!userId || !movieId || !trailerId) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('trailer_history')
    .insert({
      user_id: userId,
      movie_id: movieId,
      trailer_id: trailerId,
    })
    .select('id, movie_id, trailer_id, watched_at')
    .single();
  if (error) throwNormalized(error, 'Failed to record trailer view.');
  return data;
}

/**
 * Resolve signed-in user's engagement IDs to full catalog title objects.
 */
export async function fetchMyNetflixData(userId) {
  if (!userId) {
    return { watchlist: [], liked: [], watchedTrailers: [] };
  }
  const [catalog, engagement] = await Promise.all([
    fetchPublishedCatalog(),
    fetchUserEngagement(userId),
  ]);
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const watchlist = engagement.watchlistIds.map((id) => byId.get(id)).filter(Boolean);
  const liked = engagement.likedIds.map((id) => byId.get(id)).filter(Boolean);

  // Deduplicate watched trailers by trailer_id while keeping most-recent watched_at
  const seenTrailers = new Set();
  const watchedTrailers = [];
  for (const row of engagement.historyRows) {
    const movie = byId.get(row.movie_id);
    if (!movie) continue;
    const key = `${row.movie_id}:${row.trailer_id}`;
    if (seenTrailers.has(key)) continue;
    seenTrailers.add(key);
    const trailer = movie.trailers.find((t) => t.id === row.trailer_id) || movie.primaryTrailer;
    if (trailer) {
      watchedTrailers.push({ movie, trailer, watchedAt: row.watched_at });
    }
  }

  return { watchlist, liked, watchedTrailers, sections: buildHomepageSections(catalog) };
}
