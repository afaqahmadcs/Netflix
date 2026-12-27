# CineVerse Cinema

**Discover. Watch Trailers. Manage Experiences.**

CineVerse Cinema is a full-stack entertainment discovery and cinema management platform built with **React 18**, **Vite 6**, **Tailwind CSS v3.4**, and **Supabase** (PostgreSQL, Auth, Row Level Security, and Storage). Users browse movies, web series, TV shows, anime, documentaries, and international titles with embedded YouTube trailers, personalized profiles, and account controls — while administrators manage the catalog and monitor platform health through a server-protected Admin Console.

---

## Key Features

### Viewer Experience
- **Entertainment Discovery Home** — Full-bleed cinematic hero preview, dynamically populated horizontal carousels, hover-expanded preview cards, and smooth scroll-aware playback.
- **Catalog, Search & Shorts** — Browse and filter by content type, genre, and industry (`/movies`, `/search`), plus a vertical Shorts trailer feed (`/clips`).
- **Title Details & Trailer Playback** — Clear video modal and dedicated details view (`/movies/:slug`) featuring cast portraits, related titles, and embedded YouTube trailers (no full movie/episode streaming).
- **My List & Engagement** — Authenticated `watchlist`, `title_likes`, and `trailer_history` synced directly with Supabase.
- **Authentication Flow** — Split-panel poster collage Sign In / Sign Up pages (`/login`, `/register`) supporting password auth, password reset emails, and passwordless Magic Links.
- **User-Created Profiles & PIN Lock** — Per-account empty start on `/profiles` where users create up to 5 profiles (custom avatar, Kids mode, maturity rating, optional 4-digit PIN lock with **auto-unlock** on valid 4th digit), inline **Manage Profiles** edit mode, and a dedicated preferences screen (`/profiles/:profileId/manage`).
- **Account Center (`/account`) & Help Center (`/help`)** — Overview, Membership, Security (real password update, phone/name editing, personal JSON data export), Devices (current session info + global sign-out), and Profiles tabs.

### Administrator Console (`/admin`)
- **Strict Server-Backed Security** — Protected by both `ProtectedAdminRoute` and Supabase **RLS policies** powered by `public.is_admin()`. Regular users never see admin links in the storefront or footer, and receive **403 Access Denied** if navigating directly to `/admin`.
- **Live Overview Dashboard** — Real-time KPIs (`get_admin_dashboard_metrics()`), catalog breakdown by content type, trailer embed health tracker, missing-metadata checklist, recently updated titles table, and recent trailer views feed.
- **Role-Escalation Protection** — Database trigger `prevent_profile_privilege_escalation()` prevents non-admin users from modifying their own `role_id` or `is_active` status.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 (JavaScript), Vite 6, React Router DOM v6 |
| Styling | Tailwind CSS v3.4, `@tailwindcss/forms`, Lucide React |
| Backend & DB | Supabase PostgreSQL (21 tables, RLS enabled) |
| Auth & Security | Supabase Auth, `public.is_admin()` RPC, Row Level Security |
| Media Storage | Supabase Storage (`movie-artwork`, `cast-images`, `cinema-images`, `avatars`) |
| Trailers | Embedded YouTube `youtube-nocookie.com` iframes |

---

## Project Structure

```text
cineverse/
├── public/assets/
│   ├── avatars/                 # Local avatar assets
│   ├── branding/                # Brand logos & favicon
│   └── movies/                  # Verified local fallback artwork
├── src/
│   ├── components/
│   │   ├── admin/               # StatCard & admin UI components
│   │   ├── common/              # Logo, Button, Modal, ProtectedAdminRoute, etc.
│   │   └── customer/            # HeroBanner, MovieCard, MovieCarousel, ProfileAvatar, TrailerPlayer
│   ├── context/                 # EngagementContext (Auth + isAdmin + watchlist/likes)
│   ├── data/                    # Category ordering, cast portraits, backdrop metadata
│   ├── hooks/                   # Preview sound & playback coordination hooks
│   ├── layouts/                 # CustomerLayout, AuthLayout, AdminLayout
│   ├── lib/                     # Supabase client singleton
│   ├── pages/
│   │   ├── customer/            # Home, Movies, Search, Clips, MyNetflix, Details, Auth, Profiles, Account, Help
│   │   └── admin/               # AdminDashboardPage + planned management modules
│   ├── routes/                  # AppRoutes & centralized routePaths
│   ├── services/                # catalogService, engagementService, adminService
│   └── utils/                   # Profile storage, formatting & helpers
└── supabase/
    ├── email_templates/         # Branded HTML email templates + SMTP setup guide
    ├── migrations/              # Versioned SQL migrations (001–005)
    └── seed_*.sql               # Reference & catalog seed files
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and add your **public** Supabase credentials *(never use or expose a `service_role` key in frontend code)*:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
VITE_APP_CURRENCY=PKR
```

### 3. Database Setup (Supabase SQL Editor)
Run the versioned migrations in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_and_auth.sql`
3. `supabase/migrations/003_booking_rpc_and_triggers.sql`
4. `supabase/migrations/004_storage_buckets.sql`
5. `supabase/migrations/005_discovery_trailers_expansion.sql`

Then run `supabase/seed_reference.sql` followed by the catalog seed files.

### 4. Promote an Admin Account (Optional)
After creating your account in the app, run in Supabase SQL Editor:
```sql
UPDATE public.profiles p
SET role_id = (SELECT id FROM public.roles WHERE name = 'admin' LIMIT 1)
FROM auth.users u
WHERE p.id = u.id
  AND u.email = 'YOUR_ADMIN_EMAIL';
```

### 5. Branded Email Templates (Optional)
See [supabase/email_templates/README.md](supabase/email_templates/README.md) to configure **Custom SMTP** and paste the HTML confirmation / magic-link templates inside the Supabase Dashboard.

### 6. Run Locally
```bash
npm run dev
```

Build and preview production output:
```bash
npm run build
npm run preview
```

---

## Key Routes

| Route | Access | Purpose |
|---|---|---|
| `/` | Authenticated / Viewer | Entertainment discovery homepage |
| `/movies` | Viewer | Full catalog with filters & search |
| `/search` | Viewer | Dedicated search interface |
| `/clips` | Viewer | Vertical Shorts trailer feed |
| `/movies/:slug` | Viewer | Title details, cast & trailers |
| `/my-netflix` | Authenticated | Watchlist, likes & trailer history |
| `/login`, `/register` | Public | Split-panel Sign In / Sign Up |
| `/profiles` | Authenticated | Profile picker, creator & PIN lock |
| `/profiles/:profileId/manage` | Authenticated | Profile preferences & parental controls |
| `/account` | Authenticated | Account Center (Overview, Membership, Security, Devices, Profiles) |
| `/help` | Public | Help Center & FAQs |
| `/admin` | Admin Only (`is_admin()`) | Live Admin Dashboard & Control Center |

---

## Roadmap

- **Completed:** Supabase foundation (21 tables + RLS + Storage), Netflix-inspired discovery UI, mobile experience & Shorts feed, server-backed Auth & Admin Guard, `adminService.js`, Admin Dashboard Overview, split-panel Auth pages, user-created Profiles with auto-unlock PIN, Account Center, Help Center, and branded email templates.
- **Next:** Admin **Step 4** — Movies/Series CRUD (`TitleForm`, `ImageUploadField`, `CastEditor`) and inline **Trailer Manager Panel** (`is_primary` switching, YouTube validation, embed status auditing).
- **Future:** Full Cinema Ticket Booking & Showtime Management modules (legacy booking schema tables are already preserved).

---

## Security Notes

- Never commit `.env.local`, SMTP App Passwords, Resend API keys, TMDB keys, or Supabase `service_role` keys.
- All authorization is enforced server-side via Supabase PostgreSQL **Row Level Security** and triggers — frontend checks are for UX only.
