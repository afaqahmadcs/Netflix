-- ============================================================================
-- Netflix — Batch 1 Seed: 16 Parent Titles + 15 Available YouTube Trailers
--
-- PREREQUISITE:
--   Run `supabase/migrations/005_discovery_trailers_expansion.sql` FIRST.
--   (Optional: run `supabase/seed_reference.sql` for genres/OTT providers.)
--
-- IMPORTANT NOTES:
--   - NO poster_url, backdrop_url, or thumbnail_url is invented on `movies` (all NULL).
--   - `The Legend of Maula Jatt (2022)` is inserted as a parent title WITHOUT a
--     trailer because submitted video ID `F48jiNycio0` returned HTTP 404 on YouTube.
--   - Every trailer is inserted with `embed_status = 'unverified'` until tested
--     inside a real browser iframe.
--   - Season-specific trailers use accurate titles matching YouTube oEmbed metadata.
--   - Safe to re-run (idempotent: ON CONFLICT / WHERE NOT EXISTS guards).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Insert 16 Parent Titles into public.movies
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
  (
    'Oppenheimer',
    'oppenheimer-2023',
    'The story of physicist J. Robert Oppenheimer and his role in developing the atomic bomb.',
    2023,
    'English',
    'United States',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'hollywood'),
    false,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Inception',
    'inception-2010',
    'A skilled thief who extracts secrets from the subconscious takes on an impossible mission of planting an idea.',
    2010,
    'English',
    'United States',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'hollywood'),
    false,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Stranger Things',
    'stranger-things-2016',
    'In 1980s Hawkins, a group of friends encounters supernatural mysteries and a secret parallel dimension.',
    2016,
    'English',
    'United States',
    'web_series',
    (SELECT id FROM public.industries WHERE slug = 'hollywood'),
    false,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    '3 Idiots',
    '3-idiots-2009',
    'Two friends search for their long-lost college companion who challenged rigid academic expectations.',
    2009,
    'Hindi',
    'India',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'bollywood'),
    true,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Panchayat',
    'panchayat-2020',
    'An engineering graduate takes a reluctant government posting in a rural Indian village.',
    2020,
    'Hindi',
    'India',
    'web_series',
    (SELECT id FROM public.industries WHERE slug = 'bollywood'),
    true,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'The Legend of Maula Jatt',
    'the-legend-of-maula-jatt-2022',
    'A fierce local hero rises against the brutal clan leader Noori Natt in Punjabi cinema''s landmark action epic.',
    2022,
    'Punjabi',
    'Pakistan',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'pakistani'),
    true,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Churails',
    'churails-2020',
    'Four women in Karachi secretly form a detective agency operating behind the front of a fashion boutique.',
    2020,
    'Urdu',
    'Pakistan',
    'web_series',
    (SELECT id FROM public.industries WHERE slug = 'pakistani'),
    true,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Parasite',
    'parasite-2019',
    'A struggling family schemes to become employed by a wealthy household with unforeseen consequences.',
    2019,
    'Korean',
    'South Korea',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'korean'),
    true,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Squid Game',
    'squid-game-2021',
    'Hundreds of indebted contestants accept a mysterious invitation to compete in deadly children''s games.',
    2021,
    'Korean',
    'South Korea',
    'web_series',
    (SELECT id FROM public.industries WHERE slug = 'korean'),
    true,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Your Name',
    'your-name-2016',
    'Two teenagers separated by distance mysteriously begin swapping bodies across dreams.',
    2016,
    'Japanese',
    'Japan',
    'anime',
    (SELECT id FROM public.industries WHERE slug = 'anime'),
    true,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Attack on Titan',
    'attack-on-titan-2013',
    'Humanity fights for survival behind towering walls against giant man-eating Titans.',
    2013,
    'Japanese',
    'Japan',
    'anime',
    (SELECT id FROM public.industries WHERE slug = 'anime'),
    true,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Money Heist',
    'money-heist-2017',
    'A mastermind known as The Professor recruits eight specialists to pull off an ambitious heist in Madrid.',
    2017,
    'Spanish',
    'Spain',
    'web_series',
    (SELECT id FROM public.industries WHERE slug = 'international'),
    true,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Free Solo',
    'free-solo-2018',
    'Rock climber Alex Honnold prepares to scale El Capitan in Yosemite without ropes or safety gear.',
    2018,
    'English',
    'United States',
    'documentary',
    (SELECT id FROM public.industries WHERE slug = 'hollywood'),
    false,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Planet Earth II',
    'planet-earth-ii-2016',
    'A landmark nature documentary series exploring wildlife across islands, mountains, jungles, and cities.',
    2016,
    'English',
    'United Kingdom',
    'documentary',
    (SELECT id FROM public.industries WHERE slug = 'international'),
    true,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Spider-Man: No Way Home',
    'spider-man-no-way-home-2021',
    'With his identity revealed, Peter Parker seeks Doctor Strange''s help, accidentally opening the multiverse.',
    2021,
    'English',
    'United States',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'hollywood'),
    false,
    'published',
    true,
    false,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    'Mission: Impossible – Dead Reckoning',
    'mission-impossible-dead-reckoning-2023',
    'Ethan Hunt and his IMF team race to track down a dangerous AI weapon before it falls into the wrong hands.',
    2023,
    'English',
    'United States',
    'movie',
    (SELECT id FROM public.industries WHERE slug = 'hollywood'),
    false,
    'published',
    false,
    false,
    0,
    NULL,
    NULL,
    NULL
  )
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Insert 15 Available Trailer Records into public.trailers
--    (Maula Jatt video ID `F48jiNycio0` intentionally skipped — HTTP 404)
--    Every row starts with embed_status = 'unverified'.
--    Every movie_id is resolved safely by parent slug.
-- ----------------------------------------------------------------------------
WITH trailer_seed (
  movie_slug,
  trailer_title,
  youtube_video_id,
  trailer_type,
  display_order
) AS (
  VALUES
    ('oppenheimer-2023',                       'Oppenheimer | Official Trailer',                       'bK6ldnjE3Y0', 'official_trailer', 0),
    -- Note: Flashback trailer uploaded by Warner Bros. UK & Ireland (not original 2010 theatrical trailer)
    ('inception-2010',                         'Inception — Trailer Flashback',                        'LifqWf0BAOA', 'official_trailer', 0),
    -- Note: Season 5 official trailer (Netflix)
    ('stranger-things-2016',                   'Stranger Things 5 | Official Trailer',                 'PssKpzB0Ah0', 'official_trailer', 0),
    ('3-idiots-2009',                          '3 Idiots — Official Trailer',                          'xvszmNXdM4w', 'official_trailer', 0),
    -- Note: Season 5 official trailer (Prime Video India)
    ('panchayat-2020',                         'Panchayat Season 5 — Official Trailer',                '36a-E7A35F8', 'official_trailer', 0),
    ('churails-2020',                          'Churails | Official Trailer',                          'HJSQ27S-m9k', 'official_trailer', 0),
    ('parasite-2019',                          'Parasite | Official Trailer',                          'isOGD_7hNIY', 'official_trailer', 0),
    -- WARNING: Third-party upload ("Trailers Clips") — NOT an official Netflix upload. Consider replacing.
    ('squid-game-2021',                        'Squid Game | Official Trailer (2021)',                 'jo0NPlMsFTg', 'official_trailer', 0),
    -- Note: English dubbed trailer (Crunchyroll Dubs)
    ('your-name-2016',                         'Your Name. — Trailer (Dubbed)',                        'o4-URMnBOPU', 'official_trailer', 0),
    -- Note: Final Season official trailer (Crunchyroll)
    ('attack-on-titan-2013',                   'Attack on Titan Final Season | Official Trailer',      'MUCN-JwUvbY', 'official_trailer', 0),
    -- Note: Part 4 official trailer (Netflix)
    ('money-heist-2017',                       'Money Heist: Part 4 | Official Trailer',               'p_PJbmrX4uk', 'official_trailer', 0),
    ('free-solo-2018',                         'Free Solo — Trailer',                                  'urRVZ4SW7WU', 'official_trailer', 0),
    ('planet-earth-ii-2016',                   'Planet Earth II: Official Extended Trailer',           'c8aFcHFu8QM', 'official_trailer', 0),
    ('spider-man-no-way-home-2021',            'Spider-Man: No Way Home — Official Trailer (HD)',      'JfVOs4VSpmA', 'official_trailer', 0),
    ('mission-impossible-dead-reckoning-2023', 'Mission: Impossible – Dead Reckoning | Official Trailer', 'avz06PDqDbM', 'official_trailer', 0)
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
  -- Safely respect any manually chosen primary trailer on rerun (avoids idx_trailers_one_primary_per_movie collision)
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
