-- ============================================================================
-- CineVerse — Verified Dead / Missing Trailer Cleanup (READ & REVIEW FIRST)
-- Audit source: YouTube oEmbed check on 174 published titles / 171 active trailers
-- Result:
--   • 170 trailers returned HTTP 200 (WORKING — UNTOUCHED!)
--   • 1 trailer returned HTTP 404 (DEAD): Peppa Pig (1dLn60P4ncI)
--   • 8 published titles have ZERO active trailers
--
-- IMPORTANT: Run this manually in the Supabase SQL Editor AFTER reviewing.
-- This script archives the affected titles (reversible) instead of hard-deleting.
-- ============================================================================

-- 1. Preview affected rows before making any change:
SELECT m.id, m.title, m.slug, m.status, t.youtube_video_id, t.embed_status
FROM public.movies m
LEFT JOIN public.trailers t ON t.movie_id = m.id
WHERE m.slug IN (
  'crappy-birthday-to-you-2026',
  'felicity-1998',
  'good-mythical-morning-2012',
  'grey-s-anatomy-2005',
  'kung-fu-2026',
  'o-m-operation-mole-2026',
  'revenge-2026',
  'young-sheldon-2017'
)
OR t.youtube_video_id = '1dLn60P4ncI'
ORDER BY m.title;

-- 2. Mark the confirmed 404 dead trailer (Peppa Pig: 1dLn60P4ncI) unavailable & inactive:
UPDATE public.trailers
SET
  embed_status = 'unavailable',
  is_active = false,
  last_checked_at = now()
WHERE youtube_video_id = '1dLn60P4ncI';

-- 3. Archive the 8 zero-trailer titles + Peppa Pig (reversible — hides from storefront):
UPDATE public.movies
SET status = 'archived'
WHERE slug IN (
  'crappy-birthday-to-you-2026',
  'felicity-1998',
  'good-mythical-morning-2012',
  'grey-s-anatomy-2005',
  'kung-fu-2026',
  'o-m-operation-mole-2026',
  'revenge-2026',
  'young-sheldon-2017'
)
OR id IN (
  SELECT movie_id FROM public.trailers WHERE youtube_video_id = '1dLn60P4ncI'
);

-- Optional: If you want permanent deletion instead of archiving, uncomment carefully:
-- DELETE FROM public.trailers WHERE youtube_video_id = '1dLn60P4ncI';
-- DELETE FROM public.movies WHERE slug IN (
--   'crappy-birthday-to-you-2026',
--   'felicity-1998',
--   'good-mythical-morning-2012',
--   'grey-s-anatomy-2005',
--   'kung-fu-2026',
--   'o-m-operation-mole-2026',
--   'revenge-2026',
--   'young-sheldon-2017'
-- );
