import { Link, Outlet } from 'react-router-dom';
import { Globe } from 'lucide-react';
import { Logo } from '../components/common';
import { ROUTES } from '../routes/routePaths';

/**
 * Minimal dark-crimson authentication shell matching the uploaded auth reference screens:
 * - Atmospheric deep crimson gradient fading to pure black.
 * - Clean top-left brand header and centered single-column form stage.
 * - Restrained dark footer with neutral discovery links.
 */
export default function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-[#000000] text-white">
      {/* Upper Crimson-to-Black Atmospheric Stage */}
      <div
        className="relative flex flex-1 flex-col"
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 50% 0%, rgba(120, 14, 22, 0.55) 0%, rgba(56, 8, 12, 0.48) 38%, rgba(10, 4, 5, 0.92) 72%, #000000 100%)',
        }}
      >
        <header className="relative z-10 mx-auto flex w-full max-w-[1440px] items-center justify-between px-5 py-6 sm:px-8 lg:px-12">
          <Logo to={ROUTES.HOME} size="md" />
        </header>

        <main className="relative z-10 flex flex-1 items-start justify-center px-5 pb-20 pt-8 sm:pt-14">
          <div className="w-full max-w-[440px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Minimal Dark Footer */}
      <footer className="border-t border-white/[0.06] bg-[#141414] px-5 py-12 text-[#b3b3b3] sm:px-8 lg:px-16">
        <div className="mx-auto max-w-[1040px] space-y-6">
          <p className="text-[14px]">
            Questions?{' '}
            <Link to={ROUTES.HOME} className="underline hover:text-white">
              Return to Home
            </Link>
            .
          </p>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] underline decoration-white/40 underline-offset-2 sm:grid-cols-4">
            <Link to={ROUTES.HOME} className="hover:text-white">
              Home
            </Link>
            <Link to={ROUTES.MOVIES} className="hover:text-white">
              Explore Catalog
            </Link>
            <Link to={ROUTES.CLIPS} className="hover:text-white">
              Shorts
            </Link>
            <Link to={ROUTES.SEARCH} className="hover:text-white">
              Search
            </Link>
            <Link to={`${ROUTES.MOVIES}?type=movie`} className="hover:text-white">
              Movies
            </Link>
            <Link to={`${ROUTES.MOVIES}?type=web_series`} className="hover:text-white">
              Shows &amp; Series
            </Link>
            <Link to={ROUTES.MY_NETFLIX} className="hover:text-white">
              My List
            </Link>
            <Link to={`${ROUTES.MOVIES}?type=documentary`} className="hover:text-white">
              Documentaries
            </Link>
          </div>

          <div>
            <span className="inline-flex items-center gap-2 rounded border border-white/25 bg-[#1a1a1a] px-3.5 py-1.5 text-[13px] text-white">
              <Globe size={14} className="text-[#d4d4d8]" />
              English
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
