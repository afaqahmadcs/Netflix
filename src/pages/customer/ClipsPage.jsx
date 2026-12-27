import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Plus,
  Share2,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MobileBottomNav } from '../../components/customer';
import { useEngagement } from '../../context/EngagementContext';
import { usePreviewSound } from '../../hooks/usePreviewSound';
import { fetchPublishedCatalog, shuffleArray } from '../../services';
import { buildMovieDetailsPath, ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';
import {
  buildYouTubePreviewEmbedUrl,
  sendYouTubeMuteCommand,
} from '../../utils/youtube';

function ClipSlide({ movie, isActive, onToggleMute, isMuted }) {
  const { isInWatchlist, isLiked, toggleWatchlist, toggleLike, showToast, recordTrailerView } =
    useEngagement();
  const iframeRef = useRef(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const initialMutedRef = useRef(isMuted);

  const trailer = movie.primaryTrailer || movie.trailers?.[0];
  const videoId = trailer?.youtubeVideoId || null;
  const saved = isInWatchlist(movie.id);
  const liked = isLiked(movie.id);

  useEffect(() => {
    if (isActive && trailer) {
      initialMutedRef.current = isMuted;
      setIframeLoaded(false);
      recordTrailerView(movie.id, trailer.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, movie.id]);

  useEffect(() => {
    if (isActive && iframeLoaded && iframeRef.current) {
      sendYouTubeMuteCommand(iframeRef.current, isMuted);
    }
  }, [isMuted, isActive, iframeLoaded]);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${buildMovieDetailsPath(movie.slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: movie.title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Title link copied to clipboard.');
      }
    } catch {
      // Ignore cancelled share dialog
    }
  };

  const embedUrl =
    isActive && videoId
      ? buildYouTubePreviewEmbedUrl(videoId, { muted: initialMutedRef.current })
      : null;

  const metaTags = [
    ...new Set([
      movie.contentTypeLabel,
      movie.releaseYear,
      ...(movie.genres || []).slice(0, 2).map((g) => g.name),
    ].filter(Boolean)),
  ];

  const bgImage = movie.posterUrl || movie.backdropUrl || trailer?.thumbnailUrl || null;

  return (
    <article
      data-clip-slide
      className="relative flex h-[100dvh] w-full shrink-0 snap-start items-center justify-center overflow-hidden bg-black"
    >
      {/* Crisp ambient blurred poster background */}
      {bgImage && (
        <img
          src={bgImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
        />
      )}

      {/* Centered Poster / Live Trailer Frame */}
      <div className="relative h-full w-full max-w-[460px] overflow-hidden bg-[#0a0a0b] md:h-[92dvh] md:rounded-[20px] md:border md:border-white/10 md:shadow-[0_30px_90px_rgba(0,0,0,0.9)]">
        {bgImage && (
          <img
            src={bgImage}
            alt={movie.title}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
          />
        )}

        {/* Active YouTube trailer centered in crisp 16:9 inside vertical frame (no cut-off!) */}
        {embedUrl && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-black shadow-2xl">
              <iframe
                ref={iframeRef}
                key={embedUrl}
                src={embedUrl}
                width="100%"
                height="100%"
                tabIndex={-1}
                title={`${movie.title} trailer clip`}
                allow="autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => setIframeLoaded(true)}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                className={cn(
                  'border-0 transition-opacity duration-500',
                  iframeLoaded ? 'opacity-100' : 'opacity-0'
                )}
              />
            </div>
          </div>
        )}

        {/* Scrims for legible overlay UI */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 via-black/30 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/95 via-black/55 to-transparent" />

        {/* Right-side Circular Action Stack (matches 1000659971.jpg!) */}
        <div className="absolute bottom-44 right-3.5 z-20 flex flex-col items-center gap-3 md:bottom-24">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute trailer' : 'Mute trailer'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
          >
            {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>

          <button
            type="button"
            onClick={() => toggleWatchlist(movie.id, movie.title)}
            aria-label={saved ? 'Remove from My List' : 'Add to My List'}
            className="flex flex-col items-center gap-1"
          >
            <span
              className={cn(
                'inline-flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-transform active:scale-90',
                saved
                  ? 'border-white bg-white/20 text-white'
                  : 'border-white/25 bg-black/55 text-white'
              )}
            >
              {saved ? <Check size={20} strokeWidth={2.5} /> : <Plus size={20} strokeWidth={2.4} />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleLike(movie.id, movie.title)}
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

          <button
            type="button"
            onClick={handleShare}
            aria-label={`Share ${movie.title}`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
          >
            <Share2 size={18} />
          </button>

          <Link
            to={buildMovieDetailsPath(movie.slug)}
            aria-label={`Details for ${movie.title}`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90"
          >
            <Info size={19} />
          </Link>
        </div>

        {/* Bottom-left Title, Tags, Synopsis + Circular Poster Chip (matches 1000659971.jpg!) */}
        <div className="absolute inset-x-0 bottom-24 z-20 flex items-end justify-between gap-3 px-4 md:bottom-6">
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="font-display text-[1.35rem] font-black leading-tight text-white drop-shadow line-clamp-2">
              {movie.title}
            </h2>
            {metaTags.length > 0 && (
              <p className="truncate text-[12px] font-semibold text-[#e5e5e7]">
                {metaTags.join(' • ')}
              </p>
            )}
            {movie.description && (
              <p className="line-clamp-2 text-[12.5px] leading-snug text-[#d4d4d8]">
                {movie.description}
              </p>
            )}
          </div>

          <Link
            to={buildMovieDetailsPath(movie.slug)}
            className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-white/70 bg-[#18181b] shadow-lg"
          >
            {bgImage && (
              <img
                src={movie.posterUrl || bgImage}
                alt=""
                className="h-full w-full object-cover object-top"
              />
            )}
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Full-screen vertical Shorts / Clips trailer discovery feed (/clips).
 * Matches uploaded mobile reference 1000659971.jpg with real Supabase YouTube trailers.
 */
export default function ClipsPage() {
  const { isMuted, toggleMute } = usePreviewSound();
  const [clips, setClips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);

  const loadClips = useCallback(async () => {
    setLoading(true);
    try {
      const catalog = await fetchPublishedCatalog();
      const playable = catalog.filter(
        (m) =>
          m.primaryTrailer?.youtubeVideoId &&
          m.primaryTrailer.embedStatus !== 'restricted' &&
          m.primaryTrailer.embedStatus !== 'unavailable'
      );
      setClips(shuffleArray(playable));
    } catch {
      setClips([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClips();
  }, [loadClips]);

  // Track which vertical clip is currently visible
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

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[12px] font-semibold tracking-wide text-white backdrop-blur-md">
            Shorts {progressText && `• ${progressText}`}
          </span>
        </div>
      </div>

      {/* Desktop Up/Down Step Controls */}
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

      {loading ? (
        <div className="flex h-full items-center justify-center">
          <div className="nf-shimmer h-[78dvh] w-[92vw] max-w-[420px] rounded-[20px]" />
        </div>
      ) : clips.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          <p className="text-lg font-bold">No trailer clips available</p>
          <Link
            to={ROUTES.HOME}
            className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black"
          >
            Back to Home
          </Link>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="no-scrollbar h-[100dvh] w-full snap-y snap-mandatory overflow-y-auto scroll-smooth"
        >
          {clips.map((movie, idx) => (
            <ClipSlide
              key={movie.id}
              movie={movie}
              isActive={idx === activeIndex}
              isMuted={isMuted}
              onToggleMute={toggleMute}
            />
          ))}
        </div>
      )}

      <MobileBottomNav />
    </div>
  );
}
