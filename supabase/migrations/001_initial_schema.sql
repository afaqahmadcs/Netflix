-- ============================================================================
-- CineVerse — Migration 001: Normalized Core Database Schema
-- PostgreSQL / Supabase
-- ============================================================================

-- Required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ----------------------------------------------------------------------------
-- Reusable trigger: keep updated_at current on every UPDATE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Roles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (name IN ('customer', 'admin')),
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed core roles safely (idempotent)
INSERT INTO public.roles (name, description) VALUES
  ('customer', 'Registered CineVerse customer'),
  ('admin', 'Authorized CineVerse platform administrator')
ON CONFLICT (name) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Profiles (1:1 with auth.users; never stores passwords)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id),
  full_name text,
  phone text,
  city text,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_avatar_url_check CHECK (
    avatar_url IS NULL OR avatar_url ~* '^https?://'
  )
);

CREATE INDEX IF NOT EXISTS idx_profiles_role_id ON public.profiles(role_id);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles(is_active);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create customer profile on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_role_id uuid;
BEGIN
  SELECT id INTO v_customer_role_id FROM public.roles WHERE name = 'customer' LIMIT 1;

  IF v_customer_role_id IS NULL THEN
    RAISE EXCEPTION 'Default customer role is missing from public.roles';
  END IF;

  INSERT INTO public.profiles (id, role_id, full_name)
  VALUES (
    NEW.id,
    v_customer_role_id,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Movies
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.movies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  original_title text,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_description text,
  synopsis text,
  poster_url text,
  backdrop_url text,
  thumbnail_url text,
  release_date date,
  release_year integer CHECK (release_year IS NULL OR release_year BETWEEN 1888 AND 2100),
  runtime_minutes integer CHECK (runtime_minutes IS NULL OR runtime_minutes BETWEEN 1 AND 600),
  language text,
  subtitles text[] NOT NULL DEFAULT '{}',
  country text,
  director text,
  cast_members jsonb NOT NULL DEFAULT '[]'::jsonb,
  age_rating text,
  content_type text NOT NULL DEFAULT 'movie' CHECK (content_type IN ('movie', 'special', 'documentary')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'upcoming', 'archived')),
  is_featured boolean NOT NULL DEFAULT false,
  cinema_available boolean NOT NULL DEFAULT false,
  base_price_pkr integer NOT NULL DEFAULT 1200 CHECK (base_price_pkr >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT movies_poster_url_check CHECK (
    poster_url IS NULL OR poster_url ~* '^(https?://|/)'
  ),
  CONSTRAINT movies_backdrop_url_check CHECK (
    backdrop_url IS NULL OR backdrop_url ~* '^(https?://|/)'
  ),
  CONSTRAINT movies_thumbnail_url_check CHECK (
    thumbnail_url IS NULL OR thumbnail_url ~* '^(https?://|/)'
  )
);

CREATE INDEX IF NOT EXISTS idx_movies_status ON public.movies(status);
CREATE INDEX IF NOT EXISTS idx_movies_featured ON public.movies(is_featured) WHERE is_featured = true;
CREATE INDEX IF NOT EXISTS idx_movies_cinema_available ON public.movies(cinema_available) WHERE cinema_available = true;
CREATE INDEX IF NOT EXISTS idx_movies_release_date ON public.movies(release_date DESC);
CREATE INDEX IF NOT EXISTS idx_movies_release_year ON public.movies(release_year DESC);
CREATE INDEX IF NOT EXISTS idx_movies_language ON public.movies(language);

DROP TRIGGER IF EXISTS trg_movies_updated_at ON public.movies;
CREATE TRIGGER trg_movies_updated_at
  BEFORE UPDATE ON public.movies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Genres & 5. Movie-Genres (M:N)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.genres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_genres_updated_at ON public.genres;
CREATE TRIGGER trg_genres_updated_at
  BEFORE UPDATE ON public.genres
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.movie_genres (
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  genre_id uuid NOT NULL REFERENCES public.genres(id) ON DELETE CASCADE,
  PRIMARY KEY (movie_id, genre_id)
);

CREATE INDEX IF NOT EXISTS idx_movie_genres_genre_id ON public.movie_genres(genre_id);

-- ----------------------------------------------------------------------------
-- 6. Trailers (YouTube validated IDs only; never raw iframe HTML)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trailers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  youtube_url text NOT NULL CHECK (youtube_url ~* '^https?://'),
  youtube_video_id text NOT NULL CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  is_primary boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trailers_movie_id ON public.trailers(movie_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_trailers_one_primary_per_movie
  ON public.trailers(movie_id)
  WHERE (is_primary = true AND is_active = true);

DROP TRIGGER IF EXISTS trg_trailers_updated_at ON public.trailers;
CREATE TRIGGER trg_trailers_updated_at
  BEFORE UPDATE ON public.trailers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. OTT Providers & 8. Movie OTT Availability
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ott_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  logo_url text,
  website_url text,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ott_providers_logo_url_check CHECK (
    logo_url IS NULL OR logo_url ~* '^(https?://|/)'
  ),
  CONSTRAINT ott_providers_website_url_check CHECK (
    website_url IS NULL OR website_url ~* '^https?://'
  )
);

DROP TRIGGER IF EXISTS trg_ott_providers_updated_at ON public.ott_providers;
CREATE TRIGGER trg_ott_providers_updated_at
  BEFORE UPDATE ON public.ott_providers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.movie_ott_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES public.ott_providers(id) ON DELETE CASCADE,
  region_code text NOT NULL DEFAULT 'PK' CHECK (region_code ~ '^[A-Z]{2}$'),
  official_url text NOT NULL CHECK (official_url ~* '^https?://'),
  availability_status text NOT NULL DEFAULT 'available'
    CHECK (availability_status IN ('available', 'coming_soon', 'leaving_soon', 'unavailable')),
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (movie_id, provider_id, region_code)
);

CREATE INDEX IF NOT EXISTS idx_movie_ott_movie_id ON public.movie_ott_availability(movie_id);
CREATE INDEX IF NOT EXISTS idx_movie_ott_provider_id ON public.movie_ott_availability(provider_id);
CREATE INDEX IF NOT EXISTS idx_movie_ott_region ON public.movie_ott_availability(region_code);

DROP TRIGGER IF EXISTS trg_movie_ott_updated_at ON public.movie_ott_availability;
CREATE TRIGGER trg_movie_ott_updated_at
  BEFORE UPDATE ON public.movie_ott_availability
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Cinemas, 10. Halls & 11. Seats
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cinemas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  address text NOT NULL,
  city text NOT NULL,
  description text,
  contact_phone text,
  contact_email text,
  image_url text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cinemas_image_url_check CHECK (
    image_url IS NULL OR image_url ~* '^(https?://|/)'
  )
);

CREATE INDEX IF NOT EXISTS idx_cinemas_city ON public.cinemas(city);
CREATE INDEX IF NOT EXISTS idx_cinemas_status ON public.cinemas(status);

DROP TRIGGER IF EXISTS trg_cinemas_updated_at ON public.cinemas;
CREATE TRIGGER trg_cinemas_updated_at
  BEFORE UPDATE ON public.cinemas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.halls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cinema_id uuid NOT NULL REFERENCES public.cinemas(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  hall_type text NOT NULL DEFAULT '2D' CHECK (hall_type IN ('2D', '3D', 'IMAX', 'Dolby Atmos', '4DX', 'Gold Class')),
  capacity integer NOT NULL CHECK (capacity > 0 AND capacity <= 1000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cinema_id, name)
);

CREATE INDEX IF NOT EXISTS idx_halls_cinema_id ON public.halls(cinema_id);

DROP TRIGGER IF EXISTS trg_halls_updated_at ON public.halls;
CREATE TRIGGER trg_halls_updated_at
  BEFORE UPDATE ON public.halls
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hall_id uuid NOT NULL REFERENCES public.halls(id) ON DELETE CASCADE,
  row_label text NOT NULL CHECK (row_label ~ '^[A-Z]{1,2}$'),
  seat_number integer NOT NULL CHECK (seat_number > 0 AND seat_number <= 100),
  category text NOT NULL DEFAULT 'regular' CHECK (category IN ('regular', 'premium', 'disabled')),
  price_modifier_pkr integer NOT NULL DEFAULT 0 CHECK (price_modifier_pkr >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hall_id, row_label, seat_number)
);

CREATE INDEX IF NOT EXISTS idx_seats_hall_id ON public.seats(hall_id);

-- ----------------------------------------------------------------------------
-- 12. Showtimes (with exclusion constraint preventing overlapping hall shows)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.showtimes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE RESTRICT,
  hall_id uuid NOT NULL REFERENCES public.halls(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  format text NOT NULL DEFAULT '2D' CHECK (format IN ('2D', '3D', 'IMAX', 'Dolby Atmos', '4DX', 'Gold Class')),
  base_price_pkr integer NOT NULL CHECK (base_price_pkr >= 0),
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'cancelled', 'completed', 'sold_out')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT showtimes_valid_window CHECK (ends_at > starts_at),
  CONSTRAINT showtimes_no_overlap EXCLUDE USING gist (
    hall_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled')
);

CREATE INDEX IF NOT EXISTS idx_showtimes_movie_id ON public.showtimes(movie_id);
CREATE INDEX IF NOT EXISTS idx_showtimes_hall_id ON public.showtimes(hall_id);
CREATE INDEX IF NOT EXISTS idx_showtimes_starts_at ON public.showtimes(starts_at);
CREATE INDEX IF NOT EXISTS idx_showtimes_status ON public.showtimes(status);

DROP TRIGGER IF EXISTS trg_showtimes_updated_at ON public.showtimes;
CREATE TRIGGER trg_showtimes_updated_at
  BEFORE UPDATE ON public.showtimes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 13. Showtime Seats (live per-screening seat inventory)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.showtime_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  showtime_id uuid NOT NULL REFERENCES public.showtimes(id) ON DELETE CASCADE,
  seat_id uuid NOT NULL REFERENCES public.seats(id) ON DELETE RESTRICT,
  price_pkr integer NOT NULL CHECK (price_pkr >= 0),
  state text NOT NULL DEFAULT 'available'
    CHECK (state IN ('available', 'held', 'booked', 'disabled')),
  held_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  hold_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (showtime_id, seat_id)
);

CREATE INDEX IF NOT EXISTS idx_showtime_seats_showtime_state
  ON public.showtime_seats(showtime_id, state);

DROP TRIGGER IF EXISTS trg_showtime_seats_updated_at ON public.showtime_seats;
CREATE TRIGGER trg_showtime_seats_updated_at
  BEFORE UPDATE ON public.showtime_seats
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 14. Bookings & 15. Booking Seats
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  showtime_id uuid NOT NULL REFERENCES public.showtimes(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  subtotal_pkr integer NOT NULL CHECK (subtotal_pkr >= 0),
  service_fee_pkr integer NOT NULL DEFAULT 0 CHECK (service_fee_pkr >= 0),
  total_pkr integer NOT NULL CHECK (total_pkr >= 0),
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON public.bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_showtime_id ON public.bookings(showtime_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON public.bookings(created_at DESC);

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.booking_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  showtime_seat_id uuid NOT NULL REFERENCES public.showtime_seats(id) ON DELETE RESTRICT,
  price_pkr integer NOT NULL CHECK (price_pkr >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, showtime_seat_id)
);

-- DB-level guarantee: a showtime seat can belong to AT MOST ONE active booking.
-- Cancelled bookings set is_active = false so the seat becomes safely re-bookable.
CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_seats_active_unique
  ON public.booking_seats(showtime_seat_id)
  WHERE (is_active = true);

CREATE INDEX IF NOT EXISTS idx_booking_seats_booking_id ON public.booking_seats(booking_id);

-- ----------------------------------------------------------------------------
-- 16. Payments (simulated payment ledger clearly separated from booking status)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  reference_code text NOT NULL UNIQUE,
  amount_pkr integer NOT NULL CHECK (amount_pkr >= 0),
  currency text NOT NULL DEFAULT 'PKR' CHECK (currency = 'PKR'),
  method text NOT NULL DEFAULT 'simulated_card'
    CHECK (method IN ('simulated_card', 'simulated_easypaisa', 'simulated_jazzcash', 'simulated_bank')),
  is_simulated boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'simulated_paid'
    CHECK (status IN ('pending', 'simulated_paid', 'refunded', 'failed')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_booking_id ON public.payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON public.payments(created_at DESC);

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 17. Reviews (moderated)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  body text NOT NULL CHECK (char_length(trim(body)) >= 5),
  moderation_status text NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('pending', 'approved', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (movie_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_movie_status ON public.reviews(movie_id, moderation_status);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews(user_id);

DROP TRIGGER IF EXISTS trg_reviews_updated_at ON public.reviews;
CREATE TRIGGER trg_reviews_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
