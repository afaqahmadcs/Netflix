import { requireSupabase } from '../lib/supabaseClient';
import { normalizeDbError } from '../lib/dbErrors';

function throwNormalized(error, fallback) {
  const normalized = normalizeDbError(error, fallback);
  const err = new Error(normalized.message);
  err.code = normalized.code;
  throw err;
}

/**
 * Load real showtime context (movie, hall, cinema, country currency, capabilities).
 */
export async function fetchShowtimeContext(showtimeId) {
  if (!showtimeId) return null;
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
      movie:movies (
        id,
        title,
        slug,
        poster_url,
        backdrop_url,
        synopsis,
        release_year,
        runtime_minutes,
        content_type,
        trailers ( id, youtube_video_id, is_primary, is_active, embed_status )
      ),
      hall:halls (
        id,
        name,
        capacity,
        layout_preset,
        screen_aspect,
        rows_count,
        cols_count,
        status,
        cinema:cinemas (
          id,
          name,
          slug,
          address,
          currency_code,
          timezone,
          is_demo_venue,
          city_ref:cities ( name, slug ),
          country:countries (
            iso_code,
            name,
            default_currency_code,
            currency:currencies ( code, symbol, minor_unit_exponent )
          ),
          brand:venue_brands ( name, slug, is_demo_reference )
        )
      ),
      projection_format:projection_formats ( code, name ),
      audio_format:audio_formats ( code, name ),
      experience:premium_experiences ( code, name, accent_color )
    `)
    .eq('id', showtimeId)
    .maybeSingle();

  if (error) throwNormalized(error, 'Unable to load showtime details.');
  if (!data) return null;

  const cinema = data.hall?.cinema || null;
  const currencyCode =
    data.currency_code || cinema?.currency_code || cinema?.country?.default_currency_code || 'PKR';
  const currencyExponent =
    cinema?.country?.currency?.minor_unit_exponent ??
    (currencyCode === 'PKR' || currencyCode === 'KRW' ? 0 : 2);
  const basePriceMinor =
    data.base_price_minor !== null && data.base_price_minor !== undefined
      ? Number(data.base_price_minor)
      : currencyCode === 'PKR' && data.base_price_pkr !== null && data.base_price_pkr !== undefined
        ? Number(data.base_price_pkr)
        : null;

  return {
    id: data.id,
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    status: data.status,
    currencyCode: String(currencyCode).trim().toUpperCase(),
    currencyExponent,
    basePriceMinor,
    eventLabel: data.event_label || null,
    episodeLabel: data.episode_label || null,
    movie: data.movie
      ? (() => {
          const rawTrailers = Array.isArray(data.movie.trailers)
            ? data.movie.trailers.filter((t) => t && t.is_active !== false && t.youtube_video_id)
            : [];
          const primaryTrailer = rawTrailers.find((t) => t.is_primary) || rawTrailers[0] || null;
          return {
            ...data.movie,
            backdropUrl: data.movie.backdrop_url || null,
            posterUrl: data.movie.poster_url || null,
            contentType: data.movie.content_type || null,
            primaryTrailer: primaryTrailer
              ? {
                  thumbnailUrl: `https://i.ytimg.com/vi/${primaryTrailer.youtube_video_id}/hqdefault.jpg`,
                }
              : null,
          };
        })()
      : null,
    hall: data.hall || null,
    cinema,
    projectionFormat: data.projection_format || null,
    audioFormat: data.audio_format || null,
    experience: data.experience || null,
  };
}

/**
 * Load REAL auditorium + seating_sections + seats for interactive 3D/2D Hall Preview Mode
 * (used when browsing a real venue hall with no live showtime scheduled yet).
 * Never fabricates showtimes, base prices, or booked states.
 */
export async function fetchHallPreviewContext(cinemaSlug, hallId) {
  const cleanSlug = String(cinemaSlug || '').trim().toLowerCase();
  if (!cleanSlug || !hallId) return null;

  const client = requireSupabase();
  const { data: cinema, error: cinemaErr } = await client
    .from('cinemas')
    .select(`
      id,
      name,
      slug,
      address,
      currency_code,
      timezone,
      is_demo_venue,
      city_ref:cities ( name, slug ),
      country:countries (
        iso_code,
        name,
        default_currency_code,
        currency:currencies ( code, symbol, minor_unit_exponent )
      ),
      brand:venue_brands ( name, slug, is_demo_reference )
    `)
    .eq('slug', cleanSlug)
    .eq('status', 'active')
    .maybeSingle();

  if (cinemaErr) throwNormalized(cinemaErr, 'Unable to load venue details.');
  if (!cinema) return null;

  const { data: hall, error: hallErr } = await client
    .from('halls')
    .select(`
      id,
      name,
      capacity,
      layout_preset,
      screen_aspect,
      rows_count,
      cols_count,
      status,
      hall_projection_formats ( format:projection_formats ( code, name, display_order ) ),
      hall_audio_formats ( audio_format:audio_formats ( code, name, display_order ) ),
      hall_experiences ( experience:premium_experiences ( code, name, accent_color, display_order ) ),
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
    `)
    .eq('id', hallId)
    .eq('cinema_id', cinema.id)
    .eq('status', 'active')
    .maybeSingle();

  if (hallErr) throwNormalized(hallErr, 'Unable to load auditorium details.');
  if (!hall) return null;

  const { data: seatRows, error: seatErr } = await client
    .from('seats')
    .select(`
      id,
      hall_id,
      section_id,
      row_label,
      seat_number,
      category,
      grid_x,
      grid_y,
      row_index,
      seat_angle,
      position_3d,
      price_modifier_minor,
      is_active
    `)
    .eq('hall_id', hall.id)
    .eq('is_active', true)
    .order('row_index', { ascending: true })
    .order('seat_number', { ascending: true });

  if (seatErr) throwNormalized(seatErr, 'Unable to load auditorium seats.');

  const currencyCode = String(
    cinema.currency_code || cinema.country?.default_currency_code || 'PKR'
  )
    .trim()
    .toUpperCase();
  const currencyExponent =
    cinema.country?.currency?.minor_unit_exponent ??
    (currencyCode === 'PKR' || currencyCode === 'KRW' ? 0 : 2);

  const sections = (hall.seating_sections || [])
    .filter((s) => s && s.is_active !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  const sectionById = new Map(sections.map((s) => [s.id, s]));

  const seats = (seatRows || []).map((row) => {
    const sec = sectionById.get(row.section_id) || null;
    return {
      showtime_seat_id: null,
      seat_id: row.id,
      section_id: sec?.id || null,
      section_code: sec?.code || 'standard-bowl',
      section_name: sec?.display_name || 'Standard',
      section_tier: sec?.tier || 'standard',
      section_color: sec?.display_color || '#2563eb',
      section_price_modifier_minor:
        sec?.price_modifier_minor !== null && sec?.price_modifier_minor !== undefined
          ? Number(sec.price_modifier_minor)
          : 0,
      seat_price_modifier_minor:
        row.price_modifier_minor !== null && row.price_modifier_minor !== undefined
          ? Number(row.price_modifier_minor)
          : 0,
      row_label: row.row_label,
      seat_number: row.seat_number,
      seat_category: row.category || 'regular',
      grid_x: row.grid_x,
      grid_y: row.grid_y,
      row_index: row.row_index,
      seat_angle: row.seat_angle,
      position_3d: row.position_3d,
      price_minor: null,
      currency_code: currencyCode,
      effective_state: row.category === 'disabled' ? 'disabled' : 'available',
      is_held_by_me: false,
      my_hold_expires_at: null,
    };
  });

  return {
    cinema,
    hall: {
      ...hall,
      projectionFormats: (hall.hall_projection_formats || [])
        .map((x) => x.format)
        .filter(Boolean)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)),
      audioFormats: (hall.hall_audio_formats || [])
        .map((x) => x.audio_format)
        .filter(Boolean)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)),
      experiences: (hall.hall_experiences || [])
        .map((x) => x.experience)
        .filter(Boolean)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)),
      seatingSections: sections,
    },
    seats,
    currencyCode,
    currencyExponent,
    isDemo: Boolean(cinema.is_demo_venue || cinema.brand?.is_demo_reference),
  };
}

/**
 * Privacy-safe public seat map RPC (Migration 006).
 * Never queries raw showtime_seats or exposes another user's held_by.
 */
export async function fetchShowtimeSeatMap(showtimeId) {
  if (!showtimeId) return [];
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_showtime_seat_map', {
    p_showtime_id: showtimeId,
  });
  if (error) throwNormalized(error, 'Unable to load seat availability.');
  return Array.isArray(data) ? data : [];
}

/**
 * Atomic server-controlled seat hold (7-min TTL, max 10 seats, auth required).
 */
export async function holdSeatsAtomic(showtimeId, showtimeSeatIds) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('hold_seats_atomic', {
    p_showtime_id: showtimeId,
    p_showtime_seat_ids: showtimeSeatIds,
  });
  if (error) throwNormalized(error, 'Unable to hold selected seats.');
  return data;
}

/**
 * Release only the signed-in user's active holds.
 */
export async function releaseMySeatHolds(showtimeId = null) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('release_my_seat_holds', {
    p_showtime_id: showtimeId || null,
  });
  if (error) throwNormalized(error, 'Unable to release held seats.');
  return data;
}

/**
 * Atomic booking creation using Migration 006 signature (4 args, idempotent, simulated payment only).
 */
export async function createBookingAtomic({
  showtimeId,
  showtimeSeatIds,
  paymentMethod = 'simulated_card',
  idempotencyKey,
}) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_booking_atomic', {
    p_showtime_id: showtimeId,
    p_showtime_seat_ids: showtimeSeatIds,
    p_payment_method: paymentMethod,
    p_idempotency_key: idempotencyKey || null,
  });
  if (error) throwNormalized(error, 'Unable to complete simulated booking.');
  return data;
}

/**
 * Fetch a single booking owned by the current user (RLS enforced).
 */
export async function fetchBookingById(bookingId) {
  if (!bookingId) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('bookings')
    .select(`
      id,
      reference_code,
      status,
      currency_code,
      subtotal_minor,
      service_fee_minor,
      total_minor,
      subtotal_pkr,
      total_pkr,
      ticket_qr_token,
      checked_in_at,
      created_at,
      showtime:showtimes (
        id,
        starts_at,
        ends_at,
        event_label,
        episode_label,
        movie:movies (
          id,
          title,
          slug,
          poster_url,
          backdrop_url,
          content_type,
          trailers (
            youtube_video_id,
            is_primary,
            is_active
          )
        ),
        hall:halls (
          id,
          name,
          cinema:cinemas (
            id,
            name,
            slug,
            address,
            timezone,
            is_demo_venue,
            country:countries (
              iso_code,
              name,
              currency:currencies ( code, minor_unit_exponent )
            )
          )
        ),
        projection_format:projection_formats ( code, name ),
        audio_format:audio_formats ( code, name ),
        experience:premium_experiences ( code, name )
      ),
      booking_seats (
        id,
        price_minor,
        is_active,
        showtime_seat:showtime_seats (
          seat:seats ( row_label, seat_number, section:seating_sections ( display_name, tier ) )
        )
      ),
      payments (
        id,
        reference_code,
        currency_code,
        amount_minor,
        method,
        provider_mode,
        is_simulated,
        status,
        paid_at
      )
    `)
    .eq('id', bookingId)
    .maybeSingle();

  if (error) throwNormalized(error, 'Unable to load booking.');
  if (data?.showtime?.movie) {
    const m = data.showtime.movie;
    const rawTrailers = Array.isArray(m.trailers)
      ? m.trailers.filter((t) => t && t.is_active !== false && t.youtube_video_id)
      : [];
    const primaryTrailer = rawTrailers.find((t) => t.is_primary) || rawTrailers[0] || null;
    data.showtime.movie = {
      ...m,
      backdropUrl: m.backdrop_url || null,
      posterUrl: m.poster_url || null,
      contentType: m.content_type || null,
      primaryTrailer: primaryTrailer
        ? {
            thumbnailUrl: `https://i.ytimg.com/vi/${primaryTrailer.youtube_video_id}/hqdefault.jpg`,
          }
        : null,
    };
  }
  return data;
}

/**
 * Fetch all bookings owned by the signed-in customer (RLS enforced).
 */
export async function fetchMyBookings() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('bookings')
    .select(`
      id,
      reference_code,
      status,
      currency_code,
      total_minor,
      created_at,
      showtime:showtimes (
        id,
        starts_at,
        movie:movies (
          id,
          title,
          slug,
          poster_url,
          backdrop_url,
          content_type,
          trailers (
            youtube_video_id,
            is_primary,
            is_active
          )
        ),
        hall:halls (
          name,
          cinema:cinemas (
            name,
            slug,
            timezone,
            country:countries ( currency:currencies ( minor_unit_exponent ) )
          )
        )
      ),
      booking_seats ( id, is_active ),
      payments ( reference_code, is_simulated, status )
    `)
    .order('created_at', { ascending: false });

  if (error) throwNormalized(error, 'Unable to load your bookings.');
  return (Array.isArray(data) ? data : []).map((row) => {
    const m = row?.showtime?.movie;
    if (!m) return row;
    const rawTrailers = Array.isArray(m.trailers)
      ? m.trailers.filter((t) => t && t.is_active !== false && t.youtube_video_id)
      : [];
    const primaryTrailer = rawTrailers.find((t) => t.is_primary) || rawTrailers[0] || null;
    return {
      ...row,
      showtime: {
        ...row.showtime,
        movie: {
          ...m,
          backdropUrl: m.backdrop_url || null,
          posterUrl: m.poster_url || null,
          contentType: m.content_type || null,
          primaryTrailer: primaryTrailer
            ? {
                thumbnailUrl: `https://i.ytimg.com/vi/${primaryTrailer.youtube_video_id}/hqdefault.jpg`,
              }
            : null,
        },
      },
    };
  });
}

/**
 * Cancel a booking owned by the signed-in customer via hardened RPC.
 */
export async function cancelBookingAtomic(bookingId, reason = '') {
  const client = requireSupabase();
  const { data, error } = await client.rpc('cancel_booking_atomic', {
    p_booking_id: bookingId,
    p_reason: reason || null,
  });
  if (error) throwNormalized(error, 'Unable to cancel booking.');
  return data;
}

/**
 * Fetch real active published YouTube trailers to loop muted on the 3D auditorium screen.
 * Includes real movie slug & content_type so each trailer links directly to its showtimes/booking page.
 */
export async function fetchCinemaScreenTrailers(limit = 16) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('trailers')
    .select(`
      id,
      title,
      youtube_video_id,
      is_primary,
      embed_status,
      movie:movies ( id, title, slug, content_type, status, cinema_available )
    `)
    .eq('is_active', true)
    .order('is_primary', { ascending: false })
    .limit(60);

  if (error) return [];

  const seen = new Set();
  const valid = [];
  for (const row of data || []) {
    const vid = String(row?.youtube_video_id || '').trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) continue;
    if (seen.has(vid)) continue;
    if (row.embed_status === 'restricted' || row.embed_status === 'unavailable') continue;
    if (row.movie?.status !== 'published') continue;
    seen.add(vid);
    valid.push({
      id: row.id,
      youtubeVideoId: vid,
      title: row.movie?.title || row.title || 'Trailer',
      trailerTitle: row.title || '',
      movieId: row.movie?.id || null,
      movieSlug: row.movie?.slug || null,
      contentType: row.movie?.content_type || 'movie',
      cinemaAvailable: Boolean(row.movie?.cinema_available),
    });
  }

  // Fisher-Yates shuffle so every hall visit opens with a fresh trailer loop
  for (let i = valid.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [valid[i], valid[j]] = [valid[j], valid[i]];
  }

  return valid.slice(0, Math.max(1, limit));
}

/**
 * Fetch real upcoming scheduled/sold_out showtimes for a specific movie, web series, TV show,
 * anime, or documentary across all active cinemas/theaters.
 * Never fabricates showtimes or prices.
 */
export async function fetchShowtimesForMovie(movieId) {
  if (!movieId) return [];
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
          address,
          currency_code,
          timezone,
          is_demo_venue,
          status,
          city_ref:cities ( name, slug ),
          country:countries (
            iso_code,
            name,
            default_currency_code,
            currency:currencies ( code, minor_unit_exponent )
          ),
          brand:venue_brands ( name, slug, is_demo_reference )
        )
      ),
      projection_format:projection_formats ( code, name ),
      audio_format:audio_formats ( code, name ),
      experience:premium_experiences ( code, name, accent_color )
    `)
    .eq('movie_id', movieId)
    .in('status', ['scheduled', 'sold_out'])
    .gte('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: true })
    .limit(120);

  if (error) {
    throwNormalized(error, 'Unable to load showtimes for this title.');
  }

  return (data || [])
    .filter((row) => row.hall?.status === 'active' && row.hall?.cinema?.status === 'active')
    .map((row) => {
      const cinema = row.hall.cinema;
      const currencyCode = String(
        row.currency_code || cinema.currency_code || cinema.country?.default_currency_code || 'PKR'
      )
        .trim()
        .toUpperCase();
      const currencyExponent =
        cinema.country?.currency?.minor_unit_exponent ??
        (currencyCode === 'PKR' || currencyCode === 'KRW' ? 0 : 2);
      const basePriceMinor =
        row.base_price_minor !== null && row.base_price_minor !== undefined
          ? Number(row.base_price_minor)
          : currencyCode === 'PKR' && row.base_price_pkr !== null && row.base_price_pkr !== undefined
            ? Number(row.base_price_pkr)
            : null;
      return {
        id: row.id,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        status: row.status,
        currencyCode,
        currencyExponent,
        basePriceMinor,
        eventLabel: row.event_label || null,
        episodeLabel: row.episode_label || null,
        hall: { id: row.hall.id, name: row.hall.name },
        cinema,
        projectionFormat: row.projection_format || null,
        audioFormat: row.audio_format || null,
        experience: row.experience || null,
      };
    });
}
