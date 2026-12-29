import { requireSupabase } from '../lib/supabaseClient';
import { normalizeDbError } from '../lib/dbErrors';
import { filterVenuesList } from '../utils/venueFilters';

export { filterVenuesList };

function throwNormalized(error, fallback) {
  const normalized = normalizeDbError(error, fallback);
  const err = new Error(normalized.message);
  err.code = normalized.code;
  throw err;
}

const CINEMA_LIST_SELECT = `
  id,
  name,
  slug,
  address,
  city,
  description,
  image_url,
  currency_code,
  timezone,
  amenities,
  is_demo_venue,
  status,
  country:countries (
    id,
    iso_code,
    name,
    default_currency_code,
    default_timezone,
    currency:currencies (
      code,
      symbol,
      minor_unit_exponent
    )
  ),
  city_ref:cities (
    id,
    name,
    slug,
    timezone
  ),
  brand:venue_brands (
    id,
    name,
    slug,
    logo_url,
    website_url,
    is_demo_reference
  ),
  halls (
    id,
    name,
    capacity,
    layout_preset,
    screen_aspect,
    status,
    hall_projection_formats (
      format:projection_formats ( id, code, name, display_order )
    ),
    hall_audio_formats (
      audio_format:audio_formats ( id, code, name, display_order )
    ),
    hall_experiences (
      experience:premium_experiences ( id, code, name, accent_color, display_order )
    )
  )
`;

const CINEMA_DETAIL_SELECT = `
  id,
  name,
  slug,
  address,
  city,
  description,
  contact_phone,
  contact_email,
  image_url,
  currency_code,
  timezone,
  amenities,
  is_demo_venue,
  status,
  country:countries (
    id,
    iso_code,
    name,
    default_currency_code,
    default_timezone,
    currency:currencies (
      code,
      symbol,
      minor_unit_exponent
    )
  ),
  city_ref:cities (
    id,
    name,
    slug,
    timezone
  ),
  brand:venue_brands (
    id,
    name,
    slug,
    logo_url,
    website_url,
    description,
    is_demo_reference
  ),
  halls (
    id,
    name,
    capacity,
    layout_preset,
    screen_aspect,
    rows_count,
    cols_count,
    status,
    hall_projection_formats (
      format:projection_formats ( id, code, name, display_order )
    ),
    hall_audio_formats (
      audio_format:audio_formats ( id, code, name, display_order )
    ),
    hall_experiences (
      experience:premium_experiences ( id, code, name, accent_color, display_order )
    ),
    seating_sections (
      id,
      code,
      display_name,
      tier,
      display_color,
      price_modifier_minor,
      display_order,
      is_active
    )
  )
`;

function dedupeByCode(items = []) {
  const map = new Map();
  for (const item of items) {
    if (item?.code && !map.has(item.code)) {
      map.set(item.code, item);
    }
  }
  return [...map.values()].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
}

function normalizeHall(hall) {
  const projectionFormats = dedupeByCode(
    (hall?.hall_projection_formats || []).map((row) => row.format).filter(Boolean)
  );
  const audioFormats = dedupeByCode(
    (hall?.hall_audio_formats || []).map((row) => row.audio_format).filter(Boolean)
  );
  const experiences = dedupeByCode(
    (hall?.hall_experiences || []).map((row) => row.experience).filter(Boolean)
  );
  const seatingSections = (hall?.seating_sections || [])
    .filter((sec) => sec && sec.is_active !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

  return {
    id: hall.id,
    name: hall.name,
    capacity: Number(hall.capacity) || 0,
    layoutPreset: hall.layout_preset || 'standard_slope',
    screenAspect: hall.screen_aspect || '2.39:1',
    rowsCount: hall.rows_count ?? null,
    colsCount: hall.cols_count ?? null,
    status: hall.status,
    projectionFormats,
    audioFormats,
    experiences,
    seatingSections,
  };
}

function normalizeVenue(row) {
  const activeHalls = (row?.halls || [])
    .filter((h) => h && h.status === 'active')
    .map(normalizeHall)
    .sort((a, b) => a.name.localeCompare(b.name));

  const projectionFormats = dedupeByCode(activeHalls.flatMap((h) => h.projectionFormats));
  const audioFormats = dedupeByCode(activeHalls.flatMap((h) => h.audioFormats));
  const experiences = dedupeByCode(activeHalls.flatMap((h) => h.experiences));
  const currencyCode =
    row?.currency_code || row?.country?.default_currency_code || null;
  const currencyExponent =
    row?.country?.currency?.minor_unit_exponent ??
    (currencyCode === 'PKR' || currencyCode === 'KRW' || currencyCode === 'JPY' ? 0 : 2);

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    address: row.address || '',
    description: row.description || '',
    contactPhone: row.contact_phone || null,
    contactEmail: row.contact_email || null,
    imageUrl: row.image_url || null,
    timezone: row.timezone || row.city_ref?.timezone || row.country?.default_timezone || null,
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    isDemo: Boolean(row.is_demo_venue || row.brand?.is_demo_reference),
    status: row.status,
    currencyCode,
    currencyExponent,
    country: row.country
      ? {
          id: row.country.id,
          isoCode: String(row.country.iso_code || '').trim().toUpperCase(),
          name: row.country.name,
        }
      : null,
    city: row.city_ref
      ? {
          id: row.city_ref.id,
          name: row.city_ref.name,
          slug: row.city_ref.slug,
        }
      : row.city
        ? { id: null, name: row.city, slug: String(row.city).toLowerCase().replace(/\s+/g, '-') }
        : null,
    brand: row.brand
      ? {
          id: row.brand.id,
          name: row.brand.name,
          slug: row.brand.slug,
          logoUrl: row.brand.logo_url || null,
          websiteUrl: row.brand.website_url || null,
          isDemoReference: Boolean(row.brand.is_demo_reference),
        }
      : null,
    halls: activeHalls,
    hallCount: activeHalls.length,
    totalCapacity: activeHalls.reduce((sum, h) => sum + h.capacity, 0),
    projectionFormats,
    audioFormats,
    experiences,
  };
}

/**
 * Load public global venue filter taxonomies from Supabase (Migration 006).
 */
export async function fetchVenueFilters() {
  const client = requireSupabase();
  const [countriesRes, citiesRes, brandsRes, projRes, audioRes, expRes] = await Promise.all([
    client
      .from('countries')
      .select('id, iso_code, name, default_currency_code, default_timezone')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    client
      .from('cities')
      .select('id, country_id, name, slug')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    client
      .from('venue_brands')
      .select('id, name, slug, is_demo_reference')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    client
      .from('projection_formats')
      .select('id, code, name, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
    client
      .from('audio_formats')
      .select('id, code, name, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
    client
      .from('premium_experiences')
      .select('id, code, name, accent_color, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
  ]);

  const firstError =
    countriesRes.error ||
    citiesRes.error ||
    brandsRes.error ||
    projRes.error ||
    audioRes.error ||
    expRes.error;
  if (firstError) throwNormalized(firstError, 'Unable to load venue filters.');

  return {
    countries: (countriesRes.data || []).map((c) => ({
      id: c.id,
      isoCode: String(c.iso_code || '').trim().toUpperCase(),
      name: c.name,
      defaultCurrencyCode: c.default_currency_code,
      defaultTimezone: c.default_timezone,
    })),
    cities: citiesRes.data || [],
    brands: brandsRes.data || [],
    projectionFormats: projRes.data || [],
    audioFormats: audioRes.data || [],
    experiences: expRes.data || [],
  };
}

/**
 * Fetch all active cinemas with normalized brand, geography, halls & separated technologies.
 */
export async function fetchActiveVenues() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('cinemas')
    .select(CINEMA_LIST_SELECT)
    .eq('status', 'active')
    .order('name', { ascending: true });

  if (error) throwNormalized(error, 'Unable to load theaters from Supabase.');
  return (data || []).map(normalizeVenue);
}

/**
 * Fetch a single active cinema venue by slug, including halls, seating sections,
 * capabilities, and any real upcoming scheduled showtimes.
 */
export async function fetchVenueBySlug(slug) {
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!cleanSlug) return null;

  const client = requireSupabase();
  const { data, error } = await client
    .from('cinemas')
    .select(CINEMA_DETAIL_SELECT)
    .eq('slug', cleanSlug)
    .eq('status', 'active')
    .maybeSingle();

  if (error) throwNormalized(error, 'Unable to load venue details.');
  if (!data) return null;

  const venue = normalizeVenue(data);
  const hallIds = venue.halls.map((h) => h.id);

  let upcomingShowtimes = [];
  if (hallIds.length > 0) {
    const { data: showtimeRows, error: stError } = await client
      .from('showtimes')
      .select(`
        id,
        starts_at,
        ends_at,
        status,
        currency_code,
        base_price_minor,
        base_price_pkr,
        event_label,
        episode_label,
        hall_id,
        movie:movies (
          id,
          title,
          slug,
          poster_url,
          backdrop_url,
          content_type,
          runtime_minutes,
          trailers (
            youtube_video_id,
            is_primary,
            is_active
          )
        ),
        projection_format:projection_formats ( code, name ),
        audio_format:audio_formats ( code, name ),
        experience:premium_experiences ( code, name, accent_color )
      `)
      .in('hall_id', hallIds)
      .in('status', ['scheduled', 'sold_out'])
      .gte('starts_at', new Date().toISOString())
      .order('starts_at', { ascending: true })
      .limit(360);

    if (!stError && Array.isArray(showtimeRows)) {
      const hallById = new Map(venue.halls.map((h) => [h.id, h]));
      upcomingShowtimes = showtimeRows
        .filter((s) => s.movie)
        .map((s) => {
          const code = s.currency_code || venue.currencyCode;
          const minor =
            s.base_price_minor !== null && s.base_price_minor !== undefined
              ? Number(s.base_price_minor)
              : code === 'PKR' && s.base_price_pkr !== null && s.base_price_pkr !== undefined
                ? Number(s.base_price_pkr)
                : null;
          return {
            id: s.id,
            startsAt: s.starts_at,
            endsAt: s.ends_at,
            status: s.status,
            currencyCode: code,
            currencyExponent: venue.currencyExponent,
            basePriceMinor: minor,
            eventLabel: s.event_label || null,
            episodeLabel: s.episode_label || null,
            hall: hallById.get(s.hall_id) || null,
            movie: (() => {
              const rawTrailers = Array.isArray(s.movie.trailers)
                ? s.movie.trailers.filter((t) => t && t.is_active !== false && t.youtube_video_id)
                : [];
              const primaryTrailerRow = rawTrailers.find((t) => t.is_primary) || rawTrailers[0] || null;
              return {
                ...s.movie,
                backdropUrl: s.movie.backdrop_url || null,
                posterUrl: s.movie.poster_url || null,
                contentType: s.movie.content_type || null,
                primaryTrailer: primaryTrailerRow
                  ? {
                      thumbnailUrl: `https://i.ytimg.com/vi/${primaryTrailerRow.youtube_video_id}/hqdefault.jpg`,
                    }
                  : null,
              };
            })(),
            projectionFormat: s.projection_format || null,
            audioFormat: s.audio_format || null,
            experience: s.experience || null,
          };
        });
    }
  }

  return { venue, upcomingShowtimes };
}

/**
 * Fetch real upcoming special screenings & events (showtimes with event_label or episode_label)
 * across all active global cinemas. Zero fabricated events.
 */
export async function fetchUpcomingEvents(limit = 24) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('showtimes')
    .select(`
      id,
      starts_at,
      ends_at,
      status,
      currency_code,
      base_price_minor,
      base_price_pkr,
      event_label,
      episode_label,
      hall:halls (
        id,
        name,
        status,
        cinema:cinemas (
          id,
          name,
          slug,
          timezone,
          currency_code,
          is_demo_venue,
          status,
          city_ref:cities ( name, slug ),
          country:countries (
            iso_code,
            name,
            currency:currencies ( code, minor_unit_exponent )
          ),
          brand:venue_brands ( name, slug, is_demo_reference )
        )
      ),
      movie:movies (
        id,
        title,
        slug,
        poster_url,
        backdrop_url,
        content_type,
        runtime_minutes,
        trailers (
          youtube_video_id,
          is_primary,
          is_active
        )
      ),
      projection_format:projection_formats ( code, name ),
      audio_format:audio_formats ( code, name ),
      experience:premium_experiences ( code, name, accent_color )
    `)
    .in('status', ['scheduled', 'sold_out'])
    .gte('starts_at', new Date().toISOString())
    .or('event_label.not.is.null,episode_label.not.is.null')
    .order('starts_at', { ascending: true })
    .limit(limit);

  if (error) return [];

  return (data || [])
    .filter((row) => row.movie && row.hall?.status === 'active' && row.hall?.cinema?.status === 'active')
    .map((row) => {
      const cinema = row.hall.cinema;
      const code = row.currency_code || cinema.currency_code || 'PKR';
      const exp =
        cinema.country?.currency?.minor_unit_exponent ??
        (code === 'PKR' || code === 'KRW' ? 0 : 2);
      const minor =
        row.base_price_minor !== null && row.base_price_minor !== undefined
          ? Number(row.base_price_minor)
          : code === 'PKR' && row.base_price_pkr !== null && row.base_price_pkr !== undefined
            ? Number(row.base_price_pkr)
            : null;
      const rawTrailers = Array.isArray(row.movie.trailers)
        ? row.movie.trailers.filter((t) => t && t.is_active !== false && t.youtube_video_id)
        : [];
      const primaryTrailerRow = rawTrailers.find((t) => t.is_primary) || rawTrailers[0] || null;
      return {
        id: row.id,
        startsAt: row.starts_at,
        status: row.status,
        currencyCode: String(code).trim().toUpperCase(),
        currencyExponent: exp,
        basePriceMinor: minor,
        eventLabel: row.event_label || null,
        episodeLabel: row.episode_label || null,
        hall: { id: row.hall.id, name: row.hall.name },
        cinema,
        movie: {
          ...row.movie,
          backdropUrl: row.movie.backdrop_url || null,
          posterUrl: row.movie.poster_url || null,
          contentType: row.movie.content_type || null,
          primaryTrailer: primaryTrailerRow
            ? {
                thumbnailUrl: `https://i.ytimg.com/vi/${primaryTrailerRow.youtube_video_id}/hqdefault.jpg`,
              }
            : null,
        },
        projectionFormat: row.projection_format || null,
        audioFormat: row.audio_format || null,
        experience: row.experience || null,
      };
    });
}
