import { useMemo } from 'react';
import { Outlet } from 'react-router-dom';
import { Logo } from '../components/common';
import { ROUTES } from '../routes/routePaths';
import extraBackdrops from '../data/extraBackdrops.json';

const LOCAL_FALLBACKS = [
  '/assets/movies/eclipse-protocol.jpg',
  '/assets/movies/lahore-noir.jpg',
  '/assets/movies/crimson-atelier.jpg',
  '/assets/movies/shadow-gambit.jpg',
  '/assets/movies/iron-valkyrie.jpg',
  '/assets/movies/abyssal-station.jpg',
  '/assets/movies/frost-line.jpg',
  '/assets/movies/midnight-expressway.jpg',
  '/assets/movies/glass-symphony.jpg',
  '/assets/movies/karakoram-ascent.jpg',
  '/assets/movies/emerald-crown.jpg',
  '/assets/movies/silent-harbor.jpg',
  '/assets/movies/monsoon-letters.jpg',
  '/assets/movies/velvet-horizon.jpg',
];

const FEATURE_STRIP_SLUGS = [
  'money-heist-2017',
  'oppenheimer-2023',
  'parasite-2019',
  'inception-2010',
];

const STRIP_OFFSETS = [
  'mt-0 mb-8',
  'mt-10 mb-2',
  'mt-0 mb-10',
  'mt-8 mb-6',
];

/**
 * Full-bleed angled poster collage Auth shell matching the uploaded split-panel reference screens:
 * - Tilted dark movie-poster mosaic background with dramatic vignette.
 * - Top-left brand Logo.
 * - Centered translucent dark-glass split panel:
 *     Left:  4 staggered vertical poster strips (desktop `lg:`).
 *     Right: Active Sign In / Sign Up form (`<Outlet />`).
 */
export default function AuthLayout() {
  const { wallPosters, featureStrips } = useMemo(() => {
    const entries = Object.entries(extraBackdrops || {});
    const remotePosters = entries
      .map(([, val]) => val?.posterUrl || val?.backdropUrl)
      .filter(Boolean);

    const wall = [];
    for (let i = 0; i < 36; i += 1) {
      wall.push(remotePosters[i] || LOCAL_FALLBACKS[i % LOCAL_FALLBACKS.length]);
    }

    const strips = FEATURE_STRIP_SLUGS.map((slug, idx) => ({
      slug,
      src:
        extraBackdrops?.[slug]?.posterUrl ||
        extraBackdrops?.[slug]?.backdropUrl ||
        LOCAL_FALLBACKS[idx],
      fallback: LOCAL_FALLBACKS[idx],
      offset: STRIP_OFFSETS[idx],
    }));

    return { wallPosters: wall, featureStrips: strips };
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0a0a0a] text-white">
      {/* Tilted Movie Poster Collage Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden bg-[#0b0b0c]"
      >
        <div className="grid -translate-x-8 -translate-y-12 -rotate-[11deg] scale-[1.28] grid-cols-4 gap-3 opacity-55 sm:grid-cols-6 sm:gap-4">
          {wallPosters.map((src, idx) => (
            <div
              key={`${src}-${idx}`}
              className="aspect-[2/3] overflow-hidden rounded-[6px] bg-[#18181b] shadow-lg"
            >
              <img
                src={src}
                alt=""
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.src = LOCAL_FALLBACKS[idx % LOCAL_FALLBACKS.length];
                }}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>

        {/* Rich cinematic vignette overlays for legibility */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 75% at 50% 50%, rgba(10,10,12,0.48) 0%, rgba(6,6,8,0.82) 68%, rgba(0,0,0,0.95) 100%)',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/80" />
      </div>

      {/* Top-Left Brand Header */}
      <header className="relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between px-6 py-5 sm:px-10">
        <Logo to={ROUTES.HOME} size="md" />
      </header>

      {/* Centered Split Auth Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-8">
        <div className="grid w-full max-w-[1000px] grid-cols-1 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0d0d10]/78 shadow-[0_32px_90px_rgba(0,0,0,0.9)] backdrop-blur-md lg:grid-cols-[1.02fr_1fr]">
          {/* Left: 4 Staggered Vertical Poster Strips */}
          <div
            aria-hidden="true"
            className="hidden min-h-[540px] items-stretch gap-3.5 p-7 lg:flex lg:p-8"
          >
            {featureStrips.map((strip) => (
              <div
                key={strip.slug}
                className={`relative flex-1 overflow-hidden rounded-[6px] bg-[#18181b] shadow-[0_14px_34px_rgba(0,0,0,0.75)] ring-1 ring-white/10 transition-transform duration-500 hover:scale-[1.03] ${strip.offset}`}
              >
                <img
                  src={strip.src}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.src = strip.fallback;
                  }}
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />
              </div>
            ))}
          </div>

          {/* Right: Active Sign In / Sign Up Panel */}
          <div className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-10 lg:pl-4 lg:pr-10">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
