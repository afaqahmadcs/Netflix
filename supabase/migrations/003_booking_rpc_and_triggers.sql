-- ============================================================================
-- CineVerse — Migration 003: Integrity Triggers & Atomic Booking RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Prevent scheduling showtimes for unpublished or unavailable movies
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_showtime_movie_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_movie RECORD;
BEGIN
  IF NEW.status IN ('scheduled', 'sold_out') THEN
    SELECT status, cinema_available
      INTO v_movie
    FROM public.movies
    WHERE id = NEW.movie_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Movie not found for showtime.';
    END IF;

    IF v_movie.status <> 'published' OR v_movie.cinema_available = false THEN
      RAISE EXCEPTION 'Showtimes can only be scheduled for published, cinema-available movies.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_showtimes_validate_movie ON public.showtimes;
CREATE TRIGGER trg_showtimes_validate_movie
  BEFORE INSERT OR UPDATE ON public.showtimes
  FOR EACH ROW EXECUTE FUNCTION public.validate_showtime_movie_status();

-- ----------------------------------------------------------------------------
-- Admin RPC: Populate showtime_seats from a hall's configured seats
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_showtime_seats(p_showtime_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_showtime RECORD;
  v_inserted integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;

  SELECT id, hall_id, base_price_pkr
    INTO v_showtime
  FROM public.showtimes
  WHERE id = p_showtime_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Showtime not found.';
  END IF;

  INSERT INTO public.showtime_seats (showtime_id, seat_id, price_pkr, state)
  SELECT
    v_showtime.id,
    s.id,
    v_showtime.base_price_pkr + s.price_modifier_pkr,
    CASE WHEN s.category = 'disabled' THEN 'disabled' ELSE 'available' END
  FROM public.seats s
  WHERE s.hall_id = v_showtime.hall_id
    AND s.is_active = true
  ON CONFLICT (showtime_id, seat_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_showtime_seats(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_showtime_seats(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- Utility RPC: Release expired temporary seat holds (admin or cron)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.release_expired_seat_holds()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_released integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.showtime_seats
  SET state = 'available',
      held_by = NULL,
      hold_expires_at = NULL
  WHERE state = 'held'
    AND hold_expires_at IS NOT NULL
    AND hold_expires_at < now();

  GET DIAGNOSTICS v_released = ROW_COUNT;
  RETURN v_released;
END;
$$;

REVOKE ALL ON FUNCTION public.release_expired_seat_holds() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_expired_seat_holds() TO authenticated;

-- ----------------------------------------------------------------------------
-- Customer RPC: Atomic, double-booking-proof seat reservation (MVP Simulated Pay)
-- Recalculates ALL totals strictly on the server; never trusts client amounts.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_showtime_id uuid,
  p_showtime_seat_ids uuid[],
  p_payment_method text DEFAULT 'simulated_card'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_is_active boolean;
  v_showtime RECORD;
  v_seat_count integer;
  v_locked_count integer;
  v_subtotal integer := 0;
  v_service_fee integer := 0;
  v_total integer := 0;
  v_booking_id uuid;
  v_booking_ref text;
  v_payment_ref text;
  v_year text := to_char(now(), 'YYYY');
BEGIN
  -- 1. Require authenticated, active customer (guest booking not permitted)
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to book tickets.' USING ERRCODE = '42501';
  END IF;

  SELECT is_active INTO v_is_active FROM public.profiles WHERE id = v_user_id;
  IF NOT COALESCE(v_is_active, false) THEN
    RAISE EXCEPTION 'Your account is currently inactive.' USING ERRCODE = '42501';
  END IF;

  -- 2. Validate inputs
  IF p_showtime_seat_ids IS NULL OR array_length(p_showtime_seat_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Please select at least one seat.';
  END IF;

  SELECT count(DISTINCT sid) INTO v_seat_count FROM unnest(p_showtime_seat_ids) AS sid;
  IF v_seat_count > 10 THEN
    RAISE EXCEPTION 'Maximum 10 seats can be booked in a single transaction.';
  END IF;

  IF p_payment_method NOT IN ('simulated_card', 'simulated_easypaisa', 'simulated_jazzcash', 'simulated_bank') THEN
    RAISE EXCEPTION 'Unsupported simulated payment method.';
  END IF;

  -- 3. Validate showtime is open, upcoming, and parent movie is published & cinema-enabled
  SELECT
    s.id,
    s.status,
    s.starts_at,
    m.status AS movie_status,
    m.cinema_available AS movie_cinema_available
    INTO v_showtime
  FROM public.showtimes s
  INNER JOIN public.movies m ON m.id = s.movie_id
  WHERE s.id = p_showtime_id;

  IF NOT FOUND OR v_showtime.status <> 'scheduled' THEN
    RAISE EXCEPTION 'This showtime is no longer open for booking.';
  END IF;

  IF v_showtime.movie_status <> 'published' OR v_showtime.movie_cinema_available = false THEN
    RAISE EXCEPTION 'Bookings are closed because this movie is not published for cinema screening.';
  END IF;

  IF v_showtime.starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot book tickets for a showtime that has already started.';
  END IF;

  -- 4. Lock requested seats atomically in deterministic order (prevents deadlocks & double-booking)
  PERFORM id
  FROM public.showtime_seats
  WHERE showtime_id = p_showtime_id
    AND id = ANY(p_showtime_seat_ids)
  ORDER BY id
  FOR UPDATE;

  SELECT count(*), COALESCE(sum(price_pkr), 0)
    INTO v_locked_count, v_subtotal
  FROM public.showtime_seats
  WHERE showtime_id = p_showtime_id
    AND id = ANY(p_showtime_seat_ids)
    AND (
      state = 'available'
      OR (state = 'held' AND held_by = v_user_id AND (hold_expires_at IS NULL OR hold_expires_at > now()))
      OR (state = 'held' AND hold_expires_at IS NOT NULL AND hold_expires_at <= now())
    );

  IF v_locked_count <> v_seat_count THEN
    RAISE EXCEPTION 'One or more selected seats are no longer available. Please choose different seats.';
  END IF;

  -- 5. Server-side PKR fee & total calculation
  v_service_fee := 0;
  v_total := v_subtotal + v_service_fee;

  v_booking_ref := 'CV-' || v_year || '-' || upper(substring(replace(gen_random_uuid()::text, '-', '') FROM 1 FOR 6));
  v_payment_ref := 'SIM-' || v_year || '-' || upper(substring(replace(gen_random_uuid()::text, '-', '') FROM 1 FOR 8));

  -- 6. Insert booking
  INSERT INTO public.bookings (
    reference_code, user_id, showtime_id, status, subtotal_pkr, service_fee_pkr, total_pkr
  ) VALUES (
    v_booking_ref, v_user_id, p_showtime_id, 'confirmed', v_subtotal, v_service_fee, v_total
  ) RETURNING id INTO v_booking_id;

  -- 7. Insert booking_seats (protected by partial unique index idx_booking_seats_active_unique)
  INSERT INTO public.booking_seats (booking_id, showtime_seat_id, price_pkr, is_active)
  SELECT v_booking_id, ss.id, ss.price_pkr, true
  FROM public.showtime_seats ss
  WHERE ss.showtime_id = p_showtime_id
    AND ss.id = ANY(p_showtime_seat_ids);

  -- 8. Mark seats booked
  UPDATE public.showtime_seats
  SET state = 'booked',
      held_by = NULL,
      hold_expires_at = NULL
  WHERE showtime_id = p_showtime_id
    AND id = ANY(p_showtime_seat_ids);

  -- 9. Record simulated payment clearly labeled as MVP simulation
  INSERT INTO public.payments (
    booking_id, reference_code, amount_pkr, currency, method, is_simulated, status, paid_at
  ) VALUES (
    v_booking_id, v_payment_ref, v_total, 'PKR', p_payment_method, true, 'simulated_paid', now()
  );

  RETURN jsonb_build_object(
    'booking_id', v_booking_id,
    'reference_code', v_booking_ref,
    'payment_reference', v_payment_ref,
    'seat_count', v_seat_count,
    'total_pkr', v_total,
    'currency', 'PKR',
    'is_simulated_payment', true,
    'status', 'confirmed'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_atomic(uuid, uuid[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(uuid, uuid[], text) TO authenticated;

-- ----------------------------------------------------------------------------
-- Customer/Admin RPC: Cancel booking atomically & free seats cleanly
-- ----------------------------------------------------------------------------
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
  v_starts_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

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

  SELECT starts_at INTO v_starts_at FROM public.showtimes WHERE id = v_booking.showtime_id;
  IF NOT v_is_admin AND v_starts_at <= now() THEN
    RAISE EXCEPTION 'Cannot cancel a booking after the showtime has started.';
  END IF;

  -- Free linked seats so they can be booked again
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
      cancellation_reason = NULLIF(TRIM(COALESCE(p_reason, '')), '')
  WHERE id = p_booking_id;

  UPDATE public.payments
  SET status = 'refunded'
  WHERE booking_id = p_booking_id
    AND status = 'simulated_paid';

  RETURN jsonb_build_object(
    'booking_id', p_booking_id,
    'status', 'cancelled'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_booking_atomic(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- Admin RPC: Real-data dashboard aggregates (strictly admin-only)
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
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_metrics() TO authenticated;
