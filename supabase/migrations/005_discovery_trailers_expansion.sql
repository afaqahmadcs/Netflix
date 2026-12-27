-- ============================================================================
-- Netflix — Migration 005: Discovery Categories, Industries, Trailers & Engagement
-- NON-DESTRUCTIVE & RERUN-SAFE (preserves all 17 existing tables, auth, & booking data)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. New Reference Table: public.industries
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.industries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_industries_is_active ON public.industries(is_active);

DROP TRIGGER IF EXISTS trg_industries_updated_at ON public.industries;
CREATE TRIGGER trg_industries_updated_at
  BEFORE UPDATE ON public.industries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.industries (name, slug, description) VALUES
  ('Hollywood', 'hollywood', 'North American English-language studio and independent cinema'),
  ('Bollywood', 'bollywood', 'Hindi-language Indian film and series industry'),
  ('Pakistani', 'pakistani', 'Pakistani films, dramas, and web originals'),
  ('Korean', 'korean', 'South Korean films and K-dramas'),
  ('Turkish', 'turkish', 'Turkish films and drama series'),
  ('Anime', 'anime', 'Japanese and international animated series and films'),
  ('International', 'international', 'World cinema and global entertainment titles')
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Expand public.movies (safe nullable/defaulted columns + wider content_type)
-- ----------------------------------------------------------------------------
-- Drop ONLY the single-column CHECK constraint directly bound to movies.content_type
-- (uses pg_attribute attnum matching so unrelated or multi-column CHECK constraints are never touched)
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  FOR v_constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    INNER JOIN pg_class rel ON rel.oid = con.conrelid
    INNER JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    INNER JOIN pg_attribute att
      ON att.attrelid = rel.oid
     AND att.attname = 'content_type'
     AND NOT att.attisdropped
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'movies'
      AND con.contype = 'c'
      AND con.conkey = ARRAY[att.attnum]
  LOOP
    EXECUTE format('ALTER TABLE public.movies DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
  END LOOP;
END;
$$;

ALTER TABLE public.movies
  DROP CONSTRAINT IF EXISTS movies_content_type_check,
  ADD CONSTRAINT movies_content_type_check
    CHECK (content_type IN ('movie', 'web_series', 'tv_show', 'documentary', 'anime', 'special'));

ALTER TABLE public.movies
  ADD COLUMN IF NOT EXISTS industry_id uuid REFERENCES public.industries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS total_seasons integer CHECK (total_seasons IS NULL OR (total_seasons >= 1 AND total_seasons <= 200)),
  ADD COLUMN IF NOT EXISTS episode_count integer CHECK (episode_count IS NULL OR (episode_count >= 1 AND episode_count <= 5000)),
  ADD COLUMN IF NOT EXISTS is_international boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mood_tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS maturity_notes text;

CREATE INDEX IF NOT EXISTS idx_movies_content_type ON public.movies(content_type);
CREATE INDEX IF NOT EXISTS idx_movies_industry_id ON public.movies(industry_id);
CREATE INDEX IF NOT EXISTS idx_movies_international ON public.movies(is_international) WHERE is_international = true;

-- ----------------------------------------------------------------------------
-- 3. Extend public.trailers (both existing youtube_url & youtube_video_id preserved)
-- ----------------------------------------------------------------------------
ALTER TABLE public.trailers
  ADD COLUMN IF NOT EXISTS trailer_type text NOT NULL DEFAULT 'official_trailer',
  ADD COLUMN IF NOT EXISTS thumbnail_url text,
  ADD COLUMN IF NOT EXISTS embed_status text NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz;

ALTER TABLE public.trailers
  DROP CONSTRAINT IF EXISTS trailers_type_check,
  ADD CONSTRAINT trailers_type_check
    CHECK (trailer_type IN ('official_trailer', 'teaser', 'clip', 'featurette', 'recap')),
  DROP CONSTRAINT IF EXISTS trailers_embed_status_check,
  ADD CONSTRAINT trailers_embed_status_check
    CHECK (embed_status IN ('unverified', 'embeddable', 'restricted', 'unavailable')),
  DROP CONSTRAINT IF EXISTS trailers_thumbnail_url_check,
  ADD CONSTRAINT trailers_thumbnail_url_check
    CHECK (thumbnail_url IS NULL OR thumbnail_url ~* '^(https?://|/)'),
  DROP CONSTRAINT IF EXISTS trailers_youtube_host_check,
  ADD CONSTRAINT trailers_youtube_host_check
    CHECK (youtube_url ~* '^https?://(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)/');

CREATE INDEX IF NOT EXISTS idx_trailers_movie_order
  ON public.trailers(movie_id, is_primary DESC, display_order ASC, created_at ASC);

-- ----------------------------------------------------------------------------
-- 4. New Personal Engagement Tables
--    NOTE: trailer_history intentionally has NO UNIQUE(user_id, trailer_id)
--    so repeated views of the same trailer by the same user are recorded.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.watchlist (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, movie_id)
);

CREATE INDEX IF NOT EXISTS idx_watchlist_movie_id ON public.watchlist(movie_id);

CREATE TABLE IF NOT EXISTS public.title_likes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, movie_id)
);

CREATE INDEX IF NOT EXISTS idx_title_likes_movie_id ON public.title_likes(movie_id);

CREATE TABLE IF NOT EXISTS public.trailer_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  trailer_id uuid NOT NULL REFERENCES public.trailers(id) ON DELETE CASCADE,
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  watched_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trailer_history_user_recent
  ON public.trailer_history(user_id, watched_at DESC);
CREATE INDEX IF NOT EXISTS idx_trailer_history_trailer_id
  ON public.trailer_history(trailer_id);

-- ----------------------------------------------------------------------------
-- 5. Row Level Security on All 4 New Tables (strict least-privilege, rerun-safe)
-- ----------------------------------------------------------------------------
ALTER TABLE public.industries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.title_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trailer_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "industries_public_read" ON public.industries;
CREATE POLICY "industries_public_read"
  ON public.industries FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "industries_admin_write" ON public.industries;
CREATE POLICY "industries_admin_write"
  ON public.industries FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "watchlist_select_own_or_admin" ON public.watchlist;
CREATE POLICY "watchlist_select_own_or_admin"
  ON public.watchlist FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "watchlist_insert_own" ON public.watchlist;
CREATE POLICY "watchlist_insert_own"
  ON public.watchlist FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.movies m
      WHERE m.id = watchlist.movie_id
        AND (m.status IN ('published', 'upcoming') OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "watchlist_delete_own_or_admin" ON public.watchlist;
CREATE POLICY "watchlist_delete_own_or_admin"
  ON public.watchlist FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "title_likes_select_own_or_admin" ON public.title_likes;
CREATE POLICY "title_likes_select_own_or_admin"
  ON public.title_likes FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "title_likes_insert_own" ON public.title_likes;
CREATE POLICY "title_likes_insert_own"
  ON public.title_likes FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.movies m
      WHERE m.id = title_likes.movie_id
        AND (m.status IN ('published', 'upcoming') OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "title_likes_delete_own_or_admin" ON public.title_likes;
CREATE POLICY "title_likes_delete_own_or_admin"
  ON public.title_likes FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "trailer_history_select_own_or_admin" ON public.trailer_history;
CREATE POLICY "trailer_history_select_own_or_admin"
  ON public.trailer_history FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "trailer_history_insert_own" ON public.trailer_history;
CREATE POLICY "trailer_history_insert_own"
  ON public.trailer_history FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.trailers t
      INNER JOIN public.movies m ON m.id = t.movie_id
      WHERE t.id = trailer_history.trailer_id
        AND t.movie_id = trailer_history.movie_id
        AND t.is_active = true
        AND (m.status IN ('published', 'upcoming') OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "trailer_history_delete_own_or_admin" ON public.trailer_history;
CREATE POLICY "trailer_history_delete_own_or_admin"
  ON public.trailer_history FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. Backwards-Compatible Admin Metrics RPC (all 7 original keys preserved)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_role_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_customer_role_id FROM public.roles WHERE name = 'customer' LIMIT 1;

  RETURN jsonb_build_object(
    -- Original 7 keys (unchanged for backwards compatibility)
    'total_movies', (SELECT count(*) FROM public.movies),
    'published_movies', (SELECT count(*) FROM public.movies WHERE status = 'published'),
    'upcoming_movies', (SELECT count(*) FROM public.movies WHERE status = 'upcoming'),
    'total_bookings', (SELECT count(*) FROM public.bookings),
    'today_bookings', (SELECT count(*) FROM public.bookings WHERE created_at >= date_trunc('day', now())),
    'total_customers', (SELECT count(*) FROM public.profiles WHERE role_id = v_customer_role_id),
    'total_revenue_pkr', (
      SELECT COALESCE(sum(amount_pkr), 0)
      FROM public.payments
      WHERE status = 'simulated_paid'
    ),
    -- New discovery & trailer keys
    'total_trailers', (SELECT count(*) FROM public.trailers),
    'total_genres', (SELECT count(*) FROM public.genres WHERE is_active = true),
    'total_industries', (SELECT count(*) FROM public.industries WHERE is_active = true),
    'pending_reviews', (SELECT count(*) FROM public.reviews WHERE moderation_status = 'pending'),
    'titles_by_type', (
      SELECT COALESCE(jsonb_object_agg(content_type, cnt), '{}'::jsonb)
      FROM (
        SELECT content_type, count(*) AS cnt
        FROM public.movies
        GROUP BY content_type
      ) t
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_metrics() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_admin_dashboard_metrics() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_metrics() TO authenticated;
