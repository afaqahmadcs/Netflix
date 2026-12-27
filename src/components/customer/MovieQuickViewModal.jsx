import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
  Play,
  Plus,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Badge } from '../common';
import { useEngagement } from '../../context/EngagementContext';
import { useActivePreview, usePreviewSound } from '../../hooks/usePreviewSound';
import { fetchRelatedTitles } from '../../services';
import { buildMovieDetailsPath } from '../../routes/routePaths';
import { EMBED_STATUS_META, cn, formatTrailerType } from '../../utils/formatters';
import {
  buildYouTubePreviewEmbedUrl,
  sendYouTubeCommand,
  sendYouTubeMuteCommand,
} from '../../utils/youtube';
import CastRow from './CastRow';
import TitleArtwork from './TitleArtwork';
import TrailerPlayer from './TrailerPlayer';

/**
 * 2026 Netflix More Info Modal (matching Top Gun: Maverick reference screenshot
 * & frames_013, 014, and 016).
 * - ~850px centered rounded dark container (#181818) with smooth vertical scroll.
 * - Top artwork preview automatically plays muted YouTube trailer ~250ms after open
 *   with a circular Mute/Unmute toggle button at bottom-right.
 * - Play Trailer opens full interactive player; My List (+/check) & Like (ThumbsUp).
 * - 2-column metadata grid.
 * - 3-column More Like This grid with bottom gradient fade + circular expand chevron.
 * - 3-column Trailers & More grid.
 * - About <Title> footer block.
 */
export default function MovieQuickViewModal({ movie, onClose, onSelectMovie }) {
  const { isInWatchlist, isLiked, toggleWatchlist, toggleLike, recordTrailerView } =
    useEngagement();
  const { isMuted, toggleMute: toggleGlobalMute } = usePreviewSound();
  const { claimActivePreview, releaseActivePreview } = useActivePreview();

  const [currentMovie, setCurrentMovie] = useState(movie);
  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const [heroAutoPlay, setHeroAutoPlay] = useState(false);
  const [heroIframeLoaded, setHeroIframeLoaded] = useState(false);
  const [activeTrailerId, setActiveTrailerId] = useState(null);
  const [relatedTitles, setRelatedTitles] = useState([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [relatedExpanded, setRelatedExpanded] = useState(false);
  const [modalHeroPaused, setModalHeroPaused] = useState(false);
  const overlayRef = useRef(null);
  const heroBoxRef = useRef(null);
  const heroIframeRef = useRef(null);
  const fullscreenContainerRef = useRef(null);
  const initialMutedRef = useRef(isMuted);

  useEffect(() => {
    setCurrentMovie(movie);
  }, [movie]);

  const closeFullscreenPlayer = () => {
    setShowFullPlayer(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    if (!currentMovie) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (showFullPlayer) closeFullscreenPlayer();
        else onClose?.();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [currentMovie, onClose, showFullPlayer]);

  useEffect(() => {
    if (!currentMovie?.id) return;
    setShowFullPlayer(false);
    setHeroAutoPlay(false);
    setHeroIframeLoaded(false);
    setRelatedExpanded(false);
    setModalHeroPaused(false);
    initialMutedRef.current = isMuted;
    setActiveTrailerId(currentMovie.primaryTrailer?.id || currentMovie.trailers?.[0]?.id || null);
    overlayRef.current?.scrollTo({ top: 0, behavior: 'auto' });

    const autoTimer = setTimeout(() => {
      claimActivePreview('modal');
      setHeroAutoPlay(true);
    }, 250);

    let cancelled = false;
    setLoadingRelated(true);
    fetchRelatedTitles(currentMovie, 12)
      .then((rows) => {
        if (!cancelled) setRelatedTitles(rows);
      })
      .catch(() => {
        if (!cancelled) setRelatedTitles([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRelated(false);
      });

    return () => {
      clearTimeout(autoTimer);
      cancelled = true;
      releaseActivePreview('modal');
    };
  }, [currentMovie?.id, claimActivePreview, releaseActivePreview]);

  useEffect(() => {
    if (heroAutoPlay && heroIframeLoaded && !showFullPlayer && !modalHeroPaused && heroIframeRef.current) {
      sendYouTubeMuteCommand(heroIframeRef.current, isMuted);
    }
  }, [isMuted, heroAutoPlay, heroIframeLoaded, showFullPlayer, modalHeroPaused]);

  // Pause modal preview automatically when scrolling down & auto-resume when scrolling back up
  useEffect(() => {
    const root = overlayRef.current;
    const target = heroBoxRef.current;
    if (!root || !target || showFullPlayer || !heroAutoPlay) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!heroIframeRef.current) return;
        if (!entry.isIntersecting) {
          sendYouTubeCommand(heroIframeRef.current, 'pauseVideo');
          setModalHeroPaused(true);
        } else {
          setModalHeroPaused(false);
          sendYouTubeCommand(heroIframeRef.current, 'playVideo');
          sendYouTubeMuteCommand(heroIframeRef.current, isMuted);
        }
      },
      { root, threshold: 0.25 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [showFullPlayer, heroAutoPlay, isMuted]);

  if (!movie || !currentMovie) return null;

  const trailers = currentMovie.trailers || [];
  const activeTrailer =
    trailers.find((t) => t.id === activeTrailerId) ||
    currentMovie.primaryTrailer ||
    trailers[0] ||
    null;
  const videoId = activeTrailer?.youtubeVideoId || null;
  const embedBlocked =
    activeTrailer?.embedStatus === 'restricted' ||
    activeTrailer?.embedStatus === 'unavailable';
  const hasTrailer = Boolean(videoId);
  const heroPreviewUrl =
    !showFullPlayer && heroAutoPlay && hasTrailer && !embedBlocked
      ? buildYouTubePreviewEmbedUrl(videoId, { muted: initialMutedRef.current })
      : null;

  const saved = isInWatchlist(currentMovie.id);
  const liked = isLiked(currentMovie.id);

  const handlePlay = (trailer = activeTrailer) => {
    if (!trailer) return;
    setActiveTrailerId(trailer.id);
    setHeroAutoPlay(false);
    setShowFullPlayer(true);
    recordTrailerView(currentMovie.id, trailer.id);
    // Request true browser fullscreen cleanly on user Play gesture
    window.setTimeout(() => {
      const el = fullscreenContainerRef.current;
      if (el?.requestFullscreen && !document.fullscreenElement) {
        el.requestFullscreen().catch(() => {});
      }
    }, 60);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    toggleGlobalMute();
    sendYouTubeMuteCommand(heroIframeRef.current, nextMuted);
  };

  const handleSwitchTitle = (nextTitle) => {
    setCurrentMovie(nextTitle);
    onSelectMovie?.(nextTitle);
  };

  const castList = (currentMovie.castMembers || [])
    .map((c) => (typeof c === 'string' ? c : c?.name))
    .filter(Boolean);

  const visibleRelated = relatedExpanded ? relatedTitles : relatedTitles.slice(0, 6);
  const canExpandRelated = relatedTitles.length > 6;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto scroll-smooth bg-black/75 px-3 py-6 backdrop-blur-sm sm:px-6 sm:py-10"
      role="dialog"
      aria-modal="true"
      aria-label={`${currentMovie.title} details`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nf-modal-enter relative w-full max-w-[850px] overflow-hidden rounded-[12px] bg-[#181818] shadow-[0_32px_90px_rgba(0,0,0,0.92)] ring-1 ring-white/[0.08]"
      >
        {/* Floating Circular Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 z-40 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#181818]/90 text-white ring-1 ring-white/15 backdrop-blur-sm transition-colors hover:bg-[#2a2a2d]"
        >
          <X size={20} />
        </button>

        {/* Top Preview Banner (muted autoplay video) */}
        <div ref={heroBoxRef} className="relative aspect-video w-full overflow-hidden bg-[#141416]">
            <TitleArtwork
              movie={currentMovie}
              variant="banner"
              loading="eager"
              showFallbackTitle={false}
              imgClassName="object-top"
            />

            {heroPreviewUrl && (
              <iframe
                ref={heroIframeRef}
                key={heroPreviewUrl}
                src={heroPreviewUrl}
                width="100%"
                height="100%"
                tabIndex={-1}
                title={`${currentMovie.title} trailer preview`}
                allow="autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => setHeroIframeLoaded(true)}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                className={cn(
                  'pointer-events-none border-0 transition-opacity duration-500',
                  heroIframeLoaded ? 'opacity-100' : 'opacity-0'
                )}
              />
            )}

            {/* Clean bottom-only fade (matches Netflix SCENE screenshot: bright & crystal-clear video!) */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#181818] via-[#181818]/45 to-transparent"
              aria-hidden="true"
            />

            <div className="absolute bottom-6 left-6 right-6 flex flex-col gap-3.5 sm:bottom-8 sm:left-10 sm:right-10">
              <h2 className="font-display text-[1.95rem] font-black uppercase leading-none tracking-[-0.025em] text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)] sm:text-[2.95rem]">
                {currentMovie.title}
              </h2>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {hasTrailer ? (
                    <button
                      type="button"
                      onClick={() => handlePlay(activeTrailer)}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-[6px] bg-white px-6 text-[14.5px] font-bold text-[#141414] transition-colors hover:bg-white/85"
                    >
                      <Play size={17} fill="currentColor" />
                      Play
                    </button>
                  ) : (
                    <span className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-white/10 px-4 text-[13px] font-medium text-[#d4d4d8]">
                      <Film size={15} />
                      No trailer yet
                    </span>
                  )}

                  <button
                    type="button"
                    aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                    aria-pressed={saved}
                    onClick={() => toggleWatchlist(currentMovie.id, currentMovie.title)}
                    className={cn(
                      'inline-flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors',
                      saved
                        ? 'border-white bg-white/15 text-white hover:bg-white/25'
                        : 'border-white/55 bg-[#2a2a2d]/50 text-white hover:border-white hover:bg-white/15'
                    )}
                  >
                    {saved ? <Check size={18} strokeWidth={2.5} /> : <Plus size={18} strokeWidth={2.4} />}
                  </button>

                  <button
                    type="button"
                    aria-label={liked ? 'Unlike title' : 'Like title'}
                    aria-pressed={liked}
                    onClick={() => toggleLike(currentMovie.id, currentMovie.title)}
                    className={cn(
                      'inline-flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors',
                      liked
                        ? 'border-white bg-white/15 text-white hover:bg-white/25'
                        : 'border-white/55 bg-[#2a2a2d]/50 text-white hover:border-white hover:bg-white/15'
                    )}
                  >
                    <ThumbsUp size={16} fill={liked ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {/* Bottom-Right Circular Mute / Unmute Toggle (matches Top Gun screenshot!) */}
                {heroPreviewUrl ? (
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={isMuted ? 'Unmute trailer preview' : 'Mute trailer preview'}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/50 bg-black/45 text-white backdrop-blur-sm transition-colors hover:border-white hover:bg-black/75"
                  >
                    {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                ) : null}
              </div>
            </div>
          </div>

        {/* Modal Body */}
        <div className="space-y-9 px-6 pb-8 pt-6 sm:px-10">
          {/* 2-Column Metadata Section */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.55fr_1fr] md:gap-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[14px] text-[#bcbcc2]">
                {currentMovie.releaseYear && (
                  <span className="font-semibold tabular-nums text-white">
                    {currentMovie.releaseYear}
                  </span>
                )}
                <span>{currentMovie.contentTypeLabel}</span>
                {currentMovie.totalSeasons && <span>{currentMovie.totalSeasons} Seasons</span>}
                {currentMovie.duration && <span>{currentMovie.duration}</span>}
                {currentMovie.ageRating && (
                  <span className="rounded-[3px] border border-white/35 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">
                    {currentMovie.ageRating}
                  </span>
                )}
              </div>

              {currentMovie.maturityNotes && (
                <p className="text-[12.5px] text-[#a1a1aa]">{currentMovie.maturityNotes}</p>
              )}

              <p className="text-[15px] leading-[1.6] text-[#ececef]">
                {currentMovie.synopsis || currentMovie.description || 'No synopsis available yet.'}
              </p>

              <Link
                to={buildMovieDetailsPath(currentMovie.slug)}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 pt-1 text-[13px] font-semibold text-[#7dd3fc] hover:underline"
              >
                Open full title page
                <ExternalLink size={12} />
              </Link>
            </div>

            <div className="space-y-2.5 text-[13.5px] leading-relaxed">
              {currentMovie.industry?.name && (
                <p>
                  <span className="text-[#7e7e84]">Industry: </span>
                  <span className="text-[#e5e5e7]">{currentMovie.industry.name}</span>
                </p>
              )}
              {currentMovie.language && (
                <p>
                  <span className="text-[#7e7e84]">Language: </span>
                  <span className="text-[#e5e5e7]">{currentMovie.language}</span>
                </p>
              )}
              {currentMovie.country && (
                <p>
                  <span className="text-[#7e7e84]">Country: </span>
                  <span className="text-[#e5e5e7]">{currentMovie.country}</span>
                </p>
              )}
              {currentMovie.genres?.length > 0 && (
                <p>
                  <span className="text-[#7e7e84]">Genres: </span>
                  <span className="text-[#e5e5e7]">
                    {currentMovie.genres.map((g) => g.name).join(', ')}
                  </span>
                </p>
              )}
              {currentMovie.director && (
                <p>
                  <span className="text-[#7e7e84]">Director: </span>
                  <span className="text-[#e5e5e7]">{currentMovie.director}</span>
                </p>
              )}
              {castList.length > 0 && (
                <p>
                  <span className="text-[#7e7e84]">Cast: </span>
                  <span className="text-[#e5e5e7]">{castList.slice(0, 6).join(', ')}</span>
                </p>
              )}
            </div>
          </div>

          {/* Series / Movie Cast Portraits (real TMDB headshots) */}
          {currentMovie.castProfiles?.length > 0 && (
            <CastRow
              cast={currentMovie.castProfiles}
              title={currentMovie.contentType === 'movie' ? 'Cast' : 'Series Cast'}
              compact
            />
          )}

          {/* 3-Column More Like This Grid with Bottom Fade + Expand Chevron (exact Top Gun screenshot!) */}
          <section className="space-y-4">
            <h3 className="text-[21px] font-bold tracking-tight text-white">More Like This</h3>

            {loadingRelated ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="nf-shimmer h-64 rounded-[8px]" />
                ))}
              </div>
            ) : relatedTitles.length > 0 ? (
              <div className="relative">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {visibleRelated.map((rel) => {
                    const relSaved = isInWatchlist(rel.id);
                    return (
                      <article
                        key={rel.id}
                        onClick={() => handleSwitchTitle(rel)}
                        className="group/rel flex cursor-pointer flex-col overflow-hidden rounded-[8px] bg-[#2a2a2d]/90 transition-colors hover:bg-[#333337]"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-[#1b1b1d]">
                          <TitleArtwork
                            movie={rel}
                            variant="card"
                            showFallbackTitle={rel.previewSource === 'none'}
                            imgClassName="object-top"
                          />
                          {rel.releaseYear && (
                            <span className="absolute right-2 top-2 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm">
                              {rel.releaseYear}
                            </span>
                          )}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover/rel:opacity-100">
                            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/80 bg-black/50 text-white">
                              <Play size={18} fill="currentColor" />
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-bold text-white">{rel.title}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#bcbcc2]">
                                <span>{rel.contentTypeLabel}</span>
                                {rel.industry?.name && rel.industry.name !== rel.contentTypeLabel && (
                                  <span className="rounded border border-white/25 px-1 py-[1px] text-[10px]">
                                    {rel.industry.name}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={relSaved ? `Remove ${rel.title} from My List` : `Add ${rel.title} to My List`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleWatchlist(rel.id, rel.title);
                              }}
                              className={cn(
                                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                                relSaved
                                  ? 'border-white bg-white/15 text-white'
                                  : 'border-white/45 text-white hover:border-white hover:bg-white/10'
                              )}
                            >
                              {relSaved ? <Check size={14} /> : <Plus size={14} />}
                            </button>
                          </div>

                          {rel.description && (
                            <p className="line-clamp-3 text-[12.5px] leading-[1.45] text-[#c7c7cc]">
                              {rel.description}
                            </p>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {canExpandRelated && (
                  <div
                    className={cn(
                      'relative flex items-center justify-center',
                      !relatedExpanded
                        ? '-mt-14 bg-gradient-to-t from-[#181818] via-[#181818]/90 to-transparent pb-1 pt-14'
                        : 'mt-4 py-2'
                    )}
                  >
                    <div className="h-px w-full bg-white/20" />
                    <button
                      type="button"
                      aria-expanded={relatedExpanded}
                      aria-label={relatedExpanded ? 'Show fewer related titles' : 'Show more related titles'}
                      onClick={() => setRelatedExpanded((prev) => !prev)}
                      className="absolute inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/45 bg-[#181818] text-white transition-colors hover:border-white hover:bg-[#2a2a2d]"
                    >
                      {relatedExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-[8px] bg-[#242426] px-4 py-5 text-[13.5px] text-[#a1a1aa]">
                No related titles found in the catalog yet.
              </p>
            )}
          </section>

          {/* 3-Column Trailers & More Grid */}
          <section className="space-y-4">
            <h3 className="text-[21px] font-bold tracking-tight text-white">
              Trailers &amp; More
            </h3>

            {trailers.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {trailers.map((t) => {
                  const statusMeta = EMBED_STATUS_META[t.embedStatus] || EMBED_STATUS_META.unverified;
                  const isActive = showFullPlayer && activeTrailer?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handlePlay(t)}
                      className="group/tr flex flex-col gap-2 text-left"
                    >
                      <div
                        className={cn(
                          'relative aspect-video w-full overflow-hidden rounded-[8px] bg-[#141416] ring-1 transition-all',
                          isActive ? 'ring-2 ring-primary' : 'ring-white/10 group-hover/tr:ring-white/40'
                        )}
                      >
                        <TitleArtwork
                          movie={currentMovie}
                          src={t.thumbnailUrl}
                          alt={t.title}
                          variant="thumb"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover/tr:bg-black/45">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-black/50 text-white">
                            <Play size={16} fill="currentColor" />
                          </span>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-[#f0f0f2] group-hover/tr:text-white">
                          {t.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-[#a1a1aa]">
                            {formatTrailerType(t.trailerType)}
                          </span>
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-[8px] border border-white/[0.08] bg-[#222225] px-4 py-4 text-[13.5px] text-[#bcbcc2]">
                <Film size={18} className="shrink-0 text-[#8e8e93]" />
                <span>No YouTube trailer is currently linked to {currentMovie.title}.</span>
              </div>
            )}
          </section>

          {/* About <Title> Section (exact bottom typography of Top Gun screenshot) */}
          <section className="space-y-2 border-t border-white/15 pt-6">
            <h3 className="text-[22px] font-normal text-white">
              About <strong className="font-bold">{currentMovie.title}</strong>
            </h3>

            <div className="space-y-1.5 pt-1 text-[13.5px] leading-relaxed">
              {currentMovie.director && (
                <p>
                  <span className="text-[#7e7e84]">Director: </span>
                  <span className="text-[#e5e5e7]">{currentMovie.director}</span>
                </p>
              )}
              {castList.length > 0 && (
                <p>
                  <span className="text-[#7e7e84]">Cast: </span>
                  <span className="text-[#e5e5e7]">{castList.join(', ')}</span>
                </p>
              )}
              <p>
                <span className="text-[#7e7e84]">Category: </span>
                <span className="text-[#e5e5e7]">{currentMovie.contentTypeLabel}</span>
              </p>
              {currentMovie.industry?.name && (
                <p>
                  <span className="text-[#7e7e84]">Industry: </span>
                  <span className="text-[#e5e5e7]">{currentMovie.industry.name}</span>
                </p>
              )}
              {currentMovie.genres?.length > 0 && (
                <p>
                  <span className="text-[#7e7e84]">Genres: </span>
                  <span className="text-[#e5e5e7]">
                    {currentMovie.genres.map((g) => g.name).join(', ')}
                  </span>
                </p>
              )}
              {currentMovie.language && (
                <p>
                  <span className="text-[#7e7e84]">Audio Language: </span>
                  <span className="text-[#e5e5e7]">
                    {currentMovie.language}
                    {currentMovie.country ? ` (${currentMovie.country})` : ''}
                  </span>
                </p>
              )}
              {currentMovie.ageRating && (
                <p className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-[#7e7e84]">Maturity Rating: </span>
                  <span className="rounded-[3px] border border-white/35 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">
                    {currentMovie.ageRating}
                  </span>
                  {currentMovie.maturityNotes && (
                    <span className="text-[#e5e5e7]">{currentMovie.maturityNotes}</span>
                  )}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Fullscreen Trailer Overlay (triggered when clicking Play inside modal) */}
      {showFullPlayer && activeTrailer && (
        <div
          ref={fullscreenContainerRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Playing ${currentMovie.title}`}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[110] flex flex-col bg-black"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-black/90 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold text-white sm:text-[17px]">
                {currentMovie.title}
              </p>
              <p className="truncate text-[12px] text-[#a1a1aa]">
                {activeTrailer.title}
              </p>
            </div>
            <button
              type="button"
              onClick={closeFullscreenPlayer}
              aria-label="Exit fullscreen player"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25"
            >
              <X size={21} />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6">
            <div className="w-full max-w-[1280px]">
              <TrailerPlayer trailer={activeTrailer} titleName={currentMovie.title} autoFocusNotice />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
