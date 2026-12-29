import { useEffect, useState } from 'react';
import { cn, formatContentType } from '../../utils/formatters';

/**
 * Unified 16:9 artwork renderer with strict, truthful fallback order:
 *   1. Explicit `src` override (e.g. a specific trailer thumbnail)
 *   2. Real movie artwork (`backdropUrl || posterUrl || thumbnailUrl`)
 *   3. Stored primary trailer thumbnail (`primaryTrailer.thumbnailUrl`)
 *   4. Premium dark cinematic typographic fallback (never broken <img>, never fake URLs)
 */
export default function TitleArtwork({
  movie,
  src,
  alt,
  variant = 'card', // 'hero' | 'card' | 'banner' | 'thumb'
  preferPoster = false,
  loading = 'lazy',
  className,
  imgClassName,
  showFallbackTitle = true,
}) {
  const movieArtwork = preferPoster
    ? movie?.posterUrl || movie?.backdropUrl || movie?.thumbnailUrl || null
    : movie?.backdropUrl || movie?.posterUrl || movie?.thumbnailUrl || null;
  const trailerThumb = movie?.primaryTrailer?.thumbnailUrl || null;
  // Prefer true 16:9 YouTube maxresdefault before falling back to hqdefault (avoids 4:3 crop distortion)
  const expandedTrailerThumb = trailerThumb?.includes('/hqdefault.jpg')
    ? [trailerThumb.replace('/hqdefault.jpg', '/maxresdefault.jpg'), trailerThumb]
    : trailerThumb
      ? [trailerThumb]
      : [];
  const candidates = src ? [src] : [movieArtwork, ...expandedTrailerThumb].filter(Boolean);

  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [src, movie?.id, movieArtwork, trailerThumb]);

  const activeSrc = candidates[candidateIdx] || null;
  const isYtHqFallback =
    preferPoster && typeof activeSrc === 'string' && activeSrc.includes('/hqdefault.jpg');
  const displayTitle = alt || movie?.title || 'Netflix';
  const metaParts = [
    movie?.contentTypeLabel || (movie?.contentType ? formatContentType(movie.contentType) : null),
    movie?.industry?.name || null,
    movie?.releaseYear || null,
  ].filter(Boolean);

  if (activeSrc) {
    return (
      <img
        key={activeSrc}
        src={activeSrc}
        alt={displayTitle}
        loading={loading}
        decoding="async"
        onLoad={(e) => {
          // YouTube returns a 120x90 gray 3-dot placeholder JPEG on missing maxresdefault/sddefault
          if (
            activeSrc.includes('ytimg.com') &&
            e.currentTarget.naturalWidth <= 120 &&
            e.currentTarget.naturalHeight <= 90
          ) {
            setCandidateIdx((prev) => prev + 1);
          }
        }}
        onError={() => setCandidateIdx((prev) => prev + 1)}
        className={cn(
          'h-full w-full object-cover object-center',
          isYtHqFallback && 'scale-[1.4]',
          imgClassName,
          className
        )}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${displayTitle} (no artwork available)`}
      className={cn(
        'relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#181818] px-2 py-2 text-center select-none',
        className
      )}
      style={{
        backgroundImage:
          'radial-gradient(circle at 22% 18%, rgba(229, 9, 20, 0.24) 0%, rgba(24, 24, 24, 0) 52%), radial-gradient(circle at 82% 84%, rgba(255, 255, 255, 0.06) 0%, rgba(20, 20, 20, 0) 55%), linear-gradient(145deg, #1f1f21 0%, #141414 60%, #0d0d0e 100%)',
      }}
    >
      {/* Subtle architectural film-frame accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 border border-white/[0.06]"
      />
      {variant !== 'hero' && (
        <img
          src="/assets/branding/netflix-mark.png"
          alt=""
          aria-hidden="true"
          className={cn(
            'shrink-0 opacity-90 drop-shadow-[0_4px_16px_rgba(229,9,20,0.4)]',
            variant === 'banner'
              ? 'mb-2.5 h-9 w-9 opacity-75'
              : variant === 'thumb'
                ? 'h-7 w-7 opacity-80'
                : 'mb-1.5 h-5 w-5 sm:mb-2 sm:h-7 sm:w-7'
          )}
        />
      )}

      {showFallbackTitle && variant !== 'hero' && variant !== 'thumb' && (
        <div className="w-full max-w-[88%] px-2">
          <p
            className={cn(
              'font-display font-black uppercase tracking-[-0.02em] text-white/95 line-clamp-2',
              variant === 'banner'
                ? 'text-xl sm:text-3xl'
                : 'text-[10.5px] leading-[1.15] sm:text-[13px]'
            )}
          >
            {displayTitle}
          </p>
          {metaParts.length > 0 && (
            <p
              className={cn(
                'mt-1 truncate font-medium uppercase tracking-[0.1em] text-[#a3a3a8]',
                variant === 'banner' ? 'text-xs' : 'text-[8.5px] sm:text-[9.5px]'
              )}
            >
              {metaParts.join(' • ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
