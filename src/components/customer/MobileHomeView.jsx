import { Link } from 'react-router-dom';
import { Check, Play, Plus } from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { buildMovieDetailsPath, ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';
import { warmYouTubeTrailer } from '../../utils/youtube';

const warmDetailsRoute = () => {
  import('../../pages/customer/MovieDetailsPage').catch(() => {});
};

const FILTER_PILLS = [
  { label: 'Theaters', to: ROUTES.THEATERS },
  { label: 'Shows', to: `${ROUTES.MOVIES}?type=web_series` },
  { label: 'Movies', to: `${ROUTES.MOVIES}?type=movie` },
  { label: 'Anime', to: `${ROUTES.MOVIES}?type=anime` },
  { label: 'Shorts', to: ROUTES.CLIPS },
  { label: 'Documentaries', to: `${ROUTES.MOVIES}?type=documentary` },
  { label: 'International', to: `${ROUTES.MOVIES}?international=1` },
];

function getVerticalArt(movie) {
  return (
    movie?.posterUrl ||
    movie?.backdropUrl ||
    movie?.primaryTrailer?.thumbnailUrl ||
    null
  );
}

/**
 * Dedicated mobile Home experience (<768px) matching screenshots 1000659967 & 1000659968:
 * - Scrollable category pill strip right beneath the header.
 * - Tall rounded portrait 4:5 hero card with centered title, metadata & 50/50 Play + My List.
 * - Horizontal 3-column + peeking vertical 2:3 poster rows.
 */
export default function MobileHomeView({
  heroMovie,
  rows = [],
  onSelectMovie,
  onPlayTrailer,
}) {
  const { isInWatchlist, toggleWatchlist } = useEngagement();
  const saved = heroMovie ? isInWatchlist(heroMovie.id) : false;
  const heroArt = heroMovie ? getVerticalArt(heroMovie) : null;
  const heroHasTrailer = Boolean(heroMovie?.primaryTrailer?.youtubeVideoId);

  const heroMeta = heroMovie
    ? [
        ...new Set(
          [
            heroMovie.contentTypeLabel,
            heroMovie.releaseYear,
            ...(heroMovie.genres || []).slice(0, 3).map((g) => g.name),
          ].filter(Boolean)
        ),
      ]
    : [];

  return (
    <div className="flex w-full flex-col gap-6 bg-[#141414] pb-6 pt-2 md:hidden">
      {/* Scrollable Pill Filter Strip */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3.5">
        {FILTER_PILLS.map((pill) => (
          <Link
            key={pill.label}
            to={pill.to}
            className="shrink-0 rounded-full border border-white/20 bg-[#1c1c1f]/90 px-4 py-1.5 text-[13px] font-medium text-[#e5e5e7] transition active:scale-95 hover:border-white/40 hover:text-white"
          >
            {pill.label}
          </Link>
        ))}
      </div>

      {/* Tall Rounded Portrait Hero Card (matches 1000659967.jpg) */}
      {heroMovie && (
        <section className="px-3.5">
          <div
            onClick={() => onSelectMovie?.(heroMovie)}
            className="relative mx-auto aspect-[4/5] w-full max-w-[430px] cursor-pointer overflow-hidden rounded-[18px] border border-white/15 bg-[#1b1b1e] shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
          >
            {heroArt && (
              <img
                src={heroArt}
                alt={heroMovie.title}
                decoding="async"
                fetchPriority="high"
                className="h-full w-full object-cover object-top"
              />
            )}

            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent"
              aria-hidden="true"
            />

            <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4 pb-5 text-center">
              <h1 className="font-display text-[2rem] font-black uppercase leading-[0.98] tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)] line-clamp-2">
                {heroMovie.title}
              </h1>

              {heroMeta.length > 0 && (
                <p className="line-clamp-1 text-[12px] font-medium text-[#e5e5e7]">
                  {heroMeta.join(' • ')}
                </p>
              )}

              {/* 50/50 Side-by-Side Play & + My List */}
              <div className="mt-1 grid w-full grid-cols-2 gap-2.5">
                {heroHasTrailer ? (
                  <button
                    type="button"
                    onTouchStart={() => warmYouTubeTrailer(heroMovie.primaryTrailer?.youtubeVideoId)}
                    onPointerDown={() => warmYouTubeTrailer(heroMovie.primaryTrailer?.youtubeVideoId)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayTrailer?.(heroMovie, heroMovie.primaryTrailer);
                    }}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-white px-4 text-[14.5px] font-bold text-[#141414] transition active:scale-[0.98]"
                  >
                    <Play size={16} fill="currentColor" />
                    Play
                  </button>
                ) : (
                  <Link
                    to={buildMovieDetailsPath(heroMovie.slug)}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-white px-4 text-[14.5px] font-bold text-[#141414] transition active:scale-[0.98]"
                  >
                    Details
                  </Link>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleWatchlist(heroMovie.id, heroMovie.title);
                  }}
                  className={cn(
                    'inline-flex h-11 items-center justify-center gap-2 rounded-[6px] px-4 text-[14.5px] font-bold text-white backdrop-blur-md transition active:scale-[0.98]',
                    saved ? 'bg-white/25' : 'bg-[#2a2a2d]/90'
                  )}
                >
                  {saved ? <Check size={17} strokeWidth={2.5} /> : <Plus size={17} strokeWidth={2.5} />}
                  {saved ? 'In My List' : 'My List'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3-Column + Peeking Vertical 2:3 Poster Rows (matches 1000659968.jpg) */}
      <div className="flex flex-col gap-6">
        {rows.map((row) => (
          <section
            key={row.id}
            style={{ contentVisibility: 'auto', containIntrinsicSize: '0 220px' }}
            className="space-y-2.5"
          >
            <h2 className="px-3.5 text-[18px] font-bold tracking-tight text-white">
              {row.title}
            </h2>

            <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto px-3.5 pb-1">
              {row.movies.map((movie) => {
                const art = getVerticalArt(movie);
                const isRecent =
                  Number(movie.releaseYear) >= Math.max(2025, new Date().getFullYear() - 1);
                return (
                  <Link
                    key={movie.id}
                    to={buildMovieDetailsPath(movie.slug)}
                    onTouchStart={() => {
                      warmDetailsRoute();
                      warmYouTubeTrailer(movie.primaryTrailer?.youtubeVideoId);
                    }}
                    onPointerEnter={() => {
                      warmDetailsRoute();
                      warmYouTubeTrailer(movie.primaryTrailer?.youtubeVideoId);
                    }}
                    className="relative aspect-[2/3] w-[29.5vw] max-w-[138px] shrink-0 overflow-hidden rounded-[8px] bg-[#1e1e22] ring-1 ring-white/[0.06] transition-transform active:scale-[0.97]"
                  >
                    {art ? (
                      <img
                        src={art}
                        alt={movie.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-2 text-center text-[11px] font-bold text-white/90">
                        {movie.title}
                      </div>
                    )}

                    {isRecent && (
                      <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[3px] bg-primary px-1.5 py-[1px] text-[8.5px] font-bold uppercase tracking-wide text-white shadow">
                        New
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
