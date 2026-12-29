import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Calendar, Loader2, MapPin, Ticket } from 'lucide-react';
import TheaterCapabilityBadges, { DemoVenueBadge } from './TheaterCapabilityBadges';
import {
  buildSeatSelectionPath,
  buildTheaterDetailsPath,
  ROUTES,
} from '../../routes/routePaths';
import { fetchShowtimesForMovie } from '../../services/bookingService';
import { cn, formatContentType, formatMoneyMinor } from '../../utils/formatters';

function formatDayKey(isoString, timezone) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: timezone || 'UTC',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function formatDayPill(isoString, timezone) {
  if (!isoString) return { day: '', date: '' };
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return { day: '', date: '' };
  try {
    const day = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      timeZone: timezone || 'UTC',
    }).format(d);
    const date = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: timezone || 'UTC',
    }).format(d);
    return { day, date };
  } catch {
    return { day: '', date: d.toISOString().slice(5, 10) };
  }
}

function formatShowtimeTime(isoString, timezone) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || undefined,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }
}

/**
 * Netflix-standard Theaters & Tickets section for any Movie, Web Series, TV Show,
 * Anime, or Documentary. Uses real Supabase showtimes with date pills, country filters,
 * and direct Select Seats links. Never fabricates showtimes or prices.
 */
export default function MovieShowtimesSection({ movie, compact = false }) {
  const [showtimes, setShowtimes] = useState([]);
  const [selectedDay, setSelectedDay] = useState('all');
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadShowtimes = useCallback(async () => {
    if (!movie?.id) {
      setShowtimes([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchShowtimesForMovie(movie.id);
      setShowtimes(rows);
    } catch (err) {
      setError(err?.message || 'Unable to load theater showtimes.');
    } finally {
      setLoading(false);
    }
  }, [movie?.id]);

  useEffect(() => {
    loadShowtimes();
    setSelectedDay('all');
    setSelectedCountry('all');
  }, [loadShowtimes]);

  const countries = useMemo(() => {
    const map = new Map();
    for (const st of showtimes) {
      const iso = st.cinema?.country?.iso_code;
      const name = st.cinema?.country?.name;
      if (iso && name && !map.has(iso)) map.set(iso, name);
    }
    return [...map.entries()].map(([iso, name]) => ({ iso, name }));
  }, [showtimes]);

  const availableDays = useMemo(() => {
    const map = new Map();
    for (const st of showtimes) {
      if (selectedCountry !== 'all' && st.cinema?.country?.iso_code !== selectedCountry) continue;
      const key = formatDayKey(st.startsAt, st.cinema?.timezone);
      if (key && !map.has(key)) {
        map.set(key, { key, ...formatDayPill(st.startsAt, st.cinema?.timezone) });
      }
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(0, 10);
  }, [showtimes, selectedCountry]);

  const groupedByCinema = useMemo(() => {
    const map = new Map();
    for (const st of showtimes) {
      const cinema = st.cinema;
      if (!cinema?.id) continue;
      if (selectedCountry !== 'all' && cinema.country?.iso_code !== selectedCountry) continue;
      if (selectedDay !== 'all' && formatDayKey(st.startsAt, cinema.timezone) !== selectedDay) {
        continue;
      }
      if (!map.has(cinema.id)) {
        map.set(cinema.id, { cinema, items: [] });
      }
      map.get(cinema.id).items.push(st);
    }
    return [...map.values()];
  }, [showtimes, selectedCountry, selectedDay]);

  const typeLabel = formatContentType(movie?.contentType);

  return (
    <section
      id="showtimes"
      className={cn('scroll-mt-24 space-y-5', compact ? 'px-0 py-2' : 'max-w-5xl')}
    >
      {/* Header matching Netflix row hierarchy */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={cn('font-bold tracking-tight text-white', compact ? 'text-[18px]' : 'text-[22px]')}>
            Theaters &amp; Tickets
          </h2>
          <p className="mt-0.5 text-[13px] text-[#9b9ba1]">
            {showtimes.length > 0
              ? `${showtimes.length} upcoming ${showtimes.length === 1 ? 'screening' : 'screenings'} across global cinemas.`
              : `Cinema screenings & seat booking for ${movie?.title || 'this title'}.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to={ROUTES.MY_BOOKINGS}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] font-semibold text-[#e5e5e7] transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            <Ticket size={13} />
            My Bookings
          </Link>
        </div>
      </div>

      {/* Filters (Country + Netflix-style Date Strip) */}
      {showtimes.length > 0 && (
        <div className="space-y-2.5">
          {countries.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCountry('all');
                  setSelectedDay('all');
                }}
                className={cn(
                  'rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors',
                  selectedCountry === 'all'
                    ? 'bg-white text-black'
                    : 'border border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35 hover:text-white'
                )}
              >
                All Countries
              </button>
              {countries.map((c) => (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => {
                    setSelectedCountry(c.iso);
                    setSelectedDay('all');
                  }}
                  className={cn(
                    'rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors',
                    selectedCountry === c.iso
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35 hover:text-white'
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {availableDays.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              <button
                type="button"
                onClick={() => setSelectedDay('all')}
                className={cn(
                  'flex shrink-0 flex-col items-center justify-center rounded-md border px-3.5 py-2 text-[11.5px] font-bold transition-colors',
                  selectedDay === 'all'
                    ? 'border-primary bg-primary text-white'
                    : 'border-white/10 bg-[#1d1d1f] text-[#d4d4d8] hover:border-white/30 hover:text-white'
                )}
              >
                All Dates
              </button>
              {availableDays.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedDay(d.key)}
                  className={cn(
                    'flex min-w-[70px] shrink-0 flex-col items-center justify-center rounded-md border px-3 py-1.5 transition-colors',
                    selectedDay === d.key
                      ? 'border-primary bg-primary text-white'
                      : 'border-white/10 bg-[#1d1d1f] text-[#d4d4d8] hover:border-white/30 hover:text-white'
                  )}
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                    {d.day}
                  </span>
                  <span className="text-[12.5px] font-bold">{d.date}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2.5 rounded-lg border border-white/[0.07] bg-[#181818] px-5 py-6 text-[13px] text-[#bcbcc2]">
          <Loader2 size={16} className="animate-spin text-primary" />
          Loading showtimes for {movie?.title || 'this title'}…
        </div>
      ) : error ? (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-950/40 px-4 py-4 text-[13px] text-rose-100">
          <AlertCircle size={16} className="shrink-0" />
          {error}
        </div>
      ) : groupedByCinema.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-white/[0.08] bg-[#181818] px-6 py-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="text-[14.5px] font-semibold text-white">
              No showtimes available for the selected filter
            </p>
            <p className="max-w-xl text-[12.5px] leading-relaxed text-[#9b9ba1]">
              {showtimes.length === 0
                ? `Run the Next Monday schedule SQL script in Supabase to open seats for ${movie?.title} (${typeLabel}) across all global cinemas.`
                : 'Try selecting All Dates or All Countries to view upcoming screenings.'}
            </p>
          </div>
          <Link
            to={ROUTES.THEATERS}
            className="inline-flex shrink-0 items-center gap-2 rounded-md bg-white px-4 py-2 text-[12.5px] font-bold text-[#141414] transition-colors hover:bg-white/85"
          >
            <Calendar size={14} />
            Browse All Theaters
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByCinema.map(({ cinema, items }) => {
            const loc = [cinema.city_ref?.name, cinema.country?.name].filter(Boolean).join(', ');
            return (
              <div
                key={cinema.id}
                className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#181818] transition-colors hover:border-white/[0.16]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={buildTheaterDetailsPath(cinema.slug)}
                        className="truncate text-[15px] font-bold text-white hover:underline"
                      >
                        {cinema.name}
                      </Link>
                      {cinema.brand?.name && (
                        <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#9b9ba1]">
                          {cinema.brand.name}
                        </span>
                      )}
                      {(cinema.is_demo_venue || cinema.brand?.is_demo_reference) && <DemoVenueBadge />}
                    </div>
                    {loc && (
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] text-[#9b9ba1]">
                        <MapPin size={11} />
                        {loc}
                      </p>
                    )}
                  </div>
                  <Link
                    to={buildTheaterDetailsPath(cinema.slug)}
                    className="text-[12px] font-semibold text-[#d4d4d8] hover:text-white hover:underline"
                  >
                    View Cinema →
                  </Link>
                </div>

                {/* Sleek horizontal showtime slots */}
                <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((st) => {
                    const dayInfo = formatDayPill(st.startsAt, cinema.timezone);
                    return (
                      <Link
                        key={st.id}
                        to={st.status === 'sold_out' ? '#' : buildSeatSelectionPath(movie.slug, st.id)}
                        className={cn(
                          'group flex flex-col justify-between gap-2.5 rounded-md border p-3.5 transition-all',
                          st.status === 'sold_out'
                            ? 'pointer-events-none border-white/[0.06] bg-white/[0.02] opacity-55'
                            : 'border-white/[0.1] bg-[#222225] hover:border-primary hover:bg-[#2a2324]'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[14px] font-bold text-white">
                              {formatShowtimeTime(st.startsAt, cinema.timezone)}
                            </p>
                            <p className="text-[11px] font-medium text-[#a1a1aa]">
                              {dayInfo.day}, {dayInfo.date} · {st.hall.name}
                            </p>
                          </div>
                          <span className="shrink-0 text-[13px] font-bold tabular-nums text-white">
                            {formatMoneyMinor(
                              st.basePriceMinor,
                              st.currencyCode,
                              st.currencyExponent
                            )}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {st.eventLabel && (
                              <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-red-200">
                                {st.eventLabel}
                              </span>
                            )}
                            <TheaterCapabilityBadges
                              projectionFormats={st.projectionFormat ? [st.projectionFormat] : []}
                              audioFormats={st.audioFormat ? [st.audioFormat] : []}
                              experiences={[]}
                              compact
                            />
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-primary group-hover:text-white">
                            {st.status === 'sold_out' ? 'Sold Out' : 'Select Seats →'}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
