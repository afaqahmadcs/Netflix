import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Info,
  Play,
  Plus,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { useActivePreview, usePreviewSound } from '../../hooks/usePreviewSound';
import { cn } from '../../utils/formatters';
import {
  buildYouTubePreviewEmbedUrl,
  sendYouTubeMuteCommand,
} from '../../utils/youtube';
import TitleArtwork from './TitleArtwork';

const HOVER_OPEN_DELAY_MS = 220;
const HOVER_AUTOPLAY_DELAY_MS = 320;
const IFRAME_SETTLE_DELAY_MS = 1800;
const DRAWER_EST_HEIGHT = 112;

/**
 * 2026 Netflix-style rounded title card with true unclipped Portal Hover Preview
 * matching reference screenshot proportions:
 * - Zero clipping at top/bottom/left/right edges (rendered via createPortal outside overflow-x-auto).
 * - Zero chunky scaled-up buttons/text (crisp native 36px buttons & sharp 12px typography).
 * - Full unclipped 16:9 top video preview with global single-active audio/video coordination.
 */
export default function MovieCard({
  movie,
  fluid = false,
  onSelect,
  onPlayTrailer,
}) {
  const { isInWatchlist, isLiked, toggleWatchlist, toggleLike } = useEngagement();
  const { isMuted, toggleMute: toggleGlobalMute } = usePreviewSound();
  const { activePreviewId, claimActivePreview, releaseActivePreview } = useActivePreview();

  const cardRef = useRef(null);
  const cardPreviewKey = useRef(`card-${movie.id}-${Math.random().toString(36).slice(2, 7)}`).current;

  const [portalPos, setPortalPos] = useState(null);
  const [previewActive, setPreviewActive] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const openTimerRef = useRef(null);
  const autoplayTimerRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const iframeRef = useRef(null);
  const initialMutedRef = useRef(isMuted);

  const primaryTrailer = movie.primaryTrailer;
  const videoId = primaryTrailer?.youtubeVideoId || null;
  const embedBlocked =
    primaryTrailer?.embedStatus === 'restricted' ||
    primaryTrailer?.embedStatus === 'unavailable';
  const hasTrailer = Boolean(videoId);
  const canHoverPlay = Boolean(hasTrailer && !embedBlocked);
  const isOwner = activePreviewId === cardPreviewKey;
  const previewEmbedUrl =
    portalPos && canHoverPlay && previewActive && isOwner
      ? buildYouTubePreviewEmbedUrl(videoId, { muted: initialMutedRef.current })
      : null;

  const saved = isInWatchlist(movie.id);
  const liked = isLiked(movie.id);
  const isTypographicFallback = movie.previewSource === 'none';
  const isRecent = Number(movie.releaseYear) >= Math.max(2025, new Date().getFullYear() - 1);

  const clearTimers = () => {
    if (openTimerRef.current) { clearTimeout(openTimerRef.current); openTimerRef.current = null; }
    if (autoplayTimerRef.current) { clearTimeout(autoplayTimerRef.current); autoplayTimerRef.current = null; }
    if (fadeTimerRef.current) { clearTimeout(fadeTimerRef.current); fadeTimerRef.current = null; }
    if (closeTimerRef.current) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null; }
  };

  const closePreview = () => {
    clearTimers();
    setPortalPos(null);
    setPreviewActive(false);
    setIframeLoaded(false);
    releaseActivePreview(cardPreviewKey);
  };

  useEffect(() => {
    return () => {
      clearTimers();
      releaseActivePreview(cardPreviewKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Immediately close & return to resting state if another card/modal claims preview
  useEffect(() => {
    if ((portalPos || previewActive) && activePreviewId !== cardPreviewKey) {
      clearTimers();
      setPortalPos(null);
      setPreviewActive(false);
      setIframeLoaded(false);
    }
  }, [activePreviewId, cardPreviewKey, portalPos, previewActive]);

  // Close floating portal card cleanly on page scroll
  useEffect(() => {
    if (!portalPos) return undefined;
    const onScroll = () => closePreview();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portalPos]);

  useEffect(() => {
    if (portalPos && previewActive && isOwner && iframeLoaded && iframeRef.current) {
      sendYouTubeMuteCommand(iframeRef.current, isMuted);
    }
  }, [isMuted, portalPos, previewActive, isOwner, iframeLoaded]);

  const computePortalPosition = () => {
    const el = cardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(Math.round(rect.width * 1.44), 390), 460);
    const videoH = Math.round((width * 9) / 16);
    const totalH = videoH + DRAWER_EST_HEIGHT;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(16, Math.min(left, window.innerWidth - width - 16));

    let top = rect.top + rect.height / 2 - totalH / 2;
    top = Math.max(12, Math.min(top, window.innerHeight - totalH - 12));

    return { left: Math.round(left), top: Math.round(top), width };
  };

  const handleMouseEnterCard = () => {
    if (typeof window === 'undefined') return;
    if (window.innerWidth < 1024) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    if (closeTimerRef.current) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null; }
    if (portalPos) return;

    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    openTimerRef.current = setTimeout(() => {
      const pos = computePortalPosition();
      if (!pos) return;
      initialMutedRef.current = isMuted;
      claimActivePreview(cardPreviewKey);
      setPortalPos(pos);
      if (canHoverPlay) {
        autoplayTimerRef.current = setTimeout(() => {
          setIframeLoaded(false);
          setPreviewActive(true);
        }, HOVER_AUTOPLAY_DELAY_MS);
      }
    }, HOVER_OPEN_DELAY_MS);
  };

  const handleMouseLeaveCard = () => {
    if (openTimerRef.current) { clearTimeout(openTimerRef.current); openTimerRef.current = null; }
    closeTimerRef.current = setTimeout(closePreview, 60);
  };

  const handlePortalMouseEnter = () => {
    if (closeTimerRef.current) { clearTimeout(closeTimerRef.current); closeTimerRef.current = null; }
  };

  const handlePortalMouseLeave = () => {
    closePreview();
  };

  const handleToggleMute = (e) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    toggleGlobalMute();
    sendYouTubeMuteCommand(iframeRef.current, nextMuted);
  };

  const descriptorParts = movie.genres?.length
    ? movie.genres.slice(0, 3).map((g) => g.name)
    : [...new Set([movie.industry?.name, movie.language, hasTrailer ? 'Trailer' : null].filter(Boolean))];

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect?.(movie);
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseEnter={handleMouseEnterCard}
      onMouseLeave={handleMouseLeaveCard}
      className={cn(
        'relative',
        fluid ? 'w-full' : 'shrink-0 w-[68vw] sm:w-[44vw] md:w-[30.5vw] lg:w-[22.6vw]'
      )}
    >
      {/* Crisp Resting 16:9 Card */}
      <article
        tabIndex={0}
        role="button"
        aria-label={`${movie.title} details`}
        onClick={() => {
          closePreview();
          onSelect?.(movie);
        }}
        onKeyDown={handleKeyDown}
        className="nf-card-shell relative aspect-video w-full cursor-pointer overflow-hidden rounded-[8px] bg-[#181818] ring-1 ring-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <TitleArtwork
          movie={movie}
          variant="card"
          showFallbackTitle={isTypographicFallback}
          imgClassName="object-top"
        />

        {!isTypographicFallback && (
          <>
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/82 via-black/10 to-transparent"
              aria-hidden="true"
            />
            {isRecent && (
              <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-[3px] bg-primary px-2 py-[2px] text-[9.5px] font-bold tracking-wide text-white shadow lg:hidden">
                Recently Added
              </span>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 px-3.5 pb-3">
              <h3 className="truncate text-[14px] font-bold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] sm:text-[15px]">
                {movie.title}
              </h3>
            </div>
          </>
        )}
      </article>

      {/* Unclipped Floating Portal Preview Card (matches real Netflix exact proportions & crisp unscaled UI) */}
      {portalPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onMouseEnter={handlePortalMouseEnter}
            onMouseLeave={handlePortalMouseLeave}
            onClick={() => {
              closePreview();
              onSelect?.(movie);
            }}
            style={{
              position: 'fixed',
              left: portalPos.left,
              top: portalPos.top,
              width: portalPos.width,
              zIndex: 65,
            }}
            className="nf-preview-pop cursor-pointer overflow-hidden rounded-[10px] bg-[#181818] shadow-[0_32px_80px_rgba(0,0,0,0.94)] ring-1 ring-white/[0.12]"
          >
            {/* Full Unclipped 16:9 Top Video / Artwork Frame */}
            <div className="relative aspect-video w-full overflow-hidden bg-black">
              <TitleArtwork
                movie={movie}
                variant="card"
                loading="eager"
                showFallbackTitle={isTypographicFallback}
                imgClassName="object-top"
              />

              {previewEmbedUrl && (
                <iframe
                  ref={iframeRef}
                  key={previewEmbedUrl}
                  src={previewEmbedUrl}
                  width="100%"
                  height="100%"
                  tabIndex={-1}
                  title={`${movie.title} preview`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  onLoad={() => {
                    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
                    fadeTimerRef.current = setTimeout(() => setIframeLoaded(true), IFRAME_SETTLE_DELAY_MS);
                  }}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                  className={cn(
                    'pointer-events-none scale-[1.06] border-0 transition-opacity duration-500',
                    iframeLoaded ? 'opacity-100' : 'opacity-0'
                  )}
                />
              )}

              {/* Title stamp visible until live trailer fades in */}
              {!isTypographicFallback && (
                <>
                  <div
                    className={cn(
                      'pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent transition-opacity duration-300',
                      previewActive && iframeLoaded && 'opacity-0'
                    )}
                    aria-hidden="true"
                  />
                  <div
                    className={cn(
                      'pointer-events-none absolute inset-x-0 bottom-0 px-4 pb-3 transition-opacity duration-300',
                      previewActive && iframeLoaded && 'opacity-0'
                    )}
                  >
                    <h3 className="truncate text-[18px] font-black tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
                      {movie.title}
                    </h3>
                  </div>
                </>
              )}

              {/* Bottom-right Mute / Unmute Toggle */}
              {previewActive && iframeLoaded && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
                  className="absolute bottom-3 right-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/55 bg-black/55 text-white backdrop-blur-sm transition-colors hover:border-white hover:bg-black/85"
                >
                  {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                </button>
              )}
            </div>

            {/* Crisp Unscaled Compact Drawer (exact 36px buttons & sharp typography) */}
            <div className="bg-[#181818] px-4 pb-4 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {hasTrailer ? (
                    <button
                      type="button"
                      aria-label={`Play ${movie.title} trailer`}
                      onClick={(e) => {
                        e.stopPropagation();
                        closePreview();
                        onPlayTrailer?.(movie, movie.primaryTrailer);
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141414] transition-transform hover:scale-105 hover:bg-white/85"
                    >
                      <Play size={15} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`View details for ${movie.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        closePreview();
                        onSelect?.(movie);
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141414] transition-transform hover:scale-105 hover:bg-white/85"
                    >
                      <Info size={15} strokeWidth={2.4} />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={saved ? `Remove ${movie.title} from My List` : `Add ${movie.title} to My List`}
                    aria-pressed={saved}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleWatchlist(movie.id, movie.title);
                    }}
                    className={cn(
                      'inline-flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] transition-colors',
                      saved
                        ? 'border-white bg-white/15 text-white hover:bg-white/25'
                        : 'border-white/55 text-white hover:border-white hover:bg-white/10'
                    )}
                  >
                    {saved ? <Check size={16} strokeWidth={2.6} /> : <Plus size={16} strokeWidth={2.4} />}
                  </button>

                  <button
                    type="button"
                    aria-label={liked ? `Unlike ${movie.title}` : `Like ${movie.title}`}
                    aria-pressed={liked}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLike(movie.id, movie.title);
                    }}
                    className={cn(
                      'inline-flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] transition-colors',
                      liked
                        ? 'border-white bg-white/15 text-white hover:bg-white/25'
                        : 'border-white/55 text-white hover:border-white hover:bg-white/10'
                    )}
                  >
                    <ThumbsUp size={15} fill={liked ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {/* Right More Info Chevron + Tooltip */}
                <div className="group/tip relative">
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-[#141414] opacity-0 shadow-lg transition-opacity duration-150 group-hover/tip:opacity-100"
                  >
                    More info
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-white"
                    />
                  </span>
                  <button
                    type="button"
                    aria-label={`More info about ${movie.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      closePreview();
                      onSelect?.(movie);
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-white/55 text-white transition-colors hover:border-white hover:bg-white/15"
                  >
                    <ChevronDown size={17} />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] font-medium">
                <span className="font-semibold text-[#f4f4f5]">{movie.contentTypeLabel}</span>
                {movie.ageRating && (
                  <span className="rounded-[3px] border border-white/40 px-1.5 py-[1px] text-[10.5px] leading-none text-[#e5e5e7]">
                    {movie.ageRating}
                  </span>
                )}
                {movie.releaseYear && (
                  <span className="tabular-nums text-[#d4d4d8]">{movie.releaseYear}</span>
                )}
                {movie.duration && <span className="text-[#d4d4d8]">{movie.duration}</span>}
              </div>

              {descriptorParts.length > 0 && (
                <p className="mt-1.5 truncate text-[12.5px] text-[#e5e5e7]">
                  {descriptorParts.join(' • ')}
                </p>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
