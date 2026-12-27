import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, User } from 'lucide-react';
import { cn } from '../../utils/formatters';

/**
 * Horizontal portrait cast carousel matching the Series Cast reference design:
 * crisp rounded cards with real TMDB actor headshots, bold actor name,
 * character role, and optional episode count for series.
 */
export default function CastRow({ cast = [], title = 'Cast', compact = false }) {
  const trackRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(cast.length > 4);
  const [broken, setBroken] = useState({});

  const updateEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [cast.length, updateEdges]);

  if (!cast.length) return null;

  const scrollByDir = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * Math.max(el.clientWidth * 0.72, 260),
      behavior: 'smooth',
    });
  };

  return (
    <section className="group/cast space-y-3.5">
      <div className="flex items-center justify-between">
        <h3
          className={cn(
            'font-bold tracking-tight text-white',
            compact ? 'text-[20px]' : 'text-[22px]'
          )}
        >
          {title}
        </h3>
      </div>

      <div className="relative">
        <div
          ref={trackRef}
          onScroll={updateEdges}
          className="no-scrollbar flex items-stretch gap-3 overflow-x-auto scroll-smooth pb-2"
        >
          {cast.map((person, idx) => {
            const imgFailed = Boolean(broken[idx]) || !person.imageUrl;
            return (
              <div
                key={`${person.name}-${idx}`}
                className={cn(
                  'group/person flex shrink-0 flex-col overflow-hidden rounded-[10px] bg-[#202024] ring-1 ring-white/[0.07] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-[#27272c] hover:ring-white/20',
                  compact ? 'w-[122px] sm:w-[132px]' : 'w-[132px] sm:w-[148px]'
                )}
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#18181b]">
                  {imgFailed ? (
                    <div className="flex h-full w-full items-center justify-center text-[#71717a]">
                      <User size={32} strokeWidth={1.6} />
                    </div>
                  ) : (
                    <img
                      src={person.imageUrl}
                      alt={person.name}
                      loading="lazy"
                      onError={() =>
                        setBroken((prev) => ({ ...prev, [idx]: true }))
                      }
                      className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover/person:scale-105"
                    />
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2.5">
                  <p className="line-clamp-2 text-[13px] font-bold leading-snug text-white">
                    {person.name}
                  </p>
                  {person.character && (
                    <p className="line-clamp-2 text-[11.5px] leading-snug text-[#c7c7cc]">
                      {person.character}
                    </p>
                  )}
                  {person.episodes ? (
                    <p className="mt-auto pt-1 text-[10.5px] font-medium text-[#8e8e93]">
                      {person.episodes} {person.episodes === 1 ? 'Episode' : 'Episodes'}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {canLeft && (
          <button
            type="button"
            onClick={() => scrollByDir(-1)}
            aria-label={`Scroll ${title} left`}
            className="absolute left-1.5 top-[34%] z-10 hidden h-[56px] w-[34px] -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-[#141414]/80 text-white opacity-0 shadow-lg backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/95 group-hover/cast:opacity-100 sm:flex"
          >
            <ChevronLeft size={22} strokeWidth={2.4} />
          </button>
        )}

        {canRight && (
          <button
            type="button"
            onClick={() => scrollByDir(1)}
            aria-label={`Scroll ${title} right`}
            className="absolute right-1.5 top-[34%] z-10 hidden h-[56px] w-[34px] -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-[#141414]/80 text-white opacity-0 shadow-lg backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-black/95 group-hover/cast:opacity-100 sm:flex"
          >
            <ChevronRight size={22} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </section>
  );
}
