-- ============================================================================
-- NETFLIX — SEPARATE DEMO VENUE REFERENCE SEED (SAFE & RERUN-SAFE)
-- ============================================================================
-- IMPORTANT:
--   - Run ONLY AFTER reviewing & executing Migration 006.
--   - ALL seeded brands & venues are EXPLICITLY flagged:
--       venue_brands.is_demo_reference = true
--       cinemas.is_demo_venue          = true
--   - ZERO fake customer accounts, ZERO fake bookings, ZERO fake payments.
--   - Scope: PK (Pakistan), AE (UAE), GB (UK), US (USA), CA (Canada), KR (South Korea).
--   - Local vs International is NEVER stored — always derived from user's selected country!
--   - Clearly separate concepts:
--       Brands != Projection Formats != Audio Formats != Premium Experiences
-- ============================================================================

BEGIN;

-- 1. Countries (with ISO 4217 default currency codes)
INSERT INTO public.countries (iso_code, name, default_currency_code, default_timezone) VALUES
  ('PK', 'Pakistan',       'PKR', 'Asia/Karachi'),
  ('AE', 'United Arab Emirates', 'AED', 'Asia/Dubai'),
  ('GB', 'United Kingdom', 'GBP', 'Europe/London'),
  ('US', 'United States',  'USD', 'America/New_York'),
  ('CA', 'Canada',         'CAD', 'America/Toronto'),
  ('KR', 'South Korea',    'KRW', 'Asia/Seoul')
ON CONFLICT (iso_code) DO NOTHING;

-- 2. Cities (linked cleanly to countries)
INSERT INTO public.cities (country_id, name, slug, timezone)
SELECT c.id, v.city_name, v.city_slug, v.tz
FROM (VALUES
  ('PK', 'Lahore',    'lahore',    'Asia/Karachi'),
  ('PK', 'Karachi',   'karachi',   'Asia/Karachi'),
  ('PK', 'Islamabad', 'islamabad', 'Asia/Karachi'),
  ('AE', 'Dubai',     'dubai',     'Asia/Dubai'),
  ('AE', 'Abu Dhabi', 'abu-dhabi', 'Asia/Dubai'),
  ('GB', 'London',    'london',    'Europe/London'),
  ('US', 'New York',  'new-york',  'America/New_York'),
  ('US', 'Los Angeles', 'los-angeles', 'America/Los_Angeles'),
  ('CA', 'Toronto',   'toronto',   'America/Toronto'),
  ('KR', 'Seoul',     'seoul',     'Asia/Seoul')
) AS v(iso_code, city_name, city_slug, tz)
INNER JOIN public.countries c ON c.iso_code = v.iso_code
ON CONFLICT (country_id, slug) DO NOTHING;

-- 3. Demo Reference Cinema Brands / Operators (explicitly marked is_demo_reference = true)
INSERT INTO public.venue_brands (name, slug, description, is_demo_reference) VALUES
  ('Cinepax',  'cinepax',  'Demo reference — Pakistani multiplex chain', true),
  ('Nueplex',  'nueplex',  'Demo reference — Pakistani luxury cinema operator', true),
  ('Universal Cinemas', 'universal-cinemas', 'Demo reference — Pakistani cinema operator', true),
  ('Cue Cinema', 'cue-cinema', 'Demo reference — Boutique cinema brand in Lahore', true),
  ('VOX Cinemas', 'vox-cinemas', 'Demo reference — Middle East & UAE cinema operator', true),
  ('ODEON',    'odeon',    'Demo reference — UK cinema chain', true),
  ('AMC',      'amc',      'Demo reference — US theatrical exhibitor', true),
  ('Cineplex', 'cineplex', 'Demo reference — Canadian cinema operator', true),
  ('CGV',      'cgv',      'Demo reference — South Korean global exhibitor', true)
ON CONFLICT (slug) DO NOTHING;

-- 4. Demo Cinema Locations (1 representative flagship per major city; is_demo_venue = true)
INSERT INTO public.cinemas (
  name, slug, address, city, country_id, city_id, brand_id, currency_code,
  description, amenities, is_demo_venue, status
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
  true,
  'active'
FROM (VALUES
  ('PK', 'lahore',    'cue-cinema',        'Cue Cinema Gulberg (Demo)',         'cue-cinema-gulberg-demo',       'MM Alam Road, Gulberg III, Lahore',       'Demo venue featuring multi-format auditoriums and VIP seating.', ARRAY['Parking','Cafe','Wheelchair Access','VIP Lounge']),
  ('PK', 'karachi',   'nueplex',           'Nueplex DHA Karachi (Demo)',        'nueplex-dha-karachi-demo',      'The Place, Khayaban-e-Shaheen, DHA, Karachi', 'Demo multiplex venue for screening schedule testing.', ARRAY['Parking','Food Court','Wheelchair Access']),
  ('PK', 'islamabad', 'cinepax',           'Cinepax Centaurus (Demo)',          'cinepax-centaurus-demo',        'Centaurus Mall, F-8, Islamabad',          'Demo reference mall cinema in Islamabad.', ARRAY['Mall Access','Concessions','Wheelchair Access']),
  ('AE', 'dubai',     'vox-cinemas',       'VOX Mall of the Emirates (Demo)',   'vox-moe-dubai-demo',            'Mall of the Emirates, Al Barsha, Dubai',  'Demo international flagship venue in UAE.', ARRAY['IMAX','Dolby Atmos','Valet Parking','Dining']),
  ('GB', 'london',    'odeon',             'ODEON Luxe Leicester Sq (Demo)',    'odeon-luxe-london-demo',        '22-24 Leicester Square, London',          'Demo international flagship venue in London.', ARRAY['Recliners','Bar Lounge','Wheelchair Access']),
  ('US', 'new-york',  'amc',               'AMC Lincoln Square (Demo)',         'amc-lincoln-square-ny-demo',    '1998 Broadway, New York, NY',             'Demo international flagship venue in New York.', ARRAY['IMAX','Concessions','Wheelchair Access']),
  ('CA', 'toronto',   'cineplex',          'Cineplex Scotiabank (Demo)',        'cineplex-scotiabank-to-demo',   '259 Richmond St W, Toronto, ON',          'Demo international flagship venue in Toronto.', ARRAY['IMAX','Transit Access','Concessions']),
  ('KR', 'seoul',     'cgv',               'CGV Yongsan I-Park (Demo)',         'cgv-yongsan-seoul-demo',        '55 Hangang-daero 23-gil, Seoul',          'Demo international flagship venue in Seoul.', ARRAY['IMAX','4DX','ScreenX','Cafe'])
) AS v(iso_code, city_slug, brand_slug, cinema_name, cinema_slug, address, description, amenities)
INNER JOIN public.countries co ON co.iso_code = v.iso_code
INNER JOIN public.cities ci ON ci.country_id = co.id AND ci.slug = v.city_slug
INNER JOIN public.venue_brands b ON b.slug = v.brand_slug
ON CONFLICT (slug) DO NOTHING;

-- 5. Representative Halls per Demo Cinema (using reusable procedural layout_preset)
INSERT INTO public.halls (cinema_id, name, hall_type, layout_preset, screen_aspect, rows_count, cols_count, capacity, status)
SELECT c.id, v.hall_name, v.legacy_type, v.preset, v.aspect, v.r_cnt, v.c_cnt, v.cap, 'active'
FROM (VALUES
  ('cue-cinema-gulberg-demo',     'Hall 1 — IMAX Theater',  'IMAX',        'imax_stadium',   '1.90:1', 6, 10, 60),
  ('cue-cinema-gulberg-demo',     'Hall 2 — Gold Lounge',   'Gold Class',  'vip_suite',      '2.39:1', 4, 6,  24),
  ('nueplex-dha-karachi-demo',    'Auditorium 1 — Atmos',   'Dolby Atmos', 'dolby_balcony',  '2.39:1', 6, 10, 60),
  ('cinepax-centaurus-demo',      'Screen 1 — Main Hall',   '2D',          'standard_slope', '2.39:1', 6, 8,  48),
  ('vox-moe-dubai-demo',          'IMAX with Laser',        'IMAX',        'imax_stadium',   '1.90:1', 6, 10, 60),
  ('odeon-luxe-london-demo',      'Dolby Cinema Screen 1',  'Dolby Atmos', 'dolby_balcony',  '2.39:1', 6, 10, 60),
  ('amc-lincoln-square-ny-demo',  'IMAX Auditorium',        'IMAX',        'imax_stadium',   '1.90:1', 6, 10, 60),
  ('cineplex-scotiabank-to-demo', 'IMAX Hall',              'IMAX',        'imax_stadium',   '1.90:1', 6, 10, 60),
  ('cgv-yongsan-seoul-demo',      'IMAX & ScreenX Hall',    'IMAX',        'imax_stadium',   '1.90:1', 6, 10, 60)
) AS v(cinema_slug, hall_name, legacy_type, preset, aspect, r_cnt, c_cnt, cap)
INNER JOIN public.cinemas c ON c.slug = v.cinema_slug
ON CONFLICT (cinema_id, name) DO NOTHING;

-- 6. Link Separated Capabilities (Projection Formats, Audio Formats, Experiences)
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

-- 7. Seating Sections per Demo Hall (Standard Blue, Premium Cognac, VIP Black/Gold)
-- Pricing modifier stored in minor units matching each cinema's currency exponent (PKR/KRW=0, AED/GBP/USD/CAD=2)
INSERT INTO public.seating_sections (hall_id, code, display_name, tier, display_color, price_modifier_minor, display_order, layout_meta)
SELECT
  h.id,
  sec.code,
  sec.display_name,
  sec.tier,
  sec.color,
  CASE
    WHEN c.currency_code = 'PKR' THEN sec.pkr_mod
    WHEN c.currency_code = 'KRW' THEN sec.krw_mod
    ELSE sec.cent_mod
  END,
  sec.ord,
  jsonb_build_object('camera_preset', sec.code)
FROM public.halls h
INNER JOIN public.cinemas c ON c.id = h.cinema_id AND c.is_demo_venue = true
CROSS JOIN (VALUES
  ('vip-front',     'VIP Front Row',  'vip',      '#f59e0b', 1000::bigint, 8000::bigint,  600::bigint, 1),
  ('standard-bowl', 'Standard Bowl',  'standard', '#2563eb',    0::bigint,    0::bigint,    0::bigint, 2),
  ('premium-suite', 'Premium Suites', 'suite',    '#c2410c',  700::bigint, 5000::bigint,  450::bigint, 3)
) AS sec(code, display_name, tier, color, pkr_mod, krw_mod, cent_mod, ord)
ON CONFLICT (hall_id, code) DO NOTHING;

-- 8. Generate Demo Seat Layouts (rows A..F based on hall rows_count/cols_count)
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
  CASE WHEN c.currency_code = 'PKR' THEN 0 ELSE 0 END,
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

COMMIT;

-- NOTE: Demo showtimes are intentionally NOT inserted here because you can
-- assign showtimes to your real published movies via Admin Studio (or review
-- a targeted showtimes script once you choose which titles are cinema_available = true).
