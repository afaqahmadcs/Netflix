# CineVerse — Supabase Backend Setup & Migration Guide

CineVerse uses **Supabase** (PostgreSQL + Auth + Row Level Security + Storage + atomic RPC functions) with **PKR (Rs)** pricing.

> **Security Rule:** Never paste real API keys, database passwords, or `service_role` keys into chat, source code, or GitHub. Frontend code uses **only** `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY`.

---

## 1. Create a Supabase Project

1. Sign in at [supabase.com](https://supabase.com) and create a new project.
2. Under **Project Settings → API**, copy:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **anon public key**

---

## 2. Configure Local Environment Variables

Create `D:\CineVerse\.env.local` (already ignored by `.gitignore`):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_APP_CURRENCY=PKR
```

Never add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` or any `VITE_*` variable.

---

## 3. Run SQL Migrations in Exact Order

Using **Supabase Dashboard → SQL Editor** (or the Supabase CLI `supabase db push`), execute:

1. `supabase/migrations/001_initial_schema.sql` — Extensions (`pgcrypto`, `btree_gist`), 17 normalized tables, constraints, showtime overlap exclusion constraint, active-seat double-booking unique index, indexes, `updated_at` and `handle_new_user()` triggers.
2. `supabase/migrations/002_rls_and_auth.sql` — `public.is_admin()` helper, privilege-escalation guard, review moderation guard, RLS enabled on all 17 tables, least-privilege customer/public/admin policies.
3. `supabase/migrations/003_booking_rpc_and_triggers.sql` — Showtime movie-status trigger, `generate_showtime_seats()`, `release_expired_seat_holds()`, `create_booking_atomic()`, `cancel_booking_atomic()`, and admin-only `get_admin_dashboard_metrics()`.
4. `supabase/migrations/004_storage_buckets.sql` — Buckets (`movie-artwork`, `cast-images`, `cinema-images`, `avatars`) with JPEG/PNG/WebP MIME restrictions and strict `storage.objects` RLS policies.

Optional reference taxonomy (**zero fake customers or bookings**):

5. `supabase/seed_reference.sql` — Standard genres & OTT providers.

---

## 4. Promote the Single MVP Administrator

1. Register your administrator account normally through the CineVerse app (or Supabase Auth → Users).
2. In **Supabase SQL Editor**, run once (replacing with your own admin email privately):

```sql
UPDATE public.profiles
SET role_id = (SELECT id FROM public.roles WHERE name = 'admin')
WHERE id = (SELECT id FROM auth.users WHERE email = 'YOUR_ADMIN_EMAIL_HERE');
```

3. Verify inside SQL Editor:

```sql
SELECT p.id, r.name AS role, p.is_active
FROM public.profiles p
JOIN public.roles r ON r.id = p.role_id;
```

---

## 5. Verification Checklist

- Run in SQL Editor:
  ```sql
  SELECT tablename, rowsecurity
  FROM pg_tables
  WHERE schemaname = 'public'
  ORDER BY tablename;
  ```
  Confirm `rowsecurity = true` for all **17** tables.
- Verify storage buckets:
  ```sql
  SELECT id, public, file_size_limit, allowed_mime_types
  FROM storage.buckets;
  ```
- Test client connectivity from the app via `checkSupabaseConnection()` in `src/lib/supabaseClient.js`.
