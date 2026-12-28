-- ============================================================================
-- NETFLIX — Migration 006: Global Venue Schema & Booking Security Hardening
-- ============================================================================
-- Scope:
--   1. Normalized geography (currencies, countries, cities w/ composite key)
--   2. Venue identity (venue_brands; local/international derived from country)
--   3. Separated cinema technologies (projection_formats, audio_formats,
--      premium_experiences) + hall M:N capability tables
--   4. Seating sections & reusable 2D/3D layout metadata (no custom CAD required)
--   5. Multi-currency ISO 4217 integer minor-unit pricing (single source of truth)
--   6. Safe public seat-map RPC (strips held_by / others' hold_expires_at)
--   7. Atomic seat hold & personal hold-release RPCs (7 min TTL, max 10 seats)
--   8. Hardened create_booking_atomic (double-check idempotency, strict seat
--      ownership, parent showtime lock, deterministic lock order, NF- prefix)
--   9. Hardened cancel_booking_atomic, generate_showtime_seats, sold_out sync
--  10. Opaque QR ticket verification & append-only audit event tables
--  11. Tightened RLS policies (zero public read on raw showtime_seats)
--
-- Compatibility:
--   - Additive only; zero existing tables dropped or renamed.
--   - Legacy *_pkr columns preserved (NOT NULL dropped so non-PKR rows store
--     NULL instead of misleading 0 PKR values).
--   - Pre-verified live DB counts: 0 rows in cinemas/halls/seats/showtimes/
--     bookings/payments.
--   - Single atomic transaction; do NOT execute without reviewing first.
--   - Does NOT install pg_cron (lazy expiration is primary).
-- ============================================================================

BEGIN;

-- ============================================================================
-- SECTION 1: Geography & ISO 4217 Currencies
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.currencies (
  code char(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  symbol text NOT NULL CHECK (char_length(trim(symbol)) >= 1),
  minor_unit_exponent smallint NOT NULL CHECK (minor_unit_exponent IN (0, 2, 3)),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_currencies_updated_at ON public.currencies;
CREATE TRIGGER trg_currencies_updated_at
  BEFORE UPDATE ON public.currencies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed ISO 4217 currencies immediately before any FK references them
INSERT INTO public.currencies (code, name, symbol, minor_unit_exponent) VALUES
  ('PKR', 'Pakistani Rupee', 'Rs', 0),
  ('KRW', 'South Korean Won', '₩', 0),
  ('AED', 'UAE Dirham', 'AED', 2),
  ('GBP', 'British Pound Sterling', '£', 2),
  ('USD', 'US Dollar', '$', 2),
  ('CAD', 'Canadian Dollar', 'CA$', 2)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.countries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iso_code char(2) NOT NULL UNIQUE CHECK (iso_code ~ '^[A-Z]{2}$'),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  default_currency_code char(3) NOT NULL REFERENCES public.currencies(code) ON DELETE RESTRICT,
  default_timezone text NOT NULL CHECK (char_length(trim(default_timezone)) >= 1),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_countries_active ON public.countries(is_active);
CREATE INDEX IF NOT EXISTS idx_countries_currency ON public.countries(default_currency_code);

DROP TRIGGER IF EXISTS trg_countries_updated_at ON public.countries;
CREATE TRIGGER trg_countries_updated_at
  BEFORE UPDATE ON public.countries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id uuid NOT NULL REFERENCES public.countries(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  timezone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cities_country_slug_key UNIQUE (country_id, slug),
  -- Required for composite FK cinemas(city_id, country_id) -> prevents cross-country city mismatch
  CONSTRAINT cities_id_country_key UNIQUE (id, country_id)
);

CREATE INDEX IF NOT EXISTS idx_cities_country_active ON public.cities(country_id, is_active);

DROP TRIGGER IF EXISTS trg_cities_updated_at ON public.cities;
CREATE TRIGGER trg_cities_updated_at
  BEFORE UPDATE ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- SECTION 2: Venue Brands / Operators
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.venue_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  logo_url text CHECK (logo_url IS NULL OR logo_url ~* '^(https?://|/)'),
  website_url text CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  description text,
  is_demo_reference boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_venue_brands_active ON public.venue_brands(is_active);

DROP TRIGGER IF EXISTS trg_venue_brands_updated_at ON public.venue_brands;
CREATE TRIGGER trg_venue_brands_updated_at
  BEFORE UPDATE ON public.venue_brands
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- SECTION 3: Separated Cinema Technology & Experience Taxonomies
-- (Projection != Audio != Experience != Brand)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.projection_formats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  description text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_projection_formats_updated_at ON public.projection_formats;
CREATE TRIGGER trg_projection_formats_updated_at
  BEFORE UPDATE ON public.projection_formats
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.audio_formats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  description text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_audio_formats_updated_at ON public.audio_formats;
CREATE TRIGGER trg_audio_formats_updated_at
  BEFORE UPDATE ON public.audio_formats
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.premium_experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) >= 1),
  description text,
  accent_color text CHECK (accent_color IS NULL OR accent_color ~* '^#[0-9a-f]{6}$'),
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_premium_experiences_updated_at ON public.premium_experiences;
CREATE TRIGGER trg_premium_experiences_updated_at
  BEFORE UPDATE ON public.premium_experiences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- SECTION 4: Hall Capability Join Tables (M:N)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.hall_projection_formats (
  hall_id uuid NOT NULL REFERENCES public.halls(id) ON DELETE CASCADE,
  format_id uuid NOT NULL REFERENCES public.projection_formats(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (hall_id, format_id)
);

CREATE INDEX IF NOT EXISTS idx_hall_proj_format_id ON public.hall_projection_formats(format_id);

CREATE TABLE IF NOT EXISTS public.hall_audio_formats (
  hall_id uuid NOT NULL REFERENCES public.halls(id) ON DELETE CASCADE,
  audio_format_id uuid NOT NULL REFERENCES public.audio_formats(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (hall_id, audio_format_id)
);

CREATE INDEX IF NOT EXISTS idx_hall_audio_format_id ON public.hall_audio_formats(audio_format_id);

CREATE TABLE IF NOT EXISTS public.hall_experiences (
  hall_id uuid NOT NULL REFERENCES public.halls(id) ON DELETE CASCADE,
  experience_id uuid NOT NULL REFERENCES public.premium_experiences(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (hall_id, experience_id)
);

CREATE INDEX IF NOT EXISTS idx_hall_exp_experience_id ON public.hall_experiences(experience_id);

-- ============================================================================
-- SECTION 5: Seating Sections & Reusable 2D/3D Layout Metadata
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.seating_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hall_id uuid NOT NULL REFERENCES public.halls(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) >= 1),
  tier text NOT NULL CHECK (tier IN ('standard', 'premium', 'vip', 'suite', 'accessible')),
  display_color text NOT NULL DEFAULT '#2563eb' CHECK (display_color ~* '^#[0-9a-f]{6}$'),
  -- Signed integer minor-unit modifier (negative discounts supported; final seat price validated >= 0)
  price_modifier_minor bigint NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0,
  -- Optional camera preset / bounding box hints for future 3D layer
  layout_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seating_sections_hall_code_key UNIQUE (hall_id, code)
);

CREATE INDEX IF NOT EXISTS idx_seating_sections_hall_order
  ON public.seating_sections(hall_id, display_order, is_active);

DROP TRIGGER IF EXISTS trg_seating_sections_updated_at ON public.seating_sections;
CREATE TRIGGER trg_seating_sections_updated_at
  BEFORE UPDATE ON public.seating_sections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- SECTION 6: Additive Extensions & Multi-Currency Integrity on Existing Tables
-- Single Source of Truth: currency_code + *_minor columns are authoritative.
-- Legacy *_pkr columns are populated ONLY when currency_code = 'PKR',
-- and remain NULL for all non-PKR currencies.
-- ============================================================================

-- 6A. cinemas
ALTER TABLE public.cinemas
  ADD COLUMN IF NOT EXISTS country_id uuid REFERENCES public.countries(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS city_id uuid,
  ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES public.venue_brands(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS currency_code char(3) REFERENCES public.currencies(code) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS timezone text,
  ADD COLUMN IF NOT EXISTS amenities text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_demo_venue boolean NOT NULL DEFAULT false;

-- Keep legacy cinemas.city nullable for smooth transition
ALTER TABLE public.cinemas
  ALTER COLUMN city DROP NOT NULL;

ALTER TABLE public.cinemas
  DROP CONSTRAINT IF EXISTS cinemas_city_country_fk,
  ADD CONSTRAINT cinemas_city_country_fk
    FOREIGN KEY (city_id, country_id)
    REFERENCES public.cities(id, country_id)
    ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_cinemas_country_city_status
  ON public.cinemas(country_id, city_id, status);
CREATE INDEX IF NOT EXISTS idx_cinemas_brand_status
  ON public.cinemas(brand_id, status);
CREATE INDEX IF NOT EXISTS idx_cinemas_demo_flag
  ON public.cinemas(is_demo_venue);

-- Auto-derive cinema currency_code/timezone from country if omitted
CREATE OR REPLACE FUNCTION public.sync_cinema_country_defaults()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_country RECORD;
  v_city_tz text;
BEGIN
  IF NEW.country_id IS NOT NULL THEN
    SELECT default_currency_code, default_timezone
      INTO v_country
    FROM public.countries
    WHERE id = NEW.country_id;

    IF NEW.currency_code IS NULL THEN
      NEW.currency_code := v_country.default_currency_code;
    END IF;

    IF NEW.timezone IS NULL THEN
      IF NEW.city_id IS NOT NULL THEN
        SELECT timezone INTO v_city_tz FROM public.cities WHERE id = NEW.city_id;
      END IF;
      NEW.timezone := COALESCE(v_city_tz, v_country.default_timezone);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cinemas_country_defaults ON public.cinemas;
CREATE TRIGGER trg_cinemas_country_defaults
  BEFORE INSERT OR UPDATE OF country_id, city_id, currency_code, timezone
  ON public.cinemas
  FOR EACH ROW EXECUTE FUNCTION public.sync_cinema_country_defaults();

-- 6B. halls (reusable procedural layout preset; zero custom CAD required)
ALTER TABLE public.halls
  ADD COLUMN IF NOT EXISTS layout_preset text NOT NULL DEFAULT 'standard_slope',
  ADD COLUMN IF NOT EXISTS screen_aspect text NOT NULL DEFAULT '2.39:1',
  ADD COLUMN IF NOT EXISTS rows_count integer,
  ADD COLUMN IF NOT EXISTS cols_count integer;

ALTER TABLE public.halls
  DROP CONSTRAINT IF EXISTS halls_layout_preset_check,
  ADD CONSTRAINT halls_layout_preset_check
    CHECK (layout_preset IN ('standard_slope', 'imax_stadium', 'dolby_balcony', 'vip_suite')),
  DROP CONSTRAINT IF EXISTS halls_dimensions_check,
  ADD CONSTRAINT halls_dimensions_check
    CHECK (
      (rows_count IS NULL OR (rows_count >= 1 AND rows_count <= 80))
      AND (cols_count IS NULL OR (cols_count >= 1 AND cols_count <= 100))
    );

-- 6C. seats (section link + 2D grid + optional 3D coordinates + signed minor modifier)
ALTER TABLE public.seats
  ADD COLUMN IF NOT EXISTS section_id uuid REFERENCES public.seating_sections(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS grid_x numeric(6,2),
  ADD COLUMN IF NOT EXISTS grid_y numeric(6,2),
  ADD COLUMN IF NOT EXISTS row_index integer,
  ADD COLUMN IF NOT EXISTS seat_angle numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS position_3d jsonb,
  ADD COLUMN IF NOT EXISTS price_modifier_minor bigint NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_seats_section_id ON public.seats(section_id);
CREATE INDEX IF NOT EXISTS idx_seats_hall_active ON public.seats(hall_id, is_active);

-- Ensure a seat cannot point to a seating_section belonging to a DIFFERENT hall
CREATE OR REPLACE FUNCTION public.validate_seat_section_hall()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_section_hall_id uuid;
BEGIN
  IF NEW.section_id IS NOT NULL THEN
    SELECT hall_id INTO v_section_hall_id
    FROM public.seating_sections
    WHERE id = NEW.section_id;

    IF v_section_hall_id IS NULL OR v_section_hall_id <> NEW.hall_id THEN
      RAISE EXCEPTION 'Seat section must belong to the same hall as the seat.'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_seats_validate_section_hall ON public.seats;
CREATE TRIGGER trg_seats_validate_section_hall
  BEFORE INSERT OR UPDATE OF hall_id, section_id ON public.seats
  FOR EACH ROW EXECUTE FUNCTION public.validate_seat_section_hall();

-- 6D. showtimes
ALTER TABLE public.showtimes
  ADD COLUMN IF NOT EXISTS currency_code char(3) REFERENCES public.currencies(code) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS base_price_minor bigint,
  ADD COLUMN IF NOT EXISTS projection_format_id uuid REFERENCES public.projection_formats(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS audio_format_id uuid REFERENCES public.audio_formats(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS experience_id uuid REFERENCES public.premium_experiences(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS event_label text,
  ADD COLUMN IF NOT EXISTS episode_label text;

ALTER TABLE public.showtimes
  ALTER COLUMN base_price_pkr DROP NOT NULL;

ALTER TABLE public.showtimes
  DROP CONSTRAINT IF EXISTS showtimes_base_price_minor_check,
  ADD CONSTRAINT showtimes_base_price_minor_check
    CHECK (base_price_minor IS NULL OR base_price_minor >= 0);

CREATE INDEX IF NOT EXISTS idx_showtimes_upcoming_lookup
  ON public.showtimes(status, starts_at)
  WHERE status IN ('scheduled', 'sold_out');

-- Snapshot currency from cinema & keep legacy base_price_pkr strictly consistent
CREATE OR REPLACE FUNCTION public.sync_showtime_currency_and_price()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cinema_currency char(3);
  v_has_bookings boolean;
BEGIN
  -- Prevent mutating currency or base price once any booking exists
  IF TG_OP = 'UPDATE' AND (
    NEW.currency_code IS DISTINCT FROM OLD.currency_code
    OR NEW.base_price_minor IS DISTINCT FROM OLD.base_price_minor
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.bookings WHERE showtime_id = OLD.id
    ) INTO v_has_bookings;

    IF v_has_bookings THEN
      RAISE EXCEPTION 'Cannot change showtime currency or base price after bookings exist.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.currency_code IS NULL THEN
    SELECT c.currency_code INTO v_cinema_currency
    FROM public.halls h
    INNER JOIN public.cinemas c ON c.id = h.cinema_id
    WHERE h.id = NEW.hall_id;

    NEW.currency_code := COALESCE(v_cinema_currency, 'PKR');
  END IF;

  IF NEW.base_price_minor IS NULL AND NEW.currency_code = 'PKR' AND NEW.base_price_pkr IS NOT NULL THEN
    NEW.base_price_minor := NEW.base_price_pkr::bigint;
  END IF;

  IF NEW.currency_code = 'PKR' THEN
    IF NEW.base_price_minor IS NOT NULL AND NEW.base_price_minor <= 2147483647 THEN
      IF NEW.base_price_pkr IS NOT NULL AND NEW.base_price_pkr::bigint <> NEW.base_price_minor THEN
        RAISE EXCEPTION 'Conflicting base_price_pkr (%) and base_price_minor (%) for PKR showtime.',
          NEW.base_price_pkr, NEW.base_price_minor USING ERRCODE = '23514';
      END IF;
      NEW.base_price_pkr := NEW.base_price_minor::integer;
    END IF;
  ELSE
    -- Never store misleading 0 PKR values on non-PKR showtimes
    NEW.base_price_pkr := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_showtimes_currency_sync ON public.showtimes;
CREATE TRIGGER trg_showtimes_currency_sync
  BEFORE INSERT OR UPDATE ON public.showtimes
  FOR EACH ROW EXECUTE FUNCTION public.sync_showtime_currency_and_price();

-- 6E. showtime_seats
ALTER TABLE public.showtime_seats
  ADD COLUMN IF NOT EXISTS currency_code char(3) REFERENCES public.currencies(code) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS price_minor bigint;

ALTER TABLE public.showtime_seats
  ALTER COLUMN price_pkr DROP NOT NULL;

ALTER TABLE public.showtime_seats
  DROP CONSTRAINT IF EXISTS showtime_seats_price_minor_check,
  ADD CONSTRAINT showtime_seats_price_minor_check
    CHECK (price_minor IS NULL OR price_minor >= 0);

-- 6F. bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS currency_code char(3) REFERENCES public.currencies(code) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS subtotal_minor bigint,
  ADD COLUMN IF NOT EXISTS service_fee_minor bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_minor bigint,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS ticket_qr_token text,
  ADD COLUMN IF NOT EXISTS checked_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS checked_in_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.bookings
  ALTER COLUMN subtotal_pkr DROP NOT NULL,
  ALTER COLUMN service_fee_pkr DROP NOT NULL,
  ALTER COLUMN total_pkr DROP NOT NULL;

ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_minor_totals_check,
  ADD CONSTRAINT bookings_minor_totals_check
    CHECK (
      (subtotal_minor IS NULL OR subtotal_minor >= 0)
      AND service_fee_minor >= 0
      AND (total_minor IS NULL OR total_minor >= 0)
      AND (total_minor IS NULL OR subtotal_minor IS NULL OR total_minor = subtotal_minor + service_fee_minor)
    );

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_user_idempotency_unique
  ON public.bookings(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_ticket_qr_token_unique
  ON public.bookings(ticket_qr_token)
  WHERE ticket_qr_token IS NOT NULL;

-- 6G. booking_seats
ALTER TABLE public.booking_seats
  ADD COLUMN IF NOT EXISTS price_minor bigint;

ALTER TABLE public.booking_seats
  ALTER COLUMN price_pkr DROP NOT NULL;

ALTER TABLE public.booking_seats
  DROP CONSTRAINT IF EXISTS booking_seats_price_minor_check,
  ADD CONSTRAINT booking_seats_price_minor_check
    CHECK (price_minor IS NULL OR price_minor >= 0);

-- 6H. payments (broaden ISO 4217 + enforce strict consistency with currency_code & provider_mode)
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS currency_code char(3) REFERENCES public.currencies(code) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS amount_minor bigint,
  ADD COLUMN IF NOT EXISTS provider_mode text NOT NULL DEFAULT 'simulated';

ALTER TABLE public.payments
  ALTER COLUMN amount_pkr DROP NOT NULL;

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_currency_check,
  ADD CONSTRAINT payments_currency_check
    CHECK (currency ~ '^[A-Z]{3}$'),
  DROP CONSTRAINT IF EXISTS payments_currency_fk,
  ADD CONSTRAINT payments_currency_fk
    FOREIGN KEY (currency) REFERENCES public.currencies(code) ON DELETE RESTRICT,
  DROP CONSTRAINT IF EXISTS payments_amount_minor_check,
  ADD CONSTRAINT payments_amount_minor_check
    CHECK (amount_minor IS NULL OR amount_minor >= 0),
  DROP CONSTRAINT IF EXISTS payments_provider_mode_check,
  ADD CONSTRAINT payments_provider_mode_check
    CHECK (provider_mode IN ('simulated', 'live')),
  DROP CONSTRAINT IF EXISTS payments_mode_matches_flag,
  ADD CONSTRAINT payments_mode_matches_flag
    CHECK (is_simulated = (provider_mode = 'simulated'));

CREATE OR REPLACE FUNCTION public.sync_payment_currency_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.currency_code IS NULL AND NEW.currency IS NOT NULL THEN
    NEW.currency_code := NEW.currency;
  ELSIF NEW.currency IS NULL AND NEW.currency_code IS NOT NULL THEN
    NEW.currency := NEW.currency_code;
  ELSIF NEW.currency_code IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION 'Conflicting payments.currency (%) and payments.currency_code (%).',
      NEW.currency, NEW.currency_code USING ERRCODE = '23514';
  END IF;

  IF NEW.currency_code = 'PKR' THEN
    IF NEW.amount_minor IS NULL AND NEW.amount_pkr IS NOT NULL THEN
      NEW.amount_minor := NEW.amount_pkr::bigint;
    END IF;
    IF NEW.amount_minor IS NOT NULL AND NEW.amount_minor <= 2147483647 THEN
      IF NEW.amount_pkr IS NOT NULL AND NEW.amount_pkr::bigint <> NEW.amount_minor THEN
        RAISE EXCEPTION 'Conflicting payments.amount_pkr (%) and payments.amount_minor (%) for PKR.',
          NEW.amount_pkr, NEW.amount_minor USING ERRCODE = '23514';
      END IF;
      NEW.amount_pkr := NEW.amount_minor::integer;
    END IF;
  ELSE
    -- Non-PKR payments must NEVER store misleading 0 PKR values
    IF NEW.amount_pkr IS NOT NULL THEN
      RAISE EXCEPTION 'Legacy amount_pkr must be NULL for non-PKR currency (%).',
        NEW.currency_code USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_currency_integrity ON public.payments;
CREATE TRIGGER trg_payments_currency_integrity
  BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.sync_payment_currency_integrity();

-- ============================================================================
-- SECTION 7: Append-Only Audit Event Tables (Bookings & Payments)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (char_length(trim(event_type)) >= 1),
  previous_status text,
  new_status text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_events_booking_created
  ON public.booking_events(booking_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (char_length(trim(event_type)) >= 1),
  previous_status text,
  new_status text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_events_payment_created
  ON public.payment_events(payment_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Audit event tables are append-only and cannot be modified or deleted.'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_booking_events_immutable ON public.booking_events;
CREATE TRIGGER trg_booking_events_immutable
  BEFORE UPDATE OR DELETE ON public.booking_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_payment_events_immutable ON public.payment_events;
CREATE TRIGGER trg_payment_events_immutable
  BEFORE UPDATE OR DELETE ON public.payment_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- ============================================================================
-- SECTION 8: Internal Helpers & Secure Seat Inventory RPC
-- Global Deadlock-Free Lock Order across ALL RPCs:
--   bookings -> showtimes -> showtime_seats (ORDER BY id ASC)
-- ============================================================================

-- Internal helper (NOT granted to PUBLIC/anon/authenticated)
CREATE OR REPLACE FUNCTION public._cleanup_expired_seat_holds_internal(
  p_showtime_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_released integer := 0;
BEGIN
  IF p_showtime_id IS NOT NULL THEN
    PERFORM ss.id
    FROM public.showtime_seats ss
    WHERE ss.showtime_id = p_showtime_id
      AND ss.state = 'held'
      AND ss.hold_expires_at IS NOT NULL
      AND ss.hold_expires_at <= now()
    ORDER BY ss.id ASC
    FOR UPDATE;

    UPDATE public.showtime_seats
    SET state = 'available',
        held_by = NULL,
        hold_expires_at = NULL
    WHERE showtime_id = p_showtime_id
      AND state = 'held'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at <= now();
  ELSE
    PERFORM ss.id
    FROM public.showtime_seats ss
    WHERE ss.state = 'held'
      AND ss.hold_expires_at IS NOT NULL
      AND ss.hold_expires_at <= now()
    ORDER BY ss.id ASC
    FOR UPDATE;

    UPDATE public.showtime_seats
    SET state = 'available',
        held_by = NULL,
        hold_expires_at = NULL
    WHERE state = 'held'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at <= now();
  END IF;

  GET DIAGNOSTICS v_released = ROW_COUNT;
  RETURN v_released;
END;
$$;

REVOKE ALL ON FUNCTION public._cleanup_expired_seat_holds_internal(uuid) FROM PUBLIC, anon, authenticated;

-- Admin maintenance RPC (keeps original 0-arg signature)
CREATE OR REPLACE FUNCTION public.release_expired_seat_holds()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;
  RETURN public._cleanup_expired_seat_holds_internal(NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.release_expired_seat_holds() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_expired_seat_holds() TO authenticated;

-- Privacy-safe public seat-map RPC (NEVER exposes held_by or another user's hold_expires_at)
CREATE OR REPLACE FUNCTION public.get_showtime_seat_map(p_showtime_id uuid)
RETURNS TABLE (
  showtime_seat_id uuid,
  seat_id uuid,
  section_id uuid,
  section_code text,
  section_name text,
  section_tier text,
  section_color text,
  row_label text,
  seat_number integer,
  seat_category text,
  grid_x numeric(6,2),
  grid_y numeric(6,2),
  row_index integer,
  seat_angle numeric(5,2),
  position_3d jsonb,
  price_minor bigint,
  currency_code char(3),
  effective_state text,
  is_held_by_me boolean,
  my_hold_expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ss.id AS showtime_seat_id,
    s.id AS seat_id,
    sec.id AS section_id,
    sec.code AS section_code,
    sec.display_name AS section_name,
    sec.tier AS section_tier,
    sec.display_color AS section_color,
    s.row_label,
    s.seat_number,
    s.category AS seat_category,
    s.grid_x,
    s.grid_y,
    s.row_index,
    s.seat_angle,
    s.position_3d,
    COALESCE(ss.price_minor, ss.price_pkr::bigint) AS price_minor,
    COALESCE(ss.currency_code, st.currency_code, 'PKR'::char(3)) AS currency_code,
    CASE
      WHEN ss.state = 'held' AND ss.hold_expires_at IS NOT NULL AND ss.hold_expires_at <= now()
        THEN 'available'
      ELSE ss.state
    END AS effective_state,
    (
      auth.uid() IS NOT NULL
      AND ss.state = 'held'
      AND ss.held_by = auth.uid()
      AND ss.hold_expires_at IS NOT NULL
      AND ss.hold_expires_at > now()
    ) AS is_held_by_me,
    CASE
      WHEN auth.uid() IS NOT NULL
        AND ss.state = 'held'
        AND ss.held_by = auth.uid()
        AND ss.hold_expires_at IS NOT NULL
        AND ss.hold_expires_at > now()
      THEN ss.hold_expires_at
      ELSE NULL
    END AS my_hold_expires_at
  FROM public.showtime_seats ss
  INNER JOIN public.showtimes st ON st.id = ss.showtime_id
  INNER JOIN public.halls h ON h.id = st.hall_id
  INNER JOIN public.cinemas c ON c.id = h.cinema_id
  INNER JOIN public.movies m ON m.id = st.movie_id
  INNER JOIN public.seats s ON s.id = ss.seat_id
  LEFT JOIN public.seating_sections sec ON sec.id = s.section_id
  WHERE ss.showtime_id = p_showtime_id
    AND (
      public.is_admin()
      OR (
        st.status IN ('scheduled', 'sold_out')
        AND h.status = 'active'
        AND c.status = 'active'
        AND m.status = 'published'
        AND m.cinema_available = true
      )
    )
  ORDER BY COALESCE(sec.display_order, 999), COALESCE(s.row_index, 999), s.row_label, s.seat_number;
$$;

REVOKE ALL ON FUNCTION public.get_showtime_seat_map(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_showtime_seat_map(uuid) TO anon, authenticated;

-- ============================================================================
-- SECTION 9: Atomic Seat Hold & Personal Hold-Release RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hold_seats_atomic(
  p_showtime_id uuid,
  p_showtime_seat_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_active boolean;
  v_distinct_ids uuid[];
  v_seat_count integer;
  v_existing_other_holds integer;
  v_locked_count integer;
  v_subtotal_minor bigint := 0;
  v_expires_at timestamptz;
  v_showtime RECORD;
  v_hold_ttl constant interval := interval '7 minutes';
  v_max_seats constant integer := 10;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to hold seats.' USING ERRCODE = '42501';
  END IF;

  SELECT is_active INTO v_is_active FROM public.profiles WHERE id = v_user_id;
  IF NOT COALESCE(v_is_active, false) THEN
    RAISE EXCEPTION 'Your account is currently inactive.' USING ERRCODE = '42501';
  END IF;

  IF p_showtime_seat_ids IS NULL OR array_length(p_showtime_seat_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Please select at least one seat to hold.';
  END IF;

  SELECT array_agg(DISTINCT sid ORDER BY sid)
    INTO v_distinct_ids
  FROM unnest(p_showtime_seat_ids) AS sid
  WHERE sid IS NOT NULL;

  v_seat_count := COALESCE(array_length(v_distinct_ids, 1), 0);
  IF v_seat_count < 1 THEN
    RAISE EXCEPTION 'Please select at least one valid seat.';
  END IF;
  IF v_seat_count > v_max_seats THEN
    RAISE EXCEPTION 'Maximum % seats can be held per showtime.', v_max_seats;
  END IF;

  -- Lock parent showtime row FIRST (lock order: showtimes -> showtime_seats)
  SELECT
    st.id,
    st.status,
    st.starts_at,
    COALESCE(st.currency_code, c.currency_code, 'PKR'::char(3)) AS currency_code,
    h.status AS hall_status,
    c.status AS cinema_status,
    m.status AS movie_status,
    m.cinema_available AS movie_cinema_available
    INTO v_showtime
  FROM public.showtimes st
  INNER JOIN public.halls h ON h.id = st.hall_id
  INNER JOIN public.cinemas c ON c.id = h.cinema_id
  INNER JOIN public.movies m ON m.id = st.movie_id
  WHERE st.id = p_showtime_id
  FOR SHARE OF st;

  IF NOT FOUND OR v_showtime.status <> 'scheduled' THEN
    RAISE EXCEPTION 'This showtime is no longer open for booking.';
  END IF;
  IF v_showtime.cinema_status <> 'active' OR v_showtime.hall_status <> 'active' THEN
    RAISE EXCEPTION 'This cinema or hall is currently inactive or under maintenance.';
  END IF;
  IF v_showtime.movie_status <> 'published' OR v_showtime.movie_cinema_available = false THEN
    RAISE EXCEPTION 'This title is not currently available for cinema booking.';
  END IF;
  IF v_showtime.starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot hold seats for a showtime that has already started.';
  END IF;

  -- Lazy cleanup for this showtime under lock
  PERFORM public._cleanup_expired_seat_holds_internal(p_showtime_id);

  -- Enforce per-user total active hold limit across the same showtime (prevents hold hoarding)
  SELECT count(*)
    INTO v_existing_other_holds
  FROM public.showtime_seats ss
  WHERE ss.showtime_id = p_showtime_id
    AND ss.state = 'held'
    AND ss.held_by = v_user_id
    AND ss.hold_expires_at > now()
    AND NOT (ss.id = ANY(v_distinct_ids));

  IF (v_existing_other_holds + v_seat_count) > v_max_seats THEN
    RAISE EXCEPTION 'Maximum % active held seats allowed per user on this showtime.', v_max_seats;
  END IF;

  -- Deterministic row lock order prevents deadlocks
  PERFORM ss.id
  FROM public.showtime_seats ss
  WHERE ss.showtime_id = p_showtime_id
    AND ss.id = ANY(v_distinct_ids)
  ORDER BY ss.id ASC
  FOR UPDATE;

  SELECT count(*), COALESCE(sum(COALESCE(ss.price_minor, ss.price_pkr::bigint)), 0)
    INTO v_locked_count, v_subtotal_minor
  FROM public.showtime_seats ss
  INNER JOIN public.seats s ON s.id = ss.seat_id
  WHERE ss.showtime_id = p_showtime_id
    AND ss.id = ANY(v_distinct_ids)
    AND s.is_active = true
    AND (
      ss.state = 'available'
      OR (ss.state = 'held' AND ss.held_by = v_user_id AND ss.hold_expires_at > now())
    );

  IF v_locked_count <> v_seat_count THEN
    RAISE EXCEPTION 'One or more selected seats are already held, booked, or unavailable. Please refresh the seat map.';
  END IF;

  v_expires_at := now() + v_hold_ttl;

  UPDATE public.showtime_seats
  SET state = 'held',
      held_by = v_user_id,
      hold_expires_at = v_expires_at
  WHERE showtime_id = p_showtime_id
    AND id = ANY(v_distinct_ids);

  RETURN jsonb_build_object(
    'showtime_id', p_showtime_id,
    'held_seat_ids', v_distinct_ids,
    'seat_count', v_seat_count,
    'hold_expires_at', v_expires_at,
    'currency_code', v_showtime.currency_code,
    'subtotal_minor', v_subtotal_minor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.hold_seats_atomic(uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hold_seats_atomic(uuid, uuid[]) TO authenticated;

-- Users can release ONLY their own held seats
CREATE OR REPLACE FUNCTION public.release_my_seat_holds(
  p_showtime_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_released integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_showtime_id IS NOT NULL THEN
    PERFORM ss.id
    FROM public.showtime_seats ss
    WHERE ss.showtime_id = p_showtime_id
      AND ss.held_by = v_user_id
      AND ss.state = 'held'
    ORDER BY ss.id ASC
    FOR UPDATE;

    UPDATE public.showtime_seats
    SET state = 'available',
        held_by = NULL,
        hold_expires_at = NULL
    WHERE showtime_id = p_showtime_id
      AND held_by = v_user_id
      AND state = 'held';
  ELSE
    PERFORM ss.id
    FROM public.showtime_seats ss
    WHERE ss.held_by = v_user_id
      AND ss.state = 'held'
    ORDER BY ss.id ASC
    FOR UPDATE;

    UPDATE public.showtime_seats
    SET state = 'available',
        held_by = NULL,
        hold_expires_at = NULL
    WHERE held_by = v_user_id
      AND state = 'held';
  END IF;

  GET DIAGNOSTICS v_released = ROW_COUNT;
  RETURN jsonb_build_object('released_count', v_released);
END;
$$;

REVOKE ALL ON FUNCTION public.release_my_seat_holds(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_my_seat_holds(uuid) TO authenticated;

-- ============================================================================
-- SECTION 10: Hardened generate_showtime_seats, create_booking_atomic,
--             cancel_booking_atomic & Ticket Verification RPCs
-- ============================================================================

-- Admin RPC: generate missing seats & sync available rows safely (never touches booked/held)
CREATE OR REPLACE FUNCTION public.generate_showtime_seats(p_showtime_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_showtime RECORD;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_bad_price_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;

  SELECT
    st.id,
    st.hall_id,
    COALESCE(st.currency_code, c.currency_code, 'PKR'::char(3)) AS currency_code,
    COALESCE(st.base_price_minor, st.base_price_pkr::bigint) AS base_price_minor
    INTO v_showtime
  FROM public.showtimes st
  INNER JOIN public.halls h ON h.id = st.hall_id
  INNER JOIN public.cinemas c ON c.id = h.cinema_id
  WHERE st.id = p_showtime_id
  FOR UPDATE OF st;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Showtime not found.';
  END IF;

  IF v_showtime.base_price_minor IS NULL THEN
    RAISE EXCEPTION 'Showtime base price must be set before generating seats.';
  END IF;

  -- Reject if any active seat modifier would produce a negative final ticket price
  SELECT count(*)
    INTO v_bad_price_count
  FROM public.seats s
  LEFT JOIN public.seating_sections sec ON sec.id = s.section_id
  WHERE s.hall_id = v_showtime.hall_id
    AND s.is_active = true
    AND (
      v_showtime.base_price_minor
      + COALESCE(sec.price_modifier_minor, 0)
      + COALESCE(NULLIF(s.price_modifier_minor, 0), CASE WHEN v_showtime.currency_code = 'PKR' THEN COALESCE(s.price_modifier_pkr, 0)::bigint ELSE 0 END)
    ) < 0;

  IF v_bad_price_count > 0 THEN
    RAISE EXCEPTION 'Cannot generate seats: % seat(s) have modifiers producing a negative price.', v_bad_price_count;
  END IF;

  -- Insert missing seats
  INSERT INTO public.showtime_seats (showtime_id, seat_id, currency_code, price_minor, price_pkr, state)
  SELECT
    v_showtime.id,
    s.id,
    v_showtime.currency_code,
    (
      v_showtime.base_price_minor
      + COALESCE(sec.price_modifier_minor, 0)
      + COALESCE(NULLIF(s.price_modifier_minor, 0), CASE WHEN v_showtime.currency_code = 'PKR' THEN COALESCE(s.price_modifier_pkr, 0)::bigint ELSE 0 END)
    ),
    CASE
      WHEN v_showtime.currency_code = 'PKR' THEN
        (
          v_showtime.base_price_minor
          + COALESCE(sec.price_modifier_minor, 0)
          + COALESCE(NULLIF(s.price_modifier_minor, 0), COALESCE(s.price_modifier_pkr, 0)::bigint)
        )::integer
      ELSE NULL
    END,
    CASE WHEN s.category = 'disabled' THEN 'disabled' ELSE 'available' END
  FROM public.seats s
  LEFT JOIN public.seating_sections sec ON sec.id = s.section_id
  WHERE s.hall_id = v_showtime.hall_id
    AND s.is_active = true
  ON CONFLICT (showtime_id, seat_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- Sync price/disabled changes ONLY on currently 'available' rows (never mutate booked/held)
  UPDATE public.showtime_seats ss
  SET
    currency_code = v_showtime.currency_code,
    price_minor = (
      v_showtime.base_price_minor
      + COALESCE(sec.price_modifier_minor, 0)
      + COALESCE(NULLIF(s.price_modifier_minor, 0), CASE WHEN v_showtime.currency_code = 'PKR' THEN COALESCE(s.price_modifier_pkr, 0)::bigint ELSE 0 END)
    ),
    price_pkr = CASE
      WHEN v_showtime.currency_code = 'PKR' THEN
        (
          v_showtime.base_price_minor
          + COALESCE(sec.price_modifier_minor, 0)
          + COALESCE(NULLIF(s.price_modifier_minor, 0), COALESCE(s.price_modifier_pkr, 0)::bigint)
        )::integer
      ELSE NULL
    END,
    state = CASE WHEN s.is_active = false OR s.category = 'disabled' THEN 'disabled' ELSE 'available' END
  FROM public.seats s
  LEFT JOIN public.seating_sections sec ON sec.id = s.section_id
  WHERE ss.showtime_id = p_showtime_id
    AND ss.seat_id = s.id
    AND ss.state = 'available';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_inserted + v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_showtime_seats(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_showtime_seats(uuid) TO authenticated;

-- Guard: refuse dropping legacy 3-arg create_booking_atomic if any DB object unexpectedly depends on it
DO $$
DECLARE
  v_old_oid oid;
  v_dep_count integer := 0;
BEGIN
  SELECT p.oid INTO v_old_oid
  FROM pg_proc p
  INNER JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'create_booking_atomic'
    AND pg_get_function_identity_arguments(p.oid) = 'p_showtime_id uuid, p_showtime_seat_ids uuid[], p_payment_method text';

  IF v_old_oid IS NOT NULL THEN
    SELECT count(*) INTO v_dep_count
    FROM pg_depend d
    WHERE d.refobjid = v_old_oid
      AND d.deptype IN ('n', 'i', 'a');

    IF v_dep_count > 0 THEN
      RAISE EXCEPTION 'Cannot drop legacy create_booking_atomic(uuid,uuid[],text): % dependent object(s) found.', v_dep_count;
    END IF;
  END IF;
END;
$$;

-- Explicitly drop old 3-arg signature inside transaction to eliminate overload ambiguity
DROP FUNCTION IF EXISTS public.create_booking_atomic(uuid, uuid[], text);

-- Hardened atomic booking RPC:
--   - Double-checked idempotency (before lock + after showtime lock + unique_violation handler)
--   - Strict seat ownership: EVERY seat MUST be actively held by auth.uid() & unexpired
--   - Lock order: showtimes (FOR UPDATE) -> showtime_seats (ORDER BY id ASC FOR UPDATE)
--   - NF- booking reference prefix + 192-bit opaque ticket_qr_token
--   - Auto-syncs showtimes.status = 'sold_out' when zero bookable seats remain
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_showtime_id uuid,
  p_showtime_seat_ids uuid[],
  p_payment_method text DEFAULT 'simulated_card',
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_active boolean;
  v_clean_idem_key text := NULLIF(trim(COALESCE(p_idempotency_key, '')), '');
  v_existing RECORD;
  v_distinct_ids uuid[];
  v_seat_count integer;
  v_showtime RECORD;
  v_showtime_found boolean := false;
  v_locked_count integer;
  v_subtotal_minor bigint := 0;
  v_service_fee_minor bigint := 0;
  v_total_minor bigint := 0;
  v_booking_id uuid;
  v_payment_id uuid;
  v_booking_ref text;
  v_payment_ref text;
  v_qr_token text;
  v_remaining_open integer := 0;
  v_year text := to_char(now(), 'YYYY');
BEGIN
  -- 1. Authentication & active profile guard
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to book tickets.' USING ERRCODE = '42501';
  END IF;

  SELECT is_active INTO v_is_active FROM public.profiles WHERE id = v_user_id;
  IF NOT COALESCE(v_is_active, false) THEN
    RAISE EXCEPTION 'Your account is currently inactive.' USING ERRCODE = '42501';
  END IF;

  -- 2. Input validation
  IF p_payment_method NOT IN ('simulated_card', 'simulated_easypaisa', 'simulated_jazzcash', 'simulated_bank') THEN
    RAISE EXCEPTION 'Unsupported simulated payment method.';
  END IF;

  IF p_showtime_seat_ids IS NULL OR array_length(p_showtime_seat_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Please select at least one held seat.';
  END IF;

  SELECT array_agg(DISTINCT sid ORDER BY sid)
    INTO v_distinct_ids
  FROM unnest(p_showtime_seat_ids) AS sid
  WHERE sid IS NOT NULL;

  v_seat_count := COALESCE(array_length(v_distinct_ids, 1), 0);
  IF v_seat_count < 1 THEN
    RAISE EXCEPTION 'Please select at least one valid seat.';
  END IF;
  IF v_seat_count > 10 THEN
    RAISE EXCEPTION 'Maximum 10 seats can be booked in a single transaction.';
  END IF;

  -- 3. Idempotency fast-path check (BEFORE acquiring locks)
  IF v_clean_idem_key IS NOT NULL THEN
    SELECT b.id, b.showtime_id, b.reference_code, b.currency_code,
           b.subtotal_minor, b.service_fee_minor, b.total_minor, b.ticket_qr_token,
           b.status, p.reference_code AS payment_reference,
           (SELECT count(*) FROM public.booking_seats bs WHERE bs.booking_id = b.id) AS seat_count,
           COALESCE(
             (SELECT array_agg(bs.showtime_seat_id ORDER BY bs.showtime_seat_id)
              FROM public.booking_seats bs
              WHERE bs.booking_id = b.id),
             ARRAY[]::uuid[]
           ) AS seat_ids
      INTO v_existing
    FROM public.bookings b
    LEFT JOIN public.payments p ON p.booking_id = b.id
    WHERE b.user_id = v_user_id
      AND b.idempotency_key = v_clean_idem_key
    LIMIT 1;

    IF FOUND THEN
      IF v_existing.showtime_id <> p_showtime_id OR v_existing.seat_ids IS DISTINCT FROM v_distinct_ids THEN
        RAISE EXCEPTION 'Idempotency key was already used for a different booking request.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object(
        'booking_id', v_existing.id,
        'reference_code', v_existing.reference_code,
        'payment_reference', v_existing.payment_reference,
        'ticket_qr_token', v_existing.ticket_qr_token,
        'seat_count', v_existing.seat_count,
        'currency_code', v_existing.currency_code,
        'subtotal_minor', v_existing.subtotal_minor,
        'service_fee_minor', v_existing.service_fee_minor,
        'total_minor', v_existing.total_minor,
        'is_simulated_payment', true,
        'status', v_existing.status,
        'idempotent_replay', true
      );
    END IF;
  END IF;

  -- 4. Lock parent showtime row FIRST (deadlock-free lock order: showtimes -> showtime_seats)
  SELECT
    st.id,
    st.status,
    st.starts_at,
    COALESCE(st.currency_code, c.currency_code, 'PKR'::char(3)) AS currency_code,
    h.status AS hall_status,
    c.status AS cinema_status,
    m.status AS movie_status,
    m.cinema_available AS movie_cinema_available
    INTO v_showtime
  FROM public.showtimes st
  INNER JOIN public.halls h ON h.id = st.hall_id
  INNER JOIN public.cinemas c ON c.id = h.cinema_id
  INNER JOIN public.movies m ON m.id = st.movie_id
  WHERE st.id = p_showtime_id
  FOR UPDATE OF st;

  -- Capture explicit existence flag immediately so later SELECTs cannot overwrite FOUND
  v_showtime_found := FOUND;

  -- 5. Idempotency RECHECK after acquiring the showtime lock (blocks concurrent duplicate requests)
  IF v_clean_idem_key IS NOT NULL THEN
    SELECT b.id, b.showtime_id, b.reference_code, b.currency_code,
           b.subtotal_minor, b.service_fee_minor, b.total_minor, b.ticket_qr_token,
           b.status, p.reference_code AS payment_reference,
           (SELECT count(*) FROM public.booking_seats bs WHERE bs.booking_id = b.id) AS seat_count,
           COALESCE(
             (SELECT array_agg(bs.showtime_seat_id ORDER BY bs.showtime_seat_id)
              FROM public.booking_seats bs
              WHERE bs.booking_id = b.id),
             ARRAY[]::uuid[]
           ) AS seat_ids
      INTO v_existing
    FROM public.bookings b
    LEFT JOIN public.payments p ON p.booking_id = b.id
    WHERE b.user_id = v_user_id
      AND b.idempotency_key = v_clean_idem_key
    LIMIT 1;

    IF FOUND THEN
      IF v_existing.showtime_id <> p_showtime_id OR v_existing.seat_ids IS DISTINCT FROM v_distinct_ids THEN
        RAISE EXCEPTION 'Idempotency key was already used for a different booking request.' USING ERRCODE = '22023';
      END IF;
      RETURN jsonb_build_object(
        'booking_id', v_existing.id,
        'reference_code', v_existing.reference_code,
        'payment_reference', v_existing.payment_reference,
        'ticket_qr_token', v_existing.ticket_qr_token,
        'seat_count', v_existing.seat_count,
        'currency_code', v_existing.currency_code,
        'subtotal_minor', v_existing.subtotal_minor,
        'service_fee_minor', v_existing.service_fee_minor,
        'total_minor', v_existing.total_minor,
        'is_simulated_payment', true,
        'status', v_existing.status,
        'idempotent_replay', true
      );
    END IF;
  END IF;

  IF NOT v_showtime_found OR v_showtime.status <> 'scheduled' THEN
    RAISE EXCEPTION 'This showtime is no longer open for booking.';
  END IF;
  IF v_showtime.cinema_status <> 'active' OR v_showtime.hall_status <> 'active' THEN
    RAISE EXCEPTION 'This cinema or hall is currently inactive or under maintenance.';
  END IF;
  IF v_showtime.movie_status <> 'published' OR v_showtime.movie_cinema_available = false THEN
    RAISE EXCEPTION 'Bookings are closed because this title is not published for cinema screening.';
  END IF;
  IF v_showtime.starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot book tickets for a showtime that has already started.';
  END IF;

  -- Clean expired holds for this showtime cleanly inside lock
  PERFORM public._cleanup_expired_seat_holds_internal(p_showtime_id);

  -- 6. Deterministic lock on requested seats (ORDER BY id ASC)
  PERFORM ss.id
  FROM public.showtime_seats ss
  WHERE ss.showtime_id = p_showtime_id
    AND ss.id = ANY(v_distinct_ids)
  ORDER BY ss.id ASC
  FOR UPDATE;

  -- STRICT SEAT OWNERSHIP: every seat MUST be actively held by auth.uid() and unexpired
  SELECT count(*), COALESCE(sum(COALESCE(ss.price_minor, ss.price_pkr::bigint)), 0)
    INTO v_locked_count, v_subtotal_minor
  FROM public.showtime_seats ss
  INNER JOIN public.seats s ON s.id = ss.seat_id
  WHERE ss.showtime_id = p_showtime_id
    AND ss.id = ANY(v_distinct_ids)
    AND s.is_active = true
    AND ss.state = 'held'
    AND ss.held_by = v_user_id
    AND ss.hold_expires_at IS NOT NULL
    AND ss.hold_expires_at > now();

  IF v_locked_count <> v_seat_count THEN
    RAISE EXCEPTION 'One or more seats are not actively held by your account or your hold has expired. Please re-select your seats.';
  END IF;

  -- 7. Server-authoritative totals (client prices never accepted)
  v_service_fee_minor := 0; -- configurable server-side
  v_total_minor := v_subtotal_minor + v_service_fee_minor;

  v_booking_ref := 'NF-' || v_year || '-' || upper(substring(replace(gen_random_uuid()::text, '-', '') FROM 1 FOR 6));
  v_payment_ref := 'SIM-' || v_year || '-' || upper(substring(replace(gen_random_uuid()::text, '-', '') FROM 1 FOR 8));
  v_qr_token := encode(gen_random_bytes(24), 'hex');

  -- 8. Insert booking (handle rare concurrent idempotency unique_violation cleanly)
  BEGIN
    INSERT INTO public.bookings (
      reference_code,
      user_id,
      showtime_id,
      status,
      currency_code,
      subtotal_minor,
      service_fee_minor,
      total_minor,
      subtotal_pkr,
      service_fee_pkr,
      total_pkr,
      idempotency_key,
      ticket_qr_token
    ) VALUES (
      v_booking_ref,
      v_user_id,
      p_showtime_id,
      'confirmed',
      v_showtime.currency_code,
      v_subtotal_minor,
      v_service_fee_minor,
      v_total_minor,
      CASE WHEN v_showtime.currency_code = 'PKR' THEN v_subtotal_minor::integer ELSE NULL END,
      CASE WHEN v_showtime.currency_code = 'PKR' THEN v_service_fee_minor::integer ELSE NULL END,
      CASE WHEN v_showtime.currency_code = 'PKR' THEN v_total_minor::integer ELSE NULL END,
      v_clean_idem_key,
      v_qr_token
    ) RETURNING id INTO v_booking_id;
  EXCEPTION WHEN unique_violation THEN
    IF v_clean_idem_key IS NOT NULL THEN
      SELECT b.id, b.showtime_id, b.reference_code, b.currency_code,
             b.subtotal_minor, b.service_fee_minor, b.total_minor, b.ticket_qr_token,
             b.status, p.reference_code AS payment_reference,
             (SELECT count(*) FROM public.booking_seats bs WHERE bs.booking_id = b.id) AS seat_count,
             COALESCE(
               (SELECT array_agg(bs.showtime_seat_id ORDER BY bs.showtime_seat_id)
                FROM public.booking_seats bs
                WHERE bs.booking_id = b.id),
               ARRAY[]::uuid[]
             ) AS seat_ids
        INTO v_existing
      FROM public.bookings b
      LEFT JOIN public.payments p ON p.booking_id = b.id
      WHERE b.user_id = v_user_id
        AND b.idempotency_key = v_clean_idem_key
      LIMIT 1;

      IF FOUND THEN
        IF v_existing.showtime_id <> p_showtime_id OR v_existing.seat_ids IS DISTINCT FROM v_distinct_ids THEN
          RAISE EXCEPTION 'Idempotency key was already used for a different booking request.' USING ERRCODE = '22023';
        END IF;
        RETURN jsonb_build_object(
          'booking_id', v_existing.id,
          'reference_code', v_existing.reference_code,
          'payment_reference', v_existing.payment_reference,
          'ticket_qr_token', v_existing.ticket_qr_token,
          'seat_count', v_existing.seat_count,
          'currency_code', v_existing.currency_code,
          'subtotal_minor', v_existing.subtotal_minor,
          'service_fee_minor', v_existing.service_fee_minor,
          'total_minor', v_existing.total_minor,
          'is_simulated_payment', true,
          'status', v_existing.status,
          'idempotent_replay', true
        );
      END IF;
    END IF;
    RAISE;
  END;

  -- 9. Insert booking_seats (protected by partial unique index idx_booking_seats_active_unique)
  INSERT INTO public.booking_seats (
    booking_id, showtime_seat_id, price_minor, price_pkr, is_active
  )
  SELECT
    v_booking_id,
    ss.id,
    COALESCE(ss.price_minor, ss.price_pkr::bigint),
    CASE WHEN v_showtime.currency_code = 'PKR' THEN COALESCE(ss.price_minor, ss.price_pkr::bigint)::integer ELSE NULL END,
    true
  FROM public.showtime_seats ss
  WHERE ss.showtime_id = p_showtime_id
    AND ss.id = ANY(v_distinct_ids);

  -- 10. Transition seats to booked
  UPDATE public.showtime_seats
  SET state = 'booked',
      held_by = NULL,
      hold_expires_at = NULL
  WHERE showtime_id = p_showtime_id
    AND id = ANY(v_distinct_ids);

  -- 11. Record strictly simulated payment (never implies real charge)
  INSERT INTO public.payments (
    booking_id,
    reference_code,
    currency,
    currency_code,
    amount_minor,
    amount_pkr,
    method,
    provider_mode,
    is_simulated,
    status,
    paid_at
  ) VALUES (
    v_booking_id,
    v_payment_ref,
    v_showtime.currency_code,
    v_showtime.currency_code,
    v_total_minor,
    CASE WHEN v_showtime.currency_code = 'PKR' THEN v_total_minor::integer ELSE NULL END,
    p_payment_method,
    'simulated',
    true,
    'simulated_paid',
    now()
  ) RETURNING id INTO v_payment_id;

  -- 12. Append-only audit events
  INSERT INTO public.booking_events (booking_id, actor_id, event_type, previous_status, new_status, metadata)
  VALUES (
    v_booking_id,
    v_user_id,
    'booking_confirmed',
    NULL,
    'confirmed',
    jsonb_build_object('seat_count', v_seat_count, 'currency_code', v_showtime.currency_code, 'total_minor', v_total_minor, 'simulated', true)
  );

  INSERT INTO public.payment_events (payment_id, actor_id, event_type, previous_status, new_status, metadata)
  VALUES (
    v_payment_id,
    v_user_id,
    'simulated_payment_recorded',
    NULL,
    'simulated_paid',
    jsonb_build_object('method', p_payment_method, 'currency_code', v_showtime.currency_code, 'amount_minor', v_total_minor, 'simulated', true)
  );

  -- 13. Auto-sync showtime sold_out status (only when ZERO available OR actively held seats remain)
  SELECT count(*)
    INTO v_remaining_open
  FROM public.showtime_seats ss
  WHERE ss.showtime_id = p_showtime_id
    AND ss.state IN ('available', 'held');

  IF v_remaining_open = 0 THEN
    UPDATE public.showtimes SET status = 'sold_out' WHERE id = p_showtime_id;
  END IF;

  RETURN jsonb_build_object(
    'booking_id', v_booking_id,
    'reference_code', v_booking_ref,
    'payment_reference', v_payment_ref,
    'ticket_qr_token', v_qr_token,
    'seat_count', v_seat_count,
    'currency_code', v_showtime.currency_code,
    'subtotal_minor', v_subtotal_minor,
    'service_fee_minor', v_service_fee_minor,
    'total_minor', v_total_minor,
    'is_simulated_payment', true,
    'status', 'confirmed',
    'idempotent_replay', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_atomic(uuid, uuid[], text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(uuid, uuid[], text, text) TO authenticated;

-- Hardened cancellation RPC (strict lock order: bookings -> showtimes -> showtime_seats ORDER BY id)
CREATE OR REPLACE FUNCTION public.cancel_booking_atomic(
  p_booking_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_booking RECORD;
  v_showtime RECORD;
  v_payment RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  -- Lock 1: bookings
  SELECT id, user_id, showtime_id, status
    INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found.';
  END IF;
  IF v_booking.user_id <> v_user_id AND NOT v_is_admin THEN
    RAISE EXCEPTION 'You are not allowed to cancel this booking.' USING ERRCODE = '42501';
  END IF;
  IF v_booking.status = 'cancelled' THEN
    RAISE EXCEPTION 'Booking is already cancelled.';
  END IF;
  IF v_booking.status = 'completed' AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Completed bookings cannot be cancelled.';
  END IF;

  -- Lock 2: showtimes
  SELECT id, status, starts_at
    INTO v_showtime
  FROM public.showtimes
  WHERE id = v_booking.showtime_id
  FOR UPDATE;

  IF NOT v_is_admin AND v_showtime.starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot cancel a booking after the showtime has started.';
  END IF;

  -- Lock 3: showtime_seats in deterministic ORDER BY id ASC
  PERFORM ss.id
  FROM public.showtime_seats ss
  INNER JOIN public.booking_seats bs ON bs.showtime_seat_id = ss.id
  WHERE bs.booking_id = p_booking_id
    AND bs.is_active = true
  ORDER BY ss.id ASC
  FOR UPDATE OF ss;

  UPDATE public.showtime_seats ss
  SET state = 'available',
      held_by = NULL,
      hold_expires_at = NULL
  FROM public.booking_seats bs
  WHERE bs.booking_id = p_booking_id
    AND bs.is_active = true
    AND bs.showtime_seat_id = ss.id;

  UPDATE public.booking_seats
  SET is_active = false
  WHERE booking_id = p_booking_id AND is_active = true;

  UPDATE public.bookings
  SET status = 'cancelled',
      cancelled_at = now(),
      cancellation_reason = NULLIF(trim(COALESCE(p_reason, '')), '')
  WHERE id = p_booking_id;

  INSERT INTO public.booking_events (booking_id, actor_id, event_type, previous_status, new_status, metadata)
  VALUES (
    p_booking_id,
    v_user_id,
    'booking_cancelled',
    v_booking.status,
    'cancelled',
    jsonb_build_object('reason', NULLIF(trim(COALESCE(p_reason, '')), ''), 'by_admin', v_is_admin)
  );

  FOR v_payment IN
    SELECT id, status, is_simulated
    FROM public.payments
    WHERE booking_id = p_booking_id
      AND status = 'simulated_paid'
    FOR UPDATE
  LOOP
    UPDATE public.payments
    SET status = 'refunded'
    WHERE id = v_payment.id;

    INSERT INTO public.payment_events (payment_id, actor_id, event_type, previous_status, new_status, metadata)
    VALUES (
      v_payment.id,
      v_user_id,
      'simulated_refund_recorded',
      v_payment.status,
      'refunded',
      jsonb_build_object('simulated', true, 'reason', NULLIF(trim(COALESCE(p_reason, '')), ''))
    );
  END LOOP;

  -- Reopen sold_out showtime if still in the future
  IF v_showtime.status = 'sold_out' AND v_showtime.starts_at > now() THEN
    UPDATE public.showtimes SET status = 'scheduled' WHERE id = v_showtime.id;
  END IF;

  RETURN jsonb_build_object('booking_id', p_booking_id, 'status', 'cancelled');
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_booking_atomic(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text) TO authenticated;

-- Admin-only digital ticket verification RPC
CREATE OR REPLACE FUNCTION public.verify_ticket_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := NULLIF(trim(COALESCE(p_token, '')), '');
  v_row RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;
  IF v_clean IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Missing ticket token.');
  END IF;

  SELECT
    b.id,
    b.reference_code,
    b.status,
    b.checked_in_at,
    b.currency_code,
    b.total_minor,
    st.starts_at,
    m.title AS movie_title,
    c.name AS cinema_name,
    h.name AS hall_name,
    (
      SELECT jsonb_agg(s.row_label || s.seat_number::text ORDER BY s.row_label, s.seat_number)
      FROM public.booking_seats bs
      INNER JOIN public.showtime_seats ss ON ss.id = bs.showtime_seat_id
      INNER JOIN public.seats s ON s.id = ss.seat_id
      WHERE bs.booking_id = b.id AND bs.is_active = true
    ) AS seats
    INTO v_row
  FROM public.bookings b
  INNER JOIN public.showtimes st ON st.id = b.showtime_id
  INNER JOIN public.halls h ON h.id = st.hall_id
  INNER JOIN public.cinemas c ON c.id = h.cinema_id
  INNER JOIN public.movies m ON m.id = st.movie_id
  WHERE b.ticket_qr_token = v_clean;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Ticket not found.');
  END IF;

  RETURN jsonb_build_object(
    'valid', (v_row.status = 'confirmed' AND v_row.checked_in_at IS NULL),
    'booking_id', v_row.id,
    'reference_code', v_row.reference_code,
    'status', v_row.status,
    'already_checked_in', (v_row.checked_in_at IS NOT NULL),
    'checked_in_at', v_row.checked_in_at,
    'movie_title', v_row.movie_title,
    'cinema_name', v_row.cinema_name,
    'hall_name', v_row.hall_name,
    'starts_at', v_row.starts_at,
    'seats', COALESCE(v_row.seats, '[]'::jsonb),
    'currency_code', v_row.currency_code,
    'total_minor', v_row.total_minor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_ticket_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_ticket_token(text) TO authenticated;

-- Admin-only atomic one-time ticket check-in RPC
CREATE OR REPLACE FUNCTION public.check_in_ticket(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_clean text := NULLIF(trim(COALESCE(p_token, '')), '');
  v_booking RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;
  IF v_clean IS NULL THEN
    RAISE EXCEPTION 'Missing ticket token.';
  END IF;

  SELECT b.id, b.reference_code, b.status, b.checked_in_at
    INTO v_booking
  FROM public.bookings b
  WHERE b.ticket_qr_token = v_clean
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket token not found.';
  END IF;
  IF v_booking.status <> 'confirmed' THEN
    RAISE EXCEPTION 'Ticket cannot be checked in (status: %).', v_booking.status;
  END IF;
  IF v_booking.checked_in_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ticket was already checked in at %.', v_booking.checked_in_at;
  END IF;

  UPDATE public.bookings
  SET checked_in_at = now(),
      checked_in_by = v_admin_id
  WHERE id = v_booking.id;

  INSERT INTO public.booking_events (booking_id, actor_id, event_type, previous_status, new_status, metadata)
  VALUES (
    v_booking.id,
    v_admin_id,
    'ticket_checked_in',
    v_booking.status,
    v_booking.status,
    jsonb_build_object('checked_in_by', v_admin_id)
  );

  RETURN jsonb_build_object(
    'booking_id', v_booking.id,
    'reference_code', v_booking.reference_code,
    'checked_in_at', now(),
    'status', 'checked_in'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_in_ticket(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_in_ticket(text) TO authenticated;

-- ============================================================================
-- SECTION 11: Row Level Security (Enable on All 13 New Tables + Tighten Legacy)
-- ============================================================================

ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projection_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audio_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premium_experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_projection_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_audio_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seating_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

-- Reference taxonomies: public reads active rows, admin full CRUD
DROP POLICY IF EXISTS "currencies_public_read" ON public.currencies;
CREATE POLICY "currencies_public_read" ON public.currencies FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "currencies_admin_write" ON public.currencies;
CREATE POLICY "currencies_admin_write" ON public.currencies FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "countries_public_read" ON public.countries;
CREATE POLICY "countries_public_read" ON public.countries FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "countries_admin_write" ON public.countries;
CREATE POLICY "countries_admin_write" ON public.countries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "cities_public_read" ON public.cities;
CREATE POLICY "cities_public_read" ON public.cities FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "cities_admin_write" ON public.cities;
CREATE POLICY "cities_admin_write" ON public.cities FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "venue_brands_public_read" ON public.venue_brands;
CREATE POLICY "venue_brands_public_read" ON public.venue_brands FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "venue_brands_admin_write" ON public.venue_brands;
CREATE POLICY "venue_brands_admin_write" ON public.venue_brands FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "projection_formats_public_read" ON public.projection_formats;
CREATE POLICY "projection_formats_public_read" ON public.projection_formats FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "projection_formats_admin_write" ON public.projection_formats;
CREATE POLICY "projection_formats_admin_write" ON public.projection_formats FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "audio_formats_public_read" ON public.audio_formats;
CREATE POLICY "audio_formats_public_read" ON public.audio_formats FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "audio_formats_admin_write" ON public.audio_formats;
CREATE POLICY "audio_formats_admin_write" ON public.audio_formats FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "premium_experiences_public_read" ON public.premium_experiences;
CREATE POLICY "premium_experiences_public_read" ON public.premium_experiences FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "premium_experiences_admin_write" ON public.premium_experiences;
CREATE POLICY "premium_experiences_admin_write" ON public.premium_experiences FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Hall join tables & seating_sections: require active parent hall AND active cinema
DROP POLICY IF EXISTS "hall_proj_public_read" ON public.hall_projection_formats;
CREATE POLICY "hall_proj_public_read" ON public.hall_projection_formats FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.halls h
      INNER JOIN public.cinemas c ON c.id = h.cinema_id
      WHERE h.id = hall_projection_formats.hall_id AND h.status = 'active' AND c.status = 'active'
    )
  );
DROP POLICY IF EXISTS "hall_proj_admin_write" ON public.hall_projection_formats;
CREATE POLICY "hall_proj_admin_write" ON public.hall_projection_formats FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "hall_audio_public_read" ON public.hall_audio_formats;
CREATE POLICY "hall_audio_public_read" ON public.hall_audio_formats FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.halls h
      INNER JOIN public.cinemas c ON c.id = h.cinema_id
      WHERE h.id = hall_audio_formats.hall_id AND h.status = 'active' AND c.status = 'active'
    )
  );
DROP POLICY IF EXISTS "hall_audio_admin_write" ON public.hall_audio_formats;
CREATE POLICY "hall_audio_admin_write" ON public.hall_audio_formats FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "hall_exp_public_read" ON public.hall_experiences;
CREATE POLICY "hall_exp_public_read" ON public.hall_experiences FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.halls h
      INNER JOIN public.cinemas c ON c.id = h.cinema_id
      WHERE h.id = hall_experiences.hall_id AND h.status = 'active' AND c.status = 'active'
    )
  );
DROP POLICY IF EXISTS "hall_exp_admin_write" ON public.hall_experiences;
CREATE POLICY "hall_exp_admin_write" ON public.hall_experiences FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "seating_sections_public_read" ON public.seating_sections;
CREATE POLICY "seating_sections_public_read" ON public.seating_sections FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.halls h
        INNER JOIN public.cinemas c ON c.id = h.cinema_id
        WHERE h.id = seating_sections.hall_id AND h.status = 'active' AND c.status = 'active'
      )
    )
  );
DROP POLICY IF EXISTS "seating_sections_admin_write" ON public.seating_sections;
CREATE POLICY "seating_sections_admin_write" ON public.seating_sections FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Event audit tables: owner/admin SELECT only; zero direct client writes (RPCs write internally)
DROP POLICY IF EXISTS "booking_events_select_own_or_admin" ON public.booking_events;
CREATE POLICY "booking_events_select_own_or_admin" ON public.booking_events FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_events.booking_id AND b.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "payment_events_select_own_or_admin" ON public.payment_events;
CREATE POLICY "payment_events_select_own_or_admin" ON public.payment_events FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.payments p
      INNER JOIN public.bookings b ON b.id = p.booking_id
      WHERE p.id = payment_events.payment_id AND b.user_id = auth.uid()
    )
  );

-- CRITICAL SECURITY FIX: remove public SELECT on raw showtime_seats (eliminates held_by leak)
DROP POLICY IF EXISTS "showtime_seats_public_read" ON public.showtime_seats;

-- CRITICAL INTEGRITY FIX: tighten halls_public_read to require active parent cinema
DROP POLICY IF EXISTS "halls_public_read" ON public.halls;
CREATE POLICY "halls_public_read" ON public.halls FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      status = 'active'
      AND EXISTS (
        SELECT 1 FROM public.cinemas c
        WHERE c.id = halls.cinema_id AND c.status = 'active'
      )
    )
  );

-- CRITICAL INTEGRITY FIX: tighten seats_public_read to require active parent hall & cinema
DROP POLICY IF EXISTS "seats_public_read" ON public.seats;
CREATE POLICY "seats_public_read" ON public.seats FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.halls h
        INNER JOIN public.cinemas c ON c.id = h.cinema_id
        WHERE h.id = seats.hall_id AND h.status = 'active' AND c.status = 'active'
      )
    )
  );

-- CRITICAL INTEGRITY FIX: tighten showtimes_public_read to require active parent hall & cinema
DROP POLICY IF EXISTS "showtimes_public_read" ON public.showtimes;
CREATE POLICY "showtimes_public_read" ON public.showtimes FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      status IN ('scheduled', 'sold_out')
      AND EXISTS (
        SELECT 1
        FROM public.movies m
        INNER JOIN public.halls h ON h.id = showtimes.hall_id
        INNER JOIN public.cinemas c ON c.id = h.cinema_id
        WHERE m.id = showtimes.movie_id
          AND m.status = 'published'
          AND m.cinema_available = true
          AND h.status = 'active'
          AND c.status = 'active'
      )
    )
  );

-- ============================================================================
-- SECTION 12: Core Non-Demo Reference Taxonomies (Safe & Idempotent)
-- Demo venues/brands/cities belong strictly in supabase/seed_venues_demo.sql
-- (currencies already seeded immediately in Section 1 before FK creation)
-- ============================================================================

INSERT INTO public.projection_formats (code, name, description, display_order) VALUES
  ('2d', '2D', 'Standard digital 2D projection', 1),
  ('3d', '3D', 'Stereoscopic 3D projection', 2),
  ('imax', 'IMAX', 'Large-format high-resolution IMAX projection', 3),
  ('4dx', '4DX', 'Motion seats and environmental effects', 4),
  ('screenx', 'ScreenX', '270-degree multi-projection panoramic format', 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.audio_formats (code, name, description, display_order) VALUES
  ('standard', 'Standard Audio', 'Standard surround cinema audio', 1),
  ('dolby-atmos', 'Dolby Atmos', 'Object-based 3D spatial cinema sound', 2),
  ('dts-x', 'DTS:X', 'Multi-dimensional immersive audio format', 3),
  ('imax-enhanced', 'IMAX Audio', 'Custom multi-channel IMAX sound system', 4)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.premium_experiences (code, name, description, accent_color, display_order) VALUES
  ('standard', 'Standard', 'Classic tiered auditorium seating', '#2563eb', 1),
  ('gold-class', 'Gold Class', 'Luxury lounge seating with in-seat service', '#d4af37', 2),
  ('vip-recliner', 'VIP Recliner', 'Power leather recliners with extra legroom', '#f59e0b', 3),
  ('private-suite', 'Private Suite', 'Elevated box seating with private divider', '#c2410c', 4),
  ('directors-cut', 'Director''s Cut', 'Boutique intimate screening lounge', '#e50914', 5)
ON CONFLICT (code) DO NOTHING;

COMMIT;

-- ============================================================================
-- POST-MIGRATION READ-ONLY VERIFICATION QUERIES (run separately after COMMIT)
-- ============================================================================
-- 1. Confirm RLS enabled on all public tables (expect 34 rows, all true):
--    SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
-- 2. Confirm ZERO overloaded create_booking_atomic signatures (expect 1 row):
--    SELECT proname, pg_get_function_identity_arguments(oid) FROM pg_proc
--    WHERE pronamespace = 'public'::regnamespace AND proname = 'create_booking_atomic';
-- 3. Confirm raw showtime_seats_public_read policy is gone:
--    SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'showtime_seats';
-- 4. Confirm composite FK exists:
--    SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
--    WHERE conrelid = 'public.cinemas'::regclass AND conname = 'cinemas_city_country_fk';
