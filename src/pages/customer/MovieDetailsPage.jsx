import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Film,
  Globe,
  Play,
  Plus,
  RefreshCw,
  ThumbsUp,
  Ticket,
} from 'lucide-react';
import { Badge, Button, EmptyState } from '../../components/common';
import MovieShowtimesSection from '../../components/theaters/MovieShowtimesSection';
import MovieReviewsSection from '../../components/customer/MovieReviewsSection';
import {
  CastRow,
  HeroSkeleton,
  MobileDetailsView,
  MovieCarousel,
  MovieQuickViewModal,
  RowSkeleton,
  TitleArtwork,
  TrailerPlayer,
  TrailerPlayerModal,
} from '../../components/customer';
import { useEngagement } from '../../context/EngagementContext';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { fetchRelatedTitles, fetchTitleBySlug } from '../../services';
import { ROUTES } from '../../routes/routePaths';
import { EMBED_STATUS_META, cn, formatDate, formatTrailerType } from '../../utils/formatters';

export default function MovieDetailsPage() {
  const { slug } = useParams();
  const isDesktop = useIsDesktop();
  const trailerSectionRef = useRef(null);
  const { isInWatchlist, isLiked, toggleWatchlist, toggleLike, recordTrailerView } =
    useEngagement();

  const [title, setTitle] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTrailerId, setActiveTrailerId] = useState(null);
  const [aboutExpanded, setAboutExpanded] = useState(true);
  const [quickViewMovie, setQuickViewMovie] = useState(null);
  const [modalPlayer, setModalPlayer] = useState({ movie: null, trailer: null });

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    setTitle(null);
    setRelated([]);
    try {
      const record = await fetchTitleBySlug(slug);
      setTitle(record);
      if (record) {
        setActiveTrailerId(record.primaryTrailer?.id || record.trailers?.[0]?.id || null);
        try {
          const rel = await fetchRelatedTitles(record, 10);
          setRelated(rel);
        } catch {
          setRelated([]);
        }
      }
    } catch (err) {
      setError(err?.message || 'Unable to load title details.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadDetails();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadDetails]);

  if (loading) {
    return (
      <div className="flex w-full flex-col gap-8 pb-16">
        <HeroSkeleton />
        <RowSkeleton count={4} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load title"
          description={error}
          className="w-full max-w-lg"
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="primary" size="md" className="rounded-full" onClick={loadDetails}>
                <RefreshCw size={16} />
                Retry
              </Button>
              <Link to={ROUTES.MOVIES}>
                <Button variant="outline" size="md" className="rounded-full">
                  Back to Catalog
                </Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (!title) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center px-[3.5%] py-16">
        <EmptyState
          icon={Film}
          title="Title not found"
          description="This title may be unpublished, removed, or the link may be incorrect."
          className="w-full max-w-lg"
          action={
            <Link to={ROUTES.MOVIES}>
              <Button variant="primary" size="md" className="rounded-full">
                <ArrowLeft size={16} />
                Explore Catalog
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const trailers = title.trailers || [];
  const activeTrailer =
    trailers.find((t) => t.id === activeTrailerId) || title.primaryTrailer || trailers[0] || null;
  const hasTrailer = Boolean(activeTrailer?.youtubeVideoId);
  const saved = isInWatchlist(title.id);
  const liked = isLiked(title.id);
  const castList = (title.castMembers || [])
    .map((c) => (typeof c === 'string' ? c : c?.name))
    .filter(Boolean);

  const handlePlay = (trailer = activeTrailer) => {
    if (!trailer) return;
    setActiveTrailerId(trailer.id);
    recordTrailerView(title.id, trailer.id);
    setModalPlayer({ movie: title, trailer });
  };

  // Unmount mobile vs desktop trees strictly so hidden <TrailerPlayer autoplay=1> NEVER plays double audio!
  if (!isDesktop) {
    return (
      <div className="flex w-full min-w-0 flex-col bg-[#141414] pb-6 overflow-x-clip">
        <MobileDetailsView title={title} related={related} />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#141414] pb-20 overflow-x-clip">
      {/* Desktop Title Details (>=768px) */}
      <div className="flex w-full min-w-0 flex-col">
      {/* Rounded Inset Detail Billboard Hero */}
      <section className="relative px-[3.5%] pb-8 pt-4">
        <div className="relative min-h-[380px] overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#161618] shadow-[0_28px_72px_rgba(0,0,0,0.68)] sm:min-h-[460px]">
          <div className="absolute inset-0">
            <TitleArtwork
              movie={title}
              variant="hero"
              loading="eager"
              showFallbackTitle={false}
            />
            <div className="hero-vignette-left pointer-events-none absolute inset-0" aria-hidden="true" />
            <div className="hero-vignette-bottom pointer-events-none absolute inset-0" aria-hidden="true" />
          </div>

          <div className="relative z-10 flex min-h-[380px] flex-col justify-between p-6 sm:min-h-[460px] sm:p-10 lg:p-12">
            <Link
              to={ROUTES.MOVIES}
              className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-black/50 px-3.5 py-1.5 text-[12px] font-medium text-[#e5e5e7] backdrop-blur-md transition-colors hover:bg-black/75 hover:text-white"
            >
              <ArrowLeft size={14} />
              Back to Catalog
            </Link>

            <div className="max-w-3xl space-y-4 pt-10">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#e5e5e7]">
                <img src="/assets/branding/netflix-mark.png" alt="" aria-hidden="true" className="h-4 w-4" />
                <span>{[...new Set([title.industry?.name, title.contentTypeLabel].filter(Boolean))].join(' • ')}</span>
                {title.isInternational && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] tracking-wider text-white">
                    International
                  </span>
                )}
              </div>

              <h1 className="font-display text-[2.1rem] font-black uppercase leading-[1.0] tracking-[-0.03em] text-white drop-shadow sm:text-[3.35rem]">
                {title.title}
              </h1>

              {title.originalTitle && title.originalTitle !== title.title && (
                <p className="text-[13px] text-[#bcbcc2]">
                  Original title: <span className="text-white">{title.originalTitle}</span>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13.5px] font-medium text-[#d4d4d8]">
                {title.releaseYear && <span className="tabular-nums text-white">{title.releaseYear}</span>}
                {title.duration && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock size={14} className="text-primary" />
                    {title.duration}
                  </span>
                )}
                {title.language && (
                  <span className="inline-flex items-center gap-1">
                    <Globe size={14} className="text-primary" />
                    {title.language}
                  </span>
                )}
                {title.country && <span>{title.country}</span>}
                {title.ageRating && (
                  <span className="rounded-[3px] border border-white/35 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {title.ageRating}
                  </span>
                )}
                {title.releaseDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={14} className="text-primary" />
                    {formatDate(title.releaseDate)}
                  </span>
                )}
              </div>

              {title.synopsis && (
                <p className="max-w-2xl text-[15px] leading-[1.58] text-[#ececef] sm:text-[16px]">
                  {title.synopsis}
                </p>
              )}

              {/* Netflix-standard Pill CTAs + Circular My List & Like */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {hasTrailer && (
                  <button
                    type="button"
                    onClick={() => handlePlay(activeTrailer)}
                    className="inline-flex h-11 items-center gap-2 rounded-md bg-white px-7 text-[15px] font-bold text-[#141414] shadow-lg transition-colors hover:bg-white/85"
                  >
                    <Play size={18} fill="currentColor" />
                    Watch Trailer
                  </button>
                )}

                <a
                  href="#showtimes"
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-6 text-[14.5px] font-bold text-white shadow-lg transition-colors hover:bg-[#c11119]"
                >
                  <Ticket size={17} />
                  Book Tickets
                </a>

                <button
                  type="button"
                  aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                  aria-pressed={saved}
                  onClick={() => toggleWatchlist(title.id, title.title)}
                  className={cn(
                    'inline-flex h-11 w-11 items-center justify-center rounded-full border-2 transition-colors',
                    saved
                      ? 'border-white bg-white/15 text-white hover:bg-white/25'
                      : 'border-white/55 bg-black/40 text-white hover:border-white hover:bg-white/15'
                  )}
                >
                  {saved ? <Check size={19} strokeWidth={2.5} /> : <Plus size={19} strokeWidth={2.4} />}
                </button>

                <button
                  type="button"
                  aria-label={liked ? 'Unlike title' : 'Like title'}
                  aria-pressed={liked}
                  onClick={() => toggleLike(title.id, title.title)}
                  className={cn(
                    'inline-flex h-11 w-11 items-center justify-center rounded-full border-2 transition-colors',
                    liked
                      ? 'border-white bg-white/15 text-white hover:bg-white/25'
                      : 'border-white/55 bg-black/40 text-white hover:border-white hover:bg-white/15'
                  )}
                >
                  <ThumbsUp size={17} fill={liked ? 'currentColor' : 'none'} />
                </button>

                {activeTrailer?.youtubeUrl && (
                  <a
                    href={activeTrailer.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Watch on YouTube (opens in a new tab)"
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 bg-[#3f3f43]/75 px-5 text-[14px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-[#525257]/90"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" className="shrink-0 text-[#FF0000]">
                      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
                    </svg>
                    <span>Watch on YouTube</span>
                    <ExternalLink size={13} aria-hidden="true" className="opacity-80" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="w-full space-y-12 px-[3.5%]">
        {/* Trailers & More (inline player + 3-column selector grid) */}
        <section ref={trailerSectionRef} id="trailers" className="scroll-mt-24 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[22px] font-bold tracking-tight text-white">
                Trailers &amp; More
              </h2>
              <p className="mt-1 text-[13.5px] text-[#a1a1aa]">
                Embedded YouTube trailers only — Netflix does not stream full movies or episodes.
              </p>
            </div>
            <span className="text-[13px] text-[#a1a1aa]">
              {trailers.length} {trailers.length === 1 ? 'video' : 'videos'}
            </span>
          </div>

          {trailers.length > 0 ? (
            <div className="space-y-6">
              <div className="max-w-4xl">
                {!modalPlayer.movie ? (
                  <TrailerPlayer trailer={activeTrailer} titleName={title.title} />
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center rounded-md border border-outline bg-black text-sm text-[#a1a1aa]">
                    Playing in fullscreen cinema player...
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:max-w-5xl">
                {trailers.map((t) => {
                  const isSelected = activeTrailer?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handlePlay(t)}
                      className="group/tr flex flex-col gap-2 text-left"
                    >
                      <div
                        className={cn(
                          'relative aspect-video w-full overflow-hidden rounded-lg bg-[#181818] ring-1 transition-all',
                          isSelected ? 'ring-2 ring-white' : 'ring-white/10 group-hover/tr:ring-white/45'
                        )}
                      >
                        <TitleArtwork
                          movie={title}
                          src={t.thumbnailUrl}
                          alt={t.title}
                          variant="thumb"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover/tr:bg-black/45">
                          <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/85 bg-black/55 text-white transition-transform group-hover/tr:scale-110">
                            <Play size={17} fill="currentColor" />
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="line-clamp-1 text-[13.5px] font-semibold text-[#ececef]">
                          {t.title}
                        </p>
                        <a
                          href="#showtimes"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-white/[0.08] px-2 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-primary"
                        >
                          <Ticket size={10} />
                          Tickets
                        </a>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Film}
              title="No trailer available yet"
              description={`No active YouTube trailer is currently linked to ${title.title} in Supabase.`}
              className="max-w-3xl rounded-[14px] border-white/[0.08] bg-[#18181b]"
            />
          )}
        </section>

        {/* Real Theater Showtimes & Ticket Booking */}
        <MovieShowtimesSection movie={title} />

        {/* Real Supabase-backed Audience Reviews & Ratings */}
        <MovieReviewsSection movieId={title.id} movieTitle={title.title} />

        {/* Series / Movie Cast Portraits (real TMDB headshots) */}
        {title.castProfiles?.length > 0 && (
          <CastRow
            cast={title.castProfiles}
            title={title.contentType === 'movie' ? 'Cast' : 'Series Cast'}
          />
        )}

        {/* Expandable About <Title> + Optional OTT Links */}
        <section className="max-w-4xl space-y-4">
          <div className="relative flex items-center justify-center py-2">
            <div className="h-px w-full bg-white/15" />
            <button
              type="button"
              aria-expanded={aboutExpanded}
              onClick={() => setAboutExpanded((prev) => !prev)}
              className="absolute inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-[#0d0d0e] text-white hover:border-white"
            >
              {aboutExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </button>
          </div>

          {aboutExpanded && (
            <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-2">
              <div className="space-y-2 text-[14px] leading-relaxed">
                <h3 className="mb-2 text-[20px] font-normal text-white">
                  About <strong className="font-bold">{title.title}</strong>
                </h3>
                <p>
                  <span className="text-[#7e7e84]">Category: </span>
                  <span className="text-[#e5e5e7]">{title.contentTypeLabel}</span>
                </p>
                {title.industry?.name && (
                  <p>
                    <span className="text-[#7e7e84]">Industry: </span>
                    <span className="text-[#e5e5e7]">{title.industry.name}</span>
                  </p>
                )}
                {title.language && (
                  <p>
                    <span className="text-[#7e7e84]">Language: </span>
                    <span className="text-[#e5e5e7]">
                      {title.language}
                      {title.country ? ` (${title.country})` : ''}
                    </span>
                  </p>
                )}
                {title.director && (
                  <p>
                    <span className="text-[#7e7e84]">Director: </span>
                    <span className="text-[#e5e5e7]">{title.director}</span>
                  </p>
                )}
                {castList.length > 0 && (
                  <p>
                    <span className="text-[#7e7e84]">Cast: </span>
                    <span className="text-[#e5e5e7]">{castList.join(', ')}</span>
                  </p>
                )}
                {title.genres?.length > 0 && (
                  <p>
                    <span className="text-[#7e7e84]">Genres: </span>
                    <span className="text-[#e5e5e7]">
                      {title.genres.map((g) => g.name).join(', ')}
                    </span>
                  </p>
                )}
              </div>

              {title.ottProviders?.length > 0 && (
                <div className="space-y-3 rounded-[12px] border border-white/10 bg-[#18181b] p-5">
                  <h4 className="text-[15px] font-bold text-white">Where to Watch (External)</h4>
                  <div className="space-y-2">
                    {title.ottProviders.map((provider) => (
                      <a
                        key={provider.id}
                        href={provider.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-[8px] border border-white/10 bg-[#222225] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:border-white/35"
                      >
                        <span>{provider.name}</span>
                        <ExternalLink size={14} className="text-[#a1a1aa]" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* More Like This Carousel */}
      {related.length > 0 && (
        <div className="mt-14">
          <MovieCarousel
            id="more-like-this"
            title="More Like This"
            actionLabel="Explore Catalog"
            actionTo={ROUTES.MOVIES}
            movies={related}
            onSelectMovie={setQuickViewMovie}
            onPlayTrailer={(m, t) => {
              const chosen = t || m.primaryTrailer;
              if (chosen) recordTrailerView(m.id, chosen.id);
              setModalPlayer({ movie: m, trailer: chosen });
            }}
          />
        </div>
      )}

      <MovieQuickViewModal
        movie={quickViewMovie}
        onClose={() => setQuickViewMovie(null)}
        onSelectMovie={setQuickViewMovie}
      />

      <TrailerPlayerModal
        movie={modalPlayer.movie}
        initialTrailer={modalPlayer.trailer}
        open={Boolean(modalPlayer.movie)}
        onClose={() => setModalPlayer({ movie: null, trailer: null })}
      />
      </div>
    </div>
  );
}
