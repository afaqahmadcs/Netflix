import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import MovieCard from './MovieCard';
import { cn } from '../../utils/formatters';

/**
 * 2026 Netflix horizontal content row with generous spacing, rounded cards,
 * compact floating pill scroll arrows (centered vertically on the card artwork),
 * and clean row header.
 */
export default function MovieCarousel({
  id,
  title,
  actionLabel = 'Explore All',
  actionTo,
  movies = [],
  onSelectMovie,
  onPlayTrailer,
}) {
  const trackRef = useRef(null);
  const [page, setPage] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(movies.length > 4);

  const updateScrollEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    window.addEventListener('resize', updateScrollEdges);
    return () => window.removeEventListener('resize', updateScrollEdges);
  }, [movies.length, updateScrollEdges]);

  if (!movies.length) return null;

  const totalPages = Math.max(1, Math.ceil(movies.length / 4));

  const scrollTrack = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.82, 320);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
    setPage((prev) =>
      direction === 'left'
        ? Math.max(0, prev - 1)
        : Math.min(totalPages - 1, prev + 1)
    );
  };

  return (
    <section id={id} className="group/row relative z-10 hover:z-30">
      {/* Row Header */}
      <div className="mb-2.5 flex items-baseline justify-between gap-4 px-[3.5%]">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[18px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#f0f0f2] transition-colors group-hover/row:text-white sm:text-[22px]">
            {title}
          </h2>
          {actionTo && (
            <Link
              to={actionTo}
              className="hidden items-center gap-0.5 text-[12px] font-semibold text-[#7dd3fc] opacity-0 transition-all duration-200 group-hover/row:translate-x-0.5 group-hover/row:opacity-100 sm:inline-flex"
            >
              {actionLabel}
              <ChevronRight size={13} strokeWidth={2.8} />
            </Link>
          )}
        </div>

        {totalPages > 1 && (
          <div className="hidden items-center gap-1 opacity-0 transition-opacity duration-200 group-hover/row:opacity-100 md:flex">
            {Array.from({ length: totalPages }).map((_, idx) => (
              <span
                key={idx}
                className={cn(
                  'h-[2px] w-4 rounded-full transition-colors',
                  idx === page ? 'bg-white' : 'bg-white/25'
                )}
              />
            ))}
          </div>
        )}
      </div>

      {/* Track Wrapper — extra bottom padding + negative margin so hover drawer never clips */}
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={updateScrollEdges}
          className="no-scrollbar flex items-stretch gap-2 overflow-x-auto scroll-smooth px-[3.5%] py-2"
        >
          {movies.map((movie, idx) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              edgeAlign={
                idx === 0
                  ? 'left'
                  : idx === movies.length - 1
                    ? 'right'
                    : 'center'
              }
              onSelect={onSelectMovie}
              onPlayTrailer={onPlayTrailer}
            />
          ))}
        </div>

        {/* Edge-only hover zones so arrows appear ONLY when hovering the left/right arrow area (never vanish behind cards) */}
        <div className="pointer-events-none absolute inset-x-0 top-2 hidden md:block">
          <div className="relative">
            {/* Invisible height spacer matching one card's exact aspect-video height */}
            <div className="aspect-video w-[30.5vw] lg:w-[22.6vw]" aria-hidden="true" />

            {canScrollLeft && (
              <div className="group/left pointer-events-auto absolute bottom-0 left-0 top-0 z-[66] flex w-[60px] items-center justify-start pl-3">
                <button
                  type="button"
                  onClick={() => scrollTrack('left')}
                  aria-label={`Scroll ${title} left`}
                  className="flex h-[76px] w-[40px] items-center justify-center rounded-full border border-white/15 bg-[#141414]/85 text-white opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.7)] backdrop-blur-md transition-all duration-150 hover:scale-105 hover:bg-black/95 group-hover/left:opacity-100 focus-visible:opacity-100"
                >
                  <ChevronLeft size={26} strokeWidth={2.4} />
                </button>
              </div>
            )}

            {canScrollRight && (
              <div className="group/right pointer-events-auto absolute bottom-0 right-0 top-0 z-[66] flex w-[60px] items-center justify-end pr-3">
                <button
                  type="button"
                  onClick={() => scrollTrack('right')}
                  aria-label={`Scroll ${title} right`}
                  className="flex h-[76px] w-[40px] items-center justify-center rounded-full border border-white/15 bg-[#141414]/85 text-white opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.7)] backdrop-blur-md transition-all duration-150 hover:scale-105 hover:bg-black/95 group-hover/right:opacity-100 focus-visible:opacity-100"
                >
                  <ChevronRight size={26} strokeWidth={2.4} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
