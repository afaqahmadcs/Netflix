-- ============================================================================
-- Batch 4 Seed: 26 Brand-New Titles + 28 Non-Duplicate Trailers
--
-- SUMMARY:
--   - Submitted: 31 YouTube links (all 31 HTTP 200 on YouTube oEmbed)
--   - Skipped (exact duplicates already in Batch 2): 3
--       KPop Demon Hunters (AzCAwdp1uIQ)
--       Swapped            (glgmAwRDP8s)
--       Ray Gunn           (oAmCTknTA6I)
--   - Attached as SECONDARY trailers on existing Batch 2 titles: 2
--       Frankenstein                               (8aulMPhE12g) -> frankenstein-2025
--       THE FURTHER MIS-ADVENTURES OF CLIFF BOOTH  (RjEZaUBbUvU) -> the-further-mis-adventures-of-cliff-booth-2026
--   - Brand-new titles inserted: 26 (23/26 enriched with verified TMDB metadata & artwork)
--   - Total new trailer rows inserted: 28 (all embed_status = 'unverified')
--   - Total genre mappings inserted: 59
--
-- SAFETY & IDEMPOTENCY:
--   - Non-destructive & safe to re-run (ON CONFLICT / WHERE NOT EXISTS guards).
--   - Zero invented poster/backdrop URLs (NULL where TMDB had no exact match).
--   - Run manually in Supabase SQL Editor.
-- ============================================================================

INSERT INTO public.movies (
  title, slug, short_description, synopsis, release_date, release_year,
  language, country, content_type, industry_id, is_international, status,
  is_featured, cinema_available, base_price_pkr, poster_url, backdrop_url, thumbnail_url
)
VALUES
  ('Red Notice', 'red-notice-2021', 'An Interpol-issued Red Notice is a global alert to hunt and capture the world''s most wanted. But when a daring heist brings together the FBI''s top profiler and two rival criminals, there''s no telling what will happen.', 'An Interpol-issued Red Notice is a global alert to hunt and capture the world''s most wanted. But when a daring heist brings together the FBI''s top profiler and two rival criminals, there''s no telling what will happen.', '2021-11-04', 2021, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', true, false, 0, 'https://image.tmdb.org/t/p/w500/lAXONuqg41NwUMuzMiFvicDET9Y.jpg', 'https://image.tmdb.org/t/p/w1280/p34WRcgkN2QIHcds5FtFiSpV3PC.jpg', 'https://image.tmdb.org/t/p/w1280/p34WRcgkN2QIHcds5FtFiSpV3PC.jpg'),
  ('Carry-On', 'carry-on-2024', 'An airport security officer races to outsmart a mysterious traveler forcing him to let a dangerous item slip onto a Christmas Eve flight.', 'An airport security officer races to outsmart a mysterious traveler forcing him to let a dangerous item slip onto a Christmas Eve flight.', '2024-12-05', 2024, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/sjMN7DRi4sGiledsmllEw5HJjPy.jpg', 'https://image.tmdb.org/t/p/w1280/rhc8Mtuo3Kh8CndnlmTNMF8o9pU.jpg', 'https://image.tmdb.org/t/p/w1280/rhc8Mtuo3Kh8CndnlmTNMF8o9pU.jpg'),
  ('Back in Action', 'back-in-action-2025', 'Fifteen years after vanishing from the CIA to start a family, elite spies Matt and Emily jump back into the world of espionage when their cover is blown.', 'Fifteen years after vanishing from the CIA to start a family, elite spies Matt and Emily jump back into the world of espionage when their cover is blown.', '2025-01-15', 2025, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/3L3l6LsiLGHkTG4RFB2aBA6BttB.jpg', 'https://image.tmdb.org/t/p/w1280/mkxGpqh4yOYqtENv01IrDcesFRf.jpg', 'https://image.tmdb.org/t/p/w1280/mkxGpqh4yOYqtENv01IrDcesFRf.jpg'),
  ('War Machine', 'war-machine-2026', 'On one last grueling mission during Army Ranger training, a combat engineer must lead his unit in a fight against a giant otherworldly killing machine.', 'On one last grueling mission during Army Ranger training, a combat engineer must lead his unit in a fight against a giant otherworldly killing machine.', '2026-02-12', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/rFhKkXhk7ClU03jQ5rHIApJDwev.jpg', 'https://image.tmdb.org/t/p/w1280/6yeVcxFR0j08vlv2OlL6zbewm4D.jpg', 'https://image.tmdb.org/t/p/w1280/6yeVcxFR0j08vlv2OlL6zbewm4D.jpg'),
  ('The Rip', 'the-rip-2026', 'Trust frays when a team of Miami cops discovers millions in cash inside a run-down stash house, calling everyone — and everything — into question.', 'Trust frays when a team of Miami cops discovers millions in cash inside a run-down stash house, calling everyone — and everything — into question.', '2026-01-13', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/4wsYWH73Hb1B6noGIFaRQSAkuXj.jpg', 'https://image.tmdb.org/t/p/w1280/gFph0uq6i9gLwtvCKTYu41PoxoQ.jpg', 'https://image.tmdb.org/t/p/w1280/gFph0uq6i9gLwtvCKTYu41PoxoQ.jpg'),
  ('Extraction', 'extraction-2020', 'A hardened gun-for-hire''s latest mission becomes a soul-searching race to survive when he''s sent into Bangladesh to rescue a drug lord''s kidnapped son.', 'A hardened gun-for-hire''s latest mission becomes a soul-searching race to survive when he''s sent into Bangladesh to rescue a drug lord''s kidnapped son.', '2020-04-23', 2020, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', true, false, 0, 'https://image.tmdb.org/t/p/w500/nygOUcBKPHFTbxsYRFZVePqgPK6.jpg', 'https://image.tmdb.org/t/p/w1280/2QSZ4CPd8AoljAL76qM30dFft07.jpg', 'https://image.tmdb.org/t/p/w1280/2QSZ4CPd8AoljAL76qM30dFft07.jpg'),
  ('The Gray Man', 'the-gray-man-2022', 'When a shadowy CIA agent uncovers damning agency secrets, he''s hunted across the globe by a sociopathic rogue operative who''s put a bounty on his head.', 'When a shadowy CIA agent uncovers damning agency secrets, he''s hunted across the globe by a sociopathic rogue operative who''s put a bounty on his head.', '2022-07-13', 2022, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', true, false, 0, 'https://image.tmdb.org/t/p/w500/8cXbitsS6dWQ5gfMTZdorpAAzEH.jpg', 'https://image.tmdb.org/t/p/w1280/2u1YBNBlSwvBReyvI7i5z5ykQXP.jpg', 'https://image.tmdb.org/t/p/w1280/2u1YBNBlSwvBReyvI7i5z5ykQXP.jpg'),
  ('The Adam Project', 'the-adam-project-2022', 'After accidentally crash-landing in 2022, time-traveling fighter pilot Adam Reed teams up with his 12-year-old self on a mission to save the future.', 'After accidentally crash-landing in 2022, time-traveling fighter pilot Adam Reed teams up with his 12-year-old self on a mission to save the future.', '2022-03-11', 2022, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/wFjboE0aFZNbVOF05fzrka9Fqyx.jpg', 'https://image.tmdb.org/t/p/w1280/ewUqXnwiRLhgmGhuksOdLgh49Ch.jpg', 'https://image.tmdb.org/t/p/w1280/ewUqXnwiRLhgmGhuksOdLgh49Ch.jpg'),
  ('Bird Box', 'bird-box-2018', 'Five years after an ominous unseen presence drives most of society to suicide, a survivor and her two children make a desperate bid to reach safety.', 'Five years after an ominous unseen presence drives most of society to suicide, a survivor and her two children make a desperate bid to reach safety.', '2018-12-13', 2018, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/rGfGfgL2pEPCfhIvqHXieXFn7gp.jpg', 'https://image.tmdb.org/t/p/w1280/pDKFL1zcHzEpmz4MJA5JJnRbJeD.jpg', 'https://image.tmdb.org/t/p/w1280/pDKFL1zcHzEpmz4MJA5JJnRbJeD.jpg'),
  ('Leave the World Behind', 'leave-the-world-behind-2023', 'A family''s getaway to a luxurious rental home takes an ominous turn when a cyberattack knocks out their devices—and two strangers appear at their door.', 'A family''s getaway to a luxurious rental home takes an ominous turn when a cyberattack knocks out their devices—and two strangers appear at their door.', '2023-11-22', 2023, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/29rhl1xopxA7JlGVVsf1UHfYPvN.jpg', 'https://image.tmdb.org/t/p/w1280/5cRw2QHQz5bp7W2KLdSpZoFoTTw.jpg', 'https://image.tmdb.org/t/p/w1280/5cRw2QHQz5bp7W2KLdSpZoFoTTw.jpg'),
  ('28 Years Later: The Bone Temple', '28-years-later-the-bone-temple-2026', 'Dr. Kelson finds himself in a shocking new relationship - with consequences that could change the world as they know it - and Spike''s encounter with Jimmy Crystal becomes a nightmare he can''t escape.', 'Dr. Kelson finds himself in a shocking new relationship - with consequences that could change the world as they know it - and Spike''s encounter with Jimmy Crystal becomes a nightmare he can''t escape.', '2026-01-14', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/kK1BGkG3KAvWB0WMV1DfOx9yTMZ.jpg', 'https://image.tmdb.org/t/p/w1280/hHDNOlATHhre4eZ7aYz5cdyJLik.jpg', 'https://image.tmdb.org/t/p/w1280/hHDNOlATHhre4eZ7aYz5cdyJLik.jpg'),
  ('Don''t Look Up', 'don-t-look-up-2021', 'Two astronomers go on a media tour to warn humankind of a planet-killing comet hurtling toward Earth. The response from a distracted world: Meh.', 'Two astronomers go on a media tour to warn humankind of a planet-killing comet hurtling toward Earth. The response from a distracted world: Meh.', '2021-12-08', 2021, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/th4E1yqsE8DGpAseLiUrI60Hf8V.jpg', 'https://image.tmdb.org/t/p/w1280/nvxrQQspxmSblCYDtvDAbVFX8Jt.jpg', 'https://image.tmdb.org/t/p/w1280/nvxrQQspxmSblCYDtvDAbVFX8Jt.jpg'),
  ('Glass Onion: A Knives Out Mystery', 'glass-onion-a-knives-out-mystery-2022', 'World-famous detective Benoit Blanc heads to Greece to peel back the layers of a mystery surrounding a tech billionaire and his eclectic crew of friends.', 'World-famous detective Benoit Blanc heads to Greece to peel back the layers of a mystery surrounding a tech billionaire and his eclectic crew of friends.', '2022-11-23', 2022, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/vDGr1YdrlfbU9wxTOdpf3zChmv9.jpg', 'https://image.tmdb.org/t/p/w1280/dKqa850uvbNSCaQCV4Im1XlzEtQ.jpg', 'https://image.tmdb.org/t/p/w1280/dKqa850uvbNSCaQCV4Im1XlzEtQ.jpg'),
  ('Voicemails for Isabelle', 'voicemails-for-isabelle-2026', 'A young woman''s hilariously confessional voicemails to her late sister are unknowingly redirected to a stranger, who begins to fall in love from afar.', 'A young woman''s hilariously confessional voicemails to her late sister are unknowingly redirected to a stranger, who begins to fall in love from afar.', '2026-06-20', 2026, 'English', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/canZTWSxACSnAluir3dCtMxKpA1.jpg', 'https://image.tmdb.org/t/p/w1280/2WU6Y6aonzD6uAaCmNnEFlesxxJ.jpg', 'https://image.tmdb.org/t/p/w1280/2WU6Y6aonzD6uAaCmNnEFlesxxJ.jpg'),
  ('All Quiet on the Western Front', 'all-quiet-on-the-western-front-2022', 'Paul Baumer and his friends Albert and Muller, egged on by romantic dreams of heroism, voluntarily enlist in the German army. Full of excitement and patriotic fervour, the boys enthusiastically march into a war they believe in. But once on the Western Front...', 'Paul Baumer and his friends Albert and Muller, egged on by romantic dreams of heroism, voluntarily enlist in the German army. Full of excitement and patriotic fervour, the boys enthusiastically march into a war they believe in. But once on the Western Front, they discover the soul-destroying horror of World War I.', '2022-10-07', 2022, 'German', NULL, 'movie', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', true, false, 0, 'https://image.tmdb.org/t/p/w500/2IRjbi9cADuDMKmHdLK7LaqQDKA.jpg', 'https://image.tmdb.org/t/p/w1280/xBwtP27cx8WfjHJVFkpuV6F1RES.jpg', 'https://image.tmdb.org/t/p/w1280/xBwtP27cx8WfjHJVFkpuV6F1RES.jpg'),
  ('Jo Bachay Hain Sang Samait Lo', 'jo-bachay-hain-sang-samait-lo-2026', 'Official trailer preview imported from Batch 4.', 'Official trailer preview imported from Batch 4.', NULL, 2026, 'Urdu', 'Pakistan', 'web_series', (SELECT id FROM public.industries WHERE slug = 'pakistani'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('The Ba***ds of Bollywood', 'the-ba-ds-of-bollywood-2026', 'Official trailer preview imported from Batch 4.', 'Official trailer preview imported from Batch 4.', NULL, 2026, 'Hindi', 'India', 'web_series', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Operation Safed Sagar', 'operation-safed-sagar-2026', 'Official trailer preview imported from Batch 4.', 'Official trailer preview imported from Batch 4.', NULL, 2026, 'Hindi', 'India', 'web_series', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, NULL, NULL, NULL),
  ('Dhurandhar', 'dhurandhar-2025', 'In the early 2000s, an undercover operative infiltrates Karachi''s underworld, breaking into its inner circle to dismantle a violent nexus from within.', 'In the early 2000s, an undercover operative infiltrates Karachi''s underworld, breaking into its inner circle to dismantle a violent nexus from within.', '2025-12-05', 2025, 'Hindi', 'India', 'movie', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/8FHOtUpNIk5ZPEay2N2EY5lrxkv.jpg', 'https://image.tmdb.org/t/p/w1280/snYOXem8pUGOffnLbbGq4aB1pg4.jpg', 'https://image.tmdb.org/t/p/w1280/snYOXem8pUGOffnLbbGq4aB1pg4.jpg'),
  ('Main Vaapas Aaunga', 'main-vaapas-aaunga-2026', 'Haunted by a childhood romance and recollections of love lost during the 1947 Partition of India, 95-year-old Ishar Singh Grewal shares his story with his grandson Nirvair, the past unfolding through memories of migration, longing, and a romance that endure...', 'Haunted by a childhood romance and recollections of love lost during the 1947 Partition of India, 95-year-old Ishar Singh Grewal shares his story with his grandson Nirvair, the past unfolding through memories of migration, longing, and a romance that endures across generations.', '2026-06-11', 2026, 'Hindi', 'India', 'movie', (SELECT id FROM public.industries WHERE slug = 'bollywood'), true, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/wHTNsZxvlfRAndc52hGlbdCUXKS.jpg', 'https://image.tmdb.org/t/p/w1280/v4tFlu2kFJGumXHONjTe4FgzTFS.jpg', 'https://image.tmdb.org/t/p/w1280/v4tFlu2kFJGumXHONjTe4FgzTFS.jpg'),
  ('Last Samurai Standing', 'last-samurai-standing-2025', 'In the early Meiji era, Shujiro, once known as an undefeated samurai, decides to participate in a deadly survival game to save his family and villagers.', 'In the early Meiji era, Shujiro, once known as an undefeated samurai, decides to participate in a deadly survival game to save his family and villagers.', '2025-11-13', 2025, 'Japanese', 'Japan', 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/6t1G0Ugcj4vdBVFOgfwR26gyfRY.jpg', 'https://image.tmdb.org/t/p/w1280/vcU8hIHXuADItJSzEmt2F8IMq5l.jpg', 'https://image.tmdb.org/t/p/w1280/vcU8hIHXuADItJSzEmt2F8IMq5l.jpg'),
  ('East of Eden', 'east-of-eden-2026', 'In the early 1900s, a fiercely independent woman drives a rift between two brothers, igniting a saga that unfolds across two generations.', 'In the early 1900s, a fiercely independent woman drives a rift between two brothers, igniting a saga that unfolds across two generations.', '2026-10-01', 2026, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/axdUor6gLMTrrB1UF4Qfy0TTSyX.jpg', 'https://image.tmdb.org/t/p/w1280/gb4DoVpjJYfMc0PzmAcwbVBkoWW.jpg', 'https://image.tmdb.org/t/p/w1280/gb4DoVpjJYfMc0PzmAcwbVBkoWW.jpg'),
  ('BEEF', 'beef-2023', 'Minor conflicts spiral into consuming feuds between individuals, exposing pride, resentment, and hidden pain.', 'Minor conflicts spiral into consuming feuds between individuals, exposing pride, resentment, and hidden pain.', '2023-04-06', 2023, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', true, false, 0, 'https://image.tmdb.org/t/p/w500/25ih0Xq2zWbxhhKxwhvswKYQyEr.jpg', 'https://image.tmdb.org/t/p/w1280/2VHbof9yaNhovEnaancBkXEULCT.jpg', 'https://image.tmdb.org/t/p/w1280/2VHbof9yaNhovEnaancBkXEULCT.jpg'),
  ('Dear Hongrang', 'dear-hongrang-2025', 'When a long-missing heir returns with lost memories, love and suspicion entwine. Is he truly Hongrang, or a stranger disturbing hearts and family ties?', 'When a long-missing heir returns with lost memories, love and suspicion entwine. Is he truly Hongrang, or a stranger disturbing hearts and family ties?', '2025-05-16', 2025, 'Korean', 'South Korea', 'web_series', (SELECT id FROM public.industries WHERE slug = 'korean'), true, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/mWGil4jL1jaCoZkZuaNThh0aoVC.jpg', 'https://image.tmdb.org/t/p/w1280/mrofWp3zypeH2Et5YuvwfMFe0ZK.jpg', 'https://image.tmdb.org/t/p/w1280/mrofWp3zypeH2Et5YuvwfMFe0ZK.jpg'),
  ('Lupin', 'lupin-2021', 'Inspired by the adventures of Arsène Lupin, gentleman thief Assane Diop sets out to avenge his father for an injustice inflicted by a wealthy family.', 'Inspired by the adventures of Arsène Lupin, gentleman thief Assane Diop sets out to avenge his father for an injustice inflicted by a wealthy family.', '2021-01-08', 2021, 'French', 'France', 'web_series', (SELECT id FROM public.industries WHERE slug = 'international'), true, 'published', true, false, 0, 'https://image.tmdb.org/t/p/w500/h6Z2oogE4mJk2uffdtIlLhb0EHx.jpg', 'https://image.tmdb.org/t/p/w1280/jgAZYiuRV37pCxmhx8NTdhE36RL.jpg', 'https://image.tmdb.org/t/p/w1280/jgAZYiuRV37pCxmhx8NTdhE36RL.jpg'),
  ('Haunted Hotel', 'haunted-hotel-2025', 'After inheriting a hotel from her late brother, a single mom moves in with his good-natured ghost — and high-maintenance guests who will never check out.', 'After inheriting a hotel from her late brother, a single mom moves in with his good-natured ghost — and high-maintenance guests who will never check out.', '2025-09-19', 2025, 'English', NULL, 'web_series', (SELECT id FROM public.industries WHERE slug = 'hollywood'), false, 'published', false, false, 0, 'https://image.tmdb.org/t/p/w500/4arTlVw8oceZDOhGv9GFrgGztUq.jpg', 'https://image.tmdb.org/t/p/w1280/lqsufP0yMhQ04SZx3ZlXTay4whw.jpg', 'https://image.tmdb.org/t/p/w1280/lqsufP0yMhQ04SZx3ZlXTay4whw.jpg')
ON CONFLICT (slug) DO UPDATE SET
  poster_url = COALESCE(public.movies.poster_url, EXCLUDED.poster_url),
  backdrop_url = COALESCE(public.movies.backdrop_url, EXCLUDED.backdrop_url),
  thumbnail_url = COALESCE(public.movies.thumbnail_url, EXCLUDED.thumbnail_url),
  synopsis = COALESCE(public.movies.synopsis, EXCLUDED.synopsis),
  release_date = COALESCE(public.movies.release_date, EXCLUDED.release_date);

WITH trailer_seed (movie_slug, trailer_title, youtube_video_id, trailer_type, display_order) AS (
  VALUES
    ('red-notice-2021', 'RED NOTICE | Official Trailer | Netflix', 'Pj0wz7zu3Ms', 'official_trailer', 0),
    ('carry-on-2024', 'Carry-On | Official Trailer | Netflix', 'KS0XacjMmOc', 'official_trailer', 0),
    ('back-in-action-2025', 'Back in Action | Official Trailer | Netflix', 'MV2nYw6gL_w', 'official_trailer', 0),
    ('war-machine-2026', 'WAR MACHINE | Official Trailer | Netflix', 'AFuE1LRxm80', 'official_trailer', 0),
    ('the-rip-2026', 'The Rip | Official Trailer | Netflix', 'yeR5bcbRPak', 'official_trailer', 0),
    ('extraction-2020', 'Extraction | Official Trailer | Netflix', 'L6P3nI6VnlY', 'official_trailer', 0),
    ('the-gray-man-2022', 'THE GRAY MAN | Official Trailer | Netflix', 'BmllggGO4pM', 'official_trailer', 0),
    ('the-adam-project-2022', 'The Adam Project | Official Trailer | Netflix', 'IE8HIsIrq4o', 'official_trailer', 0),
    ('bird-box-2018', 'Bird Box | Official Trailer [HD] | Netflix', 'o2AsIXSh2xo', 'official_trailer', 0),
    ('leave-the-world-behind-2023', 'Leave The World Behind | Official Trailer | Netflix', 'cMVBi_e8o-Y', 'official_trailer', 0),
    ('28-years-later-the-bone-temple-2026', '28 YEARS LATER: THE BONE TEMPLE - Official Trailer (HD)', 'EOwTdTZA8D8', 'official_trailer', 0),
    ('don-t-look-up-2021', 'DON''T LOOK UP | Official Trailer | Netflix', 'RbIxYm3mKzI', 'official_trailer', 0),
    ('glass-onion-a-knives-out-mystery-2022', 'Glass Onion: A Knives Out Mystery | Official Trailer | Netflix', 'gj5ibYSz8C0', 'official_trailer', 0),
    ('voicemails-for-isabelle-2026', 'Voicemails for Isabelle | Official Trailer | Netflix', '9mi3YVYm3ZU', 'official_trailer', 0),
    ('all-quiet-on-the-western-front-2022', 'All Quiet on the Western Front | Official Trailer | Netflix', 'hf8EYbVxtCY', 'official_trailer', 0),
    ('jo-bachay-hain-sang-samait-lo-2026', 'Jo Bachay Hain Sang Samait Lo | Official Trailer | Netflix', 'HGY8x0qy0aI', 'official_trailer', 0),
    ('the-ba-ds-of-bollywood-2026', 'The Ba***ds Of Bollywood | Official Trailer | Netflix India', 'J-0f7teDD2I', 'official_trailer', 0),
    ('operation-safed-sagar-2026', 'Operation Safed Sagar: The Untold Story of the Kargil War | Official Trailer | Netflix India', 'vqV3xfeb4SQ', 'official_trailer', 0),
    ('dhurandhar-2025', 'Dhurandhar Official Trailer | JioStudios', 'BKOVzHcjEIo', 'official_trailer', 0),
    ('main-vaapas-aaunga-2026', 'Main Vaapas Aaunga | Official Trailer | Applause Entertainment', 'PRUTWluKRW8', 'official_trailer', 0),
    ('last-samurai-standing-2025', 'Last Samurai Standing | Official Trailer | Netflix', 'eLfE-WiHAWU', 'official_trailer', 0),
    ('east-of-eden-2026', 'East of Eden | Official Trailer | Netflix', 'M9NWvGZViCg', 'official_trailer', 0),
    ('beef-2023', 'BEEF Season 1 Trailer', 'Gq7zgg0AQSA', 'official_trailer', 0),
    ('dear-hongrang-2025', 'Dear Hongrang | Official Trailer | Netflix', 'BfCrKi-ifl4', 'official_trailer', 0),
    ('lupin-2021', 'Lupin | Official Trailer | Netflix', 'ga0iTWXCGa0', 'official_trailer', 0),
    ('haunted-hotel-2025', 'Haunted Hotel | Official Trailer | Netflix', 'UxEza8wLcS0', 'official_trailer', 0),
    ('frankenstein-2025', 'Frankenstein | Guillermo del Toro | Official Trailer | Netflix', '8aulMPhE12g', 'official_trailer', 1),
    ('the-further-mis-adventures-of-cliff-booth-2026', 'THE FURTHER MIS-ADVENTURES OF CLIFF BOOTH | Official Trailer | Netflix', 'RjEZaUBbUvU', 'official_trailer', 1)
)
INSERT INTO public.trailers (
  movie_id, title, youtube_url, youtube_video_id, trailer_type,
  thumbnail_url, embed_status, display_order, is_primary, is_active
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
    SELECT 1 FROM public.trailers p
    WHERE p.movie_id = m.id AND p.is_primary = true AND p.is_active = true
  ),
  true
FROM trailer_seed ts
INNER JOIN public.movies m ON m.slug = ts.movie_slug
WHERE NOT EXISTS (
  SELECT 1 FROM public.trailers e
  WHERE e.movie_id = m.id AND e.youtube_video_id = ts.youtube_video_id
);

WITH genre_seed (movie_slug, genre_slug) AS (
  VALUES
    ('red-notice-2021', 'action'),
    ('red-notice-2021', 'crime-mystery'),
    ('carry-on-2024', 'thriller'),
    ('carry-on-2024', 'action'),
    ('back-in-action-2025', 'action'),
    ('war-machine-2026', 'action'),
    ('war-machine-2026', 'sci-fi'),
    ('war-machine-2026', 'thriller'),
    ('the-rip-2026', 'action'),
    ('the-rip-2026', 'thriller'),
    ('the-rip-2026', 'crime-mystery'),
    ('extraction-2020', 'action'),
    ('extraction-2020', 'thriller'),
    ('the-gray-man-2022', 'action'),
    ('the-gray-man-2022', 'thriller'),
    ('the-adam-project-2022', 'adventure'),
    ('the-adam-project-2022', 'sci-fi'),
    ('bird-box-2018', 'thriller'),
    ('bird-box-2018', 'drama'),
    ('leave-the-world-behind-2023', 'drama'),
    ('leave-the-world-behind-2023', 'crime-mystery'),
    ('leave-the-world-behind-2023', 'thriller'),
    ('28-years-later-the-bone-temple-2026', 'thriller'),
    ('28-years-later-the-bone-temple-2026', 'sci-fi'),
    ('don-t-look-up-2021', 'sci-fi'),
    ('don-t-look-up-2021', 'drama'),
    ('glass-onion-a-knives-out-mystery-2022', 'crime-mystery'),
    ('voicemails-for-isabelle-2026', 'romance'),
    ('voicemails-for-isabelle-2026', 'drama'),
    ('all-quiet-on-the-western-front-2022', 'historical-epic'),
    ('all-quiet-on-the-western-front-2022', 'drama'),
    ('jo-bachay-hain-sang-samait-lo-2026', 'drama'),
    ('jo-bachay-hain-sang-samait-lo-2026', 'romance'),
    ('the-ba-ds-of-bollywood-2026', 'drama'),
    ('operation-safed-sagar-2026', 'action'),
    ('operation-safed-sagar-2026', 'historical-epic'),
    ('operation-safed-sagar-2026', 'drama'),
    ('dhurandhar-2025', 'action'),
    ('dhurandhar-2025', 'thriller'),
    ('dhurandhar-2025', 'crime-mystery'),
    ('main-vaapas-aaunga-2026', 'drama'),
    ('main-vaapas-aaunga-2026', 'romance'),
    ('main-vaapas-aaunga-2026', 'crime-mystery'),
    ('last-samurai-standing-2025', 'action'),
    ('last-samurai-standing-2025', 'historical-epic'),
    ('last-samurai-standing-2025', 'drama'),
    ('east-of-eden-2026', 'drama'),
    ('beef-2023', 'drama'),
    ('dear-hongrang-2025', 'historical-epic'),
    ('dear-hongrang-2025', 'romance'),
    ('dear-hongrang-2025', 'crime-mystery'),
    ('dear-hongrang-2025', 'drama'),
    ('lupin-2021', 'crime-mystery'),
    ('lupin-2021', 'thriller'),
    ('lupin-2021', 'action'),
    ('lupin-2021', 'drama'),
    ('haunted-hotel-2025', 'crime-mystery'),
    ('haunted-hotel-2025', 'sci-fi'),
    ('haunted-hotel-2025', 'action')
)
INSERT INTO public.movie_genres (movie_id, genre_id)
SELECT m.id, g.id
FROM genre_seed gs
INNER JOIN public.movies m ON m.slug = gs.movie_slug
INNER JOIN public.genres g ON g.slug = gs.genre_slug
ON CONFLICT DO NOTHING;
