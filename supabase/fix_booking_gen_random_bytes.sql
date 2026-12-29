-- ============================================================================
-- NETFLIX — INSTANT FIX: gen_random_bytes(integer) IN create_booking_atomic()
-- ============================================================================
-- Cause: In Supabase, pgcrypto lives in the `extensions` schema, while
--        create_booking_atomic() was created with `SET search_path = public`.
-- Fix:   Ensure pgcrypto is available in `extensions` and add `extensions`
--        to create_booking_atomic()'s search_path. Zero data touched!
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER FUNCTION public.create_booking_atomic(uuid, uuid[], text, text)
  SET search_path = public, extensions;
