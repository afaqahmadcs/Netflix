import { useEffect, useRef, useState } from 'react';
import { Info, Megaphone, Play, Volume2, VolumeX } from 'lucide-react';
import TitleArtwork from './TitleArtwork';
import { useActivePreview, usePreviewSound } from '../../hooks/usePreviewSound';
import { cn } from '../../utils/formatters';
import {
  buildYouTubePreviewEmbedUrl,
  sendYouTubeCommand,
  sendYouTubeMuteCommand,
} from '../../utils/youtube';

function getAmbientGlowGradient(movie) {
  const slug = movie?.industry?.slug || '';
  const type = movie?.contentType || 'movie';

  if (type === 'documentary') {
    return 'linear-gradient(180deg, #131A1D 0%, rgba(19, 26, 29, 0.85) 38%, rgba(20, 20, 20, 0) 100%)';
  }
  if (type === 'anime' || slug === 'anime') {
    return 'linear-gradient(180deg, #131A1D 0%, rgba(36, 24, 42, 0.55) 45%, rgba(20, 20, 20, 0) 100%)';
  }
  return 'linear-gradient(180deg, #131A1D 0%, rgba(19, 26, 29, 0.72) 48%, rgba(20, 20, 20, 0) 100%)';
}

function getHeroHeadingClass(title = '') {
  const len = title.length;
  if (len > 36) return 'text-[1.45rem] sm:text-[2.15rem] lg:text-[2.65rem] leading-[1.04]';
  if (len > 24) return 'text-[1.65rem] sm:text-[2.55rem] lg:text-[3.15rem] leading-[1.02]';
  return 'text-[1.95rem] sm:text-[3rem] lg:text-[3.75rem] leading-[0.98]';
}

/**
 * 2026 Netflix rounded inset Hero Billboard (matching uploaded O.M: Operation Mole screenshot).
 * - Safe title scaling so long titles (e.g. Demon Slayer: Infinity Castle) NEVER clip or hit the monogram.
 * - Optional top-right circular Mute/Unmute preview toggle for live muted trailer background.
 * - Bottom-right "Recently added" pill badge for 2025/2026 releases.
 * - Exact measured 40px rounded-full Play / Watch Trailer + More Info pill CTAs.
 */
export default function HeroBanner({
  movie,
  movies = [],
  onSelectMovie,
  onPlayTrailer,
  headerSlot = null,
}) {
  const current = movie || movies[0] || null;
  const { isMuted, toggleMute: toggleGlobalMute, setMuted } = usePreviewSound();
  const { activePreviewId, claimActivePreview, releaseActivePreview } = useActivePreview();
  const [heroAutoPlay, setHeroAutoPlay] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [pausedByScroll, setPausedByScroll] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [isHoveringHero, setIsHoveringHero] = useState(false);
  const heroContainerRef = useRef(null);
  const iframeRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const overlayTimerRef = useRef(null);
  const isAnotherPlaying = Boolean(activePreviewId && activePreviewId !== 'hero');

  const videoId = current?.primaryTrailer?.youtubeVideoId || null;
  const embedBlocked =
    current?.primaryTrailer?.embedStatus === 'restricted' ||
    current?.primaryTrailer?.embedStatus === 'unavailable';
  const hasTrailer = Boolean(videoId);
  const canPreview = Boolean(hasTrailer && !embedBlocked);
  const initialMutedRef = useRef(isMuted);

  // Auto-hide Hero title/description/CTAs 3.5s after refresh/load on desktop; reveal cleanly on hover
  useEffect(() => {
    if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
    setOverlayVisible(true);

    if (typeof window === 'undefined' || window.innerWidth < 768 || isHoveringHero) {
      return undefined;
    }

    overlayTimerRef.current = setTimeout(() => {
      setOverlayVisible(false);
    }, 3500);

    return () => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
    };
  }, [current?.id, isHoveringHero]);

  useEffect(() => {
    setHeroAutoPlay(false);
    setIframeLoaded(false);
    setPausedByScroll(false);
    initialMutedRef.current = isMuted;
    if (!canPreview) return undefined;
    const t = setTimeout(() => {
      if (typeof window !== 'undefined' && window.innerWidth >= 1024 && window.scrollY < 160) {
        claimActivePreview('hero');
        setHeroAutoPlay(true);
      }
    }, 900);
    return () => {
      clearTimeout(t);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      releaseActivePreview('hero');
    };
  }, [current?.id, canPreview, claimActivePreview, releaseActivePreview]);

  // Immediately silence & pause hero video when ANY card or modal claims active audio/preview
  useEffect(() => {
    if (isAnotherPlaying && iframeRef.current) {
      sendYouTubeCommand(iframeRef.current, 'mute');
      sendYouTubeCommand(iframeRef.current, 'pauseVideo');
    } else if (!isAnotherPlaying && heroAutoPlay && !pausedByScroll && iframeLoaded && iframeRef.current) {
      sendYouTubeCommand(iframeRef.current, 'playVideo');
      sendYouTubeMuteCommand(iframeRef.current, isMuted);
    }
  }, [isAnotherPlaying, heroAutoPlay, pausedByScroll, iframeLoaded, isMuted]);

  // Sync live unmute/mute automatically once user interacts with the page
  useEffect(() => {
    if (heroAutoPlay && iframeLoaded && !pausedByScroll && !isAnotherPlaying && iframeRef.current) {
      sendYouTubeMuteCommand(iframeRef.current, isMuted);
    }
  }, [isMuted, heroAutoPlay, iframeLoaded, pausedByScroll, isAnotherPlaying]);

  // Pause hero video automatically when scrolled down, and AUTO-RESUME cleanly when scrolled back up
  useEffect(() => {
    const el = heroContainerRef.current;
    if (!el || !heroAutoPlay) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          sendYouTubeCommand(iframeRef.current, 'pauseVideo');
          setPausedByScroll(true);
        } else if (!isAnotherPlaying) {
          setPausedByScroll(false);
          sendYouTubeCommand(iframeRef.current, 'playVideo');
          sendYouTubeMuteCommand(iframeRef.current, isMuted);
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [heroAutoPlay, isAnotherPlaying, isMuted]);

  if (!current) return null;

  const isRecent = Number(current.releaseYear) >= Math.max(2025, new Date().getFullYear() - 1);
  const previewEmbedUrl =
    canPreview && heroAutoPlay
      ? buildYouTubePreviewEmbedUrl(videoId, { muted: initialMutedRef.current })
      : null;

  const metaParts = [
    ...new Set(
      [
        current.contentTypeLabel,
        current.industry?.name,
        current.genres?.length ? current.genres[0].name : null,
        current.releaseYear,
        current.language,
        current.duration || null,
      ].filter(Boolean)
    ),
  ];

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    toggleGlobalMute();
    sendYouTubeMuteCommand(iframeRef.current, nextMuted);
  };

  return (
    <section
      aria-label="Featured title spotlight"
      className="relative w-full overflow-x-clip px-[3.5%] pb-6 pt-3 sm:pb-8 sm:pt-4"
    >
      {/* Dynamic Ambient Gradient flowing seamlessly behind the transparent top navbar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 inset-x-0 h-[calc(100%+120px)] transition-all duration-700"
        style={{ backgroundImage: getAmbientGlowGradient(current) }}
      />

      {/* Optional Category Heading + Genres Dropdown Bar */}
      {headerSlot && <div className="relative z-20 mb-4 sm:mb-5">{headerSlot}</div>}

      {/* Rounded Inset Billboard Card — exact max-width 2440px & measured shadow */}
      <div
        ref={heroContainerRef}
        onMouseEnter={() => {
          if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
          setIsHoveringHero(true);
          setOverlayVisible(true);
        }}
        onMouseLeave={() => {
          setIsHoveringHero(false);
        }}
        className="relative z-10 mx-auto flex min-h-[420px] w-full max-w-[2440px] flex-col justify-between overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#141414] sm:min-h-[490px] sm:rounded-[20px] lg:min-h-[540px] lg:h-[68vh] lg:max-h-[620px]"
        style={{ boxShadow: '10px 20px 32px 0 rgba(0, 0, 0, 0.45)' }}
      >
        {/* Background Layer: Crisp Backdrop + Optional Muted Autoplay Preview */}
        <div className="absolute inset-0 overflow-hidden">
          <TitleArtwork
            movie={current}
            variant="hero"
            loading="eager"
            showFallbackTitle={false}
            imgClassName="object-[65%_25%] scale-[1.01] transition-transform duration-700"
          />

          {previewEmbedUrl && (
            <iframe
              ref={iframeRef}
              key={previewEmbedUrl}
              src={previewEmbedUrl}
              tabIndex={-1}
              title={`${current.title} trailer preview`}
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => {
                if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
                fadeTimerRef.current = setTimeout(() => setIframeLoaded(true), 900);
              }}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: '100%',
                minWidth: '100%',
                minHeight: '100%',
                aspectRatio: '16 / 9',
                height: 'auto',
                transform: 'translate(-50%, -50%)',
              }}
              className={cn(
                'pointer-events-none border-0 transition-opacity duration-700',
                iframeLoaded && !isAnotherPlaying ? 'opacity-100' : 'opacity-0'
              )}
            />
          )}

          {/* Smooth Multi-layer Vignettes inside rounded frame (soften when overlay fades out) */}
          <div className="hero-vignette-top pointer-events-none absolute inset-x-0 top-0 h-28" aria-hidden="true" />
          <div
            className={cn(
              'hero-vignette-left pointer-events-none absolute inset-0 transition-opacity duration-700',
              overlayVisible ? 'opacity-100' : 'opacity-20'
            )}
            aria-hidden="true"
          />
          <div
            className={cn(
              'hero-vignette-bottom pointer-events-none absolute inset-0 transition-opacity duration-700',
              overlayVisible ? 'opacity-100' : 'opacity-30'
            )}
            aria-hidden="true"
          />
        </div>

        {/* Top Bar inside Billboard: Right Mute/Unmute Toggle */}
        <div className="relative z-20 flex items-center justify-end px-6 pt-5 sm:px-10 sm:pt-7">
          {canPreview && (
            <button
              type="button"
              onClick={() => {
                if (!heroAutoPlay || pausedByScroll) {
                  claimActivePreview('hero');
                  setPausedByScroll(false);
                  setHeroAutoPlay(true);
                  setMuted(false);
                } else {
                  claimActivePreview('hero');
                  handleToggleMute();
                }
              }}
              aria-label={isMuted || pausedByScroll ? 'Play and unmute hero trailer' : 'Mute hero trailer'}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/35 text-white backdrop-blur-md transition-colors hover:border-white hover:bg-black/65 lg:inline-flex"
            >
              {isMuted || pausedByScroll ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          )}
        </div>

        {/* Bottom Content Stack — auto-fades after 3.5s, reappears smoothly on hover */}
        <div
          className={cn(
            'relative z-20 flex w-full items-end justify-between gap-6 px-6 pb-6 pt-16 transition-all duration-700 ease-out sm:px-10 sm:pb-9 sm:pt-20 lg:px-12 lg:pb-11',
            overlayVisible
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-3 opacity-0'
          )}
        >
          <div className="flex w-full min-w-0 max-w-[580px] flex-col gap-2.5 sm:gap-3.5">
            <h1
              className={cn(
                'font-display font-black uppercase tracking-[-0.025em] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] line-clamp-3',
                getHeroHeadingClass(current.title)
              )}
            >
              {current.title}
            </h1>

            {metaParts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#ececef] drop-shadow sm:text-[13.5px]">
                {metaParts.map((part, idx) => (
                  <span key={`${part}-${idx}`} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-white/45">
                        •
                      </span>
                    )}
                    <span className={typeof part === 'number' ? 'tabular-nums' : undefined}>
                      {part}
                    </span>
                  </span>
                ))}
                {current.ageRating && (
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden="true" className="text-white/45">
                      •
                    </span>
                    <span className="rounded bg-white/15 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      {current.ageRating}
                    </span>
                  </span>
                )}
              </div>
            )}

            {current.description && (
              <p className="line-clamp-3 max-w-[500px] text-[13.5px] leading-[1.48] text-[#e8e8ec] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:text-[15.5px]">
                {current.description}
              </p>
            )}

            {/* Exact 40px Pill CTAs matching measured Netflix spec */}
            <div className="flex flex-col gap-2.5 pt-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              {hasTrailer && (
                <button
                  type="button"
                  onClick={() => {
                    setHeroAutoPlay(false);
                    onPlayTrailer?.(current, current.primaryTrailer);
                  }}
                  className="inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-[6px] text-[16px] font-medium text-[#141414] transition-all duration-150 hover:bg-white/85 active:scale-[0.98] sm:w-auto sm:px-6"
                >
                  <Play size={17} fill="currentColor" className="text-[#141414]" />
                  Play
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setHeroAutoPlay(false);
                  onSelectMovie?.(current);
                }}
                className={cn(
                  'inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-full px-5 py-[6px] text-[16px] font-medium transition-all duration-150 active:scale-[0.98] sm:w-auto sm:px-6',
                  hasTrailer
                    ? 'bg-[rgba(128,128,128,0.4)] text-white backdrop-blur-md hover:bg-[rgba(128,128,128,0.58)]'
                    : 'bg-white text-[#141414] hover:bg-white/85'
                )}
              >
                <Info size={18} strokeWidth={2.2} />
                More Info
              </button>
            </div>
          </div>

          {/* Bottom-Right "Recently added" Pill Badge (exact match to Image 2 O.M screenshot!) */}
          <div className="hidden shrink-0 items-center gap-2 rounded-full border border-white/15 bg-black/60 px-4 py-1.5 text-[12.5px] font-semibold text-white backdrop-blur-md md:inline-flex">
            {isRecent ? (
              <>
                <Megaphone size={14} className="text-primary" />
                <span>Recently added</span>
              </>
            ) : (
              <>
                <span className={cn('h-2 w-2 rounded-full', hasTrailer ? 'bg-primary' : 'bg-white/45')} />
                <span>{hasTrailer ? 'Trailer ready' : 'More details'}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
