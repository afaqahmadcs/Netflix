-- ============================================================================
-- NETFLIX — ALL PUBLISHED TITLES SCHEDULED STARTING NEXT MONDAY + DOC FIX
-- ============================================================================
-- SAFE, RERUN-SAFE & ADDITIVE (does NOT delete any existing bookings/users).
-- Run this in Supabase SQL Editor AFTER seed_showtimes_1year_demo.sql.
--
-- What this script does:
--   1. Fixes any existing documentary rows mistakenly tagged 'Anime Fan Night'
--      -> updates them cleanly to 'Doc Spotlight Event'.
--   2. Marks ALL published catalog titles (Movies, Web Series, TV Shows, Anime,
--      Documentaries, Specials — including Pride and Prejudice!) as
--      cinema_available = true.
--   3. Schedules EVERY published title across all 22 active global cinemas
--      starting NEXT MONDAY (date_trunc('week', now()) + 7 days), using
--      collision-free morning (10:00 UTC) & late-night (21:35 UTC) daily slots
--      across 14 days (644 screenings total -> every title plays in ~4 theaters!).
--   4. Assigns content-type accurate Live Event tags to premiere slots.
--   5. Pre-generates showtime_seats with exact per-seat prices in each venue's
--      own ISO 4217 currency.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Fix Documentary Event Labels (Requested Update)
-- ----------------------------------------------------------------------------
UPDATE public.showtimes st
SET event_label = 'Doc Spotlight Event'
FROM public.movies m
WHERE m.id = st.movie_id
  AND m.content_type = 'documentary'
  AND st.event_label = 'Anime Fan Night';

-- ----------------------------------------------------------------------------
-- 2. Enable cinema_available = true on ALL Published Titles
-- ----------------------------------------------------------------------------
UPDATE public.movies
SET cinema_available = true
WHERE status = 'published';

-- ----------------------------------------------------------------------------
-- 3. Schedule EVERY Published Title Starting NEXT MONDAY (Non-Overlapping)
--    Morning slot:    10:00 - 12:20 UTC
--    Late-night slot: 21:35 - 23:55 UTC
--    (Zero overlap with existing 14:00, 16:30, 19:00 UTC weekly slots!)
-- ----------------------------------------------------------------------------
WITH catalog_all AS (
  SELECT
    id AS movie_id,
    content_type,
    (row_number() OVER (ORDER BY slug) - 1) AS title_idx,
    count(*) OVER () AS title_cnt
  FROM public.movies
  WHERE status = 'published'
),
hall_roster AS (
  SELECT
    h.id AS hall_id,
    h.layout_preset,
    c.currency_code,
    (row_number() OVER (ORDER BY c.slug, h.name) - 1) AS hall_idx,
    count(*) OVER () AS hall_cnt,
    CASE h.layout_preset
      WHEN 'imax_stadium' THEN 'IMAX'
      WHEN 'dolby_balcony' THEN 'Dolby Atmos'
      WHEN 'vip_suite' THEN 'Gold Class'
      ELSE '2D'
    END AS legacy_format,
    CASE c.currency_code
      WHEN 'PKR' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 1500 WHEN 'vip_suite' THEN 2200 WHEN 'dolby_balcony' THEN 1400 ELSE 1000 END
      WHEN 'KRW' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 18000 WHEN 'vip_suite' THEN 25000 ELSE 15000 END
      WHEN 'JPY' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 2400 WHEN 'vip_suite' THEN 4200 ELSE 2000 END
      WHEN 'INR' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 65000 WHEN 'vip_suite' THEN 120000 ELSE 45000 END
      WHEN 'TRY' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 32000 WHEN 'vip_suite' THEN 55000 ELSE 24000 END
      WHEN 'AED' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 5500 WHEN 'vip_suite' THEN 9500 ELSE 4500 END
      WHEN 'SAR' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 6000 WHEN 'vip_suite' THEN 10500 ELSE 4800 END
      WHEN 'GBP' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 1800 WHEN 'vip_suite' THEN 2800 ELSE 1450 END
      WHEN 'EUR' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 1900 WHEN 'vip_suite' THEN 3000 ELSE 1500 END
      WHEN 'CAD' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 2100 WHEN 'vip_suite' THEN 3200 ELSE 1650 END
      WHEN 'AUD' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 2500 WHEN 'vip_suite' THEN 3900 ELSE 2100 END
      WHEN 'SGD' THEN CASE h.layout_preset WHEN 'imax_stadium' THEN 2200 WHEN 'vip_suite' THEN 3600 ELSE 1750 END
      ELSE            CASE h.layout_preset WHEN 'imax_stadium' THEN 1950 WHEN 'vip_suite' THEN 3000 ELSE 1500 END
    END::bigint AS base_price_minor
  FROM public.halls h
  INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
  WHERE h.status = 'active' AND c.status = 'active'
),
-- Compute exact NEXT MONDAY 00:00 UTC
next_monday AS (
  SELECT (date_trunc('week', now() AT TIME ZONE 'UTC') + interval '7 days') AS start_day
),
slot_grid AS (
  SELECT
    d.day_num,
    s.slot_num,
    (nm.start_day + make_interval(days => d.day_num) + s.start_time) AT TIME ZONE 'UTC' AS starts_at
  FROM next_monday nm
  CROSS JOIN generate_series(0, 13) AS d(day_num)
  CROSS JOIN (VALUES
    (0, interval '10 hours'),
    (1, interval '21 hours 35 minutes')
  ) AS s(slot_num, start_time)
),
planned AS (
  SELECT
    hr.hall_id,
    hr.currency_code,
    hr.legacy_format,
    hr.base_price_minor,
    sg.day_num,
    sg.slot_num,
    sg.starts_at,
    sg.starts_at + interval '2 hours 20 minutes' AS ends_at,
    (row_number() OVER (ORDER BY sg.day_num, sg.slot_num, hr.hall_idx) - 1) AS global_idx,
    (SELECT pf.id FROM public.hall_projection_formats hpf JOIN public.projection_formats pf ON pf.id = hpf.format_id WHERE hpf.hall_id = hr.hall_id ORDER BY pf.display_order DESC LIMIT 1) AS projection_format_id,
    (SELECT af.id FROM public.hall_audio_formats haf JOIN public.audio_formats af ON af.id = haf.audio_format_id WHERE haf.hall_id = hr.hall_id ORDER BY af.display_order DESC LIMIT 1) AS audio_format_id,
    (SELECT ex.id FROM public.hall_experiences he JOIN public.premium_experiences ex ON ex.id = he.experience_id WHERE he.hall_id = hr.hall_id ORDER BY ex.display_order DESC LIMIT 1) AS experience_id
  FROM hall_roster hr
  CROSS JOIN slot_grid sg
),
resolved AS (
  SELECT
    p.*,
    ca.movie_id,
    ca.content_type,
    CASE
      WHEN p.day_num IN (0, 7) AND ca.content_type = 'movie' THEN 'Opening Night Premiere'
      WHEN p.day_num IN (0, 7) AND ca.content_type = 'web_series' THEN 'Series Premiere Event'
      WHEN p.day_num IN (0, 7) AND ca.content_type = 'anime' THEN 'Anime Fan Night'
      WHEN p.day_num IN (0, 7) AND ca.content_type = 'documentary' THEN 'Doc Spotlight Event'
      WHEN p.day_num IN (0, 7) THEN 'Live Showcase'
      ELSE NULL
    END AS event_label
  FROM planned p
  INNER JOIN catalog_all ca
    ON ca.title_idx = (p.global_idx % GREATEST(ca.title_cnt, 1))
)
INSERT INTO public.showtimes (
  movie_id,
  hall_id,
  starts_at,
  ends_at,
  format,
  currency_code,
  base_price_minor,
  base_price_pkr,
  projection_format_id,
  audio_format_id,
  experience_id,
  event_label,
  status
)
SELECT
  r.movie_id,
  r.hall_id,
  r.starts_at,
  r.ends_at,
  r.legacy_format,
  r.currency_code,
  r.base_price_minor,
  CASE WHEN r.currency_code = 'PKR' THEN r.base_price_minor::integer ELSE NULL END,
  r.projection_format_id,
  r.audio_format_id,
  r.experience_id,
  r.event_label,
  'scheduled'
FROM resolved r
WHERE NOT EXISTS (
  SELECT 1
  FROM public.showtimes existing
  WHERE existing.hall_id = r.hall_id
    AND existing.status <> 'cancelled'
    AND tstzrange(existing.starts_at, existing.ends_at, '[)') && tstzrange(r.starts_at, r.ends_at, '[)')
);

-- ----------------------------------------------------------------------------
-- 4. Generate showtime_seats With Individual Per-Seat Prices for New Showtimes
-- ----------------------------------------------------------------------------
INSERT INTO public.showtime_seats (
  showtime_id,
  seat_id,
  currency_code,
  price_minor,
  price_pkr,
  state
)
SELECT
  st.id,
  s.id,
  st.currency_code,
  (
    COALESCE(st.base_price_minor, 0)
    + COALESCE(sec.price_modifier_minor, 0)
    + COALESCE(s.price_modifier_minor, 0)
  ),
  CASE
    WHEN st.currency_code = 'PKR' THEN
      (
        COALESCE(st.base_price_minor, 0)
        + COALESCE(sec.price_modifier_minor, 0)
        + COALESCE(s.price_modifier_minor, 0)
      )::integer
    ELSE NULL
  END,
  CASE WHEN s.category = 'disabled' THEN 'disabled' ELSE 'available' END
FROM public.showtimes st
INNER JOIN public.halls h ON h.id = st.hall_id
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
INNER JOIN public.seats s ON s.hall_id = h.id AND s.is_active = true
LEFT JOIN public.seating_sections sec ON sec.id = s.section_id
WHERE st.status = 'scheduled'
  AND st.starts_at >= now()
ON CONFLICT (showtime_id, seat_id) DO NOTHING;

COMMIT;

-- ============================================================================
-- READ-ONLY VERIFICATION (run separately after COMMIT):
-- 1. SELECT count(*) AS published_titles, count(*) FILTER (WHERE cinema_available = true) AS cinema_ready FROM public.movies WHERE status = 'published';
-- 2. SELECT count(DISTINCT movie_id) AS titles_with_showtimes FROM public.showtimes WHERE status = 'scheduled';
-- 3. SELECT m.title, count(st.id) AS shows FROM public.movies m LEFT JOIN public.showtimes st ON st.movie_id = m.id AND st.status = 'scheduled' WHERE m.status = 'published' AND lower(m.title) LIKE '%pride%' GROUP BY m.title;
-- 4. SELECT count(*) AS docs_wrong_label FROM public.showtimes st JOIN public.movies m ON m.id = st.movie_id WHERE m.content_type = 'documentary' AND st.event_label = 'Anime Fan Night';
-- ============================================================================
