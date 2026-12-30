import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Film,
  Play,
  Plus,
  Share2,
  ThumbsUp,
  Ticket,
  Volume2,
  VolumeX,
} from 'lucide-react';
import MovieShowtimesSection from '../theaters/MovieShowtimesSection';
import MovieReviewsSection from './MovieReviewsSection';
import { useEngagement } from '../../context/EngagementContext';
import { useActivePreview, usePreviewSound } from '../../hooks/usePreviewSound';
import { buildMovieDetailsPath } from '../../routes/routePaths';
import { cn, formatTrailerType } from '../../utils/formatters';
import {
  buildYouTubePreviewEmbedUrl,
  sendYouTubeCommand,
  sendYouTubeMuteCommand,
  warmYouTubeTrailer,
} from '../../utils/youtube';
import CastRow from './CastRow';
import FullscreenTrailerPlayer from './FullscreenTrailerPlayer';
import TitleArtwork from './TitleArtwork';

/**
 * Dedicated mobile Title Details experience (<768px) matching uploaded Image 3:
 * - Pure edge-to-edge 16:9 top video preview with NO duplicate navbar (only crisp back arrow + mute toggle).
 * - Explicit full-box iframe sizing so video NEVER clips or shifts right.
 * - Play / double-tap opens FullscreenTrailerPlayer directly.
 * - Clean full-width Play + Watch on YouTube CTAs, synopsis, cast, 4-icon action bar, and red-accent tabs.
 */
export default function MobileDetailsView({ title, related = [] }) {
  const navigate = useNavigate();
  const { isInWatchlist, isLiked, toggleWatchlist, toggleLike, showToast, recordTrailerView } =
    useEngagement();
  const { isMuted, toggleMute } = usePreviewSound();
  const { activePreviewId, claimActivePreview, releaseActivePreview } = useActivePreview();

  const [activeTab, setActiveTab] = useState(
    title?.castProfiles?.length ? 'cast' : 'trailers'
  );
  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const [activeTrailerId, setActiveTrailerId] = useState(
    title?.primaryTrailer?.id || title?.trailers?.[0]?.id || null
  );
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const iframeRef = useRef(null);
  const initialMutedRef = useRef(true); // Start muted on mobile load so OS autoplay policy never stalls video

  useEffect(() => {
    setShowFullPlayer(false);
    setIframeLoaded(false);
    setSynopsisExpanded(false);
    initialMutedRef.current = true; // Keep initial src muted so mobile OS autoplay starts instantly
    const primaryVid = title?.primaryTrailer?.youtubeVideoId || title?.trailers?.[0]?.youtubeVideoId;
    if (primaryVid) warmYouTubeTrailer(primaryVid);
    setActiveTrailerId(title?.primaryTrailer?.id || title?.trailers?.[0]?.id || null);
    setActiveTab(title?.castProfiles?.length ? 'cast' : 'trailers');
    claimActivePreview('mobile-details');
    return () => releaseActivePreview('mobile-details');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title?.id]);

  useEffect(() => {
    if (!showFullPlayer && iframeLoaded && iframeRef.current) {
      sendYouTubeMuteCommand(iframeRef.current, isMuted);
    }
  }, [isMuted, showFullPlayer, iframeLoaded]);

  if (!title) return null;

  const trailers = title.trailers || [];
  const activeTrailer =
    trailers.find((t) => t.id === activeTrailerId) || title.primaryTrailer || trailers[0] || null;
  const videoId = activeTrailer?.youtubeVideoId || null;
  const hasTrailer = Boolean(videoId);
  const saved = isInWatchlist(title.id);
  const liked = isLiked(title.id);
  const previewUrl =
    !showFullPlayer && hasTrailer && activePreviewId === 'mobile-details'
      ? buildYouTubePreviewEmbedUrl(videoId, { muted: initialMutedRef.current })
      : null;

  const castNames = (title.castProfiles?.length
    ? title.castProfiles.map((c) => c.name)
    : (title.castMembers || []).map((c) => (typeof c === 'string' ? c : c?.name))
  )
    .filter(Boolean)
    .slice(0, 4);

  const handlePlay = (trailer = activeTrailer) => {
    if (!trailer) return;
    releaseActivePreview('mobile-details');
    setActiveTrailerId(trailer.id);
    setShowFullPlayer(true);
    recordTrailerView(title.id, trailer.id);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${buildMovieDetailsPath(title.slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: title.title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Link copied to clipboard.');
      }
    } catch {
      // Ignore cancelled share
    }
  };

  const tabs = [
    ...(title.castProfiles?.length ? [{ id: 'cast', label: 'Cast' }] : []),
    { id: 'theaters', label: 'Theaters & Tickets' },
    { id: 'reviews', label: 'Reviews' },
    { id: 'trailers', label: 'Trailers & More' },
    { id: 'more', label: 'More Like This' },
  ];

  return (
    <div className="flex w-full flex-col bg-[#000000] pb-28 text-white md:hidden">
      {/* Pure Mobile Back Bar (matches Image 3 — zero global hamburger navbar!) */}
      <div className="sticky top-0 z-30 flex h-12 items-center justify-between bg-gradient-to-b from-black/95 to-black/70 px-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition active:scale-95 hover:bg-white/10"
        >
          <ArrowLeft size={23} strokeWidth={2.2} />
        </button>
        {hasTrailer && (
          <button
            type="button"
            onClick={() => handlePlay(activeTrailer)}
            className="rounded-full bg-white/12 px-3 py-1 text-[11.5px] font-semibold text-white/90"
          >
            Fullscreen
          </button>
        )}
      </div>

      {/* Full-Width 16:9 Media Stage (locked 100%×100% — never shrinks to 300×150) */}
      <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-black">
        <div className="absolute inset-0 h-full w-full">
          <TitleArtwork
            movie={title}
            variant="banner"
            loading="eager"
            showFallbackTitle={false}
            imgClassName="h-full w-full object-cover object-top"
          />
        </div>

        {previewUrl && (
          <iframe
            ref={iframeRef}
            key={previewUrl}
            src={previewUrl}
            width="100%"
            height="100%"
            loading="eager"
            fetchPriority="high"
            tabIndex={-1}
            title={`${title.title} preview`}
            allow="autoplay; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => {
              setIframeLoaded(true);
              sendYouTubeCommand(iframeRef.current, 'playVideo');
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              minWidth: '100%',
              minHeight: '100%',
              maxWidth: 'none',
              maxHeight: 'none',
              border: 0,
            }}
            className={cn(
              'pointer-events-none transition-opacity duration-100',
              iframeLoaded ? 'opacity-100' : 'opacity-0'
            )}
          />
        )}

        {/* Double-tap / double-click layer to jump straight into FullscreenTrailerPlayer */}
        {hasTrailer && (
          <button
            type="button"
            aria-label="Double tap to watch fullscreen"
            onDoubleClick={() => handlePlay(activeTrailer)}
            className="absolute inset-0 z-10 h-full w-full bg-transparent"
          />
        )}

        {previewUrl && (
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
            className="absolute bottom-3 right-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/55 text-white backdrop-blur-md"
          >
            {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
        )}
      </div>

      {/* Info Block (matches Image 3 cleanly) */}
      <div className="space-y-3.5 bg-[#0a0a0a] px-3.5 pt-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-[1.75rem] font-black leading-[1.08] tracking-tight text-white">
            {title.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-medium text-[#bcbcc2]">
            {title.releaseYear && <span className="tabular-nums text-[#e5e5e7]">{title.releaseYear}</span>}
            {title.ageRating && (
              <span className="rounded-[3px] bg-white/15 px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-white">
                {title.ageRating}
              </span>
            )}
            <span>{title.totalSeasons ? `${title.totalSeasons} ${title.totalSeasons === 1 ? 'Season' : 'Seasons'}` : title.contentTypeLabel}</span>
            {title.duration && <span>{title.duration}</span>}
          </div>
        </div>

        {/* Stacked Full-Width CTAs */}
        <div className="flex flex-col gap-2.5">
          {hasTrailer ? (
            <button
              type="button"
              onTouchStart={() => warmYouTubeTrailer(videoId)}
              onPointerDown={() => warmYouTubeTrailer(videoId)}
              onClick={() => handlePlay(activeTrailer)}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-white text-[15px] font-bold text-[#141414] transition active:scale-[0.98]"
            >
              <Play size={18} fill="currentColor" />
              Play
            </button>
          ) : (
            <div className="flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-white/10 text-[13.5px] font-medium text-[#d4d4d8]">
              <Film size={16} />
              No trailer available yet
            </div>
          )}

          {activeTrailer?.youtubeUrl && (
            <a
              href={activeTrailer.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Watch on YouTube (opens in a new tab)"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-[#262629] text-[14.5px] font-semibold text-white transition active:scale-[0.98]"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true" className="shrink-0 text-[#FF0000]">
                <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
              </svg>
              <span>Watch on YouTube</span>
              <ExternalLink size={13} aria-hidden="true" className="opacity-80" />
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              setActiveTab('theaters');
              document.getElementById('mobile-theaters-panel')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-amber-500 text-[14.5px] font-bold text-black transition active:scale-[0.98]"
          >
            <Ticket size={17} />
            Book Tickets
          </button>
        </div>

        {title.synopsis && (
          <div className="space-y-1">
            <p
              className={cn(
                'text-[13.5px] leading-[1.5] text-[#e5e5e7]',
                !synopsisExpanded && 'line-clamp-3'
              )}
            >
              {title.synopsis}
            </p>
            {title.synopsis.length > 155 && (
              <button
                type="button"
                onClick={() => setSynopsisExpanded((prev) => !prev)}
                className="text-[12.5px] font-semibold text-[#bcbcc2] hover:text-white"
              >
                {synopsisExpanded ? 'less' : 'more'}
              </button>
            )}
          </div>
        )}

        {(castNames.length > 0 || title.director) && (
          <div className="space-y-0.5 text-[12px] leading-snug text-[#9e9ea6]">
            {castNames.length > 0 && (
              <p className="line-clamp-1">
                <span className="font-semibold text-[#bcbcc2]">Starring: </span>
                {castNames.join(', ')}
              </p>
            )}
            {title.director && (
              <p className="line-clamp-1">
                <span className="font-semibold text-[#bcbcc2]">Creator: </span>
                {title.director}
              </p>
            )}
          </div>
        )}

        {/* 4-Icon Action Bar */}
        <div className="grid grid-cols-4 gap-2 pt-2">
          <button
            type="button"
            onClick={() => toggleWatchlist(title.id, title.title)}
            className="flex flex-col items-center gap-1.5 py-2 text-[#e5e5e7] active:scale-95"
          >
            {saved ? <Check size={22} strokeWidth={2.5} /> : <Plus size={22} strokeWidth={2.3} />}
            <span className="text-[11px] font-medium text-[#bcbcc2]">My List</span>
          </button>

          <button
            type="button"
            onClick={() => toggleLike(title.id, title.title)}
            className="flex flex-col items-center gap-1.5 py-2 text-[#e5e5e7] active:scale-95"
          >
            <ThumbsUp size={21} fill={liked ? 'currentColor' : 'none'} />
            <span className="text-[11px] font-medium text-[#bcbcc2]">Rate</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex flex-col items-center gap-1.5 py-2 text-[#e5e5e7] active:scale-95"
          >
            <Share2 size={21} />
            <span className="text-[11px] font-medium text-[#bcbcc2]">Share</span>
          </button>

          {activeTrailer?.youtubeUrl ? (
            <a
              href={activeTrailer.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-1.5 py-2 text-[#e5e5e7] active:scale-95"
            >
              <ExternalLink size={21} />
              <span className="text-[11px] font-medium text-[#bcbcc2]">YouTube</span>
            </a>
          ) : (
            <div className="flex flex-col items-center gap-1.5 py-2 text-[#52525b]">
              <Film size={21} />
              <span className="text-[11px] font-medium">Details</span>
            </div>
          )}
        </div>
      </div>

      {/* Red Top-Indicator Horizontal Tab Strip */}
      <div className="mt-2 border-t border-white/10 bg-[#0a0a0a]">
        <div className="no-scrollbar flex items-center gap-6 overflow-x-auto px-3.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative shrink-0 py-3.5 text-[14px] font-bold transition-colors',
                  active ? 'text-white' : 'text-[#8e8e93]'
                )}
              >
                {active && (
                  <span className="absolute inset-x-0 top-0 h-[3px] rounded-full bg-primary" />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div id="mobile-theaters-panel" className="px-3.5 pb-6 pt-2">
          {activeTab === 'cast' && title.castProfiles?.length > 0 && (
            <CastRow cast={title.castProfiles} title="" compact />
          )}

          {activeTab === 'theaters' && (
            <MovieShowtimesSection movie={title} compact />
          )}

          {activeTab === 'reviews' && (
            <MovieReviewsSection movieId={title.id} movieTitle={title.title} compact />
          )}

          {activeTab === 'trailers' && (
            <div className="space-y-3">
              {trailers.length > 0 ? (
                trailers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onTouchStart={() => warmYouTubeTrailer(t.youtubeVideoId)}
                    onPointerDown={() => warmYouTubeTrailer(t.youtubeVideoId)}
                    onClick={() => handlePlay(t)}
                    className="flex w-full items-center gap-3 rounded-[8px] bg-[#1b1b1f] p-2 text-left active:scale-[0.99]"
                  >
                    <div className="relative aspect-video w-[118px] shrink-0 overflow-hidden rounded-[6px] bg-black">
                      <TitleArtwork movie={title} src={t.thumbnailUrl} alt={t.title} variant="thumb" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/80 bg-black/50 text-white">
                          <Play size={14} fill="currentColor" />
                        </span>
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] font-semibold text-white">{t.title}</p>
                      <p className="mt-1 text-[11px] text-[#a1a1aa]">{formatTrailerType(t.trailerType)}</p>
                    </div>
                  </button>
                ))
              ) : (
                <p className="py-6 text-center text-[13px] text-[#a1a1aa]">
                  No trailers linked yet.
                </p>
              )}
            </div>
          )}

          {activeTab === 'more' && (
            <div className="grid grid-cols-3 gap-2">
              {related.slice(0, 12).map((rel) => {
                const art = rel.posterUrl || rel.backdropUrl || rel.primaryTrailer?.thumbnailUrl;
                return (
                  <Link
                    key={rel.id}
                    to={buildMovieDetailsPath(rel.slug)}
                    className="relative aspect-[2/3] overflow-hidden rounded-[6px] bg-[#1e1e22]"
                  >
                    {art ? (
                      <img
                        src={art}
                        alt={rel.title}
                        loading="lazy"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-1.5 text-center text-[10px] font-bold text-white/85">
                        {rel.title}
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Cinema Player (works seamlessly on double-tap & Play button!) */}
      {showFullPlayer && activeTrailer && (
        <FullscreenTrailerPlayer
          trailer={activeTrailer}
          titleName={title.title}
          posterUrl={title.backdropUrl || title.posterUrl}
          onClose={() => {
            setShowFullPlayer(false);
            claimActivePreview('mobile-details');
          }}
        />
      )}
    </div>
  );
}
