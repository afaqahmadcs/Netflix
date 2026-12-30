import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Box,
  Clock,
  Eye,
  Grid,
  Lightbulb,
  LightbulbOff,
  Loader2,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Ticket,
  X,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import CinemaBookingStudio2D from '../../components/seating/CinemaBookingStudio2D';
import { useEngagement } from '../../context/EngagementContext';
import {
  buildMovieDetailsPath,
  buildSeatSelectionPath,
  buildTheaterDetailsPath,
  ROUTES,
} from '../../routes/routePaths';
import {
  fetchCinemaScreenTrailers,
  fetchHallPreviewContext,
  fetchShowtimeContext,
  fetchShowtimeSeatMap,
  fetchShowtimesForMovie,
  holdSeatsAtomic,
  releaseMySeatHolds,
} from '../../services/bookingService';
import { cn, formatContentType, formatMoneyMinor } from '../../utils/formatters';
import {
  getSeatKey,
  getSeatLabel,
  MAX_SELECTABLE_SEATS,
  seatCanBeSelected,
  summarizeSeatSelection,
} from '../../utils/seating';

const CinemaHall3D = lazy(() => import('../../components/seating/CinemaHall3D'));

function formatCountdown(expiresIso, nowMs) {
  if (!expiresIso) return '';
  const diff = Math.max(0, Math.floor((new Date(expiresIso).getTime() - nowMs) / 1000));
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Fullscreen Cinematic Interactive Seat Selection (inspired by cinema ticketing.mp4).
 * Supports TWO real Supabase-backed modes:
 *   1. Live Showtime Mode (/movies/:slug/seats?showtime=<id>):
 *      uses get_showtime_seat_map(), hold_seats_atomic(), release_my_seat_holds().
 *   2. Real Hall 3D Preview Mode (/theaters/:slug/halls/:hallId):
 *      loads REAL cinemas, halls, seating_sections & seats from Supabase when no showtime exists yet.
 *      Never invents fake showtimes, prices, booked seats, or checkout transactions.
 */
export default function SeatSelectionPage() {
  const { slug, hallId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, showToast } = useEngagement();

  const showtimeId = searchParams.get('showtime') || '';
  const initialViewParam = searchParams.get('view') || '';
  const isPreviewMode = Boolean(hallId) || !showtimeId;
  const mode = isPreviewMode ? 'preview' : 'showtime';

  const [context, setContext] = useState(null);
  const [seats, setSeats] = useState([]);
  const [siblingShowtimes, setSiblingShowtimes] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [focusedSeatKey, setFocusedSeatKey] = useState(null);
  const [viewMode, setViewMode] = useState(
    !isPreviewMode && initialViewParam !== 'seat' && initialViewParam !== '3d' ? '2d' : '3d'
  ); // '3d' | '2d'
  const [cameraMode, setCameraMode] = useState(
    initialViewParam === 'seat' ? 'seatView' : 'overview'
  ); // 'overview' | 'focus' | 'seatView'
  const [lightsDimmed, setLightsDimmed] = useState(initialViewParam === 'seat');
  const [webglFailed, setWebglFailed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [screenTrailers, setScreenTrailers] = useState([]);
  const [trailerIndex, setTrailerIndex] = useState(0);

  // Load real active published YouTube trailers to play muted in a loop on the 3D screen
  useEffect(() => {
    let active = true;
    fetchCinemaScreenTrailers(12)
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length > 0) {
          setScreenTrailers(rows);
          setTrailerIndex(0);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const youtubeTrailerIds = useMemo(() => {
    const ids = [];
    const moviePrimary =
      context?.movie?.trailers?.find((t) => t.is_primary && t.is_active !== false && t.youtube_video_id) ||
      context?.movie?.trailers?.find((t) => t.is_active !== false && t.youtube_video_id);
    if (moviePrimary?.youtube_video_id) ids.push(moviePrimary.youtube_video_id);
    for (const item of screenTrailers) {
      if (item?.youtubeVideoId && !ids.includes(item.youtubeVideoId)) {
        ids.push(item.youtubeVideoId);
      }
    }
    return ids;
  }, [context?.movie, screenTrailers]);

  const handleAdvanceTrailer = useCallback(() => {
    setTrailerIndex((prev) =>
      youtubeTrailerIds.length > 1 ? (prev + 1) % youtubeTrailerIds.length : 0
    );
  }, [youtubeTrailerIds.length]);

  const activeTrailerMeta = useMemo(() => {
    if (youtubeTrailerIds.length === 0) return null;
    const activeId = youtubeTrailerIds[trailerIndex % youtubeTrailerIds.length];
    const match = screenTrailers.find((t) => t.youtubeVideoId === activeId);
    return (
      match ||
      (context?.movie?.title
        ? {
            title: context.movie.title,
            movieSlug: context.movie.slug,
            contentType: context.movie.content_type || 'movie',
          }
        : null)
    );
  }, [youtubeTrailerIds, trailerIndex, screenTrailers, context?.movie]);

  const loadSeatExperience = useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionError(null);

    try {
      if (isPreviewMode) {
        if (!hallId) {
          setError(
            'Select a real showtime from a movie or theater page, or open a hall 3D preview from /theaters.'
          );
          setContext(null);
          setSeats([]);
          return;
        }
        const preview = await fetchHallPreviewContext(slug, hallId);
        if (!preview) {
          setError('This auditorium could not be found or is currently inactive.');
          setContext(null);
          setSeats([]);
          return;
        }
        setContext({
          cinema: preview.cinema,
          hall: preview.hall,
          movie: null,
          currencyCode: preview.currencyCode,
          currencyExponent: preview.currencyExponent,
          isDemo: preview.isDemo,
        });
        setSeats(preview.seats);
        setSelectedKeys([]);
        if (initialViewParam === 'seat' && preview.seats.length > 0) {
          const midIdx = Math.floor(preview.seats.length / 2);
          setFocusedSeatKey(getSeatKey(preview.seats[midIdx]));
          setCameraMode('seatView');
          setLightsDimmed(true);
        } else {
          setFocusedSeatKey(null);
        }
      } else {
        const [stCtx, seatRows] = await Promise.all([
          fetchShowtimeContext(showtimeId),
          fetchShowtimeSeatMap(showtimeId),
        ]);
        if (!stCtx) {
          setError('This showtime could not be found or is no longer available.');
          setContext(null);
          setSeats([]);
          return;
        }
        setContext({
          showtime: stCtx,
          cinema: stCtx.cinema,
          hall: stCtx.hall,
          movie: stCtx.movie,
          startsAt: stCtx.startsAt,
          eventLabel: stCtx.eventLabel,
          currencyCode: stCtx.currencyCode,
          currencyExponent: stCtx.currencyExponent,
          isDemo: Boolean(stCtx.cinema?.is_demo_venue || stCtx.cinema?.brand?.is_demo_reference),
        });
        setSeats(seatRows);
        if (stCtx.movie?.id) {
          fetchShowtimesForMovie(stCtx.movie.id)
            .then((rows) => setSiblingShowtimes(Array.isArray(rows) ? rows : []))
            .catch(() => setSiblingShowtimes([]));
        }
        const preHeldKeys = seatRows
          .filter((s) => s.is_held_by_me && s.effective_state === 'held')
          .map(getSeatKey);
        if (preHeldKeys.length > 0) {
          setSelectedKeys(preHeldKeys);
          setFocusedSeatKey(preHeldKeys[0]);
        } else {
          setSelectedKeys([]);
          setFocusedSeatKey(null);
        }
      }
    } catch (err) {
      setError(err?.message || 'Unable to load auditorium seats.');
    } finally {
      setLoading(false);
    }
  }, [isPreviewMode, hallId, slug, showtimeId, initialViewParam]);

  useEffect(() => {
    loadSeatExperience();
  }, [loadSeatExperience]);

  // Live countdown ticker when user has active server holds
  const myHoldExpiry = useMemo(() => {
    if (mode !== 'showtime') return null;
    const held = seats.filter((s) => s.is_held_by_me && s.my_hold_expires_at);
    if (held.length === 0) return null;
    return held.map((s) => s.my_hold_expires_at).sort()[0];
  }, [seats, mode]);

  useEffect(() => {
    if (!myHoldExpiry) return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [myHoldExpiry]);

  const handleToggleSeat = useCallback(
    (seat, key) => {
      if (!seat || !seatCanBeSelected(seat, mode)) return;
      const seatKey = key || getSeatKey(seat);
      setActionError(null);

      setSelectedKeys((prev) => {
        if (prev.includes(seatKey)) {
          const next = prev.filter((k) => k !== seatKey);
          if (focusedSeatKey === seatKey) {
            setFocusedSeatKey(next[next.length - 1] || null);
            if (next.length === 0 && cameraMode !== 'overview') setCameraMode('overview');
          }
          return next;
        }
        if (prev.length >= MAX_SELECTABLE_SEATS) {
          setActionError(`Maximum ${MAX_SELECTABLE_SEATS} seats can be selected at once.`);
          return prev;
        }
        setFocusedSeatKey(seatKey);
        if (viewMode === '3d' && !webglFailed) {
          setCameraMode('focus');
        }
        return [...prev, seatKey];
      });
    },
    [mode, focusedSeatKey, cameraMode, viewMode, webglFailed]
  );

  const handleToggleSeatView = () => {
    if (cameraMode === 'seatView') {
      setCameraMode('overview');
      setLightsDimmed(false);
      return;
    }
    const targetKey = focusedSeatKey || selectedKeys[selectedKeys.length - 1];
    if (!targetKey) {
      // Pick the sweet-spot center seat automatically so user can always preview View From Seat!
      const midIdx = Math.floor(seats.length / 2);
      const fallbackKey = seats[midIdx] ? getSeatKey(seats[midIdx]) : null;
      if (!fallbackKey) return;
      setFocusedSeatKey(fallbackKey);
    }
    setViewMode('3d');
    setCameraMode('seatView');
    setLightsDimmed(true);
  };

  const handleResetView = () => {
    setCameraMode('overview');
    setLightsDimmed(false);
  };

  const handleHoldAndContinue = async () => {
    if (mode !== 'showtime' || selectedKeys.length === 0) return;
    if (!isAuthenticated) {
      showToast?.('Please sign in to hold seats and continue to checkout.', 'info');
      navigate(`${ROUTES.LOGIN}?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }

    setActionBusy(true);
    setActionError(null);
    try {
      await holdSeatsAtomic(showtimeId, selectedKeys);
      navigate(`${ROUTES.CHECKOUT}?showtime=${encodeURIComponent(showtimeId)}`);
    } catch (err) {
      setActionError(err?.message || 'Could not hold selected seats. Please refresh.');
      await loadSeatExperience();
    } finally {
      setActionBusy(false);
    }
  };

  const handleReleaseMyHolds = async () => {
    if (mode !== 'showtime' || !myHoldExpiry) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await releaseMySeatHolds(showtimeId);
      setSelectedKeys([]);
      setFocusedSeatKey(null);
      setCameraMode('overview');
      await loadSeatExperience();
    } catch (err) {
      setActionError(err?.message || 'Unable to release held seats.');
    } finally {
      setActionBusy(false);
    }
  };

  const summary = useMemo(
    () =>
      summarizeSeatSelection(
        seats,
        selectedKeys,
        context?.currencyCode || 'PKR',
        context?.currencyExponent ?? 0,
        mode
      ),
    [seats, selectedKeys, context, mode]
  );

  const backHref = isPreviewMode
    ? slug
      ? buildTheaterDetailsPath(slug)
      : ROUTES.THEATERS
    : slug
      ? buildMovieDetailsPath(slug)
      : ROUTES.MOVIES;

  if (loading) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#090707] text-white">
        <Loader2 size={28} className="animate-spin text-amber-400" />
        <p className="text-[13px] font-medium text-[#bcbcc2]">Loading auditorium seating…</p>
      </div>
    );
  }

  if (error || !context) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#0c0a0a] px-6 py-12">
        <div className="w-full max-w-xl">
          <EmptyState
            icon={AlertCircle}
            title="Seat selector unavailable"
            description={error || 'Unable to open this auditorium.'}
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button variant="primary" size="md" onClick={loadSeatExperience}>
                  <RefreshCw size={15} />
                  Retry
                </Button>
                <Link to={ROUTES.THEATERS}>
                  <Button variant="secondary" size="md">
                    Browse Theaters
                  </Button>
                </Link>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  if (seats.length === 0) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#0c0a0a] px-6 py-12">
        <div className="w-full max-w-xl">
          <EmptyState
            icon={Ticket}
            title="No seats configured for this auditorium"
            description="Seats have not been generated for this hall yet."
            action={
              <Link to={backHref}>
                <Button variant="primary" size="md">
                  <ArrowLeft size={15} />
                  Go Back
                </Button>
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const effectiveViewMode = webglFailed ? '2d' : viewMode;
  const activeSeatObj = seats.find((s) => getSeatKey(s) === (focusedSeatKey || selectedKeys[0]));
  const holdTimer = myHoldExpiry ? formatCountdown(myHoldExpiry, nowMs) : '';

  if (effectiveViewMode === '2d') {
    return (
      <CinemaBookingStudio2D
        context={context}
        seats={seats}
        selectedKeys={selectedKeys}
        summary={summary}
        siblingShowtimes={siblingShowtimes}
        activeShowtimeId={showtimeId}
        mode={mode}
        isPreviewMode={isPreviewMode}
        webglFailed={webglFailed}
        holdTimer={holdTimer}
        actionBusy={actionBusy}
        actionError={actionError}
        backHref={backHref}
        onToggleSeat={handleToggleSeat}
        onSwitchShowtime={(nextId) => {
          const targetSlug = context?.movie?.slug || slug || 'movie';
          navigate(buildSeatSelectionPath(targetSlug, nextId), { replace: true });
        }}
        onSwitchTo3D={() => setViewMode('3d')}
        onHoldAndContinue={handleHoldAndContinue}
        onReleaseMyHolds={handleReleaseMyHolds}
        onDismissError={() => setActionError(null)}
      />
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090707] text-white">
      {/* Main Interactive Viewport (100% fullscreen matching cinema ticketing.mp4) */}
      <Suspense
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#090707]">
              <Loader2 size={26} className="animate-spin text-amber-400" />
              <p className="text-[12.5px] text-[#bcbcc2]">Initializing 3D cinema hall…</p>
            </div>
          }
        >
          <CinemaHall3D
            seats={seats}
            hall={context.hall}
            cinemaName={context.cinema?.name || ''}
            movieTitle={context.movie?.title || activeTrailerMeta?.title || ''}
            posterUrl={context.movie?.poster_url || null}
            youtubeTrailerIds={youtubeTrailerIds}
            trailerStartIndex={trailerIndex}
            selectedIds={selectedKeys}
            focusedSeatKey={focusedSeatKey}
            cameraMode={cameraMode}
            lightsDimmed={lightsDimmed}
            mode={mode}
            currencyCode={context.currencyCode}
            currencyExponent={context.currencyExponent}
            onToggleSeat={handleToggleSeat}
            onRequestSeatView={(_seat, seatKey) => {
              setFocusedSeatKey(seatKey);
              setViewMode('3d');
              setCameraMode('seatView');
              setLightsDimmed(true);
            }}
            onRequestOverview={handleResetView}
            onTrailerEnded={handleAdvanceTrailer}
            onTrailerError={handleAdvanceTrailer}
            onWebGLUnavailable={() => {
              setWebglFailed(true);
              setViewMode('2d');
            }}
          />
        </Suspense>

      {/* Minimal Floating Top Bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-5">
        <div className="pointer-events-auto flex max-w-[75%] items-center gap-2.5 sm:max-w-lg">
          <Link
            to={backHref}
            aria-label="Back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-black/80"
          >
            <ArrowLeft size={17} />
          </Link>

          <div className="min-w-0 rounded-[14px] border border-white/12 bg-black/60 px-3.5 py-2 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-[13.5px] font-bold text-white sm:text-[14.5px]">
                {context.movie?.title || context.hall?.name}
              </p>
              {isPreviewMode ? (
                <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                  3D Preview
                </span>
              ) : (
                holdTimer && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/50 bg-primary/20 px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-red-100">
                    <Clock size={10} />
                    Hold {holdTimer}
                  </span>
                )
              )}
            </div>
            <p className="truncate text-[11px] text-[#bcbcc2]">
              {context.cinema?.name} · {context.hall?.name}
              {context.currencyCode ? ` · ${context.currencyCode}` : ''}
            </p>
          </div>
        </div>

        {/* Sleek View / Lights Controls */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {!webglFailed && (
            <div
              role="group"
              aria-label="Seat map view mode"
              className="inline-flex rounded-full border border-white/15 bg-black/65 p-1 backdrop-blur-md"
            >
              <button
                type="button"
                aria-label="3D Hall"
                onClick={() => setViewMode('3d')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition-colors',
                  effectiveViewMode === '3d' ? 'bg-white text-black' : 'text-[#d4d4d8] hover:text-white'
                )}
              >
                <Box size={13} />
                <span className="hidden sm:inline">3D Hall</span>
              </button>
              <button
                type="button"
                aria-label="2D Map"
                onClick={() => {
                  setViewMode('2d');
                  setCameraMode('overview');
                }}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition-colors',
                  effectiveViewMode === '2d' ? 'bg-white text-black' : 'text-[#d4d4d8] hover:text-white'
                )}
              >
                <Grid size={13} />
                <span className="hidden sm:inline">2D Map</span>
              </button>
            </div>
          )}

          {effectiveViewMode === '3d' && (
            <>
              <button
                type="button"
                onClick={() => setLightsDimmed((prev) => !prev)}
                aria-pressed={lightsDimmed}
                title={lightsDimmed ? 'Brighten house lights' : 'Dim house lights'}
                className={cn(
                  'inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold backdrop-blur-md transition-colors',
                  lightsDimmed
                    ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                    : 'border-white/15 bg-black/65 text-[#e5e5e7] hover:border-white/35'
                )}
              >
                {lightsDimmed ? <LightbulbOff size={14} /> : <Lightbulb size={14} />}
                <span className="hidden md:inline">{lightsDimmed ? 'Lights Off' : 'Lights On'}</span>
              </button>

              {cameraMode !== 'overview' && (
                <button
                  type="button"
                  onClick={handleResetView}
                  title="Reset camera overview"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 text-[11.5px] font-semibold text-[#e5e5e7] backdrop-blur-md transition-colors hover:border-white/35"
                >
                  <RotateCcw size={14} />
                  <span className="hidden md:inline">Overview</span>
                </button>
              )}

              {youtubeTrailerIds.length > 1 && (
                <button
                  type="button"
                  onClick={() => setTrailerIndex((prev) => (prev + 1) % youtubeTrailerIds.length)}
                  aria-label="Next trailer on screen"
                  title="Next muted trailer on screen"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 text-[11.5px] font-semibold text-[#e5e5e7] backdrop-blur-md transition-colors hover:border-amber-400/50 hover:text-amber-200"
                >
                  <SkipForward size={14} />
                  <span className="hidden md:inline">Next Trailer</span>
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Seat View Drag Hint (clears wrapped mobile header row cleanly!) */}
      {effectiveViewMode === '3d' && cameraMode === 'seatView' && (
        <div className="pointer-events-none absolute left-1/2 top-36 z-20 w-max max-w-[92vw] -translate-x-1/2 rounded-full border border-white/15 bg-black/65 px-3.5 py-1 text-center text-[11px] font-medium text-[#e5e5e7] backdrop-blur-md sm:top-24">
          Seated in {activeSeatObj ? `Seat ${getSeatLabel(activeSeatObj)}` : 'auditorium'} · Drag to look around 360°
        </div>
      )}

      {/* Action / Error Toast */}
      {actionError && (
        <div className="absolute left-1/2 top-20 z-30 flex w-[90%] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-[12px] border border-rose-400/40 bg-rose-950/90 px-4 py-2.5 text-[12.5px] text-rose-100 backdrop-blur-md">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="text-rose-200 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Floating Bottom Stack: Now-Playing Trailer Chip + Hint Pill + Summary Bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 px-3 sm:bottom-6 sm:px-6">
        {effectiveViewMode === '3d' && activeTrailerMeta?.title && (
          <div className="pointer-events-auto flex max-w-[92vw] items-center gap-2.5 rounded-full border border-white/15 bg-black/72 py-1 pl-3 pr-1.5 text-[11.5px] text-white shadow-lg backdrop-blur-md">
            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
            <span className="truncate font-semibold">
              {activeTrailerMeta.title}
            </span>
            <span className="hidden shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#d4d4d8] sm:inline">
              {formatContentType(activeTrailerMeta.contentType)}
            </span>
            {activeTrailerMeta.movieSlug && (
              <Link
                to={`${buildMovieDetailsPath(activeTrailerMeta.movieSlug)}#showtimes`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[10.5px] font-bold text-black transition-colors hover:bg-amber-400"
              >
                <Ticket size={11} />
                Book Tickets
              </Link>
            )}
          </div>
        )}
        {isPreviewMode && effectiveViewMode === '3d' && cameraMode === 'overview' && (
          <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-black/55 px-3.5 py-1 text-[10.5px] text-[#bcbcc2] backdrop-blur-sm sm:flex">
            <span>Drag or 2-finger swipe 360°</span>
            <span>·</span>
            <span>Scroll / pinch to zoom</span>
            <span>·</span>
            <span>Double-click any chair for Seat View</span>
          </div>
        )}

        <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-3 rounded-[18px] border border-white/15 bg-[#121010]/88 p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:px-5 sm:py-3.5">
          {/* Expandable Per-Seat Price Breakdown */}
          {breakdownOpen && summary.itemized.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-[12px] border border-white/10 bg-black/55 px-3 py-2 text-[12px]">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#a1a1aa]">
                Selected Seat Prices
              </p>
              <div className="divide-y divide-white/[0.06]">
                {summary.itemized.map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-3 py-1">
                    <span className="truncate text-[#e5e5e7]">
                      <strong className="text-amber-300">{item.label}</strong> · {item.sectionName} ({item.tierLabel})
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-white">
                      {item.formattedPrice}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          {/* Selected Seats & Real Price */}
          <div className="min-w-0 flex-1">
            {summary.seatCount === 0 ? (
              <div>
                <p className="text-[13.5px] font-bold text-white">
                  Tap any seat to select
                </p>
                <p className="mt-0.5 text-[11.5px] text-[#a1a1aa]">
                  {isPreviewMode
                    ? 'Preview mode · real hall layout, each seat shows its tier modifier.'
                    : 'Choose up to 10 seats · drag 360° to orbit hall.'}
                </p>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBreakdownOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-left text-[13.5px] font-bold text-white hover:text-amber-200"
                  >
                    {summary.seatCount} {summary.seatCount === 1 ? 'Seat' : 'Seats'}
                    <span className="text-[12px] font-semibold text-amber-300">
                      {summary.labels.join(', ')}
                    </span>
                    <span className="text-[10px] text-[#a1a1aa]">
                      {breakdownOpen ? '▲' : '▼'}
                    </span>
                  </button>
                  {myHoldExpiry && (
                    <button
                      type="button"
                      onClick={handleReleaseMyHolds}
                      disabled={actionBusy}
                      className="ml-1 text-[11px] font-medium text-[#bcbcc2] underline hover:text-white"
                    >
                      Release hold
                    </button>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[#bcbcc2]">
                  <span>
                    {isPreviewMode ? 'Total modifier:' : 'Total:'}{' '}
                    <strong className="tabular-nums text-white">
                      {isPreviewMode && summary.totalMinor === 0
                        ? 'Base Price'
                        : isPreviewMode && summary.totalMinor > 0
                          ? `+${summary.formattedTotal}`
                          : summary.formattedTotal}
                    </strong>
                  </span>
                  {isPreviewMode && (
                    <span className="text-[10.5px] text-amber-200/80">(Preview only)</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Primary Actions: White View-From-Seat button + Amber Confirm/Mode button */}
          <div className="flex shrink-0 items-center gap-2">
            {effectiveViewMode === '3d' && (
              <button
                type="button"
                onClick={handleToggleSeatView}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[12.5px] font-bold text-black transition-colors hover:bg-neutral-200 sm:flex-none"
              >
                <Eye size={14} />
                {cameraMode === 'seatView' ? 'Back to Hall' : 'View From Seat'}
              </button>
            )}

            {isPreviewMode ? (
              <Link
                to={backHref}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/20 px-4 text-[12.5px] font-bold text-amber-200 transition-colors hover:bg-amber-500/30 sm:flex-none"
              >
                Venue Details
              </Link>
            ) : (
              <button
                type="button"
                disabled={summary.seatCount === 0 || actionBusy}
                onClick={handleHoldAndContinue}
                className={cn(
                  'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-5 text-[12.5px] font-bold transition-all sm:flex-none',
                  summary.seatCount > 0 && !actionBusy
                    ? 'bg-amber-500 text-black shadow-[0_0_20px_rgba(245,158,11,0.45)] hover:bg-amber-400'
                    : 'cursor-not-allowed bg-white/10 text-[#71717a]'
                )}
              >
                {actionBusy ? <Loader2 size={14} className="animate-spin" /> : <Ticket size={14} />}
                Continue
              </button>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
