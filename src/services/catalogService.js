import castByTitle from '../data/castByTitle.json';
import categoryOrder from '../data/categoryOrder.json';
import extraBackdrops from '../data/extraBackdrops.json';
import { requireSupabase } from '../lib/supabaseClient';
import { normalizeDbError } from '../lib/dbErrors';
import { formatContentType, formatDuration } from '../utils/formatters';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  isValidYouTubeVideoId,
} from '../utils/youtube';

const EXCLUDED_SLUGS = new Set(['the-legend-of-maula-jatt-2022']);

function isExcludedTitle(rowOrTitle) {
  if (!rowOrTitle?.slug) return false;
  return EXCLUDED_SLUGS.has(rowOrTitle.slug);
}

function normalizeLookupKey(title) {
  return String(title || '').trim().toLowerCase();
}

const TITLE_SELECT = `
  id,
  title,
  original_title,
  slug,
  short_description,
  synopsis,
  poster_url,
  backdrop_url,
  thumbnail_url,
  release_date,
  release_year,
  runtime_minutes,
  language,
  subtitles,
  country,
  director,
  cast_members,
  age_rating,
  content_type,
  status,
  is_featured,
  is_international,
  cinema_available,
  base_price_pkr,
  total_seasons,
  episode_count,
  mood_tags,
  maturity_notes,
  created_at,
  industry:industries ( id, name, slug, is_active ),
  movie_genres (
    genre:genres ( id, name, slug, is_active )
  ),
  trailers (
    id,
    movie_id,
    title,
    youtube_url,
    youtube_video_id,
    trailer_type,
    thumbnail_url,
    embed_status,
    display_order,
    is_primary,
    is_active,
    created_at
  )
`;

const TITLE_DETAIL_SELECT = `
  ${TITLE_SELECT},
  movie_ott_availability (
    id,
    region_code,
    official_url,
    availability_status,
    last_verified_at,
    provider:ott_providers ( id, name, slug, logo_url, website_url, is_active )
  )
`;

function normalizeTrailer(row) {
  if (!row) return null;
  const videoId = isValidYouTubeVideoId(row.youtube_video_id) ? row.youtube_video_id.trim() : null;
  const watchUrl = videoId ? buildYouTubeWatchUrl(videoId) : row.youtube_url || null;
  const embedUrl = videoId ? buildYouTubeEmbedUrl(videoId) : null;
  const thumbnailUrl =
    row.thumbnail_url || (videoId ? buildYouTubeThumbnailUrl(videoId, 'hqdefault') : null);

  return {
    id: row.id,
    movieId: row.movie_id,
    title: row.title || 'Trailer',
    youtubeUrl: watchUrl,
    youtubeVideoId: videoId,
    embedUrl,
    trailerType: row.trailer_type || 'official_trailer',
    thumbnailUrl,
    embedStatus: row.embed_status || 'unverified',
    displayOrder: Number(row.display_order) || 0,
    isPrimary: Boolean(row.is_primary),
    isActive: row.is_active !== false,
    createdAt: row.created_at || null,
  };
}

function sortTrailers(trailers = []) {
  return [...trailers].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
}

function normalizeTitle(row) {
  if (!row) return null;

  const trailers = sortTrailers(
    (Array.isArray(row.trailers) ? row.trailers : [])
      .filter((t) => t && t.is_active !== false)
      .map(normalizeTrailer)
      .filter(Boolean)
  );

  const primaryTrailer = trailers.find((t) => t.isPrimary) || trailers[0] || null;

  const genres = (Array.isArray(row.movie_genres) ? row.movie_genres : [])
    .map((mg) => mg?.genre)
    .filter((g) => g && g.is_active !== false);

  const industry = row.industry && row.industry.is_active !== false ? row.industry : null;

  const ottProviders = (Array.isArray(row.movie_ott_availability) ? row.movie_ott_availability : [])
    .filter((item) => item && item.availability_status !== 'unavailable' && item.provider?.is_active !== false)
    .map((item) => ({
      id: item.id,
      regionCode: item.region_code,
      officialUrl: item.official_url,
      availabilityStatus: item.availability_status,
      lastVerifiedAt: item.last_verified_at,
      name: item.provider?.name || 'Provider',
      slug: item.provider?.slug || '',
      logoUrl: item.provider?.logo_url || null,
      websiteUrl: item.provider?.website_url || null,
    }));

  // Strict artwork priority: real movie artwork (DB or verified TMDB backfill) -> stored primary trailer thumbnail -> null (typographic fallback)
  const tmdbFallback = extraBackdrops[row.slug] || null;
  const resolvedBackdrop = row.backdrop_url || tmdbFallback?.backdropUrl || null;
  const resolvedPoster = row.poster_url || tmdbFallback?.posterUrl || null;
  const movieArtwork = resolvedBackdrop || resolvedPoster || row.thumbnail_url || null;
  const trailerThumb = primaryTrailer?.thumbnailUrl || null;
  const previewImage = movieArtwork || trailerThumb || null;
  const previewSource = movieArtwork ? 'movie' : trailerThumb ? 'trailer' : 'none';

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    originalTitle: row.original_title || null,
    description: row.short_description || row.synopsis || '',
    synopsis: row.synopsis || row.short_description || '',
    posterUrl: resolvedPoster,
    backdropUrl: resolvedBackdrop,
    thumbnailUrl: row.thumbnail_url || resolvedBackdrop || null,
    previewImage,
    previewSource,
    releaseDate: row.release_date || null,
    releaseYear: row.release_year || null,
    runtimeMinutes: row.runtime_minutes || null,
    duration: formatDuration(row.runtime_minutes),
    language: row.language || null,
    subtitles: Array.isArray(row.subtitles) ? row.subtitles : [],
    country: row.country || null,
    director: row.director || null,
    castMembers: Array.isArray(row.cast_members) ? row.cast_members : [],
    castProfiles: castByTitle[normalizeLookupKey(row.title)] || [],
    ageRating: row.age_rating || null,
    contentType: row.content_type || 'movie',
    contentTypeLabel: formatContentType(row.content_type),
    status: row.status || 'published',
    isFeatured: Boolean(row.is_featured),
    isInternational: Boolean(row.is_international),
    cinemaAvailable: Boolean(row.cinema_available),
    basePricePkr: Number(row.base_price_pkr) || 0,
    totalSeasons: row.total_seasons || null,
    episodeCount: row.episode_count || null,
    moodTags: Array.isArray(row.mood_tags) ? row.mood_tags : [],
    maturityNotes: row.maturity_notes || null,
    createdAt: row.created_at || null,
    industry,
    genres,
    trailers,
    primaryTrailer,
    ottProviders,
  };
}

function throwNormalized(error, fallback) {
  const normalized = normalizeDbError(error, fallback);
  const err = new Error(normalized.message);
  err.code = normalized.code;
  throw err;
}

/**
 * Fetch all published and upcoming discovery titles with industry, genres, and active trailers.
 */
export async function fetchPublishedCatalog() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('movies')
    .select(TITLE_SELECT)
    .in('status', ['published', 'upcoming'])
    .order('is_featured', { ascending: false })
    .order('release_year', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) {
    throwNormalized(error, 'Failed to load Netflix catalog.');
  }

  return (data || [])
    .filter((row) => !isExcludedTitle(row))
    .map(normalizeTitle)
    .filter(Boolean);
}

/**
 * Fetch one published/upcoming title by slug including full trailer list and OTT availability.
 * Returns null when no matching title exists.
 */
export async function fetchTitleBySlug(slug) {
  if (!slug || typeof slug !== 'string' || EXCLUDED_SLUGS.has(slug)) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('movies')
    .select(TITLE_DETAIL_SELECT)
    .eq('slug', slug)
    .in('status', ['published', 'upcoming'])
    .maybeSingle();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throwNormalized(error, 'Failed to load title details.');
  }

  return data ? normalizeTitle(data) : null;
}

/**
 * Fetch related published titles sharing the same industry or content type.
 */
export async function fetchRelatedTitles(title, limit = 10) {
  if (!title?.id) return [];
  const client = requireSupabase();

  const orFilters = [];
  if (title.industry?.id) orFilters.push(`industry_id.eq.${title.industry.id}`);
  if (title.contentType) orFilters.push(`content_type.eq.${title.contentType}`);

  let query = client
    .from('movies')
    .select(TITLE_SELECT)
    .in('status', ['published', 'upcoming'])
    .neq('id', title.id)
    .order('is_featured', { ascending: false })
    .order('release_year', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (orFilters.length > 0) {
    query = query.or(orFilters.join(','));
  }

  const { data, error } = await query;
  if (error) {
    throwNormalized(error, 'Failed to load related titles.');
  }

  return (data || [])
    .filter((row) => !isExcludedTitle(row))
    .map(normalizeTitle)
    .filter(Boolean);
}

/**
 * Fetch active industries and genres for catalogue filter controls.
 */
export async function fetchFilterOptions() {
  const client = requireSupabase();
  const [industriesRes, genresRes] = await Promise.all([
    client
      .from('industries')
      .select('id, name, slug')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    client
      .from('genres')
      .select('id, name, slug')
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ]);

  if (industriesRes.error) {
    throwNormalized(industriesRes.error, 'Failed to load industries.');
  }
  if (genresRes.error) {
    throwNormalized(genresRes.error, 'Failed to load genres.');
  }

  return {
    industries: industriesRes.data || [],
    genres: genresRes.data || [],
  };
}

/**
 * Non-mutating Fisher-Yates shuffle so every page entry/refresh displays fresh order.
 */
export function shuffleArray(items = []) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Pick live Supabase titles matching an ordered list of title strings from categoryOrder.json.
 * Never fabricates or duplicates movie objects — returns only matching DB records.
 */
function pickByOrderedTitles(titlesByKey, orderedNames = []) {
  const seen = new Set();
  const matched = [];
  for (const rawName of orderedNames) {
    const key = normalizeLookupKey(rawName);
    const item = titlesByKey.get(key);
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      matched.push(item);
    }
  }
  return matched;
}

function hasGenreSlug(title, slugs = []) {
  return Boolean(title?.genres?.some((g) => slugs.includes(g.slug)));
}

function isSeries(title) {
  return title.contentType === 'web_series' || title.contentType === 'tv_show';
}

/**
 * Build rich, 100% live Supabase-driven Netflix-style homepage rows.
 * - Keeps exact sorted order for Top Rated (rating 8.0+) & New Releases (2025-2026).
 * - Merges all 149 live titles (Batch 1, 2 & 3) into matching genre/type rows.
 * - Never fabricates fake Top 10 rankings or fake "Because You Watched" history.
 */
export function buildHomepageSections(titles = [], { shuffle = true } = {}) {
  const visibleTitles = titles.filter((t) => !isExcludedTitle(t));
  const maybeShuffle = (arr) => (shuffle ? shuffleArray(arr) : arr);

  const titlesByKey = new Map();
  for (const t of visibleTitles) {
    const key = normalizeLookupKey(t.title);
    if (key && !titlesByKey.has(key)) {
      titlesByKey.set(key, t);
    }
  }

  // Prefer titles with real backdrop_url AND an active trailer for the Hero Billboard
  const heroPoolWithArtAndTrailer = visibleTitles.filter(
    (t) => Boolean(t.backdropUrl) && Boolean(t.primaryTrailer?.youtubeVideoId)
  );
  const heroPoolWithArt = visibleTitles.filter((t) => Boolean(t.backdropUrl));
  const heroSource =
    heroPoolWithArtAndTrailer.length > 0
      ? heroPoolWithArtAndTrailer
      : heroPoolWithArt.length > 0
        ? heroPoolWithArt
        : visibleTitles;

  const heroTitles = maybeShuffle(heroSource);

  const topRated = pickByOrderedTitles(titlesByKey, categoryOrder.top_rated);
  const newReleases = pickByOrderedTitles(titlesByKey, categoryOrder.new_releases);
  const actionCrime = maybeShuffle(pickByOrderedTitles(titlesByKey, categoryOrder.action_crime));
  const romanceDrama = maybeShuffle(pickByOrderedTitles(titlesByKey, categoryOrder.romance_drama));
  const horrorMysteryScifi = maybeShuffle(
    pickByOrderedTitles(titlesByKey, categoryOrder.horror_mystery_scifi)
  );
  const animationAnime = maybeShuffle(
    pickByOrderedTitles(titlesByKey, categoryOrder.animation_anime)
  );
  const comedyFamily = maybeShuffle(pickByOrderedTitles(titlesByKey, categoryOrder.comedy_family));
  const holiday = maybeShuffle(pickByOrderedTitles(titlesByKey, categoryOrder.holiday));
  const movies = maybeShuffle(pickByOrderedTitles(titlesByKey, categoryOrder.movies));
  const tvShows = maybeShuffle(pickByOrderedTitles(titlesByKey, categoryOrder.tv_shows));

  const categorizedIds = new Set(
    [
      ...topRated,
      ...newReleases,
      ...actionCrime,
      ...romanceDrama,
      ...horrorMysteryScifi,
      ...animationAnime,
      ...comedyFamily,
      ...holiday,
      ...movies,
      ...tvShows,
    ].map((t) => t.id)
  );

  const moreDiscoveries = maybeShuffle(
    visibleTitles.filter((t) => !categorizedIds.has(t.id))
  );

  // Additional curated real-data rows inspired by the user's Netflix category list
  const todaysPicks = maybeShuffle(visibleTitles.filter((t) => t.backdropUrl)).slice(0, 20);
  const newReleasesAll = [
    ...newReleases,
    ...visibleTitles.filter(
      (t) =>
        Number(t.releaseYear) >= 2026 &&
        !newReleases.some((nr) => nr.id === t.id)
    ),
  ];
  const intlActionAdventure = maybeShuffle(
    visibleTitles.filter((t) => t.isInternational && hasGenreSlug(t, ['action', 'adventure']))
  );
  const scifiShows = maybeShuffle(
    visibleTitles.filter((t) => isSeries(t) && hasGenreSlug(t, ['sci-fi']))
  );
  const criticallyAcclaimedShows = maybeShuffle(
    topRated.filter((t) => isSeries(t))
  );
  const suspensefulThrillers = maybeShuffle(
    visibleTitles.filter((t) => hasGenreSlug(t, ['thriller']))
  );
  const weThinkYoullLove = maybeShuffle(
    visibleTitles.filter((t) => t.isFeatured || topRated.some((tr) => tr.id === t.id))
  ).slice(0, 20);
  const tvDramas = maybeShuffle(
    visibleTitles.filter((t) => isSeries(t) && hasGenreSlug(t, ['drama']))
  );
  const tvThrillersMysteries = maybeShuffle(
    visibleTitles.filter((t) => isSeries(t) && hasGenreSlug(t, ['thriller', 'crime-mystery']))
  );
  const adrenalineMovies = maybeShuffle(
    visibleTitles.filter((t) => t.contentType === 'movie' && hasGenreSlug(t, ['action', 'adventure']))
  );
  const excitingTvShows = maybeShuffle(
    visibleTitles.filter((t) => isSeries(t) && hasGenreSlug(t, ['action', 'thriller', 'sci-fi']))
  );
  const scifiFantasyAll = maybeShuffle(
    visibleTitles.filter((t) => hasGenreSlug(t, ['sci-fi', 'adventure']))
  );
  const internationalTvShows = maybeShuffle(
    visibleTitles.filter((t) => isSeries(t) && t.isInternational)
  );
  const crimeDramas = maybeShuffle(
    visibleTitles.filter((t) => hasGenreSlug(t, ['crime-mystery']) && hasGenreSlug(t, ['drama']))
  );
  const documentariesAndSpecials = maybeShuffle(
    visibleTitles.filter((t) => t.contentType === 'documentary' || t.contentType === 'special')
  );
  const upcomingReleases = maybeShuffle(
    visibleTitles.filter((t) => t.status === 'upcoming' || Number(t.releaseYear) >= 2027)
  );
  const allAnimeAndAnimation = maybeShuffle([
    ...animationAnime,
    ...visibleTitles.filter(
      (t) =>
        t.contentType === 'anime' &&
        !animationAnime.some((a) => a.id === t.id)
    ),
  ]);
  const bollywoodSouthAsia = maybeShuffle(
    visibleTitles.filter((t) => ['bollywood', 'pakistani'].includes(t.industry?.slug))
  );
  const koreanWave = maybeShuffle(
    visibleTitles.filter((t) => t.industry?.slug === 'korean')
  );
  const allMovies = maybeShuffle(visibleTitles.filter((t) => t.contentType === 'movie'));
  const allTvShows = maybeShuffle(visibleTitles.filter((t) => isSeries(t)));

  return {
    heroTitles,
    topRated,
    newReleases: newReleasesAll,
    todaysPicks,
    intlActionAdventure,
    scifiShows,
    criticallyAcclaimedShows,
    suspensefulThrillers,
    weThinkYoullLove,
    holiday,
    tvDramas,
    tvThrillersMysteries,
    adrenalineMovies,
    excitingTvShows,
    scifiFantasyAll,
    internationalTvShows,
    crimeDramas,
    actionCrime,
    romanceDrama,
    horrorMysteryScifi,
    animationAnime: allAnimeAndAnimation,
    comedyFamily,
    documentariesAndSpecials,
    upcomingReleases,
    bollywoodSouthAsia,
    koreanWave,
    movies: allMovies,
    tvShows: allTvShows,
    moreDiscoveries,
  };
}
