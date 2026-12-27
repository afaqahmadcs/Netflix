-- ============================================================================
-- CineVerse — Batch 3 Seed: Trailers #179–#218 (Deduplicated)
--
-- SUMMARY:
--   - Submitted: 40 YouTube links (#179–#198 and #199–#218)
--   - Skipped (exact duplicates already in seed_batch2_tmdb_top_100.sql): 3
--       #192 Proxies           (drVqSxPSa6w) -> already on proxies-2026
--       #195 La Bola Negra     (lBVxKt0gKDY) -> already on la-bola-negra-2026
--       #216 Tantara           (jotnnMcKTBU) -> already on tantara-2026
--   - Attached as SECONDARY trailer on existing parent title: 1
--       #205 Chor Nikal Ke Bhaga 2 (GdQmEBFxuJg) -> chor-nikal-ke-bhaga-2-2026
--            (already has -ETeqJjZlKs; is_primary stays false via NOT EXISTS guard)
--   - Brand-new parent titles + trailers inserted: 36
--   - Total new trailer rows inserted: 37 (all embed_status = 'unverified')
--   - YouTube oEmbed pre-check: 37/37 returned HTTP 200
--
-- PREREQUISITES:
--   1. Run supabase/migrations/005_discovery_trailers_expansion.sql
--   2. Run supabase/seed_reference.sql
--   3. Run supabase/seed_batch2_tmdb_top_100.sql
--
-- SAFETY & IDEMPOTENCY:
--   - Non-destructive & safe to re-run (ON CONFLICT / WHERE NOT EXISTS guards).
--   - NO invented poster_url, backdrop_url, or thumbnail_url on movies (all NULL;
--     frontend falls back automatically to each trailer''s stored hqdefault.jpg).
--   - Every trailer is inserted with embed_status = 'unverified'.
--   - Does NOT execute automatically — review and run in Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Insert 36 Brand-New Parent Titles into public.movies
--    (Distinct from #192 Proxies, #195 La Bola Negra, #216 Tantara, and
--     #205 Chor Nikal Ke Bhaga 2 which already exist in Batch 2.)
-- ----------------------------------------------------------------------------
INSERT INTO public.movies (
  title,
  slug,
  short_description,
  release_year,
  language,
  country,
  content_type,
  industry_id,
  is_international,
  status,
  is_featured,
  cinema_available,
  base_price_pkr,
  poster_url,
  backdrop_url,
  thumbnail_url
)
VALUES
  ('Sunshine Girls', 'sunshine-girls-2026', 'Official trailer preview imported from Batch 3.', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('The Later Daters', 'the-later-daters-2026', 'Reality dating series — Season 2 official trailer preview.', 2026, 'English', NULL, 'tv_show', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Hide and See!', 'hide-and-see-2026', 'Turkish series — official trailer preview.', 2026, 'Turkish', 'Turkey', 'web_series', (SELECT id FROM public.industries WHERE slug = 'turkish'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Chasing Shadows', 'chasing-shadows-2026', 'Arabic thriller — official trailer preview.', 2026, 'Arabic', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Beyond Society', 'beyond-society-2026', 'Documentary — official trailer #2 preview.', 2026, 'English', NULL, 'documentary', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('The One Piece', 'the-one-piece-2026', 'New anime adaptation — official trailer preview (distinct from the 1999 series).', 2026, 'Japanese', 'Japan', 'anime', (SELECT id FROM public.industries WHERE slug = 'anime'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Raising the Cannons', 'raising-the-cannons-2026', 'Reality series — official trailer preview.', 2026, 'English', NULL, 'tv_show', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Yolanthe', 'yolanthe-2026', 'Reality series — Season 2 official trailer preview.', 2026, 'Dutch', 'Netherlands', 'tv_show', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Adhure Hum Adhure Tum', 'adhure-hum-adhure-tum-2026', 'Hindi release starring Imran Khan, Bhumi Satish Pednekkar, and Gurfateh Pirzada.', 2026, 'Hindi', 'India', 'movie', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('High Korea: Under the Influence', 'high-korea-under-the-influence-2026', 'Korean docuseries — official trailer preview.', 2026, 'Korean', 'South Korea', 'documentary', (SELECT id FROM public.industries WHERE slug = 'korean'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('The Sticks', 'the-sticks-2026', 'Sports drama — official trailer preview.', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('The Twin', 'the-twin-2026', 'Thriller — official trailer preview (Shudder Original).', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('The Murder of JonBenét Ramsey', 'the-murder-of-jonbenet-ramsey-2026', 'True-crime documentary — official trailer preview.', 2026, 'English', 'United States', 'documentary', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Honey Trap', 'honey-trap-2026', 'Japanese reality series — main trailer preview.', 2026, 'Japanese', 'Japan', 'tv_show', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Collect & Praise', 'collect-and-praise-2026', 'Comedy release — official trailer preview.', 2026, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Dr. Hassan', 'dr-hassan-2026', 'Hotstar Specials starring Nawazuddin Siddiqui and Dia Mirza.', 2026, 'Hindi', 'India', 'web_series', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Street Fighter', 'street-fighter-2026', '2026 movie — new trailer preview (Paramount Pictures).', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('The Man with the Bag', 'the-man-with-the-bag-2026', 'Prime Video release — official trailer preview.', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Gift', 'gift-2026', 'Korean release — official trailer preview.', 2026, 'Korean', 'South Korea', 'movie', (SELECT id FROM public.industries WHERE slug = 'korean'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('3 Body Problem', '3-body-problem-2026', 'Sci-fi series — Season 2 official trailer preview.', 2026, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Gabriel Iglesias: Lone Star Fluffy', 'gabriel-iglesias-lone-star-fluffy-2026', 'Stand-up comedy special — official trailer preview.', 2026, 'English', 'United States', 'special', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('En diciembre llegaban las brisas', 'en-diciembre-llegaban-las-brisas-2026', 'Spanish-language series — official trailer preview.', 2026, 'Spanish', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('DOC', 'doc-2026', 'Drama series — Season 2 official trailer preview.', 2026, 'Spanish', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Dad''s House', 'dads-house-2026', 'Animated release — official trailer preview.', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Police Police', 'police-police-2026', 'Hotstar Specials Tamil series — Season 2 trailer preview.', 2026, 'Tamil', 'India', 'web_series', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('From NEET to Peak', 'from-neet-to-peak-2027', 'Upcoming Netflix release (Jan 2027) — official trailer preview.', 2027, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'upcoming', false, false, 0, NULL, NULL, NULL),
  ('Free Bert', 'free-bert-2026', 'Comedy series — Season 2 official trailer preview.', 2026, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Sakamoto Days', 'sakamoto-days-2026', 'Anime series — Season 2 official trailer preview.', 2026, 'Japanese', 'Japan', 'anime', (SELECT id FROM public.industries WHERE slug = 'anime'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Pushpak Vimaan', 'pushpak-vimaan-2026', 'Hindi release starring Jaideep Ahlawat, Abhishek Banerjee, and Barun Sobti.', 2026, 'Hindi', 'India', 'movie', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Grown Ups', 'grown-ups-2026', 'Irish drama — official trailer preview.', 2026, 'English', 'Ireland', 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Poser', 'poser-2026', 'Thriller — official trailer preview.', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL),
  ('Blue Eye Samurai', 'blue-eye-samurai-2026', 'Animated action series — Season 2 official trailer preview.', 2026, 'English', NULL, 'anime', (SELECT id FROM public.industries WHERE slug = 'anime'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Hirayasumi', 'hirayasumi-2026', 'Anime series — official trailer preview.', 2026, 'Japanese', 'Japan', 'anime', (SELECT id FROM public.industries WHERE slug = 'anime'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Culinary Class Wars', 'culinary-class-wars-2026', 'Korean reality competition — Season 3 official trailer preview.', 2026, 'Korean', 'South Korea', 'tv_show', (SELECT id FROM public.industries WHERE slug = 'korean'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Pride and Prejudice', 'pride-and-prejudice-2026', 'Period drama — Official Trailer #2 (Meet the Bennets).', 2026, 'English', 'United Kingdom', 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Harry Potter and the Philosopher''s Stone', 'harry-potter-philosophers-stone-2026', 'Fantasy series — official teaser trailer preview (HBO Max).', 2026, 'English', 'United Kingdom', 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, NULL, NULL, NULL)
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Insert 37 Non-Duplicate YouTube Trailers into public.trailers
--    (36 on new titles + 1 secondary trailer on existing chor-nikal-ke-bhaga-2-2026)
--    All marked embed_status = 'unverified'.
-- ----------------------------------------------------------------------------
WITH trailer_seed (movie_slug, trailer_title, youtube_video_id, trailer_type, display_order) AS (
  VALUES
    ('sunshine-girls-2026', 'Sunshine Girls | Official Trailer | Netflix', 'K6QAxqjr_0s', 'official_trailer', 0),
    ('the-later-daters-2026', 'The Later Daters: Season 2 | Official Trailer | Netflix', 'r63W-zN3dg4', 'official_trailer', 0),
    ('hide-and-see-2026', 'Hide and See! | Official Trailer | Netflix', 'GLlb-HqVsQY', 'official_trailer', 0),
    ('chasing-shadows-2026', 'Chasing Shadows | Official Trailer | Netflix', 'Ee-BNzBw77E', 'official_trailer', 0),
    ('beyond-society-2026', 'Beyond Society | Official Trailer #2 | Netflix', 'u-PxiKn-Woc', 'official_trailer', 0),
    ('the-one-piece-2026', 'THE ONE PIECE | Official Trailer | Netflix', 'Dh8wBxUv3Is', 'official_trailer', 0),
    ('raising-the-cannons-2026', 'Raising The Cannons | Official Trailer | Netflix', 'WR-wo2hHMig', 'official_trailer', 0),
    ('yolanthe-2026', 'Yolanthe: Season 2 | Official Trailer | Netflix', '5Oi6U5dEe5c', 'official_trailer', 0),
    ('adhure-hum-adhure-tum-2026', 'Adhure Hum Adhure Tum | Official Trailer | Netflix India', 'M2wxzsMf7Fw', 'official_trailer', 0),
    ('high-korea-under-the-influence-2026', 'High Korea: Under the Influence | Official Trailer | Netflix', 'YB9htITt684', 'official_trailer', 0),
    ('the-sticks-2026', 'The Sticks | Official Trailer | Netflix', 'pD9SPUJ-kWk', 'official_trailer', 0),
    ('the-twin-2026', 'The Twin - Official Trailer [HD] | A Shudder Original', 'OIyU2i_xAMY', 'official_trailer', 0),
    ('the-murder-of-jonbenet-ramsey-2026', 'The Murder of JonBenét Ramsey | Official Trailer | Netflix', '3cSNBmJxHhg', 'official_trailer', 0),
    ('honey-trap-2026', 'Honey Trap | Main Trailer | Netflix Japan', 'SMxpJFKUWRs', 'official_trailer', 0),
    ('collect-and-praise-2026', 'Collect & Praise | Official Trailer | Netflix', 'em2AiE5_cvs', 'official_trailer', 0),
    ('dr-hassan-2026', 'Hotstar Specials: Dr. Hassan | Official Trailer | JioHotstar', 'YbHEsgbU6qg', 'official_trailer', 0),
    ('street-fighter-2026', 'Street Fighter | New Trailer (2026 Movie)', 'U6sbm1OaJb8', 'official_trailer', 0),
    ('the-man-with-the-bag-2026', 'The Man with the Bag - Official Trailer | Prime Video', 'PEVkJHLq4rQ', 'official_trailer', 0),
    ('gift-2026', 'Gift | Official Trailer | Netflix', 'pBKCq3m-f8s', 'official_trailer', 0),
    ('3-body-problem-2026', '3 Body Problem: Season 2 | Official Trailer | Netflix', '_7NcHgMewJk', 'official_trailer', 0),
    ('gabriel-iglesias-lone-star-fluffy-2026', 'Gabriel Iglesias: Lone Star Fluffy | Official Trailer | Netflix', 'JrpxiPmiE9w', 'official_trailer', 0),
    ('en-diciembre-llegaban-las-brisas-2026', 'En diciembre llegaban las brisas | Tráiler oficial | Netflix', 'phkCRm6Vtvs', 'official_trailer', 0),
    ('doc-2026', 'DOC: Temporada 2 | Tráiler oficial | Netflix', 'n-6fMEfc5GY', 'official_trailer', 0),
    ('dads-house-2026', 'Dad''s House | Official Trailer | Netflix', 'WEFmvuKflno', 'official_trailer', 0),
    -- Secondary trailer attached to existing Batch 2 title chor-nikal-ke-bhaga-2-2026:
    ('chor-nikal-ke-bhaga-2-2026', 'Chor Nikal Ke Bhaga 2 | Official Trailer | Netflix India', 'GdQmEBFxuJg', 'official_trailer', 1),
    ('police-police-2026', 'Hotstar Specials: Police Police Season 2 | JioHotstar', 'AolIzlYjo8A', 'official_trailer', 0),
    ('from-neet-to-peak-2027', 'From NEET to Peak | Official Trailer | Netflix', 'jf5X8BDJLw4', 'official_trailer', 0),
    ('free-bert-2026', 'Free Bert: Season 2 | Official Trailer | Netflix', 'L6nDQCEH6S8', 'official_trailer', 0),
    ('sakamoto-days-2026', 'SAKAMOTO DAYS Season 2 | Official Trailer | Netflix Anime', 'EwWkyHaSmkE', 'official_trailer', 0),
    ('pushpak-vimaan-2026', 'Pushpak Vimaan | Official Trailer | Netflix', 'xA8PqJ5xa8M', 'official_trailer', 0),
    ('grown-ups-2026', 'Grown Ups | Official Trailer | Netflix', '-G4wcGRftr8', 'official_trailer', 0),
    ('poser-2026', 'Poser | Official Trailer | Netflix', 'AKnmFr9_ExA', 'official_trailer', 0),
    ('blue-eye-samurai-2026', 'Blue Eye Samurai: Season 2 | Official Trailer | Netflix', 'fW6mHTk-XAk', 'official_trailer', 0),
    ('hirayasumi-2026', 'Hirayasumi | Official Trailer | Netflix Anime', 'UcqvcRTlY8M', 'official_trailer', 0),
    ('culinary-class-wars-2026', 'Culinary Class Wars: Season 3 | Official Trailer | Netflix', 'oixmrXpzNjg', 'official_trailer', 0),
    ('pride-and-prejudice-2026', 'Pride and Prejudice | Meet the Bennets | Official Trailer #2 | Netflix', '_A8hp6afV-0', 'official_trailer', 0),
    ('harry-potter-philosophers-stone-2026', 'Harry Potter and the Philosopher''s Stone | Official Teaser Trailer | HBO Max', 'SJVmeJaS44s', 'teaser', 0)
)
INSERT INTO public.trailers (
  movie_id,
  title,
  youtube_url,
  youtube_video_id,
  trailer_type,
  thumbnail_url,
  embed_status,
  display_order,
  is_primary,
  is_active
)
SELECT
  m.id,
  ts.trailer_title,
  'https://www.youtube.com/watch?v=' || ts.youtube_video_id,
  ts.youtube_video_id,
  ts.trailer_type,
  'https://i.ytimg.com/vi/' || ts.youtube_video_id || '/hqdefault.jpg',
  'unverified',
  ts.display_order,
  NOT EXISTS (
    SELECT 1
    FROM public.trailers primary_existing
    WHERE primary_existing.movie_id = m.id
      AND primary_existing.is_primary = true
      AND primary_existing.is_active = true
  ),
  true
FROM trailer_seed ts
INNER JOIN public.movies m ON m.slug = ts.movie_slug
WHERE NOT EXISTS (
  SELECT 1
  FROM public.trailers existing
  WHERE existing.movie_id = m.id
    AND existing.youtube_video_id = ts.youtube_video_id
);

-- ----------------------------------------------------------------------------
-- 3. Map Relevant Existing Reference Genres into public.movie_genres (idempotent)
-- ----------------------------------------------------------------------------
WITH genre_seed (movie_slug, genre_slug) AS (
  VALUES
    ('chasing-shadows-2026', 'thriller'),
    ('beyond-society-2026', 'documentary'),
    ('the-one-piece-2026', 'adventure'),
    ('the-one-piece-2026', 'action'),
    ('high-korea-under-the-influence-2026', 'documentary'),
    ('the-sticks-2026', 'drama'),
    ('the-twin-2026', 'thriller'),
    ('the-murder-of-jonbenet-ramsey-2026', 'documentary'),
    ('the-murder-of-jonbenet-ramsey-2026', 'crime-mystery'),
    ('street-fighter-2026', 'action'),
    ('3-body-problem-2026', 'sci-fi'),
    ('police-police-2026', 'crime-mystery'),
    ('sakamoto-days-2026', 'action'),
    ('grown-ups-2026', 'drama'),
    ('poser-2026', 'thriller'),
    ('blue-eye-samurai-2026', 'action'),
    ('blue-eye-samurai-2026', 'historical-epic'),
    ('pride-and-prejudice-2026', 'romance'),
    ('pride-and-prejudice-2026', 'drama'),
    ('harry-potter-philosophers-stone-2026', 'adventure')
)
INSERT INTO public.movie_genres (movie_id, genre_id)
SELECT m.id, g.id
FROM genre_seed gs
INNER JOIN public.movies m ON m.slug = gs.movie_slug
INNER JOIN public.genres g ON g.slug = gs.genre_slug
ON CONFLICT DO NOTHING;
