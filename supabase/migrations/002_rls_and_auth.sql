-- ============================================================================
-- CineVerse — Migration 002: Row Level Security & Database-Backed Auth Guards
-- ============================================================================

-- Database-backed administrator verification (never trusts frontend claims)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    INNER JOIN public.roles r ON r.id = p.role_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND r.name = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- Prevent customers from self-promoting role_id or reactivating a disabled account
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role_id IS DISTINCT FROM OLD.role_id OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an authorized administrator can change role or account status.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_no_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_no_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- Force customer-submitted/edited reviews into pending moderation queue
CREATE OR REPLACE FUNCTION public.enforce_review_moderation_on_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    NEW.moderation_status := 'pending';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_moderation_guard ON public.reviews;
CREATE TRIGGER trg_reviews_moderation_guard
  BEFORE INSERT OR UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.enforce_review_moderation_on_write();

-- ============================================================================
-- Enable RLS on ALL 17 public tables
-- ============================================================================
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trailers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ott_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_ott_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cinemas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.halls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.showtimes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.showtime_seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Policies: roles & profiles
-- ============================================================================
DROP POLICY IF EXISTS "roles_read_authenticated_or_admin" ON public.roles;
CREATE POLICY "roles_read_authenticated_or_admin"
  ON public.roles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "roles_admin_manage" ON public.roles;
CREATE POLICY "roles_admin_manage"
  ON public.roles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- ============================================================================
-- Policies: movies (public sees ONLY published & upcoming)
-- ============================================================================
DROP POLICY IF EXISTS "movies_public_read_published" ON public.movies;
CREATE POLICY "movies_public_read_published"
  ON public.movies FOR SELECT
  TO anon, authenticated
  USING (status IN ('published', 'upcoming') OR public.is_admin());

DROP POLICY IF EXISTS "movies_admin_write" ON public.movies;
CREATE POLICY "movies_admin_write"
  ON public.movies FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: genres & movie_genres
-- ============================================================================
DROP POLICY IF EXISTS "genres_public_read" ON public.genres;
CREATE POLICY "genres_public_read"
  ON public.genres FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "genres_admin_write" ON public.genres;
CREATE POLICY "genres_admin_write"
  ON public.genres FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "movie_genres_public_read" ON public.movie_genres;
CREATE POLICY "movie_genres_public_read"
  ON public.movie_genres FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.movies m
      WHERE m.id = movie_id AND (m.status IN ('published', 'upcoming') OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "movie_genres_admin_write" ON public.movie_genres;
CREATE POLICY "movie_genres_admin_write"
  ON public.movie_genres FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: trailers
-- ============================================================================
DROP POLICY IF EXISTS "trailers_public_read" ON public.trailers;
CREATE POLICY "trailers_public_read"
  ON public.trailers FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.movies m
        WHERE m.id = movie_id AND m.status IN ('published', 'upcoming')
      )
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "trailers_admin_write" ON public.trailers;
CREATE POLICY "trailers_admin_write"
  ON public.trailers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: ott_providers & movie_ott_availability
-- ============================================================================
DROP POLICY IF EXISTS "ott_providers_public_read" ON public.ott_providers;
CREATE POLICY "ott_providers_public_read"
  ON public.ott_providers FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "ott_providers_admin_write" ON public.ott_providers;
CREATE POLICY "ott_providers_admin_write"
  ON public.ott_providers FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "movie_ott_public_read" ON public.movie_ott_availability;
CREATE POLICY "movie_ott_public_read"
  ON public.movie_ott_availability FOR SELECT
  TO anon, authenticated
  USING (
    (
      availability_status <> 'unavailable'
      AND EXISTS (
        SELECT 1 FROM public.movies m
        WHERE m.id = movie_id AND m.status IN ('published', 'upcoming')
      )
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "movie_ott_admin_write" ON public.movie_ott_availability;
CREATE POLICY "movie_ott_admin_write"
  ON public.movie_ott_availability FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: cinemas, halls, seats
-- ============================================================================
DROP POLICY IF EXISTS "cinemas_public_read" ON public.cinemas;
CREATE POLICY "cinemas_public_read"
  ON public.cinemas FOR SELECT
  TO anon, authenticated
  USING (status = 'active' OR public.is_admin());

DROP POLICY IF EXISTS "cinemas_admin_write" ON public.cinemas;
CREATE POLICY "cinemas_admin_write"
  ON public.cinemas FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "halls_public_read" ON public.halls;
CREATE POLICY "halls_public_read"
  ON public.halls FOR SELECT
  TO anon, authenticated
  USING (status = 'active' OR public.is_admin());

DROP POLICY IF EXISTS "halls_admin_write" ON public.halls;
CREATE POLICY "halls_admin_write"
  ON public.halls FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "seats_public_read" ON public.seats;
CREATE POLICY "seats_public_read"
  ON public.seats FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "seats_admin_write" ON public.seats;
CREATE POLICY "seats_admin_write"
  ON public.seats FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: showtimes & showtime_seats
-- ============================================================================
DROP POLICY IF EXISTS "showtimes_public_read" ON public.showtimes;
CREATE POLICY "showtimes_public_read"
  ON public.showtimes FOR SELECT
  TO anon, authenticated
  USING (
    (
      status IN ('scheduled', 'sold_out')
      AND EXISTS (
        SELECT 1 FROM public.movies m
        WHERE m.id = movie_id AND m.status = 'published' AND m.cinema_available = true
      )
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "showtimes_admin_write" ON public.showtimes;
CREATE POLICY "showtimes_admin_write"
  ON public.showtimes FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "showtime_seats_public_read" ON public.showtime_seats;
CREATE POLICY "showtime_seats_public_read"
  ON public.showtime_seats FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.showtimes s
      INNER JOIN public.movies m ON m.id = s.movie_id
      WHERE s.id = showtime_id
        AND s.status IN ('scheduled', 'sold_out')
        AND m.status = 'published'
        AND m.cinema_available = true
    )
  );

DROP POLICY IF EXISTS "showtime_seats_admin_write" ON public.showtime_seats;
CREATE POLICY "showtime_seats_admin_write"
  ON public.showtime_seats FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: bookings, booking_seats, payments (strict owner/admin isolation)
-- NOTE: Customer writes go exclusively through atomic SECURITY DEFINER RPCs
--       (`create_booking_atomic` / `cancel_booking_atomic`) to protect integrity.
-- ============================================================================
DROP POLICY IF EXISTS "bookings_select_own_or_admin" ON public.bookings;
CREATE POLICY "bookings_select_own_or_admin"
  ON public.bookings FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "bookings_admin_write" ON public.bookings;
CREATE POLICY "bookings_admin_write"
  ON public.bookings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "booking_seats_select_own_or_admin" ON public.booking_seats;
CREATE POLICY "booking_seats_select_own_or_admin"
  ON public.booking_seats FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "booking_seats_admin_write" ON public.booking_seats;
CREATE POLICY "booking_seats_admin_write"
  ON public.booking_seats FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "payments_select_own_or_admin" ON public.payments;
CREATE POLICY "payments_select_own_or_admin"
  ON public.payments FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id AND b.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "payments_admin_write" ON public.payments;
CREATE POLICY "payments_admin_write"
  ON public.payments FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- Policies: reviews
-- ============================================================================
DROP POLICY IF EXISTS "reviews_public_read_approved_or_own" ON public.reviews;
CREATE POLICY "reviews_public_read_approved_or_own"
  ON public.reviews FOR SELECT
  TO anon, authenticated
  USING (
    moderation_status = 'approved'
    OR user_id = auth.uid()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "reviews_insert_own" ON public.reviews;
CREATE POLICY "reviews_insert_own"
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "reviews_update_own_or_admin" ON public.reviews;
CREATE POLICY "reviews_update_own_or_admin"
  ON public.reviews FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "reviews_delete_own_or_admin" ON public.reviews;
CREATE POLICY "reviews_delete_own_or_admin"
  ON public.reviews FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
