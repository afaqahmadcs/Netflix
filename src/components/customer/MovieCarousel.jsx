import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import MovieCard from './MovieCard';

/**
 * 2026 Netflix horizontal content row with generous spacing, rounded cards,
 * edge-only floating pill scroll arrows, and a clean heading (no Explore link or dash bars).
 */
export default function MovieCarousel({
  id,
  title,
  movies = [],
  onSelectMovie,
  onPlayTrailer,
}) {
  const trackRef = useRef(null);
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

  const scrollTrack = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.82, 320);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section id={id} className="group/row relative z-10 hover:z-30">
      {/* Clean Row Header (no Explore link or dash indicators) */}
      <div className="mb-2.5 flex items-baseline justify-between gap-4 px-[3.5%]">
        <h2 className="text-[18px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#f0f0f2] transition-colors group-hover/row:text-white sm:text-[22px]">
          {title}
        </h2>
      </div>

      {/* Track Wrapper */}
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

        {/* Edge-only hover zones so arrows appear ONLY when hovering the left/right arrow area */}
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
