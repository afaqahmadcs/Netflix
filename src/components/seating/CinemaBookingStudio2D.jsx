import { useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Box,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Play,
  Ticket,
  X,
} from 'lucide-react';
import { TitleArtwork } from '../customer';
import CinemaSeatMap2D from './CinemaSeatMap2D';
import { buildMovieDetailsPath, ROUTES } from '../../routes/routePaths';
import { cn, formatContentType, formatDuration, formatMoneyMinor } from '../../utils/formatters';

function getDayKey(iso, tz) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: tz || 'UTC',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function getDayParts(iso, tz) {
  if (!iso) return { weekday: '', dayNum: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { weekday: '', dayNum: '' };
  try {
    return {
      weekday: new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        timeZone: tz || 'UTC',
      }).format(d),
      dayNum: new Intl.DateTimeFormat('en-US', {
        day: 'numeric',
        timeZone: tz || 'UTC',
      }).format(d),
      month: new Intl.DateTimeFormat('en-US', {
        month: 'short',
        timeZone: tz || 'UTC',
      }).format(d),
    };
  } catch {
    return { weekday: '', dayNum: String(d.getDate()), month: '' };
  }
}

function formatTimeOnly(iso, tz) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: tz || undefined,
    }).format(d);
  } catch {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

/**
 * Netflix-level Split-Screen Booking Studio (inspired by modern cinema booking dashboards).
 * Left panel: 9:16 artwork + real metadata + Selected Time pills + removable Selected Ticket chips + Total/CTA.
 * Right panel: Glowing curved SCREEN + interactive per-seat pricing grid.
 * Top bar: Horizontal Date Strip + seamless switch to full 360° 3D Hall mode.
 * 100% real Supabase data — zero fabricated ratings, prices, or showtimes.
 */
export default function CinemaBookingStudio2D({
  context,
  seats,
  selectedKeys,
  summary,
  siblingShowtimes = [],
  activeShowtimeId = '',
  mode = 'showtime',
  isPreviewMode = false,
  webglFailed = false,
  holdTimer = '',
  actionBusy = false,
  actionError = null,
  backHref = ROUTES.THEATERS,
  onToggleSeat,
  onSwitchShowtime,
  onSwitchTo3D,
  onHoldAndContinue,
  onReleaseMyHolds,
  onDismissError,
}) {
  const dateScrollRef = useRef(null);
  const tz = context?.cinema?.timezone;
  const movie = context?.movie || null;

  const activeDayKey = useMemo(
    () => getDayKey(context?.startsAt, tz),
    [context?.startsAt, tz]
  );

  // Build unique upcoming dates from REAL sibling showtimes (prioritize same cinema)
  const sameCinemaShowtimes = useMemo(() => {
    if (!context?.cinema?.id) return siblingShowtimes;
    const exact = siblingShowtimes.filter((s) => s.cinema?.id === context.cinema.id);
    return exact.length > 0 ? exact : siblingShowtimes;
  }, [siblingShowtimes, context?.cinema?.id]);

  const dateTabs = useMemo(() => {
    const map = new Map();
    if (context?.startsAt && activeDayKey) {
      map.set(activeDayKey, {
        key: activeDayKey,
        firstShowtimeId: activeShowtimeId,
        ...getDayParts(context.startsAt, tz),
      });
    }
    for (const st of sameCinemaShowtimes) {
      const key = getDayKey(st.startsAt, st.cinema?.timezone || tz);
      if (key && !map.has(key)) {
        map.set(key, {
          key,
          firstShowtimeId: st.id,
          ...getDayParts(st.startsAt, st.cinema?.timezone || tz),
        });
      }
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(0, 14);
  }, [sameCinemaShowtimes, context?.startsAt, activeDayKey, activeShowtimeId, tz]);

  const timesForActiveDay = useMemo(() => {
    if (!activeDayKey) return [];
    const list = sameCinemaShowtimes.filter(
      (s) => getDayKey(s.startsAt, s.cinema?.timezone || tz) === activeDayKey
    );
    if (list.length === 0 && context?.startsAt) {
      return [
        {
          id: activeShowtimeId,
          startsAt: context.startsAt,
          hall: context.hall,
          cinema: context.cinema,
        },
      ];
    }
    return list.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  }, [sameCinemaShowtimes, activeDayKey, activeShowtimeId, context, tz]);

  const scrollDates = (dir) => {
    dateScrollRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  const seatByKey = useMemo(() => {
    const m = new Map();
    for (const s of seats) m.set(s.showtime_seat_id || s.seat_id || s.id, s);
    return m;
  }, [seats]);

  const totalLabel =
    isPreviewMode && summary.seatCount > 0
      ? summary.totalMinor === 0
        ? 'Base Price'
        : `+${summary.formattedTotal}`
      : summary.seatCount > 0
        ? summary.formattedTotal
        : formatMoneyMinor(0, context?.currencyCode || 'PKR', context?.currencyExponent ?? 0);

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#08090c] text-white">
      {/* Sleek Studio Top Bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0a0b0f]/92 px-4 backdrop-blur-xl sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={backHref}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-white transition-colors hover:border-white/35 hover:bg-white/[0.1]"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/assets/branding/netflix-mark.png"
              alt="Netflix"
              className="hidden h-5 w-5 shrink-0 sm:block"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-[13.5px] font-bold text-white sm:text-[14.5px]">
                  {context?.cinema?.name || 'Cinema Booking'}
                </p>
                {isPreviewMode ? (
                  <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-200">
                    Preview
                  </span>
                ) : (
                  holdTimer && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/50 bg-primary/20 px-2 py-0.5 text-[10px] font-bold tabular-nums text-red-100">
                      <Clock size={10} />
                      {holdTimer}
                    </span>
                  )
                )}
              </div>
              <p className="truncate text-[11px] text-[#9b9ba1]">
                {context?.hall?.name} · {context?.currencyCode || 'PKR'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!webglFailed && (
            <button
              type="button"
              onClick={onSwitchTo3D}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-[12px] font-semibold text-white transition-colors hover:border-primary hover:bg-primary/20"
            >
              <Box size={14} className="text-primary" />
              <span className="hidden sm:inline">3D Hall</span>
            </button>
          )}
          <Link
            to={ROUTES.MY_BOOKINGS}
            aria-label="My Bookings"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-[12px] font-semibold text-[#e5e5e7] transition-colors hover:border-white/35 hover:text-white"
          >
            <Ticket size={14} />
            <span className="hidden md:inline">My Bookings</span>
          </Link>
        </div>
      </header>

      {/* Horizontal Date Selector Strip (Live Showtimes Only) */}
      {!isPreviewMode && dateTabs.length > 0 && (
        <div className="border-b border-white/[0.07] bg-[#0c0d12] px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] items-center gap-2">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-[#a1a1aa] sm:flex">
              <Calendar size={16} />
            </span>

            <button
              type="button"
              onClick={() => scrollDates(-1)}
              aria-label="Previous dates"
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#d4d4d8] hover:border-white/30 hover:text-white sm:flex"
            >
              <ChevronLeft size={15} />
            </button>

            <div
              ref={dateScrollRef}
              className="flex flex-1 items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
            >
              {dateTabs.map((tab) => {
                const active = tab.key === activeDayKey;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() =>
                      tab.firstShowtimeId &&
                      tab.firstShowtimeId !== activeShowtimeId &&
                      onSwitchShowtime?.(tab.firstShowtimeId)
                    }
                    className={cn(
                      'flex min-w-[82px] shrink-0 flex-col items-center justify-center rounded-xl border px-3 py-2 transition-all sm:min-w-[100px]',
                      active
                        ? 'border-primary bg-gradient-to-b from-primary/30 to-primary/15 text-white shadow-[0_0_24px_rgba(229,9,20,0.28)]'
                        : 'border-white/[0.09] bg-[#14161d] text-[#bcbcc2] hover:border-white/25 hover:text-white'
                    )}
                  >
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider opacity-80">
                      {tab.weekday} · {tab.month}
                    </span>
                    <span className="text-[18px] font-black leading-tight tabular-nums">
                      {tab.dayNum}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => scrollDates(1)}
              aria-label="Next dates"
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#d4d4d8] hover:border-white/30 hover:text-white sm:flex"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Action / Hold Error Banner */}
      {actionError && (
        <div className="mx-auto mt-3 flex w-[calc(100%-32px)] max-w-[1440px] items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/75 px-4 py-2.5 text-[12.5px] text-rose-100">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-rose-200 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Split-Screen Workspace */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[410px_1fr]">
        {/* LEFT COLUMN: Artwork, Real Synopsis, Times, Selected Ticket Chips, Total & CTA */}
        <aside className="flex flex-col justify-between gap-6 border-b border-white/[0.08] bg-[#0c0d12]/80 p-5 sm:p-6 lg:border-b-0 lg:border-r">
          <div className="space-y-6">
            {/* Movie Poster + Real Metadata */}
            <div className="flex items-start gap-4">
              <div className="relative w-[108px] shrink-0 overflow-hidden rounded-xl bg-[#16161a] shadow-[0_14px_34px_rgba(0,0,0,0.75)] ring-1 ring-white/20 sm:w-[122px]">
                <div className="aspect-[9/16] w-full">
                  <TitleArtwork
                    movie={movie}
                    variant="thumb"
                    preferPoster
                    loading="eager"
                    showFallbackTitle={false}
                  />
                </div>
                {movie?.slug && (
                  <Link
                    to={`${buildMovieDetailsPath(movie.slug)}#trailers`}
                    aria-label="Watch trailer"
                    title="Watch trailer"
                    className="absolute bottom-2 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-white shadow-[0_0_20px_rgba(229,9,20,0.65)] transition-transform hover:scale-110"
                  >
                    <Play size={15} fill="currentColor" className="ml-0.5" />
                  </Link>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                {context?.eventLabel && (
                  <span className="inline-block rounded-full border border-primary/45 bg-primary/15 px-2.5 py-0.5 text-[10px] font-bold text-red-200">
                    {context.eventLabel}
                  </span>
                )}
                <h1 className="font-display text-[22px] font-black leading-tight text-white sm:text-[24px]">
                  {movie?.title || context?.hall?.name}
                </h1>
                <p className="text-[12px] font-medium text-[#a1a1aa]">
                  {[
                    movie?.release_year,
                    movie?.runtime_minutes ? formatDuration(movie.runtime_minutes) : null,
                    movie?.contentType ? formatContentType(movie.contentType) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || context?.hall?.name}
                </p>
                {movie?.synopsis ? (
                  <p className="line-clamp-4 text-[12.5px] leading-relaxed text-[#bcbcc2]">
                    {movie.synopsis}
                  </p>
                ) : (
                  <p className="flex items-center gap-1.5 text-[12px] text-[#9b9ba1]">
                    <MapPin size={12} className="shrink-0 text-primary" />
                    {context?.cinema?.name} · {context?.hall?.name}
                  </p>
                )}
              </div>
            </div>

            {/* Selected Time Pills (Live Showtimes) */}
            {!isPreviewMode && timesForActiveDay.length > 0 && (
              <div className="space-y-2.5">
                <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#a1a1aa]">
                  <Clock size={12} className="text-primary" />
                  Selected Time
                </p>
                <div className="flex flex-wrap gap-2">
                  {timesForActiveDay.map((st) => {
                    const active = st.id === activeShowtimeId;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => !active && onSwitchShowtime?.(st.id)}
                        className={cn(
                          'rounded-lg border px-3.5 py-2 text-[12.5px] font-bold tabular-nums transition-all',
                          active
                            ? 'border-primary bg-primary/20 text-white shadow-[0_0_16px_rgba(229,9,20,0.28)]'
                            : 'border-white/[0.1] bg-[#161820] text-[#d4d4d8] hover:border-white/30 hover:text-white'
                        )}
                      >
                        {formatTimeOnly(st.startsAt, st.cinema?.timezone || tz)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Selected Tickets Removable Chips */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#a1a1aa]">
                  <Ticket size={12} className="text-primary" />
                  Selected Tickets ({summary.seatCount})
                </p>
                {holdTimer && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={onReleaseMyHolds}
                    className="text-[11px] font-medium text-[#a1a1aa] underline hover:text-white"
                  >
                    Release hold
                  </button>
                )}
              </div>

              {summary.itemized.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-4 text-[12.5px] text-[#9b9ba1]">
                  Click any available seat on the map to add it to your booking.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {summary.itemized.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.1] bg-[#161820] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-white">
                          {item.label}{' '}
                          <span className="text-[11px] font-medium text-[#9b9ba1]">
                            · {item.tierLabel}
                          </span>
                        </p>
                        <p className="text-[11.5px] font-semibold tabular-nums text-amber-300">
                          {item.formattedPrice}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove seat ${item.label}`}
                        onClick={() => {
                          const seatObj = seatByKey.get(item.key);
                          if (seatObj) onToggleSeat?.(seatObj, item.key);
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#a1a1aa] hover:bg-primary/25 hover:text-white"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Total & Primary Action CTA */}
          <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] pt-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9b9ba1]">
                {isPreviewMode ? 'Total Modifier' : 'Total'}
              </p>
              <p className="text-[26px] font-black leading-none tabular-nums text-white">
                {totalLabel}
              </p>
            </div>

            {isPreviewMode ? (
              <Link
                to={backHref}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-[13.5px] font-bold text-black transition-colors hover:bg-neutral-200"
              >
                Venue Details
              </Link>
            ) : (
              <button
                type="button"
                disabled={summary.seatCount === 0 || actionBusy}
                onClick={onHoldAndContinue}
                className={cn(
                  'inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-[14px] font-bold transition-all',
                  summary.seatCount > 0 && !actionBusy
                    ? 'bg-primary text-white shadow-[0_0_26px_rgba(229,9,20,0.5)] hover:bg-[#f6121d]'
                    : 'cursor-not-allowed bg-white/10 text-[#71717a]'
                )}
              >
                {actionBusy ? <Loader2 size={15} className="animate-spin" /> : <Ticket size={15} />}
                Buy Tickets
              </button>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: Glowing Curved Screen + Interactive 2D Seat Map */}
        <main className="flex flex-1 flex-col items-center justify-center overflow-x-auto bg-[radial-gradient(ellipse_at_top,rgba(229,9,20,0.12)_0%,rgba(8,9,12,0)_58%)] px-3 py-8 sm:px-6 lg:py-10">
          <CinemaSeatMap2D
            seats={seats}
            hall={context?.hall}
            selectedIds={selectedKeys}
            mode={mode}
            currencyCode={context?.currencyCode}
            currencyExponent={context?.currencyExponent}
            onToggleSeat={onToggleSeat}
            embedded
          />
        </main>
      </div>
    </div>
  );
}
