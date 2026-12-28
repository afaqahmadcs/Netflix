import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  Plus,
  Share2,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MobileBottomNav } from '../../components/customer';
import { VERTICAL_SHORTS_CLIPS } from '../../data/shortsClips';
import { useEngagement } from '../../context/EngagementContext';
import { usePreviewSound } from '../../hooks/usePreviewSound';
import { fetchPublishedCatalog, shuffleArray } from '../../services';
import { buildMovieDetailsPath, ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';
import {
  buildYouTubePreviewEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  sendYouTubeCommand,
  sendYouTubeMuteCommand,
  warmYouTubeTrailer,
} from '../../utils/youtube';

function normalizeKey(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function ClipSlide({ clip, isActive, isNext, onToggleMute, isMuted }) {
  const { isInWatchlist, isLiked, toggleWatchlist, toggleLike, showToast } = useEngagement();
  const iframeRef = useRef(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const videoId = clip.youtubeVideoId;
  const linkedMovie = clip.movie || null;
  const saved = linkedMovie ? isInWatchlist(linkedMovie.id) : false;
  const liked = linkedMovie ? isLiked(linkedMovie.id) : false;
  const watchUrl = buildYouTubeWatchUrl(videoId);

  // Keep player mounted when active OR immediately next so swiping up starts playback in milliseconds!
  const shouldMountPlayer = isActive || isNext;

  // Freeze initial embed URL while mounted so next->active NEVER reloads the iframe!
  const stableEmbedUrlRef = useRef(null);
  if (!shouldMountPlayer) {
    stableEmbedUrlRef.current = null;
  } else if (!stableEmbedUrlRef.current) {
    stableEmbedUrlRef.current = buildYouTubePreviewEmbedUrl(videoId, {
      muted: true,
      autoplay: isActive,
    });
  }
  const embedUrl = stableEmbedUrlRef.current;

  useEffect(() => {
    if (!shouldMountPlayer) {
      setIframeLoaded(false);
    }
  }, [shouldMountPlayer]);

  useEffect(() => {
    if (isActive) {
      if (iframeLoaded && iframeRef.current) {
        sendYouTubeMuteCommand(iframeRef.current, isMuted);
        sendYouTubeCommand(iframeRef.current, 'playVideo');
      }
    } else if (isNext && iframeLoaded && iframeRef.current) {
      sendYouTubeMuteCommand(iframeRef.current, true);
      sendYouTubeCommand(iframeRef.current, 'pauseVideo');
    }
  }, [isActive, isNext, isMuted, iframeLoaded, clip.id]);

  useEffect(() => {
    if (shouldMountPlayer) warmYouTubeTrailer(videoId);
  }, [shouldMountPlayer, videoId]);

  const handleShare = async () => {
    const shareUrl = linkedMovie
      ? `${window.location.origin}${buildMovieDetailsPath(linkedMovie.slug)}`
      : watchUrl;
    try {
      if (navigator.share) {
        await navigator.share({ title: clip.title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Clip link copied to clipboard.');
      }
    } catch {
      // Ignore cancelled share dialog
    }
  };

  const bgImage =
    linkedMovie?.posterUrl ||
    linkedMovie?.backdropUrl ||
    buildYouTubeThumbnailUrl(videoId, 'hqdefault');

  return (
    <article
      data-clip-slide
      className="relative flex h-[100dvh] w-full shrink-0 snap-start items-center justify-center overflow-hidden bg-black"
    >
      {/* Ambient blurred background on desktop */}
      {bgImage && (
        <img
          src={bgImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl"
        />
      )}

      {/* Full 9:16 Vertical Shorts Stage */}
      <div className="relative h-full w-full max-w-[460px] overflow-hidden bg-[#0a0a0b] md:aspect-[9/16] md:h-[94dvh] md:w-auto md:rounded-[20px] md:border md:border-white/10 md:shadow-[0_30px_90px_rgba(0,0,0,0.9)]">
        {bgImage && (
          <img
            src={bgImage}
            alt={clip.title}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
          />
        )}

        {/* Full-bleed vertical 9:16 YouTube Short iframe (kept stable across next->active so ZERO reload!) */}
        {embedUrl && (
          <iframe
            ref={iframeRef}
            key={clip.id}
            src={embedUrl}
            width="100%"
            height="100%"
            loading="eager"
            fetchPriority={isActive ? 'high' : 'low'}
            tabIndex={-1}
            title={`${clip.title} vertical short`}
            allow="autoplay; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => {
              setIframeLoaded(true);
              if (isActive) {
                sendYouTubeMuteCommand(iframeRef.current, isMuted);
                sendYouTubeCommand(iframeRef.current, 'playVideo');
              } else {
                sendYouTubeMuteCommand(iframeRef.current, true);
                sendYouTubeCommand(iframeRef.current, 'pauseVideo');
              }
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              minWidth: '100%',
              minHeight: '100%',
              border: 0,
            }}
            className={cn(
              'transition-opacity duration-100',
              iframeLoaded && isActive ? 'opacity-100' : 'opacity-0'
            )}
          />
        )}

        {/* Scrims for legible overlay UI */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28 bg-gradient-to-b from-black/75 via-black/25 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-60 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />

        {/* Right-side Circular Action Stack */}
        <div className="absolute bottom-40 right-3.5 z-20 flex flex-col items-center gap-3 md:bottom-24">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute short' : 'Mute short'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
          >
            {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>

          {linkedMovie && (
            <>
              <button
                type="button"
                onClick={() => toggleWatchlist(linkedMovie.id, linkedMovie.title)}
                aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                className={cn(
                  'inline-flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-90',
                  saved
                    ? 'border-white bg-white/20 text-white'
                    : 'border-white/25 bg-black/55 text-white'
                )}
              >
                {saved ? <Check size={20} strokeWidth={2.5} /> : <Plus size={20} strokeWidth={2.4} />}
              </button>

              <button
                type="button"
                onClick={() => toggleLike(linkedMovie.id, linkedMovie.title)}
                aria-label={liked ? 'Unlike' : 'Like'}
                className={cn(
                  'inline-flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-90',
                  liked
                    ? 'border-white bg-white/20 text-white'
                    : 'border-white/25 bg-black/55 text-white'
                )}
              >
                <ThumbsUp size={18} fill={liked ? 'currentColor' : 'none'} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleShare}
            aria-label={`Share ${clip.title}`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
          >
            <Share2 size={18} />
          </button>

          {linkedMovie ? (
            <Link
              to={buildMovieDetailsPath(linkedMovie.slug)}
              aria-label={`Details for ${clip.title}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
            >
              <Info size={19} />
            </Link>
          ) : (
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Watch ${clip.title} on YouTube`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
            >
              <ExternalLink size={18} />
            </a>
          )}
        </div>

        {/* Bottom-left Title & Metadata + Circular Poster Chip */}
        <div className="absolute inset-x-0 bottom-24 z-20 flex items-end justify-between gap-3 px-4 md:bottom-6">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-display text-[1.3rem] font-black leading-tight text-white drop-shadow line-clamp-2">
              {clip.title}
            </h2>
            <p className="truncate text-[12px] font-semibold text-[#e5e5e7]">
              9:16 Short Clip{linkedMovie?.releaseYear ? ` • ${linkedMovie.releaseYear}` : ''}
            </p>
          </div>

          {linkedMovie ? (
            <Link
              to={buildMovieDetailsPath(linkedMovie.slug)}
              className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-white/75 bg-[#18181b] shadow-lg"
            >
              <img
                src={linkedMovie.posterUrl || bgImage}
                alt=""
                className="h-full w-full object-cover object-top"
              />
            </Link>
          ) : (
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-white/75 bg-[#18181b] shadow-lg"
            >
              <img src={bgImage} alt="" className="h-full w-full object-cover" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Full-screen vertical 9:16 Shorts feed (/clips).
 * Displays all curated Phase 6 & Phase 7 vertical YouTube Shorts clips freshly shuffled on EVERY visit.
 */
export default function ClipsPage() {
  const { isMuted, toggleMute } = usePreviewSound();
  const [clips, setClips] = useState(() => shuffleArray(VERTICAL_SHORTS_CLIPS));
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);

  const enrichWithCatalog = useCallback(async () => {
    try {
      const catalog = await fetchPublishedCatalog();
      const byTitle = new Map();
      for (const m of catalog || []) {
        const key = normalizeKey(m.title);
        if (key && !byTitle.has(key)) byTitle.set(key, m);
      }
      setClips((prev) =>
        prev.map((c) => ({
          ...c,
          movie: byTitle.get(normalizeKey(c.title)) || null,
        }))
      );
    } catch {
      // Standalone Shorts clips still play perfectly even if catalog fetch fails
    }
  }, []);

  useEffect(() => {
    enrichWithCatalog();
  }, [enrichWithCatalog]);

  // Track which vertical short is currently active
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !clips.length) return undefined;
    const slides = [...root.querySelectorAll('[data-clip-slide]')];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = slides.indexOf(entry.target);
            if (idx >= 0) setActiveIndex(idx);
          }
        }
      },
      { root, threshold: 0.65 }
    );
    slides.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [clips]);

  const jumpTo = (nextIdx) => {
    const root = containerRef.current;
    if (!root) return;
    const clamped = Math.max(0, Math.min(clips.length - 1, nextIdx));
    const slides = root.querySelectorAll('[data-clip-slide]');
    slides[clamped]?.scrollIntoView({ behavior: 'smooth' });
  };

  const progressText = useMemo(
    () => (clips.length ? `${activeIndex + 1} / ${clips.length}` : ''),
    [activeIndex, clips.length]
  );

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      {/* Top Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-4 pt-4">
        <Link
          to={ROUTES.HOME}
          aria-label="Back to Home"
          className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/80"
        >
          <ArrowLeft size={20} />
        </Link>

        <span className="rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[12px] font-semibold tracking-wide text-white backdrop-blur-md">
          Shorts {progressText && `• ${progressText}`}
        </span>
      </div>

      {/* Desktop Up/Down Controls */}
      {clips.length > 1 && (
        <div className="fixed right-6 top-1/2 z-40 hidden -translate-y-1/2 flex-col gap-3 md:flex">
          <button
            type="button"
            onClick={() => jumpTo(activeIndex - 1)}
            disabled={activeIndex <= 0}
            aria-label="Previous clip"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#1c1c1e]/85 text-white backdrop-blur-md transition hover:bg-[#2c2c2f] disabled:opacity-35"
          >
            <ChevronUp size={22} />
          </button>
          <button
            type="button"
            onClick={() => jumpTo(activeIndex + 1)}
            disabled={activeIndex >= clips.length - 1}
            aria-label="Next clip"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#1c1c1e]/85 text-white backdrop-blur-md transition hover:bg-[#2c2c2f] disabled:opacity-35"
          >
            <ChevronDown size={22} />
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className="no-scrollbar h-[100dvh] w-full snap-y snap-mandatory overflow-y-auto scroll-smooth"
      >
        {clips.map((clip, idx) => (
          <ClipSlide
            key={clip.id}
            clip={clip}
            isActive={idx === activeIndex}
            isNext={idx === activeIndex + 1}
            isMuted={isMuted}
            onToggleMute={toggleMute}
          />
        ))}
      </div>

      <MobileBottomNav />
    </div>
  );
}
