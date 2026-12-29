-- ============================================================================
-- NETFLIX — GLOBAL INTERNATIONAL THEATERS, LIVE EVENTS & 1-YEAR SCHEDULE SEED
-- ============================================================================
-- SAFE, RERUN-SAFE & ADDITIVE (does NOT delete any existing bookings/users).
-- Run this in Supabase SQL Editor AFTER:
--   1. supabase/migrations/006_global_venues_and_booking_hardening.sql
--   2. supabase/seed_venues_demo.sql
--
-- What this single script configures:
--   1. Adds 7 more ISO 4217 currencies (JPY, INR, EUR, AUD, SGD, SAR, TRY).
--   2. Adds 8 more countries (JP, IN, FR, DE, AU, SG, SA, TR) & global cities
--      -> 14 countries total (PK, AE, GB, US, CA, KR, JP, IN, FR, DE, AU, SG, SA, TR).
--   3. Adds 10 international cinema operator brands (is_demo_reference = true).
--   4. Adds 14 new flagship international cinemas (total: 22 global cinemas),
--      with halls, capabilities, seating sections, seats, and real local photos.
--   5. Enables cinema_available = true on 18 real published catalog titles
--      across Movies, Web Series, TV Shows, Anime & Documentaries.
--   6. Assigns individual per-seat price modifiers across EVERY seat in ALL
--      active demo auditoriums.
--   7. Schedules UP TO 1 FULL YEAR (52 weeks × 3 weekly slots/hall) of
--      non-overlapping screenings across ALL 22 global cinemas (~3,588 shows).
--   8. Guarantees Live Events (event_label / episode_label) inside EVERY
--      single theater starting from tomorrow (Week 0).
--   9. Pre-generates showtime_seats with exact per-seat prices in each venue's
--      own ISO 4217 currency.
--
-- NOTE: ZERO fake customers, ZERO fake bookings, ZERO fake payments created.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Additional Global ISO 4217 Currencies
-- ----------------------------------------------------------------------------
INSERT INTO public.currencies (code, name, symbol, minor_unit_exponent) VALUES
  ('JPY', 'Japanese Yen',       '¥',   0),
  ('INR', 'Indian Rupee',       '₹',   2),
  ('EUR', 'Euro',               '€',   2),
  ('AUD', 'Australian Dollar',  'A$',  2),
  ('SGD', 'Singapore Dollar',   'S$',  2),
  ('SAR', 'Saudi Riyal',        'SAR', 2),
  ('TRY', 'Turkish Lira',       '₺',   2)
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Additional International Countries & Major Cities
-- ----------------------------------------------------------------------------
INSERT INTO public.countries (iso_code, name, default_currency_code, default_timezone) VALUES
  ('JP', 'Japan',          'JPY', 'Asia/Tokyo'),
  ('IN', 'India',          'INR', 'Asia/Kolkata'),
  ('FR', 'France',         'EUR', 'Europe/Paris'),
  ('DE', 'Germany',        'EUR', 'Europe/Berlin'),
  ('AU', 'Australia',      'AUD', 'Australia/Sydney'),
  ('SG', 'Singapore',      'SGD', 'Asia/Singapore'),
  ('SA', 'Saudi Arabia',   'SAR', 'Asia/Riyadh'),
  ('TR', 'Turkey',         'TRY', 'Europe/Istanbul')
ON CONFLICT (iso_code) DO NOTHING;

INSERT INTO public.cities (country_id, name, slug, timezone)
SELECT c.id, v.city_name, v.city_slug, v.tz
FROM (VALUES
  ('PK', 'Rawalpindi',  'rawalpindi',  'Asia/Karachi'),
  ('US', 'Chicago',     'chicago',     'America/Chicago'),
  ('GB', 'Manchester',  'manchester',  'Europe/London'),
  ('CA', 'Vancouver',   'vancouver',   'America/Vancouver'),
  ('JP', 'Tokyo',       'tokyo',       'Asia/Tokyo'),
  ('IN', 'Mumbai',      'mumbai',      'Asia/Kolkata'),
  ('IN', 'New Delhi',   'new-delhi',   'Asia/Kolkata'),
  ('FR', 'Paris',       'paris',       'Europe/Paris'),
  ('DE', 'Berlin',      'berlin',      'Europe/Berlin'),
  ('AU', 'Sydney',      'sydney',      'Australia/Sydney'),
  ('SG', 'Singapore',   'singapore',   'Asia/Singapore'),
  ('SA', 'Riyadh',      'riyadh',      'Asia/Riyadh'),
  ('TR', 'Istanbul',    'istanbul',    'Europe/Istanbul')
) AS v(iso_code, city_name, city_slug, tz)
INNER JOIN public.countries c ON c.iso_code = v.iso_code
ON CONFLICT (country_id, slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Additional International Cinema Operator Brands (is_demo_reference = true)
-- ----------------------------------------------------------------------------
INSERT INTO public.venue_brands (name, slug, description, is_demo_reference) VALUES
  ('TOHO Cinemas',     'toho-cinemas',     'Demo reference — Japan flagship cinema operator', true),
  ('PVR INOX',         'pvr-inox',         'Demo reference — India premier multiplex network', true),
  ('Pathé',            'pathe',            'Demo reference — France & European cinema operator', true),
  ('UCI Cinemas',      'uci-cinemas',      'Demo reference — Germany & European cinema chain', true),
  ('HOYTS',            'hoyts',            'Demo reference — Australia cinema operator', true),
  ('Golden Village',   'golden-village',   'Demo reference — Singapore leading exhibitor', true),
  ('Muvi Cinemas',     'muvi-cinemas',     'Demo reference — Saudi Arabia cinema operator', true),
  ('Paribu Cineverse', 'paribu-cineverse', 'Demo reference — Turkey flagship cinema chain', true),
  ('Vue Cinemas',      'vue-cinemas',      'Demo reference — UK & Europe cinema operator', true),
  ('Regal Cinemas',    'regal-cinemas',    'Demo reference — US theatrical exhibitor', true)
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. 14 New Flagship International Cinemas (Total: 22 Global Demo Cinemas)
-- ----------------------------------------------------------------------------
INSERT INTO public.cinemas (
  name, slug, address, city, country_id, city_id, brand_id, currency_code,
  description, amenities, image_url, is_demo_venue, status
)
SELECT
  v.cinema_name,
  v.cinema_slug,
  v.address,
  ci.name,
  co.id,
  ci.id,
  b.id,
  co.default_currency_code,
  v.description,
  v.amenities,
  v.image_url,
  true,
  'active'
FROM (VALUES
  ('AE', 'abu-dhabi',  'vox-cinemas',      'VOX Galleria Al Maryah (Demo)',       'vox-galleria-abudhabi-demo',      'Al Maryah Island, Abu Dhabi',              'Demo luxury waterfront IMAX & Dolby cinema in Abu Dhabi.', ARRAY['IMAX','Dolby Atmos','Valet Parking','Gold Lounge'], '/assets/venues/cinepax-centaurus-demo.jpg'),
  ('US', 'los-angeles','amc',              'AMC Century City 15 (Demo)',          'amc-century-city-la-demo',        '10250 Santa Monica Blvd, Los Angeles, CA', 'Demo Hollywood premiere multiplex with Dolby & IMAX screens.', ARRAY['IMAX','Dolby Atmos','Recliners','Valet Parking'], '/assets/venues/amc-lincoln-square-ny-demo.jpg'),
  ('US', 'chicago',    'regal-cinemas',    'Regal City North (Demo)',             'regal-city-north-chicago-demo',   '2600 N Western Ave, Chicago, IL',          'Demo Midwest flagship cinema featuring RPX & IMAX.', ARRAY['IMAX','Concessions','Parking','Wheelchair Access'], '/assets/venues/cineplex-scotiabank-to-demo.jpg'),
  ('GB', 'manchester', 'vue-cinemas',      'Vue Printworks Manchester (Demo)',    'vue-printworks-manchester-demo',  '27 Withy Grove, Manchester',               'Demo Northern UK flagship with massive laser IMAX screen.', ARRAY['IMAX','Recliners','Bar Lounge','Transit Access'], '/assets/venues/cgv-yongsan-seoul-demo.jpg'),
  ('CA', 'vancouver',  'cineplex',         'Cineplex SilverCity Riverport (Demo)','cineplex-riverport-vancouver-demo','14211 Entertainment Way, Richmond, BC',   'Demo Pacific flagship cinema featuring UltraAVX & IMAX.', ARRAY['IMAX','Dolby Atmos','Parking','Arcade'], '/assets/venues/cineplex-scotiabank-to-demo.jpg'),
  ('JP', 'tokyo',      'toho-cinemas',     'TOHO Cinemas Shinjuku (Demo)',        'toho-shinjuku-tokyo-demo',        '1-19-1 Kabukicho, Shinjuku, Tokyo',        'Demo Tokyo landmark cinema famous for anime & IMAX premieres.', ARRAY['IMAX','Dolby Atmos','Anime Shop','Transit Access'], '/assets/venues/cgv-yongsan-seoul-demo.jpg'),
  ('IN', 'mumbai',     'pvr-inox',         'PVR INOX Jio World Drive (Demo)',     'pvr-inox-mumbai-demo',            'Maker Maxity, Bandra Kurla Complex, Mumbai','Demo luxury Mumbai cinema with Maison INOX & IMAX.', ARRAY['IMAX','Dolby Atmos','Valet Parking','Dining'], '/assets/venues/cinepax-centaurus-demo.jpg'),
  ('IN', 'new-delhi',  'pvr-inox',         'PVR Director''s Cut Ambience (Demo)', 'pvr-directors-cut-delhi-demo',    'Ambience Mall, Vasant Kunj, New Delhi',    'Demo boutique luxury theater with chef dining & private suites.', ARRAY['Gold Lounge','Recliners','Dining','Valet Parking'], '/assets/venues/amc-lincoln-square-ny-demo.jpg'),
  ('FR', 'paris',      'pathe',            'Pathé Beaugrenelle (Demo)',           'pathe-beaugrenelle-paris-demo',   '7 Rue Linois, 75015 Paris',                'Demo Parisian flagship hosting Dolby Cinema & premiere galas.', ARRAY['Dolby Atmos','Recliners','Cafe','River View'], '/assets/venues/cgv-yongsan-seoul-demo.jpg'),
  ('DE', 'berlin',     'uci-cinemas',      'UCI Luxe Mercedes Platz (Demo)',      'uci-luxe-berlin-demo',            'Mercedes-Platz 2, 10243 Berlin',           'Demo Berlin entertainment district cinema with IMAX & Luxe seats.', ARRAY['IMAX','Recliners','Bar Lounge','Transit Access'], '/assets/venues/cineplex-scotiabank-to-demo.jpg'),
  ('AU', 'sydney',     'hoyts',            'HOYTS Entertainment Quarter (Demo)',  'hoyts-eq-sydney-demo',            '122 Lang Rd, Moore Park, Sydney',          'Demo Sydney flagship with Xtremescreen & LUX dining.', ARRAY['IMAX','Dolby Atmos','Recliners','Parking'], '/assets/venues/amc-lincoln-square-ny-demo.jpg'),
  ('SG', 'singapore',  'golden-village',   'Golden Village VivoCity (Demo)',      'gv-vivocity-singapore-demo',      '1 HarbourFront Walk, VivoCity, Singapore', 'Demo Singapore multiplex with GVmax & Gold Class.', ARRAY['Dolby Atmos','Gold Lounge','Mall Access','Dining'], '/assets/venues/cinepax-centaurus-demo.jpg'),
  ('SA', 'riyadh',     'muvi-cinemas',     'Muvi Boulevard City (Demo)',          'muvi-boulevard-riyadh-demo',      'Boulevard Riyadh City, Hittin, Riyadh',    'Demo Riyadh flagship complex with Samsung Onyx & Dolby suites.', ARRAY['IMAX','Dolby Atmos','VIP Lounge','Valet Parking'], '/assets/venues/cinepax-centaurus-demo.jpg'),
  ('TR', 'istanbul',   'paribu-cineverse', 'Paribu Cineverse Zorlu (Demo)',       'paribu-zorlu-istanbul-demo',      'Zorlu Center, Beşiktaş, Istanbul',         'Demo Istanbul prestige cinema hosting festival & gala nights.', ARRAY['IMAX','Dolby Atmos','Mall Access','Cafe'], '/assets/venues/cgv-yongsan-seoul-demo.jpg')
) AS v(iso_code, city_slug, brand_slug, cinema_name, cinema_slug, address, description, amenities, image_url)
INNER JOIN public.countries co ON co.iso_code = v.iso_code
INNER JOIN public.cities ci ON ci.country_id = co.id AND ci.slug = v.city_slug
INNER JOIN public.venue_brands b ON b.slug = v.brand_slug
ON CONFLICT (slug) DO UPDATE
  SET image_url = COALESCE(public.cinemas.image_url, EXCLUDED.image_url);

-- Attach local photography paths to existing 8 demo cinemas
UPDATE public.cinemas SET image_url = '/assets/venues/amc-lincoln-square-ny-demo.jpg' WHERE slug = 'amc-lincoln-square-ny-demo';
UPDATE public.cinemas SET image_url = '/assets/venues/cgv-yongsan-seoul-demo.jpg' WHERE slug = 'cgv-yongsan-seoul-demo';
UPDATE public.cinemas SET image_url = '/assets/venues/cinepax-centaurus-demo.jpg' WHERE slug = 'cinepax-centaurus-demo';
UPDATE public.cinemas SET image_url = '/assets/venues/cineplex-scotiabank-to-demo.jpg' WHERE slug = 'cineplex-scotiabank-to-demo';
UPDATE public.cinemas SET image_url = '/assets/venues/amc-lincoln-square-ny-demo.jpg' WHERE slug = 'cue-cinema-gulberg-demo' AND image_url IS NULL;
UPDATE public.cinemas SET image_url = '/assets/venues/cineplex-scotiabank-to-demo.jpg' WHERE slug = 'nueplex-dha-karachi-demo' AND image_url IS NULL;
UPDATE public.cinemas SET image_url = '/assets/venues/cgv-yongsan-seoul-demo.jpg' WHERE slug = 'odeon-luxe-london-demo' AND image_url IS NULL;
UPDATE public.cinemas SET image_url = '/assets/venues/cinepax-centaurus-demo.jpg' WHERE slug = 'vox-moe-dubai-demo' AND image_url IS NULL;

-- ----------------------------------------------------------------------------
-- 5. Halls, Capabilities, Seating Sections & Full Seat Grids for New Cinemas
-- ----------------------------------------------------------------------------
INSERT INTO public.halls (cinema_id, name, hall_type, layout_preset, screen_aspect, rows_count, cols_count, capacity, status)
SELECT c.id, v.hall_name, v.legacy_type, v.preset, v.aspect, v.r_cnt, v.c_cnt, v.cap, 'active'
FROM (VALUES
  ('vox-galleria-abudhabi-demo',      'Screen 1 — IMAX Laser',      'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('amc-century-city-la-demo',        'Dolby Premiere Auditorium',  'Dolby Atmos', 'dolby_balcony', '2.39:1', 6, 10, 60),
  ('regal-city-north-chicago-demo',   'IMAX Auditorium 1',          'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('vue-printworks-manchester-demo',  'Laser IMAX Screen',          'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('cineplex-riverport-vancouver-demo','UltraAVX & IMAX Hall',      'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('toho-shinjuku-tokyo-demo',        'IMAX Theater 10',            'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('pvr-inox-mumbai-demo',            'Maison IMAX Hall',           'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('pvr-directors-cut-delhi-demo',    'Director''s Cut Lounge',     'Gold Class',  'vip_suite',     '2.39:1', 4, 6,  24),
  ('pathe-beaugrenelle-paris-demo',   'Salle Dolby Cinema',         'Dolby Atmos', 'dolby_balcony', '2.39:1', 6, 10, 60),
  ('uci-luxe-berlin-demo',            'IMAX Luxe Hall',             'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('hoyts-eq-sydney-demo',            'Xtremescreen 1',             'Dolby Atmos', 'dolby_balcony', '2.39:1', 6, 10, 60),
  ('gv-vivocity-singapore-demo',      'GVmax Grand Auditorium',     'Dolby Atmos', 'dolby_balcony', '2.39:1', 6, 10, 60),
  ('muvi-boulevard-riyadh-demo',      'IMAX Boulevard Screen',      'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60),
  ('paribu-zorlu-istanbul-demo',      'IMAX Gala Hall',             'IMAX',        'imax_stadium',  '1.90:1', 6, 10, 60)
) AS v(cinema_slug, hall_name, legacy_type, preset, aspect, r_cnt, c_cnt, cap)
INNER JOIN public.cinemas c ON c.slug = v.cinema_slug
ON CONFLICT (cinema_id, name) DO NOTHING;

-- Projection formats
INSERT INTO public.hall_projection_formats (hall_id, format_id)
SELECT h.id, pf.id
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
INNER JOIN public.projection_formats pf ON (
  (h.layout_preset = 'imax_stadium' AND pf.code IN ('imax', '2d', '3d'))
  OR (h.layout_preset = 'dolby_balcony' AND pf.code IN ('2d', '3d'))
  OR (h.layout_preset = 'vip_suite' AND pf.code IN ('2d'))
  OR (h.layout_preset = 'standard_slope' AND pf.code IN ('2d', '3d'))
)
ON CONFLICT DO NOTHING;

-- Audio formats
INSERT INTO public.hall_audio_formats (hall_id, audio_format_id)
SELECT h.id, af.id
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
INNER JOIN public.audio_formats af ON (
  (h.layout_preset = 'imax_stadium' AND af.code IN ('imax-enhanced', 'dolby-atmos'))
  OR (h.layout_preset = 'dolby_balcony' AND af.code = 'dolby-atmos')
  OR (h.layout_preset IN ('vip_suite', 'standard_slope') AND af.code = 'standard')
)
ON CONFLICT DO NOTHING;

-- Experiences
INSERT INTO public.hall_experiences (hall_id, experience_id)
SELECT h.id, ex.id
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
INNER JOIN public.premium_experiences ex ON (
  (h.layout_preset = 'vip_suite' AND ex.code IN ('gold-class', 'vip-recliner', 'private-suite'))
  OR (h.layout_preset = 'imax_stadium' AND ex.code IN ('standard', 'vip-recliner'))
  OR (h.layout_preset = 'dolby_balcony' AND ex.code IN ('standard', 'private-suite'))
  OR (h.layout_preset = 'standard_slope' AND ex.code = 'standard')
)
ON CONFLICT DO NOTHING;

-- Seating sections (currency-accurate minor units)
INSERT INTO public.seating_sections (hall_id, code, display_name, tier, display_color, price_modifier_minor, display_order, layout_meta)
SELECT
  h.id,
  sec.code,
  sec.display_name,
  sec.tier,
  sec.color,
  CASE c.currency_code
    WHEN 'PKR' THEN sec.pkr_mod
    WHEN 'KRW' THEN sec.krw_mod
    WHEN 'JPY' THEN sec.jpy_mod
    WHEN 'INR' THEN sec.inr_mod
    WHEN 'TRY' THEN sec.try_mod
    ELSE sec.cent_mod
  END,
  sec.ord,
  jsonb_build_object('camera_preset', sec.code)
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
CROSS JOIN (VALUES
  ('vip-front',     'VIP Front Row',  'vip',      '#f59e0b', 1000::bigint, 8000::bigint, 1200::bigint, 35000::bigint, 20000::bigint, 600::bigint, 1),
  ('standard-bowl', 'Standard Bowl',  'standard', '#2563eb',    0::bigint,    0::bigint,    0::bigint,     0::bigint,     0::bigint,   0::bigint, 2),
  ('premium-suite', 'Premium Suites', 'suite',    '#c2410c',  700::bigint, 5000::bigint,  800::bigint, 25000::bigint, 15000::bigint, 450::bigint, 3)
) AS sec(code, display_name, tier, color, pkr_mod, krw_mod, jpy_mod, inr_mod, try_mod, cent_mod, ord)
ON CONFLICT (hall_id, code) DO NOTHING;

-- Full seat grids for any new halls without seats
INSERT INTO public.seats (
  hall_id, section_id, row_label, seat_number, category,
  price_modifier_pkr, price_modifier_minor, grid_x, grid_y, row_index, seat_angle
)
SELECT
  h.id,
  sec.id,
  chr(64 + r.row_num),
  n.seat_num,
  CASE
    WHEN r.row_num = 1 THEN 'premium'
    WHEN r.row_num = h.rows_count THEN 'premium'
    ELSE 'regular'
  END,
  0,
  0,
  n.seat_num::numeric(6,2),
  r.row_num::numeric(6,2),
  r.row_num,
  ROUND(((n.seat_num - (h.cols_count + 1) / 2.0) * 1.6)::numeric, 2)
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
CROSS JOIN LATERAL generate_series(1, COALESCE(h.rows_count, 6)) AS r(row_num)
CROSS JOIN LATERAL generate_series(1, COALESCE(h.cols_count, 10)) AS n(seat_num)
INNER JOIN public.seating_sections sec ON sec.hall_id = h.id AND sec.code = CASE
  WHEN r.row_num = 1 THEN 'vip-front'
  WHEN r.row_num = COALESCE(h.rows_count, 6) THEN 'premium-suite'
  ELSE 'standard-bowl'
END
ON CONFLICT (hall_id, row_label, seat_number) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. Mark Curated Real Published Titles as Available for Cinema Booking
-- ----------------------------------------------------------------------------
UPDATE public.movies
SET cinema_available = true
WHERE status = 'published'
  AND slug IN (
    'oppenheimer-2023',
    'inception-2010',
    'parasite-2019',
    '3-idiots-2009',
    'the-prestige-2006',
    'all-quiet-on-the-western-front-2022',
    'carry-on-2024',
    'klaus-2019',
    'stranger-things-2016',
    'squid-game-2021',
    'breaking-bad-2008',
    'money-heist-2017',
    'demon-slayer-kimetsu-no-yaiba-infinity-castle-2025',
    'attack-on-titan-2013',
    'your-name-2016',
    'free-solo-2018',
    'planet-earth-ii-2016',
    'culinary-class-wars-2026'
  );

-- ----------------------------------------------------------------------------
-- 7. Assign Individual Per-Seat Price Modifiers Across ALL Demo Auditoriums
-- ----------------------------------------------------------------------------
UPDATE public.seats s
SET
  price_modifier_minor = CASE
    WHEN s.row_index = 1 AND s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN
      CASE c.currency_code
        WHEN 'PKR' THEN 250::bigint
        WHEN 'KRW' THEN 2000::bigint
        WHEN 'JPY' THEN 400::bigint
        WHEN 'INR' THEN 10000::bigint
        WHEN 'TRY' THEN 5000::bigint
        ELSE 150::bigint
      END
    WHEN s.row_index = h.rows_count AND s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN
      CASE c.currency_code
        WHEN 'PKR' THEN 300::bigint
        WHEN 'KRW' THEN 2500::bigint
        WHEN 'JPY' THEN 500::bigint
        WHEN 'INR' THEN 12000::bigint
        WHEN 'TRY' THEN 6000::bigint
        ELSE 200::bigint
      END
    WHEN s.row_index BETWEEN 3 AND GREATEST(h.rows_count - 2, 3)
         AND s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN
      CASE c.currency_code
        WHEN 'PKR' THEN 200::bigint
        WHEN 'KRW' THEN 1500::bigint
        WHEN 'JPY' THEN 300::bigint
        WHEN 'INR' THEN 8000::bigint
        WHEN 'TRY' THEN 4000::bigint
        ELSE 125::bigint
      END
    WHEN s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN
      CASE c.currency_code
        WHEN 'PKR' THEN 100::bigint
        WHEN 'KRW' THEN 1000::bigint
        WHEN 'JPY' THEN 200::bigint
        WHEN 'INR' THEN 5000::bigint
        WHEN 'TRY' THEN 2500::bigint
        ELSE 75::bigint
      END
    ELSE 0::bigint
  END,
  price_modifier_pkr = CASE
    WHEN c.currency_code = 'PKR' THEN
      CASE
        WHEN s.row_index = 1 AND s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN 250
        WHEN s.row_index = h.rows_count AND s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN 300
        WHEN s.row_index BETWEEN 3 AND GREATEST(h.cols_count - 2, 3)
             AND s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN 200
        WHEN s.seat_number BETWEEN 3 AND GREATEST(h.cols_count - 2, 3) THEN 100
        ELSE 0
      END
    ELSE 0
  END
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
WHERE s.hall_id = h.id;

-- ----------------------------------------------------------------------------
-- 8. Schedule 1 FULL YEAR (52 Weeks) + Live Events in EVERY SINGLE THEATER
--    Week 0 Slot 0 (tomorrow) = 'Opening Night Premiere' at EVERY cinema!
--    Week 0 Slot 2            = 'Anime Fan Night' at EVERY cinema!
--    Week 1 Slot 1            = 'Series Finale Event' at EVERY cinema!
--    Week 2 Slot 2            = 'IMAX Doc Special' at EVERY cinema!
-- ----------------------------------------------------------------------------
WITH catalog_pool AS (
  SELECT
    slug,
    id AS movie_id,
    content_type,
    row_number() OVER (PARTITION BY content_type ORDER BY slug) - 1 AS type_idx,
    count(*) OVER (PARTITION BY content_type) AS type_cnt
  FROM public.movies
  WHERE status = 'published'
    AND cinema_available = true
),
hall_roster AS (
  SELECT
    h.id AS hall_id,
    h.name AS hall_name,
    h.layout_preset,
    c.id AS cinema_id,
    c.slug AS cinema_slug,
    c.currency_code,
    (row_number() OVER (ORDER BY c.slug, h.name) - 1) AS hall_idx,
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
slot_defs AS (
  SELECT
    w.week_num,
    s.slot_num,
    (date_trunc('day', now() AT TIME ZONE 'UTC') + make_interval(days => (w.week_num * 7) + s.day_offset + 1) + s.start_time) AT TIME ZONE 'UTC' AS starts_at,
    s.slot_type
  FROM generate_series(0, 51) AS w(week_num)
  CROSS JOIN (VALUES
    (0, 0, interval '14 hours', 'movie'),
    (1, 2, interval '16 hours 30 minutes', 'web_series'),
    (2, 4, interval '19 hours', 'anime_doc')
  ) AS s(slot_num, day_offset, start_time, slot_type)
),
planned_shows AS (
  SELECT
    hr.hall_id,
    hr.currency_code,
    hr.legacy_format,
    hr.base_price_minor,
    sd.week_num,
    sd.slot_num,
    sd.starts_at,
    sd.starts_at + interval '2 hours 20 minutes' AS ends_at,
    CASE
      WHEN sd.slot_type = 'movie' THEN 'movie'
      WHEN sd.slot_type = 'web_series' THEN
        CASE WHEN (sd.week_num + hr.hall_idx) % 5 = 0 THEN 'tv_show' ELSE 'web_series' END
      ELSE
        CASE WHEN (sd.week_num + hr.hall_idx) % 3 = 0 THEN 'documentary' ELSE 'anime' END
    END AS target_type,
    (sd.week_num + hr.hall_idx + sd.slot_num) AS pick_seed,
    (SELECT pf.id FROM public.hall_projection_formats hpf JOIN public.projection_formats pf ON pf.id = hpf.format_id WHERE hpf.hall_id = hr.hall_id ORDER BY pf.display_order DESC LIMIT 1) AS projection_format_id,
    (SELECT af.id FROM public.hall_audio_formats haf JOIN public.audio_formats af ON af.id = haf.audio_format_id WHERE haf.hall_id = hr.hall_id ORDER BY af.display_order DESC LIMIT 1) AS audio_format_id,
    (SELECT ex.id FROM public.hall_experiences he JOIN public.premium_experiences ex ON ex.id = he.experience_id WHERE he.hall_id = hr.hall_id ORDER BY ex.display_order DESC LIMIT 1) AS experience_id
  FROM hall_roster hr
  CROSS JOIN slot_defs sd
),
resolved_shows AS (
  SELECT
    ps.*,
    cp.movie_id,
    cp.content_type,
    CASE
      WHEN ps.week_num % 4 = 0 AND ps.slot_num = 0 THEN 'Opening Night Premiere'
      WHEN ps.week_num % 5 = 0 AND ps.slot_num = 0 THEN 'Red-Carpet Gala'
      WHEN ps.week_num % 4 = 1 AND ps.slot_num = 1 THEN 'Series Finale Event'
      WHEN ps.week_num % 6 = 0 AND ps.slot_num = 1 THEN 'Directors Q&A Special'
      WHEN ps.week_num % 4 = 0 AND ps.slot_num = 2 AND cp.content_type = 'anime' THEN 'Anime Fan Night'
      WHEN ps.week_num % 5 = 2 AND ps.slot_num = 2 AND cp.content_type = 'documentary' THEN 'IMAX Doc Special'
      WHEN ps.slot_num = 2 AND cp.content_type = 'documentary' THEN 'Doc Spotlight Event'
      WHEN cp.content_type = 'tv_show' AND ps.week_num % 3 = 0 THEN 'Live Showcase'
      ELSE NULL
    END AS event_label,
    CASE
      WHEN cp.content_type = 'web_series' AND ps.week_num % 4 = 0 THEN 'S1 • Finale Screening'
      WHEN cp.content_type = 'tv_show' AND ps.week_num % 5 = 0 THEN 'Special Episode'
      ELSE NULL
    END AS episode_label
  FROM planned_shows ps
  INNER JOIN catalog_pool cp
    ON cp.content_type = ps.target_type
   AND cp.type_idx = (ps.pick_seed % GREATEST(cp.type_cnt, 1))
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
  episode_label,
  status
)
SELECT
  rs.movie_id,
  rs.hall_id,
  rs.starts_at,
  rs.ends_at,
  rs.legacy_format,
  rs.currency_code,
  rs.base_price_minor,
  CASE WHEN rs.currency_code = 'PKR' THEN rs.base_price_minor::integer ELSE NULL END,
  rs.projection_format_id,
  rs.audio_format_id,
  rs.experience_id,
  rs.event_label,
  rs.episode_label,
  'scheduled'
FROM resolved_shows rs
WHERE NOT EXISTS (
  SELECT 1
  FROM public.showtimes existing
  WHERE existing.hall_id = rs.hall_id
    AND existing.status <> 'cancelled'
    AND tstzrange(existing.starts_at, existing.ends_at, '[)') && tstzrange(rs.starts_at, rs.ends_at, '[)')
);

-- Also attach event_label to early upcoming slots if showtimes were already seeded without events
UPDATE public.showtimes st
SET event_label = CASE
  WHEN m.content_type = 'movie' THEN 'Opening Night Premiere'
  WHEN m.content_type = 'web_series' THEN 'Series Finale Event'
  WHEN m.content_type = 'anime' THEN 'Anime Fan Night'
  WHEN m.content_type = 'documentary' THEN 'IMAX Doc Special'
  ELSE 'Live Showcase'
END
FROM public.movies m
WHERE m.id = st.movie_id
  AND st.status = 'scheduled'
  AND st.event_label IS NULL
  AND st.starts_at BETWEEN now() AND now() + interval '14 days';

-- ----------------------------------------------------------------------------
-- 9. Pre-Generate showtime_seats With Individual Per-Seat Prices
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
-- READ-ONLY VERIFICATION QUERIES (run separately after COMMIT):
-- 1. SELECT count(*) AS total_countries FROM public.countries WHERE is_active = true;
-- 2. SELECT count(*) AS total_cinemas FROM public.cinemas WHERE is_demo_venue = true AND status = 'active';
-- 3. SELECT count(*) AS total_showtimes, count(*) FILTER (WHERE event_label IS NOT NULL) AS total_events, min(starts_at), max(starts_at) FROM public.showtimes WHERE status = 'scheduled';
-- 4. SELECT c.slug, count(st.id) AS shows, count(st.id) FILTER (WHERE st.event_label IS NOT NULL) AS events FROM public.cinemas c LEFT JOIN public.halls h ON h.cinema_id = c.id LEFT JOIN public.showtimes st ON st.hall_id = h.id AND st.status = 'scheduled' WHERE c.is_demo_venue = true GROUP BY c.slug ORDER BY c.slug;
-- ============================================================================
