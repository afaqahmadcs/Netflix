import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  FlaskConical,
  Globe,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Ticket,
  Users,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { TitleArtwork } from '../../components/customer';
import TheaterCapabilityBadges, {
  DemoVenueBadge,
  formatLayoutPreset,
} from '../../components/theaters/TheaterCapabilityBadges';
import VenueArtBanner from '../../components/theaters/VenueArtBanner';
import {
  buildMovieDetailsPath,
  buildSeatSelectionPath,
  buildTheaterHallPreviewPath,
  ROUTES,
} from '../../routes/routePaths';
import { fetchVenueBySlug } from '../../services/venueService';
import { formatContentType, formatMoneyMinor } from '../../utils/formatters';

const DATE_RANGE_OPTIONS = [
  { id: 'all', label: 'All (1 Yr)', days: 366 },
  { id: '7d', label: '7 Days', days: 7 },
  { id: '30d', label: '30 Days', days: 30 },
  { id: '90d', label: '90 Days', days: 90 },
  { id: '365d', label: 'Full Year', days: 365 },
];

const SCREENING_TYPE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'web_series', label: 'Web Series' },
  { id: 'tv_show', label: 'TV Shows' },
  { id: 'anime', label: 'Anime' },
  { id: 'documentary', label: 'Documentaries' },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const TIER_LABELS = {
  standard: 'Standard',
  premium: 'Premium',
  vip: 'VIP',
  suite: 'Suite',
  gold_class: 'Gold Class',
  recliner: 'Recliner',
};

function formatSectionTier(tier) {
  if (!tier) return 'Standard';
  const key = String(tier).trim().toLowerCase();
  return (
    TIER_LABELS[key] ||
    String(tier)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

function buildFullLocation(address, cityName, countryName) {
  const parts = [];
  const addr = String(address || '').trim();
  const city = String(cityName || '').trim();
  const country = String(countryName || '').trim();

  if (addr) parts.push(addr);

  const lowerJoined = parts.join(' ').toLowerCase();
  if (city && !lowerJoined.includes(city.toLowerCase())) {
    parts.push(city);
  }
  if (country && !parts.join(' ').toLowerCase().includes(country.toLowerCase())) {
    parts.push(country);
  }
  return parts.join(', ');
}

function formatPriceModifier(amountMinor, currencyCode, currencyExponent) {
  if (amountMinor === null || amountMinor === undefined) return '—';
  const numeric = Number(amountMinor);
  if (numeric === 0) return 'Base Price';
  const formatted = formatMoneyMinor(numeric, currencyCode, currencyExponent);
  if (formatted === '—') return '—';
  return numeric > 0 ? `+${formatted}` : formatted;
}

function formatShowtimeDateTime(isoString, timezone) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || undefined,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }
}

function safeExternalUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function MiniHallFloorplan({ hall }) {
  const rows = Math.min(Math.max(Number(hall?.rowsCount) || 6, 3), 8);
  const cols = Math.min(Math.max(Number(hall?.colsCount) || 10, 4), 12);
  const splitAfter = cols >= 8 ? Math.floor(cols / 2) - 1 : -1;
  const sections = hall?.seatingSections || [];
  const vipColor = sections.find((s) => s.tier === 'vip')?.display_color || '#f59e0b';
  const suiteColor = sections.find((s) => s.tier === 'suite')?.display_color || '#c2410c';
  const stdColor = sections.find((s) => s.tier === 'standard')?.display_color || '#2563eb';

  return (
    <div className="rounded-[12px] border border-white/[0.08] bg-[#0e0e11] px-4 py-3.5">
      <div className="mx-auto mb-3 h-1.5 w-3/5 rounded-t-full bg-gradient-to-r from-transparent via-amber-200/80 to-transparent" />
      <div className="flex flex-col items-center gap-1.5">
        {Array.from({ length: rows }).map((_, rIdx) => {
          const color = rIdx === 0 ? vipColor : rIdx === rows - 1 ? suiteColor : stdColor;
          return (
            <div key={rIdx} className="flex items-center gap-1">
              {Array.from({ length: cols }).map((__, cIdx) => (
                <span
                  key={cIdx}
                  className={
                    splitAfter >= 0 && cIdx === splitAfter
                      ? 'mr-2.5 h-2 w-2.5 rounded-t-[3px] opacity-85'
                      : 'h-2 w-2.5 rounded-t-[3px] opacity-85'
                  }
                  style={{ backgroundColor: HEX_COLOR_RE.test(color) ? color : '#3b82f6' }}
                  aria-hidden="true"
                />
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-2.5 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-[#71717a]">
        Live Layout Preview · {rows} Rows × {cols} Seats
      </p>
    </div>
  );
}

/**
 * Venue Details Page (/theaters/:slug).
 * Displays real venue metadata, active halls, separated technologies,
 * seating sections with multi-currency minor-unit pricing, and real upcoming showtimes.
 * Booking & checkout are intentionally deferred to a subsequent phase.
 */
export default function TheaterDetailsPage() {
  const { slug } = useParams();

  const [venue, setVenue] = useState(null);
  const [upcomingShowtimes, setUpcomingShowtimes] = useState([]);
  const [screeningTypeFilter, setScreeningTypeFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(24);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadVenue = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const result = await fetchVenueBySlug(slug);
      if (!result || !result.venue) {
        setNotFound(true);
        setVenue(null);
        setUpcomingShowtimes([]);
      } else {
        setVenue(result.venue);
        setUpcomingShowtimes(result.upcomingShowtimes || []);
      }
    } catch (err) {
      setError(err?.message || 'Unable to load venue details.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadVenue();
  }, [loadVenue]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-[3.5%] pb-24 pt-6">
        <div className="mb-6 h-5 w-36 animate-pulse rounded bg-white/[0.08]" />
        <div className="h-64 w-full animate-pulse rounded-[16px] bg-white/[0.06]" />
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="h-56 animate-pulse rounded-[14px] bg-white/[0.06]" />
          <div className="h-56 animate-pulse rounded-[14px] bg-white/[0.06]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load venue details"
          description={error}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" size="md" onClick={loadVenue}>
                <RefreshCw size={16} />
                Retry
              </Button>
              <Link to={ROUTES.THEATERS}>
                <Button variant="secondary" size="md">
                  Back to Theaters
                </Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (notFound || !venue) {
    return (
      <div className="mx-auto max-w-4xl px-[3.5%] py-16">
        <EmptyState
          icon={Building2}
          title="Theater not found"
          description="This venue may not exist or is currently inactive."
          action={
            <Link to={ROUTES.THEATERS}>
              <Button variant="primary" size="md">
                <ArrowLeft size={16} />
                Browse All Theaters
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const websiteUrl = safeExternalUrl(venue.brand?.websiteUrl);
  const fullLocation = buildFullLocation(venue.address, venue.city?.name, venue.country?.name);

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#141414] pb-24 overflow-x-clip">
      {/* Pure Back Bar */}
      <div className="mx-auto w-full max-w-[1280px] px-[3.5%] pt-4 pb-3 sm:pt-6">
        <Link
          to={ROUTES.THEATERS}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3.5 py-1.5 text-[13px] font-medium text-[#e5e5e7] backdrop-blur-md transition-colors hover:border-white/35 hover:text-white"
        >
          <ArrowLeft size={15} />
          All Theaters
        </Link>
      </div>

      {/* Venue Hero */}
      <section className="mx-auto w-full max-w-[1280px] px-[3.5%]">
        <div className="relative overflow-hidden rounded-[22px] border border-white/[0.1] bg-[#141416] shadow-[0_28px_72px_rgba(0,0,0,0.65)]">
          <div className="relative min-h-[260px] w-full sm:min-h-[300px]">
            <div className="pointer-events-none absolute inset-0">
              <VenueArtBanner venue={venue} showMonogram={false} />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-[#141416] via-[#141416]/72 to-black/25" />

            <div className="relative flex flex-col gap-4 p-6 sm:p-8 lg:p-10">
              <div className="flex flex-wrap items-center gap-2">
                {venue.brand?.name && (
                  <span className="rounded-full border border-white/20 bg-black/55 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
                    {venue.brand.name}
                  </span>
                )}
                {venue.isDemo && <DemoVenueBadge />}
                {venue.currencyCode && (
                  <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-[#e5e5e7] backdrop-blur-sm">
                    Currency: {venue.currencyCode}
                  </span>
                )}
              </div>

              <div>
                <h1 className="font-display text-[1.9rem] font-black tracking-tight text-white sm:text-[2.65rem]">
                  {venue.name}
                </h1>
                {fullLocation && (
                  <p className="mt-2 flex items-start gap-2 text-[14px] text-[#d4d4d8]">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-primary" />
                    <span>{fullLocation}</span>
                  </p>
                )}
              </div>

              {venue.description && (
                <p className="max-w-3xl text-[14px] leading-relaxed text-[#bcbcc2]">
                  {venue.description}
                </p>
              )}

              {/* Quick facts row */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[13px] text-[#d4d4d8]">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Building2 size={14} className="text-[#a1a1aa]" />
                  {venue.hallCount === 1 ? '1 active hall' : `${venue.hallCount} active halls`}
                </span>
                {venue.totalCapacity > 0 && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Users size={14} className="text-[#a1a1aa]" />
                    {venue.totalCapacity.toLocaleString()} total seats
                  </span>
                )}
                {venue.timezone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={14} className="text-[#a1a1aa]" />
                    {venue.timezone}
                  </span>
                )}
              </div>

              {/* Venue-wide separated capabilities */}
              <TheaterCapabilityBadges
                projectionFormats={venue.projectionFormats}
                audioFormats={venue.audioFormats}
                experiences={venue.experiences}
                showGroupLabels
                className="pt-2"
              />

              {/* Optional contact / brand links */}
              {(venue.contactPhone || venue.contactEmail || websiteUrl) && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.1] pt-4 text-[12.5px] text-[#bcbcc2]">
                  {venue.contactPhone && (
                    <a
                      href={`tel:${venue.contactPhone}`}
                      className="inline-flex items-center gap-1.5 hover:text-white"
                    >
                      <Phone size={13} />
                      {venue.contactPhone}
                    </a>
                  )}
                  {venue.contactEmail && (
                    <a
                      href={`mailto:${venue.contactEmail}`}
                      className="inline-flex items-center gap-1.5 hover:text-white"
                    >
                      <Mail size={13} />
                      {venue.contactEmail}
                    </a>
                  )}
                  {websiteUrl && (
                    <a
                      href={websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 hover:text-white"
                    >
                      <Globe size={13} />
                      Brand Website
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              )}

              {venue.amenities.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {venue.amenities.map((amenity) => (
                    <span
                      key={String(amenity)}
                      className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[11px] text-[#d4d4d8]"
                    >
                      {String(amenity)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {venue.isDemo && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-amber-400/25 bg-amber-500/[0.08] px-4 py-3 text-[12.5px] text-amber-100/90">
            <FlaskConical size={15} className="mt-0.5 shrink-0 text-amber-300" />
            <span>
              This is an explicitly labelled <strong>Demo Venue</strong> reference profile.
              Pricing modifiers illustrate multi-currency formatting only — no live bookings or
              payments are accepted.
            </span>
          </div>
        )}
      </section>

      {/* Halls & Seating Sections */}
      <section className="mx-auto mt-10 w-full max-w-[1280px] px-[3.5%]">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-bold text-white sm:text-[22px]">
              Auditoriums & Seating Sections
            </h2>
            <p className="mt-1 text-[13px] text-[#a1a1aa]">
              Hall capabilities are listed separately by projection format, audio system, and
              premium experience.
            </p>
          </div>
        </div>

        {venue.halls.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No active auditoriums configured yet"
            description="Auditorium layouts and seating sections for this venue have not been published yet."
          />
        ) : (
          <div
            className={
              venue.halls.length === 1
                ? 'grid grid-cols-1 gap-5'
                : 'grid grid-cols-1 gap-5 lg:grid-cols-2'
            }
          >
            {venue.halls.map((hall) => (
              <div
                key={hall.id}
                className="flex flex-col gap-4 rounded-[14px] border border-white/[0.09] bg-[#181818] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div>
                      <h3 className="text-[18px] font-bold text-white">{hall.name}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#a1a1aa]">
                        <span>{formatLayoutPreset(hall.layoutPreset)}</span>
                        {hall.screenAspect && <span>Aspect {hall.screenAspect}</span>}
                        {hall.capacity > 0 && (
                          <span className="tabular-nums">{hall.capacity} seats</span>
                        )}
                        {hall.rowsCount && hall.colsCount && (
                          <span className="tabular-nums">
                            {hall.rowsCount}×{hall.colsCount} grid
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                    <Link
                      to={`${buildTheaterHallPreviewPath(venue.slug, hall.id)}?view=seat`}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-bold text-black transition-colors hover:bg-neutral-200"
                    >
                      <Eye size={13} />
                      View From Seat
                    </Link>
                    <Link
                      to={buildTheaterHallPreviewPath(venue.slug, hall.id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 text-[12px] font-bold text-amber-200 transition-colors hover:bg-amber-500/25 hover:text-white"
                    >
                      <Ticket size={13} />
                      3D Hall View
                    </Link>
                  </div>
                </div>

                <TheaterCapabilityBadges
                  projectionFormats={hall.projectionFormats}
                  audioFormats={hall.audioFormats}
                  experiences={hall.experiences}
                  showGroupLabels
                />

                {/* Architectural Mini Floorplan Preview */}
                <MiniHallFloorplan hall={hall} />

                {/* Seating Sections */}
                <div className="border-t border-white/[0.08] pt-4">
                  <h4 className="mb-2.5 text-[12px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                    Seating Sections
                  </h4>
                  {hall.seatingSections.length === 0 ? (
                    <p className="text-[13px] text-[#8e8e93]">
                      No seating sections configured for this auditorium yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {hall.seatingSections.map((sec) => {
                        const swatch = HEX_COLOR_RE.test(sec.display_color || '')
                          ? sec.display_color
                          : '#71717a';
                        return (
                          <div
                            key={sec.id}
                            className="flex items-center justify-between gap-3 rounded-[10px] border border-white/[0.08] bg-[#121214] px-3 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
                                style={{ backgroundColor: swatch }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-semibold text-white">
                                  {sec.display_name}
                                </p>
                                <p className="text-[11px] text-[#8e8e93]">
                                  {formatSectionTier(sec.tier)}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[#e5e5e7]">
                              {formatPriceModifier(
                                sec.price_modifier_minor,
                                venue.currencyCode,
                                venue.currencyExponent
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Screenings (Real Supabase Showtimes Divided by Movie / Series / Show / Anime) */}
      <section className="mx-auto mt-12 w-full max-w-[1280px] px-[3.5%]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-white sm:text-[22px]">
              Upcoming Screenings
            </h2>
            <p className="mt-1 text-[13px] text-[#a1a1aa]">
              Movies, web series, TV shows, anime, and documentaries scheduled at this venue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {upcomingShowtimes.length > 0 &&
              DATE_RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDateRangeFilter(opt.id);
                    setVisibleCount(24);
                  }}
                  className={
                    dateRangeFilter === opt.id
                      ? 'rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-black'
                      : 'rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-[#d4d4d8] hover:border-white/35'
                  }
                >
                  {opt.label}
                </button>
              ))}
            <Link
              to={ROUTES.MY_BOOKINGS}
              className="ml-1 inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/[0.12]"
            >
              <Ticket size={11} />
              My Bookings
            </Link>
          </div>
        </div>

        {upcomingShowtimes.length > 0 && (() => {
          const maxDaysForTabs = DATE_RANGE_OPTIONS.find((d) => d.id === dateRangeFilter)?.days ?? 366;
          const tabCutoffMs = Date.now() + maxDaysForTabs * 24 * 60 * 60 * 1000;
          const dateFilteredForTabs = upcomingShowtimes.filter((st) => {
            const t = new Date(st.startsAt).getTime();
            return Number.isNaN(t) ? true : t <= tabCutoffMs;
          });
          return (
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              {SCREENING_TYPE_TABS.map((tab) => {
                const active = screeningTypeFilter === tab.id;
                const count =
                  tab.id === 'all'
                    ? dateFilteredForTabs.length
                    : dateFilteredForTabs.filter((s) => s.movie?.content_type === tab.id).length;
                if (tab.id !== 'all' && count === 0) return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setScreeningTypeFilter(tab.id);
                      setVisibleCount(24);
                    }}
                    className={
                      active
                        ? 'rounded-full bg-white px-3 py-1 text-[11.5px] font-bold text-black'
                        : 'rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[11.5px] font-medium text-[#d4d4d8] hover:border-white/35 hover:text-white'
                    }
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>
          );
        })()}

        {upcomingShowtimes.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No upcoming screenings scheduled at this venue yet."
            description="When showtimes for movies, web series, shows, or anime are assigned to this theater in Supabase, they will appear here automatically divided by category."
          />
        ) : (() => {
          const maxDays = DATE_RANGE_OPTIONS.find((d) => d.id === dateRangeFilter)?.days ?? 366;
          const cutoffMs = Date.now() + maxDays * 24 * 60 * 60 * 1000;
          const filteredList = upcomingShowtimes.filter((st) => {
            if (screeningTypeFilter !== 'all' && st.movie?.content_type !== screeningTypeFilter) {
              return false;
            }
            const t = new Date(st.startsAt).getTime();
            return Number.isNaN(t) ? true : t <= cutoffMs;
          });
          const sliced = filteredList.slice(0, visibleCount);

          if (filteredList.length === 0) {
            return (
              <EmptyState
                icon={Calendar}
                title="No screenings match this date range"
                description="Try switching to Full Year or clearing the category filter."
              />
            );
          }

          return (
            <div className="space-y-3">
              {sliced.map((st) => (
              <div
                key={st.id}
                className="flex flex-col gap-4 rounded-[14px] border border-white/[0.08] bg-[#181818] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <Link
                    to={buildMovieDetailsPath(st.movie.slug)}
                    className="block w-[54px] shrink-0 overflow-hidden rounded-lg bg-[#111] ring-1 ring-white/15 sm:w-[60px]"
                  >
                    <div className="aspect-[9/16] w-full">
                      <TitleArtwork
                        movie={st.movie}
                        variant="thumb"
                        preferPoster
                        showFallbackTitle={false}
                      />
                    </div>
                  </Link>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                      <Link
                        to={buildMovieDetailsPath(st.movie.slug)}
                        className="truncate text-[16px] font-bold text-white hover:underline"
                      >
                        {st.movie.title}
                      </Link>
                      {st.movie.content_type && (
                        <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#e5e5e7]">
                          {formatContentType(st.movie.content_type)}
                        </span>
                      )}
                      {st.eventLabel && (
                        <span className="rounded-full border border-primary/40 bg-primary/15 px-2 py-0.5 text-[10.5px] font-semibold text-red-200">
                          {st.eventLabel}
                        </span>
                      )}
                      {st.episodeLabel && (
                        <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-medium text-[#d4d4d8]">
                          {st.episodeLabel}
                        </span>
                      )}
                      {st.status === 'sold_out' && (
                        <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-rose-200">
                          Sold Out
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#bcbcc2]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={12} className="text-[#8e8e93]" />
                        {formatShowtimeDateTime(st.startsAt, venue.timezone)}
                      </span>
                      {st.hall?.name && <span>{st.hall.name}</span>}
                    </div>

                    <TheaterCapabilityBadges
                      projectionFormats={st.projectionFormat ? [st.projectionFormat] : []}
                      audioFormats={st.audioFormat ? [st.audioFormat] : []}
                      experiences={st.experience ? [st.experience] : []}
                      compact
                    />
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 border-t border-white/[0.08] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] uppercase tracking-wider text-[#8e8e93]">
                      From
                    </p>
                    <p className="text-[16px] font-bold tabular-nums text-white">
                      {formatMoneyMinor(
                        st.basePriceMinor,
                        st.currencyCode,
                        st.currencyExponent
                      )}
                    </p>
                  </div>
                  <Link
                    to={buildSeatSelectionPath(st.movie.slug, st.id)}
                    className={
                      st.status === 'sold_out'
                        ? 'pointer-events-none inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[12px] font-semibold text-[#71717a]'
                        : 'inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-[12px] font-bold text-black transition-colors hover:bg-amber-400'
                    }
                  >
                    <Ticket size={13} />
                    {st.status === 'sold_out' ? 'Sold Out' : 'Book Seats'}
                  </Link>
                </div>
              </div>
              ))}
              {filteredList.length > visibleCount && (
                <div className="flex justify-center pt-3">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 24)}
                    className="rounded-full border border-white/20 bg-white/[0.05] px-6 py-2 text-[13px] font-semibold text-white hover:bg-white/[0.12]"
                  >
                    Show More ({filteredList.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </section>
    </div>
  );
}
