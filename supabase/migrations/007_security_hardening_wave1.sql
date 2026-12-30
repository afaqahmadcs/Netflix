-- ============================================================================
-- NETFLIX / CINEVERSE — Migration 007 (DRAFT — REVIEW ONLY)
-- Wave 1 Security Hardening: Function EXECUTE & Table Privilege Least-Privilege
-- ============================================================================
-- Project Ref:  nbwwfmgvjpfemqcsfopu (PostgreSQL 17.12.0.012)
-- Status:       DRAFT FOR INDEPENDENT REVIEW — DO NOT EXECUTE AUTOMATICALLY
--
-- Scope (Strictly Wave 1):
--   A. Revoke excessive EXECUTE privileges on SECURITY DEFINER trigger
--      functions (from PUBLIC, anon, authenticated) and non-public RPCs
--      (from PUBLIC, anon) using exact verified signatures.
--   B. Revoke TRUNCATE, TRIGGER, REFERENCES, MAINTAIN from anon & authenticated
--      and INSERT, UPDATE, DELETE from anon on the 34 verified public base tables.
--
-- Explicitly PRESERVED (Unchanged):
--   - public.get_showtime_seat_map(uuid)        -> anon, authenticated, service_role
--   - public.is_admin()                         -> anon, authenticated, service_role
--   - public.get_admin_dashboard_metrics()      -> authenticated, service_role
--   - Customer / admin RPCs listed in A2        -> authenticated, service_role
--   - _cleanup_expired_seat_holds_internal(uuid)-> service_role only
--   - Table SELECT privileges                   -> anon, authenticated, service_role
--   - Table INSERT, UPDATE, DELETE              -> authenticated, service_role
--   - All postgres & service_role privileges
--   - All function bodies, owners, search_path, SECURITY DEFINER flags
--   - All RLS policies, triggers, constraints, extensions, and storage policies
--
-- Notes:
--   - Uses explicit table names (34 live public base tables only) — never
--     touches views, system schemas, or future unrelated tables.
--   - No CASCADE is used anywhere.
--   - PostgreSQL 17+ MAINTAIN privilege revocation matches live ACL `arwdDxtm`.
--     (If run on PG < 17, MAINTAIN must be omitted.)
--   - Idempotent: REVOKE on an already-revoked privilege succeeds as a no-op.
--   - Transactional: wrapped in BEGIN / COMMIT.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SCOPE A1: Trigger-Only SECURITY DEFINER Functions
-- Revoke EXECUTE from PUBLIC, anon, and authenticated.
-- Verified Phase 2C live ACL for all 3 functions:
--   {=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- Because service_role holds an EXPLICIT grant (`service_role=X/postgres`),
-- revoking from PUBLIC, anon, and authenticated preserves postgres and
-- service_role EXECUTE access with NO extra GRANT statements needed.
-- Triggers execute as the function owner (postgres) regardless of caller
-- EXECUTE grants, so revoking removes /rest/v1/rpc/* exposure without
-- affecting auth signup, profile guards, or review moderation triggers.
-- ============================================================================

REVOKE EXECUTE ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation()
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.enforce_review_moderation_on_write()
  FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- SCOPE A2: Non-Public SECURITY DEFINER RPCs
-- Revoke EXECUTE from PUBLIC and anon while preserving authenticated and
-- service_role access. Internal auth.uid() / is_admin() checks remain intact.
-- ============================================================================

-- Customer booking & seat-hold RPCs (authenticated users only)
REVOKE EXECUTE ON FUNCTION public.hold_seats_atomic(uuid, uuid[])
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.release_my_seat_holds(uuid)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.create_booking_atomic(uuid, uuid[], text, text)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text)
  FROM PUBLIC, anon;

-- Admin / ticket-scanner RPCs (authenticated + internal is_admin() check)
REVOKE EXECUTE ON FUNCTION public.generate_showtime_seats(uuid)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.release_expired_seat_holds()
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.verify_ticket_token(text)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.check_in_ticket(text)
  FROM PUBLIC, anon;

-- Intentionally UNCHANGED RPCs (verified in Phase 2C audit):
--   public.get_showtime_seat_map(uuid)              -> anon, authenticated, service_role
--   public.is_admin()                               -> anon, authenticated, service_role
--   public.get_admin_dashboard_metrics()            -> authenticated, service_role (already no anon)
--   public._cleanup_expired_seat_holds_internal(uuid) -> service_role only (already locked down)

-- ============================================================================
-- SCOPE B: Explicit Base-Table Privilege Hardening (All 34 public base tables)
--   1. Revoke TRUNCATE, TRIGGER, REFERENCES, MAINTAIN from anon & authenticated.
--      (RLS does not govern these non-DML privileges.)
--   2. Revoke INSERT, UPDATE, DELETE from anon.
--      (Zero anonymous write policies exist; prevents accidental future exposure.)
--   3. Preserve SELECT for anon & authenticated.
--   4. Preserve INSERT, UPDATE, DELETE for authenticated (deferred to Wave 2).
--   5. Preserve all privileges for postgres & service_role.
-- ============================================================================

REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE
  public.audio_formats,
  public.booking_events,
  public.booking_seats,
  public.bookings,
  public.cinemas,
  public.cities,
  public.countries,
  public.currencies,
  public.genres,
  public.hall_audio_formats,
  public.hall_experiences,
  public.hall_projection_formats,
  public.halls,
  public.industries,
  public.movie_genres,
  public.movie_ott_availability,
  public.movies,
  public.ott_providers,
  public.payment_events,
  public.payments,
  public.premium_experiences,
  public.profiles,
  public.projection_formats,
  public.reviews,
  public.roles,
  public.seating_sections,
  public.seats,
  public.showtime_seats,
  public.showtimes,
  public.title_likes,
  public.trailer_history,
  public.trailers,
  public.venue_brands,
  public.watchlist
  FROM anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.audio_formats,
  public.booking_events,
  public.booking_seats,
  public.bookings,
  public.cinemas,
  public.cities,
  public.countries,
  public.currencies,
  public.genres,
  public.hall_audio_formats,
  public.hall_experiences,
  public.hall_projection_formats,
  public.halls,
  public.industries,
  public.movie_genres,
  public.movie_ott_availability,
  public.movies,
  public.ott_providers,
  public.payment_events,
  public.payments,
  public.premium_experiences,
  public.profiles,
  public.projection_formats,
  public.reviews,
  public.roles,
  public.seating_sections,
  public.seats,
  public.showtime_seats,
  public.showtimes,
  public.title_likes,
  public.trailer_history,
  public.trailers,
  public.venue_brands,
  public.watchlist
  FROM anon;

COMMIT;

-- ============================================================================
-- POST-MIGRATION VERIFICATION QUERIES (READ-ONLY — RUN MANUALLY AFTER APPLY)
-- ============================================================================
--
-- 1. Verify SECURITY DEFINER function EXECUTE privileges across all 15 functions:
--    Uses aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) with grantee = 0
--    for explicit PostgreSQL 17 PUBLIC ACL inspection (plus separate effective checks
--    for anon, authenticated, and service_role).
-- SELECT
--   p.proname AS function_name,
--   pg_get_function_identity_arguments(p.oid) AS identity_args,
--   COALESCE(
--     (
--       SELECT bool_or(a.grantee = 0::oid AND a.privilege_type = 'EXECUTE')
--       FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS a
--     ),
--     false
--   ) AS pub_exec,
--   has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
--   has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
--   has_function_privilege('service_role', p.oid, 'EXECUTE') AS sr_exec,
--   p.proacl::text AS raw_acl
-- FROM pg_proc p
-- JOIN pg_namespace n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'public' AND p.prosecdef = true
-- ORDER BY p.proname;
--
-- Expected:
--   - handle_new_user, prevent_profile_privilege_escalation, enforce_review_moderation_on_write:
--       pub_exec=false, anon_exec=false, auth_exec=false, sr_exec=true
--       raw_acl={postgres=X/postgres,service_role=X/postgres}
--   - _cleanup_expired_seat_holds_internal:
--       pub_exec=false, anon_exec=false, auth_exec=false, sr_exec=true
--       raw_acl={postgres=X/postgres,service_role=X/postgres}
--   - hold_seats_atomic, release_my_seat_holds, create_booking_atomic, cancel_booking_atomic,
--     generate_showtime_seats, release_expired_seat_holds, verify_ticket_token,
--     check_in_ticket:
--       pub_exec=false, anon_exec=false, auth_exec=true, sr_exec=true
--       raw_acl={postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--   - get_admin_dashboard_metrics:
--       pub_exec=false, anon_exec=false, auth_exec=true, sr_exec=true
--       raw_acl={postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--   - get_showtime_seat_map, is_admin:
--       pub_exec=false, anon_exec=true, auth_exec=true, sr_exec=true
--       raw_acl={postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--
-- 2. Verify table privileges across all 34 public base tables:
-- SELECT
--   c.relname AS table_name,
--   has_table_privilege('anon', c.oid, 'SELECT') AS anon_sel,
--   has_table_privilege('anon', c.oid, 'INSERT') AS anon_ins,
--   has_table_privilege('anon', c.oid, 'UPDATE') AS anon_upd,
--   has_table_privilege('anon', c.oid, 'DELETE') AS anon_del,
--   has_table_privilege('anon', c.oid, 'TRUNCATE') AS anon_trn,
--   has_table_privilege('anon', c.oid, 'REFERENCES') AS anon_ref,
--   has_table_privilege('anon', c.oid, 'TRIGGER') AS anon_trg,
--   has_table_privilege('anon', c.oid, 'MAINTAIN') AS anon_mnt,
--   has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_sel,
--   has_table_privilege('authenticated', c.oid, 'INSERT') AS auth_ins,
--   has_table_privilege('authenticated', c.oid, 'UPDATE') AS auth_upd,
--   has_table_privilege('authenticated', c.oid, 'DELETE') AS auth_del,
--   has_table_privilege('authenticated', c.oid, 'TRUNCATE') AS auth_trn,
--   has_table_privilege('authenticated', c.oid, 'REFERENCES') AS auth_ref,
--   has_table_privilege('authenticated', c.oid, 'TRIGGER') AS auth_trg,
--   has_table_privilege('authenticated', c.oid, 'MAINTAIN') AS auth_mnt,
--   has_table_privilege('service_role', c.oid, 'SELECT') AS sr_sel,
--   has_table_privilege('service_role', c.oid, 'INSERT') AS sr_ins,
--   has_table_privilege('service_role', c.oid, 'UPDATE') AS sr_upd,
--   has_table_privilege('service_role', c.oid, 'DELETE') AS sr_del,
--   has_table_privilege('service_role', c.oid, 'TRUNCATE') AS sr_trn
-- FROM pg_class c
-- JOIN pg_namespace n ON n.oid = c.relnamespace
-- WHERE n.nspname = 'public' AND c.relkind = 'r'
-- ORDER BY c.relname;
--
-- Expected on all 34 tables:
--   - anon:          sel=true; ins/upd/del/trn/ref/trg/mnt = false
--   - authenticated: sel/ins/upd/del = true; trn/ref/trg/mnt = false
--   - service_role:  sel/ins/upd/del/trn = true (unchanged)
--
-- 3. Verify service_role & postgres ACL strings and table count (= 34):
-- SELECT count(*) AS public_base_tables
-- FROM pg_class c
-- JOIN pg_namespace n ON n.oid = c.relnamespace
-- WHERE n.nspname = 'public' AND c.relkind = 'r';
--
-- 4. Verify protected triggers remain enabled after migration:
-- SELECT c.relname AS table_name, t.tgname, t.tgenabled
-- FROM pg_trigger t
-- JOIN pg_class c ON c.oid = t.tgrelid
-- JOIN pg_namespace n ON n.oid = c.relnamespace
-- WHERE n.nspname = 'public'
--   AND t.tgname IN (
--     'trg_profiles_no_escalation',
--     'trg_reviews_moderation_guard',
--     'trg_booking_events_immutable',
--     'trg_payment_events_immutable'
--   )
-- ORDER BY c.relname, t.tgname;
--
-- ============================================================================
-- ROLLBACK REFERENCE (MANUAL — COMMENTED OUT — GROUNDED IN PHASE 2C SNAPSHOT)
-- ============================================================================
-- IMPORTANT PREREQUISITE:
--   Before executing Wave 1, capture a FRESH read-only pre-migration ACL
--   snapshot of pg_proc.proacl (15 SECURITY DEFINER functions) and
--   pg_class.relacl (34 public base tables) in case any grant changed after
--   the Phase 2C audit (2026-12-29). Restore from that fresh snapshot rather
--   than assuming historical ACLs stayed static.
--
-- Based strictly on the Phase 2C live snapshot (2026-12-29):
--
-- A1. Trigger functions — original ACL was:
--     {=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--     (postgres and service_role remain explicit and untouched.)
--   GRANT EXECUTE ON FUNCTION public.handle_new_user()
--     TO PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation()
--     TO PUBLIC, anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.enforce_review_moderation_on_write()
--     TO PUBLIC, anon, authenticated;
--
-- A2. 8 non-public RPCs — original ACL was:
--     {postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--     (Note: PUBLIC did NOT hold EXECUTE on these 8 RPCs in Phase 2C, so do NOT
--     grant to PUBLIC during rollback — restore anon only.)
--   GRANT EXECUTE ON FUNCTION public.hold_seats_atomic(uuid, uuid[]) TO anon;
--   GRANT EXECUTE ON FUNCTION public.release_my_seat_holds(uuid) TO anon;
--   GRANT EXECUTE ON FUNCTION public.create_booking_atomic(uuid, uuid[], text, text) TO anon;
--   GRANT EXECUTE ON FUNCTION public.cancel_booking_atomic(uuid, text) TO anon;
--   GRANT EXECUTE ON FUNCTION public.generate_showtime_seats(uuid) TO anon;
--   GRANT EXECUTE ON FUNCTION public.release_expired_seat_holds() TO anon;
--   GRANT EXECUTE ON FUNCTION public.verify_ticket_token(text) TO anon;
--   GRANT EXECUTE ON FUNCTION public.check_in_ticket(text) TO anon;
--
-- A3. Unchanged RPCs (no rollback needed):
--     get_showtime_seat_map(uuid), is_admin(), get_admin_dashboard_metrics(),
--     _cleanup_expired_seat_holds_internal(uuid).
--
-- B. 34 public base tables — original ACL on all 34 tables was:
--    {postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}
--    (postgres and service_role remain untouched; PUBLIC had no grants.)
--   GRANT TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE
--     public.audio_formats, public.booking_events, public.booking_seats, public.bookings,
--     public.cinemas, public.cities, public.countries, public.currencies, public.genres,
--     public.hall_audio_formats, public.hall_experiences, public.hall_projection_formats,
--     public.halls, public.industries, public.movie_genres, public.movie_ott_availability,
--     public.movies, public.ott_providers, public.payment_events, public.payments,
--     public.premium_experiences, public.profiles, public.projection_formats, public.reviews,
--     public.roles, public.seating_sections, public.seats, public.showtime_seats,
--     public.showtimes, public.title_likes, public.trailer_history, public.trailers,
--     public.venue_brands, public.watchlist
--     TO anon, authenticated;
--   GRANT INSERT, UPDATE, DELETE ON TABLE
--     public.audio_formats, public.booking_events, public.booking_seats, public.bookings,
--     public.cinemas, public.cities, public.countries, public.currencies, public.genres,
--     public.hall_audio_formats, public.hall_experiences, public.hall_projection_formats,
--     public.halls, public.industries, public.movie_genres, public.movie_ott_availability,
--     public.movies, public.ott_providers, public.payment_events, public.payments,
--     public.premium_experiences, public.profiles, public.projection_formats, public.reviews,
--     public.roles, public.seating_sections, public.seats, public.showtime_seats,
--     public.showtimes, public.title_likes, public.trailer_history, public.trailers,
--     public.venue_brands, public.watchlist
--     TO anon;
-- ============================================================================
