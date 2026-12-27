/**
 * Real Netflix-style content-based recommendation engine.
 * Driven strictly by the signed-in user's REAL Supabase signals:
 *   - `likedIds` (strongest affinity: user explicitly liked the title)
 *   - `watchlistIds` (strong intent: user saved it to My List)
 *   - `watchedMovieIds` (recency-weighted viewing history from `trailer_history`)
 *
 * Returns zero personalized rows when the user has no activity (no fake data).
 */

function addWeight(map, key, amount) {
  if (!key || !amount) return;
  const k = String(key).toLowerCase();
  map.set(k, (map.get(k) || 0) + amount);
}

function getGenreKeys(movie) {
  return (movie?.genres || [])
    .map((g) => (typeof g === 'string' ? g : g?.slug || g?.name))
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());
}

/**
 * Build a weighted affinity profile from the user's real history, likes, and My List.
 */
export function buildTasteProfile(titles = [], { watchedMovieIds = [], likedIds = [], watchlistIds = [] } = {}) {
  const byId = new Map(titles.map((t) => [t.id, t]));
  const genres = new Map();
  const industries = new Map();
  const languages = new Map();
  const contentTypes = new Map();
  const seenSignals = new Set();

  const applySignal = (movie, weight) => {
    if (!movie || !weight) return;
    seenSignals.add(movie.id);
    for (const g of getGenreKeys(movie)) addWeight(genres, g, weight * 1.4);
    if (movie.industry?.slug || movie.industry?.name) {
      addWeight(industries, movie.industry.slug || movie.industry.name, weight * 1.0);
    }
    if (movie.language) addWeight(languages, movie.language, weight * 0.9);
    if (movie.contentType) addWeight(contentTypes, movie.contentType, weight * 0.8);
  };

  // Likes: strongest positive taste signal
  for (const id of likedIds) {
    applySignal(byId.get(id), 5);
  }

  // Watchlist: strong intent signal
  for (const id of watchlistIds) {
    applySignal(byId.get(id), 4);
  }

  // Recent trailer watches: recency-weighted (newest = strongest)
  watchedMovieIds.slice(0, 20).forEach((id, index) => {
    const decay = Math.max(0.35, 1 - index * 0.05);
    applySignal(byId.get(id), 3.5 * decay);
  });

  return {
    hasSignals: seenSignals.size > 0,
    genres,
    industries,
    languages,
    contentTypes,
    seenSignals,
    likedSet: new Set(likedIds),
    watchedSet: new Set(watchedMovieIds),
  };
}

/**
 * Score a single title against a taste profile.
 */
export function scoreTitleForProfile(movie, profile, { jitter = 0 } = {}) {
  if (!movie || !profile?.hasSignals) return 0;
  let score = 0;

  for (const g of getGenreKeys(movie)) {
    score += profile.genres.get(g) || 0;
  }
  const indKey = (movie.industry?.slug || movie.industry?.name || '').toLowerCase();
  if (indKey) score += profile.industries.get(indKey) || 0;
  if (movie.language) score += profile.languages.get(movie.language.toLowerCase()) || 0;
  if (movie.contentType) score += profile.contentTypes.get(movie.contentType.toLowerCase()) || 0;

  // Slightly boost titles with verified/ready trailers & fresh releases
  if (movie.primaryTrailer?.youtubeVideoId) score += 0.6;
  if (Number(movie.releaseYear) >= new Date().getFullYear() - 1) score += 0.4;

  // Gently push already-watched titles slightly lower in discovery rows so fresh matches lead
  if (profile.watchedSet.has(movie.id)) score *= 0.55;

  if (jitter > 0) score += Math.random() * jitter;
  return score;
}

/**
 * Return titles ranked by similarity to one specific anchor title
 * (powers "Because You Watched <Title>" / "Because You Liked <Title>").
 */
export function findSimilarToAnchor(titles = [], anchor, limit = 16) {
  if (!anchor || !titles.length) return [];
  const anchorGenres = new Set(getGenreKeys(anchor));
  const anchorIndustry = (anchor.industry?.slug || anchor.industry?.name || '').toLowerCase();
  const anchorLang = (anchor.language || '').toLowerCase();
  const anchorType = (anchor.contentType || '').toLowerCase();
  const anchorYear = Number(anchor.releaseYear) || 0;

  return titles
    .filter((item) => item.id !== anchor.id)
    .map((item) => {
      let score = 0;
      for (const g of getGenreKeys(item)) {
        if (anchorGenres.has(g)) score += 3.5;
      }
      const itemInd = (item.industry?.slug || item.industry?.name || '').toLowerCase();
      if (anchorIndustry && itemInd === anchorIndustry) score += 2.5;
      if (anchorLang && (item.language || '').toLowerCase() === anchorLang) score += 2.0;
      if (anchorType && (item.contentType || '').toLowerCase() === anchorType) score += 1.8;
      if (anchorYear && Number(item.releaseYear)) {
        const diff = Math.abs(Number(item.releaseYear) - anchorYear);
        if (diff <= 3) score += 1.0;
        else if (diff <= 8) score += 0.4;
      }
      // Subtle jitter so order refreshes naturally among equal matches
      score += Math.random() * 0.45;
      return { item, score };
    })
    .filter((entry) => entry.score >= 2.0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

/**
 * Generate personalized homepage rows from the user's real Supabase activity.
 */
export function buildPersonalizedRows(
  titles = [],
  { watchedMovieIds = [], likedIds = [], watchlistIds = [] } = {}
) {
  const byId = new Map(titles.map((t) => [t.id, t]));
  const profile = buildTasteProfile(titles, { watchedMovieIds, likedIds, watchlistIds });
  const rows = [];

  if (!profile.hasSignals) {
    return { profile, rows };
  }

  // 1. "Top Picks for You" — ranked strictly by user taste vector
  const topPicks = titles
    .map((item) => ({ item, score: scoreTitleForProfile(item, profile, { jitter: 0.9 }) }))
    .filter((entry) => entry.score > 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 18)
    .map((entry) => entry.item);

  if (topPicks.length >= 3) {
    rows.push({
      id: 'personalized-top-picks',
      title: 'Top Picks for You',
      movies: topPicks,
    });
  }

  // 2. "Because You Watched <Most Recent Title>"
  const lastWatched = watchedMovieIds.map((id) => byId.get(id)).find(Boolean) || null;
  if (lastWatched) {
    const similarWatched = findSimilarToAnchor(titles, lastWatched, 16);
    if (similarWatched.length >= 3) {
      rows.push({
        id: `because-watched-${lastWatched.id}`,
        title: `Because You Watched ${lastWatched.title}`,
        movies: similarWatched,
      });
    }
  }

  // 3. "Because You Liked <Most Recent Liked Title>" (if distinct from lastWatched)
  const lastLiked = likedIds
    .map((id) => byId.get(id))
    .find((m) => m && m.id !== lastWatched?.id) || null;
  if (lastLiked) {
    const similarLiked = findSimilarToAnchor(titles, lastLiked, 16);
    if (similarLiked.length >= 3) {
      rows.push({
        id: `because-liked-${lastLiked.id}`,
        title: `Because You Liked ${lastLiked.title}`,
        movies: similarLiked,
      });
    }
  }

  return { profile, rows };
}
