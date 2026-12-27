import { requireSupabase } from '../lib/supabaseClient';
import { normalizeDbError } from '../lib/dbErrors';
import {
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  isValidHttpUrl,
  isValidYouTubeVideoId,
} from '../utils/youtube';

const VALID_CONTENT_TYPES = new Set([
  'movie',
  'web_series',
  'tv_show',
  'documentary',
  'anime',
  'special',
]);
const VALID_MOVIE_STATUSES = new Set(['draft', 'published', 'upcoming', 'archived']);
const VALID_TRAILER_TYPES = new Set([
  'official_trailer',
  'teaser',
  'clip',
  'featurette',
  'recap',
]);
const VALID_EMBED_STATUSES = new Set(['unverified', 'embeddable', 'restricted', 'unavailable']);
const VALID_REVIEW_STATUSES = new Set(['pending', 'approved', 'hidden']);
const VALID_OTT_STATUSES = new Set(['available', 'coming_soon', 'leaving_soon', 'unavailable']);
const ALLOWED_BUCKETS = new Set(['movie-artwork', 'cast-images', 'cinema-images', 'avatars']);
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REGION_RE = /^[A-Z]{2}$/;

function ok(data) {
  return { data, error: null };
}

function fail(error, fallback) {
  const normalized = normalizeDbError(error, fallback);
  return { data: null, error: normalized };
}

function validationError(message) {
  return { data: null, error: { code: 'VALIDATION_ERROR', message } };
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function ensureAdminSession() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('is_admin');
  if (error || data !== true) {
    const err = new Error('Administrator access required.');
    err.code = '42501';
    throw err;
  }
  return client;
}

// ============================================================================
// 1. Dashboard Metrics
// ============================================================================
export async function fetchAdminDashboardMetrics() {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.rpc('get_admin_dashboard_metrics');
    if (error) return fail(error, 'Failed to load dashboard metrics.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to load dashboard metrics.');
  }
}

export async function fetchEmbedStatusBreakdown() {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.from('trailers').select('embed_status, is_active');
    if (error) return fail(error, 'Failed to load trailer embed breakdown.');

    const summary = {
      total: (data || []).length,
      active: 0,
      unverified: 0,
      embeddable: 0,
      restricted: 0,
      unavailable: 0,
    };
    for (const row of data || []) {
      if (row.is_active) summary.active += 1;
      if (row.embed_status in summary) summary[row.embed_status] += 1;
    }
    return ok(summary);
  } catch (err) {
    return fail(err, 'Failed to load trailer embed breakdown.');
  }
}

// ============================================================================
// 2. Titles CRUD (Movies, Web Series, TV Shows, Anime, Documentaries, Specials)
// ============================================================================
const ADMIN_TITLE_SELECT = `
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
  industry_id,
  created_at,
  updated_at,
  industry:industries ( id, name, slug, is_active ),
  movie_genres (
    genre_id,
    genre:genres ( id, name, slug, is_active )
  ),
  trailers (
    id,
    title,
    youtube_url,
    youtube_video_id,
    trailer_type,
    thumbnail_url,
    embed_status,
    display_order,
    is_primary,
    is_active,
    last_checked_at,
    created_at
  )
`;

function sanitizeTitlePayload(input, { isUpdate = false } = {}) {
  const payload = {};

  if (!isUpdate || input.title !== undefined) {
    const title = String(input.title || '').trim();
    if (!title) return { error: 'Title is required.' };
    payload.title = title;
  }

  if (!isUpdate || input.slug !== undefined) {
    const rawSlug = input.slug ? slugify(input.slug) : slugify(input.title);
    if (!rawSlug || !SLUG_RE.test(rawSlug)) {
      return { error: 'Slug must use lowercase letters, numbers, and hyphens only.' };
    }
    payload.slug = rawSlug;
  }

  if (input.original_title !== undefined) payload.original_title = input.original_title?.trim() || null;
  if (input.short_description !== undefined) payload.short_description = input.short_description?.trim() || null;
  if (input.synopsis !== undefined) payload.synopsis = input.synopsis?.trim() || null;
  if (input.language !== undefined) payload.language = input.language?.trim() || null;
  if (input.country !== undefined) payload.country = input.country?.trim() || null;
  if (input.director !== undefined) payload.director = input.director?.trim() || null;
  if (input.age_rating !== undefined) payload.age_rating = input.age_rating?.trim() || null;
  if (input.maturity_notes !== undefined) payload.maturity_notes = input.maturity_notes?.trim() || null;
  if (input.industry_id !== undefined) payload.industry_id = input.industry_id || null;
  if (input.release_date !== undefined) payload.release_date = input.release_date || null;

  if (input.release_year !== undefined) {
    if (input.release_year === '' || input.release_year === null) {
      payload.release_year = null;
    } else {
      const yr = Number(input.release_year);
      if (!Number.isInteger(yr) || yr < 1888 || yr > 2100) {
        return { error: 'Release year must be between 1888 and 2100.' };
      }
      payload.release_year = yr;
    }
  }

  if (input.runtime_minutes !== undefined) {
    if (input.runtime_minutes === '' || input.runtime_minutes === null) {
      payload.runtime_minutes = null;
    } else {
      const rt = Number(input.runtime_minutes);
      if (!Number.isInteger(rt) || rt < 1 || rt > 600) {
        return { error: 'Runtime must be between 1 and 600 minutes.' };
      }
      payload.runtime_minutes = rt;
    }
  }

  if (input.total_seasons !== undefined) {
    if (input.total_seasons === '' || input.total_seasons === null) {
      payload.total_seasons = null;
    } else {
      const s = Number(input.total_seasons);
      if (!Number.isInteger(s) || s < 1 || s > 200) {
        return { error: 'Total seasons must be between 1 and 200.' };
      }
      payload.total_seasons = s;
    }
  }

  if (input.episode_count !== undefined) {
    if (input.episode_count === '' || input.episode_count === null) {
      payload.episode_count = null;
    } else {
      const ep = Number(input.episode_count);
      if (!Number.isInteger(ep) || ep < 1 || ep > 5000) {
        return { error: 'Episode count must be between 1 and 5000.' };
      }
      payload.episode_count = ep;
    }
  }

  if (input.content_type !== undefined) {
    if (!VALID_CONTENT_TYPES.has(input.content_type)) {
      return { error: 'Invalid content type.' };
    }
    payload.content_type = input.content_type;
  } else if (!isUpdate) {
    payload.content_type = 'movie';
  }

  if (input.status !== undefined) {
    if (!VALID_MOVIE_STATUSES.has(input.status)) {
      return { error: 'Invalid publication status.' };
    }
    payload.status = input.status;
  } else if (!isUpdate) {
    payload.status = 'draft';
  }

  if (input.is_featured !== undefined) payload.is_featured = Boolean(input.is_featured);
  if (input.is_international !== undefined) payload.is_international = Boolean(input.is_international);
  if (input.cinema_available !== undefined) payload.cinema_available = Boolean(input.cinema_available);
  if (Array.isArray(input.subtitles)) payload.subtitles = input.subtitles;
  if (Array.isArray(input.mood_tags)) payload.mood_tags = input.mood_tags;
  if (Array.isArray(input.cast_members)) payload.cast_members = input.cast_members;

  for (const urlKey of ['poster_url', 'backdrop_url', 'thumbnail_url']) {
    if (input[urlKey] !== undefined) {
      const val = input[urlKey]?.trim() || null;
      if (val && !val.startsWith('/') && !isValidHttpUrl(val)) {
        return { error: `${urlKey} must be a valid http(s) URL or relative path.` };
      }
      payload[urlKey] = val;
    }
  }

  if (!isUpdate && payload.base_price_pkr === undefined) {
    payload.base_price_pkr = 0;
  }

  return { payload };
}

export async function fetchAdminTitles({
  contentTypes = null,
  status = null,
  industryId = null,
  search = '',
  limit = 200,
} = {}) {
  try {
    const client = await ensureAdminSession();
    let query = client
      .from('movies')
      .select(ADMIN_TITLE_SELECT)
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (Array.isArray(contentTypes) && contentTypes.length > 0) {
      query = query.in('content_type', contentTypes);
    }
    if (status && VALID_MOVIE_STATUSES.has(status)) {
      query = query.eq('status', status);
    }
    if (industryId) {
      query = query.eq('industry_id', industryId);
    }
    const q = search.trim();
    if (q) {
      const safe = q.replace(/[%_,()]/g, ' ');
      query = query.or(`title.ilike.%${safe}%,slug.ilike.%${safe}%`);
    }

    const { data, error } = await query;
    if (error) return fail(error, 'Failed to load titles.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load titles.');
  }
}

export async function fetchAdminMovies(options = {}) {
  return fetchAdminTitles({ ...options, contentTypes: ['movie'] });
}

export async function fetchAdminSeries(options = {}) {
  return fetchAdminTitles({
    ...options,
    contentTypes: ['web_series', 'tv_show', 'anime', 'documentary', 'special'],
  });
}

export async function fetchAdminTitleById(id) {
  if (!id) return validationError('Title ID is required.');
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('movies')
      .select(ADMIN_TITLE_SELECT)
      .eq('id', id)
      .single();
    if (error) return fail(error, 'Failed to load title.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to load title.');
  }
}

export async function createAdminTitle(input, genreIds = []) {
  const { payload, error: vErr } = sanitizeTitlePayload(input, { isUpdate: false });
  if (vErr) return validationError(vErr);

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.from('movies').insert(payload).select('*').single();
    if (error) return fail(error, 'Failed to create title.');

    if (Array.isArray(genreIds) && genreIds.length > 0) {
      await replaceTitleGenres(data.id, genreIds);
    }
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to create title.');
  }
}

export async function updateAdminTitle(id, input, genreIds = undefined) {
  if (!id) return validationError('Title ID is required.');
  const { payload, error: vErr } = sanitizeTitlePayload(input, { isUpdate: true });
  if (vErr) return validationError(vErr);

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('movies')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to update title.');

    if (Array.isArray(genreIds)) {
      const gRes = await replaceTitleGenres(id, genreIds);
      if (gRes.error) return gRes;
    }
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update title.');
  }
}

export async function deleteAdminTitle(id) {
  if (!id) return validationError('Title ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.from('movies').delete().eq('id', id);
    if (error) return fail(error, 'Failed to delete title.');
    return ok({ id, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete title.');
  }
}

export async function replaceTitleGenres(movieId, genreIds = []) {
  if (!movieId) return validationError('Title ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error: delErr } = await client.from('movie_genres').delete().eq('movie_id', movieId);
    if (delErr) return fail(delErr, 'Failed to update title genres.');

    const uniqueIds = [...new Set(genreIds.filter(Boolean))];
    if (uniqueIds.length > 0) {
      const rows = uniqueIds.map((genre_id) => ({ movie_id: movieId, genre_id }));
      const { error: insErr } = await client.from('movie_genres').insert(rows);
      if (insErr) return fail(insErr, 'Failed to assign genres.');
    }
    return ok(uniqueIds);
  } catch (err) {
    return fail(err, 'Failed to assign genres.');
  }
}

// ============================================================================
// 3. Genres CRUD
// ============================================================================
export async function fetchAdminGenres() {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('genres')
      .select('id, name, slug, description, is_active, created_at, updated_at')
      .order('name', { ascending: true });
    if (error) return fail(error, 'Failed to load genres.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load genres.');
  }
}

export async function createAdminGenre({ name, slug, description = null, is_active = true }) {
  const cleanName = String(name || '').trim();
  const cleanSlug = slug ? slugify(slug) : slugify(cleanName);
  if (!cleanName) return validationError('Genre name is required.');
  if (!SLUG_RE.test(cleanSlug)) return validationError('Invalid genre slug.');

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('genres')
      .insert({ name: cleanName, slug: cleanSlug, description: description?.trim() || null, is_active: Boolean(is_active) })
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to create genre.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to create genre.');
  }
}

export async function updateAdminGenre(id, input) {
  if (!id) return validationError('Genre ID is required.');
  const payload = {};
  if (input.name !== undefined) {
    const clean = String(input.name || '').trim();
    if (!clean) return validationError('Genre name cannot be empty.');
    payload.name = clean;
  }
  if (input.slug !== undefined) {
    const cleanSlug = slugify(input.slug);
    if (!SLUG_RE.test(cleanSlug)) return validationError('Invalid genre slug.');
    payload.slug = cleanSlug;
  }
  if (input.description !== undefined) payload.description = input.description?.trim() || null;
  if (input.is_active !== undefined) payload.is_active = Boolean(input.is_active);

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.from('genres').update(payload).eq('id', id).select('*').single();
    if (error) return fail(error, 'Failed to update genre.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update genre.');
  }
}

export async function deleteAdminGenre(id) {
  if (!id) return validationError('Genre ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.from('genres').delete().eq('id', id);
    if (error) return fail(error, 'Failed to delete genre.');
    return ok({ id, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete genre.');
  }
}

// ============================================================================
// 4. Industries CRUD
// ============================================================================
export async function fetchAdminIndustries() {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('industries')
      .select('id, name, slug, description, is_active, created_at, updated_at')
      .order('name', { ascending: true });
    if (error) return fail(error, 'Failed to load industries.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load industries.');
  }
}

export async function createAdminIndustry({ name, slug, description = null, is_active = true }) {
  const cleanName = String(name || '').trim();
  const cleanSlug = slug ? slugify(slug) : slugify(cleanName);
  if (!cleanName) return validationError('Industry name is required.');
  if (!SLUG_RE.test(cleanSlug)) return validationError('Invalid industry slug.');

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('industries')
      .insert({ name: cleanName, slug: cleanSlug, description: description?.trim() || null, is_active: Boolean(is_active) })
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to create industry.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to create industry.');
  }
}

export async function updateAdminIndustry(id, input) {
  if (!id) return validationError('Industry ID is required.');
  const payload = {};
  if (input.name !== undefined) {
    const clean = String(input.name || '').trim();
    if (!clean) return validationError('Industry name cannot be empty.');
    payload.name = clean;
  }
  if (input.slug !== undefined) {
    const cleanSlug = slugify(input.slug);
    if (!SLUG_RE.test(cleanSlug)) return validationError('Invalid industry slug.');
    payload.slug = cleanSlug;
  }
  if (input.description !== undefined) payload.description = input.description?.trim() || null;
  if (input.is_active !== undefined) payload.is_active = Boolean(input.is_active);

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.from('industries').update(payload).eq('id', id).select('*').single();
    if (error) return fail(error, 'Failed to update industry.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update industry.');
  }
}

export async function deleteAdminIndustry(id) {
  if (!id) return validationError('Industry ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.from('industries').delete().eq('id', id);
    if (error) return fail(error, 'Failed to delete industry.');
    return ok({ id, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete industry.');
  }
}

// ============================================================================
// 5. OTT Providers & Title Availability CRUD
// ============================================================================
export async function fetchAdminOttProviders() {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('ott_providers')
      .select('id, name, slug, logo_url, website_url, description, is_active, created_at, updated_at')
      .order('name', { ascending: true });
    if (error) return fail(error, 'Failed to load OTT providers.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load OTT providers.');
  }
}

export async function createAdminOttProvider(input) {
  const cleanName = String(input.name || '').trim();
  const cleanSlug = input.slug ? slugify(input.slug) : slugify(cleanName);
  if (!cleanName) return validationError('Provider name is required.');
  if (!SLUG_RE.test(cleanSlug)) return validationError('Invalid provider slug.');

  const logo_url = input.logo_url?.trim() || null;
  const website_url = input.website_url?.trim() || null;
  if (logo_url && !logo_url.startsWith('/') && !isValidHttpUrl(logo_url)) {
    return validationError('Logo URL must be a valid http(s) URL or relative path.');
  }
  if (website_url && !isValidHttpUrl(website_url)) {
    return validationError('Website URL must be a valid http(s) URL.');
  }

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('ott_providers')
      .insert({
        name: cleanName,
        slug: cleanSlug,
        logo_url,
        website_url,
        description: input.description?.trim() || null,
        is_active: input.is_active !== false,
      })
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to create OTT provider.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to create OTT provider.');
  }
}

export async function updateAdminOttProvider(id, input) {
  if (!id) return validationError('Provider ID is required.');
  const payload = {};
  if (input.name !== undefined) payload.name = String(input.name || '').trim();
  if (input.slug !== undefined) {
    const cleanSlug = slugify(input.slug);
    if (!SLUG_RE.test(cleanSlug)) return validationError('Invalid provider slug.');
    payload.slug = cleanSlug;
  }
  if (input.logo_url !== undefined) payload.logo_url = input.logo_url?.trim() || null;
  if (input.website_url !== undefined) payload.website_url = input.website_url?.trim() || null;
  if (input.description !== undefined) payload.description = input.description?.trim() || null;
  if (input.is_active !== undefined) payload.is_active = Boolean(input.is_active);

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('ott_providers')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to update OTT provider.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update OTT provider.');
  }
}

export async function deleteAdminOttProvider(id) {
  if (!id) return validationError('Provider ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.from('ott_providers').delete().eq('id', id);
    if (error) return fail(error, 'Failed to delete OTT provider.');
    return ok({ id, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete OTT provider.');
  }
}

export async function upsertMovieOttAvailability(input) {
  const { movie_id, provider_id, region_code = 'PK', official_url, availability_status = 'available' } = input;
  if (!movie_id || !provider_id) return validationError('Title and OTT provider are required.');
  if (!REGION_RE.test(region_code)) return validationError('Region code must be a 2-letter ISO code (e.g., PK, US).');
  if (!isValidHttpUrl(official_url)) return validationError('Official URL must be a valid http(s) URL.');
  if (!VALID_OTT_STATUSES.has(availability_status)) return validationError('Invalid OTT availability status.');

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('movie_ott_availability')
      .upsert(
        {
          movie_id,
          provider_id,
          region_code,
          official_url: official_url.trim(),
          availability_status,
          last_verified_at: new Date().toISOString(),
        },
        { onConflict: 'movie_id,provider_id,region_code' }
      )
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to save OTT availability.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to save OTT availability.');
  }
}

// ============================================================================
// 6. Trailers CRUD
//    NOTE: Primary trailer switching currently demotes existing primary first
//    before promoting the target row. A future atomic `set_primary_trailer()`
//    RPC is recommended to eliminate any race condition under concurrent edits.
// ============================================================================
export async function fetchAdminTrailers({ movieId = null, embedStatus = null, limit = 300 } = {}) {
  try {
    const client = await ensureAdminSession();
    let query = client
      .from('trailers')
      .select(`
        id, movie_id, title, youtube_url, youtube_video_id, trailer_type,
        thumbnail_url, embed_status, display_order, is_primary, is_active,
        last_checked_at, created_at, updated_at,
        movie:movies ( id, title, slug, content_type, status )
      `)
      .order('is_primary', { ascending: false })
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (movieId) query = query.eq('movie_id', movieId);
    if (embedStatus && VALID_EMBED_STATUSES.has(embedStatus)) {
      query = query.eq('embed_status', embedStatus);
    }

    const { data, error } = await query;
    if (error) return fail(error, 'Failed to load trailers.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load trailers.');
  }
}

export async function createAdminTrailer(input) {
  const movieId = input.movie_id;
  const title = String(input.title || '').trim();
  if (!movieId) return validationError('Parent title ID is required.');
  if (!title) return validationError('Trailer title is required.');

  const videoId = isValidYouTubeVideoId(input.youtube_video_id)
    ? input.youtube_video_id.trim()
    : extractYouTubeVideoId(input.youtube_url);
  if (!videoId) {
    return validationError('Please provide a valid YouTube URL or 11-character video ID.');
  }

  const trailer_type = VALID_TRAILER_TYPES.has(input.trailer_type)
    ? input.trailer_type
    : 'official_trailer';
  const embed_status = VALID_EMBED_STATUSES.has(input.embed_status)
    ? input.embed_status
    : 'unverified';
  const wantsPrimary = Boolean(input.is_primary);

  try {
    const client = await ensureAdminSession();

    if (wantsPrimary) {
      const { error: demoteErr } = await client
        .from('trailers')
        .update({ is_primary: false })
        .eq('movie_id', movieId)
        .eq('is_primary', true);
      if (demoteErr) return fail(demoteErr, 'Failed to clear previous primary trailer.');
    }

    const { data, error } = await client
      .from('trailers')
      .insert({
        movie_id: movieId,
        title,
        youtube_url: buildYouTubeWatchUrl(videoId),
        youtube_video_id: videoId,
        trailer_type,
        thumbnail_url: input.thumbnail_url?.trim() || buildYouTubeThumbnailUrl(videoId, 'hqdefault'),
        embed_status,
        display_order: Number.isInteger(Number(input.display_order)) ? Number(input.display_order) : 0,
        is_primary: wantsPrimary,
        is_active: input.is_active !== false,
      })
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to create trailer.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to create trailer.');
  }
}

export async function updateAdminTrailer(id, input) {
  if (!id) return validationError('Trailer ID is required.');
  const payload = {};

  if (input.title !== undefined) {
    const clean = String(input.title || '').trim();
    if (!clean) return validationError('Trailer title cannot be empty.');
    payload.title = clean;
  }
  if (input.youtube_url !== undefined || input.youtube_video_id !== undefined) {
    const vid = isValidYouTubeVideoId(input.youtube_video_id)
      ? input.youtube_video_id.trim()
      : extractYouTubeVideoId(input.youtube_url);
    if (!vid) return validationError('Invalid YouTube URL or 11-character video ID.');
    payload.youtube_video_id = vid;
    payload.youtube_url = buildYouTubeWatchUrl(vid);
    if (input.thumbnail_url === undefined) {
      payload.thumbnail_url = buildYouTubeThumbnailUrl(vid, 'hqdefault');
    }
  }
  if (input.thumbnail_url !== undefined) payload.thumbnail_url = input.thumbnail_url?.trim() || null;
  if (input.trailer_type !== undefined) {
    if (!VALID_TRAILER_TYPES.has(input.trailer_type)) return validationError('Invalid trailer type.');
    payload.trailer_type = input.trailer_type;
  }
  if (input.embed_status !== undefined) {
    if (!VALID_EMBED_STATUSES.has(input.embed_status)) return validationError('Invalid embed status.');
    payload.embed_status = input.embed_status;
    payload.last_checked_at = new Date().toISOString();
  }
  if (input.display_order !== undefined) payload.display_order = Number(input.display_order) || 0;
  if (input.is_active !== undefined) payload.is_active = Boolean(input.is_active);
  if (input.is_primary !== undefined) payload.is_primary = Boolean(input.is_primary);

  try {
    const client = await ensureAdminSession();

    if (payload.is_primary === true && input.movie_id) {
      const { error: demoteErr } = await client
        .from('trailers')
        .update({ is_primary: false })
        .eq('movie_id', input.movie_id)
        .eq('is_primary', true)
        .neq('id', id);
      if (demoteErr) return fail(demoteErr, 'Failed to clear previous primary trailer.');
    }

    const { data, error } = await client
      .from('trailers')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to update trailer.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update trailer.');
  }
}

export async function deleteAdminTrailer(id) {
  if (!id) return validationError('Trailer ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.from('trailers').delete().eq('id', id);
    if (error) return fail(error, 'Failed to delete trailer.');
    return ok({ id, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete trailer.');
  }
}

// ============================================================================
// 7. Reviews & Moderation
// ============================================================================
export async function fetchAdminReviews({ moderationStatus = null, limit = 150 } = {}) {
  try {
    const client = await ensureAdminSession();
    let query = client
      .from('reviews')
      .select(`
        id, movie_id, user_id, rating, title, body, moderation_status, created_at, updated_at,
        movie:movies ( id, title, slug ),
        profile:profiles ( id, full_name, city )
      `)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (moderationStatus && VALID_REVIEW_STATUSES.has(moderationStatus)) {
      query = query.eq('moderation_status', moderationStatus);
    }

    const { data, error } = await query;
    if (error) return fail(error, 'Failed to load reviews.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load reviews.');
  }
}

export async function updateReviewModeration(reviewId, moderationStatus) {
  if (!reviewId) return validationError('Review ID is required.');
  if (!VALID_REVIEW_STATUSES.has(moderationStatus)) {
    return validationError('Invalid moderation status (pending, approved, or hidden).');
  }
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('reviews')
      .update({ moderation_status: moderationStatus })
      .eq('id', reviewId)
      .select('*')
      .single();
    if (error) return fail(error, 'Failed to update review moderation status.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update review moderation status.');
  }
}

export async function deleteAdminReview(reviewId) {
  if (!reviewId) return validationError('Review ID is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.from('reviews').delete().eq('id', reviewId);
    if (error) return fail(error, 'Failed to delete review.');
    return ok({ id: reviewId, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete review.');
  }
}

// ============================================================================
// 8. User Profiles & Roles (NOTE: auth.users email requires future admin RPC)
// ============================================================================
export async function fetchAdminRoles() {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.from('roles').select('id, name, description').order('name');
    if (error) return fail(error, 'Failed to load roles.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load roles.');
  }
}

export async function fetchAdminUserProfiles({ limit = 200 } = {}) {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('profiles')
      .select(`
        id, role_id, full_name, phone, city, avatar_url, is_active, created_at, updated_at,
        role:roles ( id, name )
      `)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return fail(error, 'Failed to load user profiles.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load user profiles.');
  }
}

export async function updateAdminUserProfile(profileId, input, currentAdminUserId) {
  if (!profileId) return validationError('Profile ID is required.');

  // Guard against accidental admin self-lockout
  if (currentAdminUserId && profileId === currentAdminUserId) {
    if (input.is_active === false) {
      return validationError('You cannot deactivate your own active administrator account.');
    }
    if (input.role_id !== undefined) {
      return validationError('Self-demotion is blocked here to prevent accidental admin lockout.');
    }
  }

  const payload = {};
  if (input.full_name !== undefined) payload.full_name = input.full_name?.trim() || null;
  if (input.phone !== undefined) payload.phone = input.phone?.trim() || null;
  if (input.city !== undefined) payload.city = input.city?.trim() || null;
  if (input.is_active !== undefined) payload.is_active = Boolean(input.is_active);
  if (input.role_id !== undefined) payload.role_id = input.role_id;

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('profiles')
      .update(payload)
      .eq('id', profileId)
      .select('*, role:roles ( id, name )')
      .single();
    if (error) return fail(error, 'Failed to update user profile.');
    return ok(data);
  } catch (err) {
    return fail(err, 'Failed to update user profile.');
  }
}

// ============================================================================
// 9. Watchlists, Likes & Trailer History (Read/Cleanup)
// ============================================================================
export async function fetchAdminWatchlists({ limit = 200 } = {}) {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('watchlist')
      .select(`
        user_id, movie_id, created_at,
        movie:movies ( id, title, slug, content_type ),
        profile:profiles ( id, full_name )
      `)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return fail(error, 'Failed to load watchlists.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load watchlists.');
  }
}

export async function removeAdminWatchlistItem(userId, movieId) {
  if (!userId || !movieId) return validationError('User ID and Title ID are required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client
      .from('watchlist')
      .delete()
      .eq('user_id', userId)
      .eq('movie_id', movieId);
    if (error) return fail(error, 'Failed to remove watchlist entry.');
    return ok({ userId, movieId, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to remove watchlist entry.');
  }
}

export async function fetchAdminLikes({ limit = 200 } = {}) {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('title_likes')
      .select(`
        user_id, movie_id, created_at,
        movie:movies ( id, title, slug, content_type ),
        profile:profiles ( id, full_name )
      `)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return fail(error, 'Failed to load likes.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load likes.');
  }
}

export async function fetchAdminTrailerHistory({ limit = 200 } = {}) {
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client
      .from('trailer_history')
      .select(`
        id, user_id, movie_id, trailer_id, watched_at,
        movie:movies ( id, title, slug ),
        trailer:trailers ( id, title, youtube_video_id ),
        profile:profiles ( id, full_name )
      `)
      .order('watched_at', { ascending: false })
      .limit(limit);
    if (error) return fail(error, 'Failed to load trailer view history.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to load trailer view history.');
  }
}

// ============================================================================
// 10. Storage Bucket Helpers (JPEG/PNG/WebP only; SVG blocked per Migration 004)
// ============================================================================
export async function listBucketFiles(bucketId, folder = '') {
  if (!ALLOWED_BUCKETS.has(bucketId)) return validationError('Invalid storage bucket.');
  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.storage.from(bucketId).list(folder, {
      limit: 100,
      sortBy: { column: 'created_at', order: 'desc' },
    });
    if (error) return fail(error, 'Failed to list storage files.');
    return ok(data || []);
  } catch (err) {
    return fail(err, 'Failed to list storage files.');
  }
}

export async function uploadBucketImage(bucketId, file, folder = '') {
  if (!ALLOWED_BUCKETS.has(bucketId)) return validationError('Invalid storage bucket.');
  if (!file) return validationError('Image file is required.');
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return validationError('Only JPEG, PNG, and WebP images are allowed (SVG is blocked).');
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const safeBase = slugify(file.name.replace(/\.[^.]+$/, '')) || 'asset';
  const path = `${folder ? `${folder.replace(/\/+$/, '')}/` : ''}${Date.now()}-${safeBase}.${ext}`;

  try {
    const client = await ensureAdminSession();
    const { data, error } = await client.storage
      .from(bucketId)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) return fail(error, 'Failed to upload image.');

    const { data: pub } = client.storage.from(bucketId).getPublicUrl(data.path);
    return ok({ path: data.path, publicUrl: pub?.publicUrl || null });
  } catch (err) {
    return fail(err, 'Failed to upload image.');
  }
}

export async function deleteBucketFile(bucketId, path) {
  if (!ALLOWED_BUCKETS.has(bucketId)) return validationError('Invalid storage bucket.');
  if (!path) return validationError('File path is required.');
  try {
    const client = await ensureAdminSession();
    const { error } = await client.storage.from(bucketId).remove([path]);
    if (error) return fail(error, 'Failed to delete storage file.');
    return ok({ path, deleted: true });
  } catch (err) {
    return fail(err, 'Failed to delete storage file.');
  }
}
