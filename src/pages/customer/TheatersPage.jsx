import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Box,
  Building2,
  Calendar,
  Eye,
  Film,
  FlaskConical,
  Globe,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Ticket,
  Tv,
  X,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { GenresDropdown, TitleArtwork } from '../../components/customer';
import TheaterCard from '../../components/theaters/TheaterCard';
import VenueArtBanner from '../../components/theaters/VenueArtBanner';
import TheaterCapabilityBadges, {
  DemoVenueBadge,
} from '../../components/theaters/TheaterCapabilityBadges';
import {
  buildMovieDetailsPath,
  buildSeatSelectionPath,
  buildTheaterDetailsPath,
  buildTheaterHallPreviewPath,
} from '../../routes/routePaths';
import {
  fetchActiveVenues,
  fetchUpcomingEvents,
  fetchVenueFilters,
  filterVenuesList,
} from '../../services/venueService';
import { cn, formatContentType, formatMoneyMinor } from '../../utils/formatters';

function TheaterCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#141416]">
      <div className="aspect-[16/9] w-full animate-pulse bg-white/[0.06]" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-3/4 animate-pulse rounded bg-white/[0.08]" />
        <div className="h-3.5 w-1/2 animate-pulse rounded bg-white/[0.05]" />
        <div className="flex gap-1.5 pt-1">
          <div className="h-5 w-14 animate-pulse rounded-full bg-white/[0.06]" />
          <div className="h-5 w-20 animate-pulse rounded-full bg-white/[0.06]" />
        </div>
      </div>
    </div>
  );
}

function isMissingVenueSchemaError(message = '') {
  const lower = String(message).toLowerCase();
  return (
    lower.includes('could not find the table') ||
    lower.includes('does not exist') ||
    lower.includes('schema cache') ||
    lower.includes('pgrst205')
  );
}

const SCOPE_OPTIONS = [
  { value: 'all', label: 'All Venues' },
  { value: 'local', label: 'Local', icon: MapPin },
  { value: 'international', label: 'International', icon: Globe },
];

const EVENT_CATEGORIES = [
  { id: 'all', label: 'All Events' },
  { id: 'movie', label: 'Premieres', types: ['movie'], title: 'Opening Night Premieres', icon: Sparkles, accent: 'text-amber-300' },
  { id: 'series', label: 'Series & TV Shows', types: ['web_series', 'tv_show'], title: 'Series & TV Show Screenings', icon: Tv, accent: 'text-sky-300' },
  { id: 'anime', label: 'Anime Nights', types: ['anime'], title: 'Anime Fan Nights', icon: Film, accent: 'text-purple-300' },
  { id: 'documentary', label: 'Doc Specials', types: ['documentary'], title: 'Documentary Specials', icon: Globe, accent: 'text-emerald-300' },
];

function formatEventDayKey(iso, tz) {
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

function formatEventDayLabel(iso, tz) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: tz || 'UTC',
    }).format(d);
  } catch {
    return d.toISOString().slice(5, 10);
  }
}

const EVENT_FORMAT_SHOWCASE = [
  {
    title: 'Red-Carpet Premieres',
    desc: 'Opening-night theatrical debuts with reserved VIP recliners and Q&A blocks.',
    icon: Sparkles,
    accent: 'text-amber-300 border-amber-400/25 bg-amber-500/10',
  },
  {
    title: 'Series & Finale Nights',
    desc: 'Big-screen watch events for trending web series and seasonal episode premieres.',
    icon: Tv,
    accent: 'text-sky-300 border-sky-400/25 bg-sky-500/10',
  },
  {
    title: 'Anime & IMAX Fan Events',
    desc: 'Large-format screenings with Dolby Atmos audio and collector seat tiers.',
    icon: Film,
    accent: 'text-purple-300 border-purple-400/25 bg-purple-500/10',
  },
];

function formatEventDate(iso, tz) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: tz || undefined,
    }).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  }
}

/**
 * Redesigned Global Venue Discovery & Live Events Hub (/theaters).
 * - Spotlight hero showcasing active flagship venue + real live Supabase network counters.
 * - Distinct per-brand architectural venue cards with instant 3D Hall launchers.
 * - Quick City pill strip + glassmorphic URL-synced multi-facet filter dock.
 * - Live Events & Special Screenings section driven strictly by real showtimes.
 */
export default function TheatersPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [venues, setVenues] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventFilter, setEventFilter] = useState('all');
  const [eventCinemaFilter, setEventCinemaFilter] = useState('all');
  const [eventDateFilter, setEventDateFilter] = useState('all');
  const [filters, setFilters] = useState({
    countries: [],
    cities: [],
    brands: [],
    projectionFormats: [],
    audioFormats: [],
    experiences: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [filterData, venueData, eventData] = await Promise.all([
        fetchVenueFilters(),
        fetchActiveVenues(),
        fetchUpcomingEvents(120),
      ]);
      setFilters(filterData);
      setVenues(venueData);
      setEvents(eventData);
    } catch (err) {
      setError(err?.message || 'Unable to load theaters from Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const defaultCountryCode = useMemo(() => {
    if (filters.countries.some((c) => c.isoCode === 'PK')) return 'PK';
    return filters.countries[0]?.isoCode || '';
  }, [filters.countries]);

  const urlCountry = (searchParams.get('country') || '').trim().toUpperCase();
  const selectedCountry = urlCountry || defaultCountryCode;
  const scopeParam = searchParams.get('scope') || 'all';
  const scope = SCOPE_OPTIONS.some((o) => o.value === scopeParam) ? scopeParam : 'all';
  const citySlug = searchParams.get('city') || '';
  const brandSlug = searchParams.get('brand') || '';
  const projectionCode = searchParams.get('projection') || '';
  const audioCode = searchParams.get('audio') || '';
  const experienceCode = searchParams.get('experience') || '';
  const searchQuery = searchParams.get('q') || '';

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (!value || (key === 'scope' && value === 'all')) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const handleCountryChange = (isoCode) => {
    updateParams({ country: isoCode || '', city: '', scope: isoCode ? 'local' : 'all' });
  };

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters = Boolean(
    urlCountry ||
      scope !== 'all' ||
      citySlug ||
      brandSlug ||
      projectionCode ||
      audioCode ||
      experienceCode ||
      searchQuery.trim()
  );

  const countryOptions = useMemo(
    () =>
      filters.countries.map((c) => ({
        value: c.isoCode,
        label: `${c.name} (${c.isoCode})`,
      })),
    [filters.countries]
  );

  const selectedCountryObj = useMemo(
    () => filters.countries.find((c) => c.isoCode === selectedCountry) || null,
    [filters.countries, selectedCountry]
  );

  const cityOptions = useMemo(() => {
    const relevantCities =
      scope === 'international' && selectedCountryObj
        ? filters.cities.filter((c) => c.country_id !== selectedCountryObj.id)
        : scope === 'local' && selectedCountryObj
          ? filters.cities.filter((c) => c.country_id === selectedCountryObj.id)
          : urlCountry && selectedCountryObj
            ? filters.cities.filter((c) => c.country_id === selectedCountryObj.id)
            : filters.cities;

    const seen = new Set();
    return relevantCities
      .filter((c) => {
        if (!c.slug || seen.has(c.slug)) return false;
        seen.add(c.slug);
        return true;
      })
      .map((c) => ({ value: c.slug, label: c.name }));
  }, [filters.cities, scope, selectedCountryObj, urlCountry]);

  const brandOptions = useMemo(
    () => filters.brands.map((b) => ({ value: b.slug, label: b.name })),
    [filters.brands]
  );
  const projectionOptions = useMemo(
    () => filters.projectionFormats.map((f) => ({ value: f.code, label: f.name })),
    [filters.projectionFormats]
  );
  const audioOptions = useMemo(
    () => filters.audioFormats.map((a) => ({ value: a.code, label: a.name })),
    [filters.audioFormats]
  );
  const experienceOptions = useMemo(
    () => filters.experiences.map((e) => ({ value: e.code, label: e.name })),
    [filters.experiences]
  );

  const filteredVenues = useMemo(
    () =>
      filterVenuesList(venues, {
        selectedCountry,
        scope,
        citySlug,
        brandSlug,
        projectionCode,
        audioCode,
        experienceCode,
        search: searchQuery,
      }),
    [
      venues,
      selectedCountry,
      scope,
      citySlug,
      brandSlug,
      projectionCode,
      audioCode,
      experienceCode,
      searchQuery,
    ]
  );

  const spotlightVenue = useMemo(() => {
    const preferred =
      filteredVenues.find((v) => v.country?.isoCode === selectedCountry && v.hallCount > 0) ||
      filteredVenues.find((v) => v.hallCount > 0) ||
      venues.find((v) => v.hallCount > 0) ||
      venues[0] ||
      null;
    return preferred;
  }, [filteredVenues, venues, selectedCountry]);

  const networkStats = useMemo(() => {
    const countrySet = new Set(venues.map((v) => v.country?.isoCode).filter(Boolean));
    const totalSeats = venues.reduce((sum, v) => sum + (v.totalCapacity || 0), 0);
    const totalHalls = venues.reduce((sum, v) => sum + (v.hallCount || 0), 0);
    const premiumHalls = venues.filter(
      (v) =>
        v.projectionFormats.some((f) => f.code === 'imax') ||
        v.audioFormats.some((a) => a.code === 'dolby-atmos')
    ).length;
    return {
      venues: venues.length,
      countries: countrySet.size,
      totalHalls,
      totalSeats,
      premiumHalls,
      events: events.length,
    };
  }, [venues, events.length]);

  const eventCinemaOptions = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      if (ev.cinema?.slug && ev.cinema?.name && !map.has(ev.cinema.slug)) {
        map.set(ev.cinema.slug, ev.cinema.name);
      }
    }
    return [...map.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [events]);

  const eventDateOptions = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      const key = formatEventDayKey(ev.startsAt, ev.cinema?.timezone);
      if (key && !map.has(key)) {
        map.set(key, formatEventDayLabel(ev.startsAt, ev.cinema?.timezone));
      }
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 12)
      .map(([key, label]) => ({ key, label }));
  }, [events]);

  const filteredEvents = useMemo(
    () =>
      events.filter((ev) => {
        if (eventCinemaFilter !== 'all' && ev.cinema?.slug !== eventCinemaFilter) return false;
        if (
          eventDateFilter !== 'all' &&
          formatEventDayKey(ev.startsAt, ev.cinema?.timezone) !== eventDateFilter
        ) {
          return false;
        }
        if (eventFilter === 'all') return true;
        const cat = EVENT_CATEGORIES.find((c) => c.id === eventFilter);
        return cat?.types ? cat.types.includes(ev.movie?.content_type) : true;
      }),
    [events, eventFilter, eventCinemaFilter, eventDateFilter]
  );

  const groupedEventSections = useMemo(() => {
    const activeCats =
      eventFilter === 'all'
        ? EVENT_CATEGORIES.filter((c) => c.id !== 'all')
        : EVENT_CATEGORIES.filter((c) => c.id === eventFilter);
    return activeCats
      .map((cat) => ({
        ...cat,
        items: filteredEvents.filter((ev) => cat.types.includes(ev.movie?.content_type)),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [filteredEvents, eventFilter]);

  const hasDemoVenues = useMemo(() => filteredVenues.some((v) => v.isDemo), [filteredVenues]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1440px] px-[3.5%] pb-24 pt-6 sm:pt-8">
        <div className="mb-8 h-64 w-full animate-pulse rounded-[24px] bg-white/[0.06]" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <TheaterCardSkeleton key={idx} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    const schemaMissing = isMissingVenueSchemaError(error);
    return (
      <div className="mx-auto max-w-4xl px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load global theaters"
          description={
            schemaMissing
              ? 'The global venue tables are not available in Supabase yet. Run Migration 006 (and optionally the demo seed) in Supabase SQL Editor, then retry.'
              : error
          }
          action={
            <Button variant="primary" size="md" onClick={loadData}>
              <RefreshCw size={16} />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const spotlightHall = spotlightVenue?.halls?.[0] || null;

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#0e0e10] pb-24 overflow-x-clip">
      {/* Architectural Spotlight Hero */}
      <section className="mx-auto w-full max-w-[1440px] px-[3.5%] pt-5 sm:pt-7">
        <div className="relative overflow-hidden rounded-[24px] border border-white/[0.1] bg-[#141416] shadow-[0_32px_80px_rgba(0,0,0,0.72)]">
          {spotlightVenue && (
            <div className="pointer-events-none absolute inset-0 opacity-75">
              <VenueArtBanner venue={spotlightVenue} showMonogram={false} />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e0e10]/96 via-[#0e0e10]/82 to-[#0e0e10]/45" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0e0e10] via-transparent to-black/25" />

          <div className="relative grid grid-cols-1 gap-8 p-6 sm:p-9 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:p-11">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.2em] text-red-200">
                  <Sparkles size={11} />
                  Global Cinema &amp; Events
                </span>
                {spotlightVenue?.isDemo && <DemoVenueBadge />}
              </div>

              <div>
                <h1 className="font-display text-[2.1rem] font-black leading-[1.02] tracking-tight text-white sm:text-[3.1rem]">
                  Theaters &amp; Live Events
                </h1>
                <p className="mt-2.5 max-w-xl text-[14px] leading-relaxed text-[#c4c4ca] sm:text-[15px]">
                  Step inside luxury auditoriums worldwide in interactive 360° 3D, compare IMAX,
                  Dolby Atmos &amp; Gold Class capabilities, and discover upcoming premieres.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {spotlightVenue && spotlightHall && (
                  <>
                    <Link
                      to={`${buildTheaterHallPreviewPath(spotlightVenue.slug, spotlightHall.id)}?view=seat`}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[13px] font-bold text-black transition hover:bg-neutral-200"
                    >
                      <Eye size={15} />
                      View From Seat
                    </Link>
                    <Link
                      to={buildTheaterHallPreviewPath(spotlightVenue.slug, spotlightHall.id)}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-amber-500 px-5 text-[13px] font-bold text-black transition hover:bg-amber-400"
                    >
                      <Box size={15} />
                      Launch 3D Hall
                    </Link>
                  </>
                )}
                <a
                  href="#events"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 text-[13px] font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/[0.12]"
                >
                  <Calendar size={14} />
                  Live Events ({networkStats.events})
                </a>
              </div>
            </div>

            {/* Live Network KPI Glass Tiles */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Active Venues', value: networkStats.venues, sub: `${networkStats.countries} countries` },
                { label: 'Total Seats', value: networkStats.totalSeats.toLocaleString(), sub: `${networkStats.totalHalls} auditoriums` },
                { label: 'IMAX / Atmos', value: networkStats.premiumHalls, sub: 'flagship sites' },
                { label: 'Live Events', value: networkStats.events, sub: 'scheduled now' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[16px] border border-white/[0.12] bg-black/45 p-4 backdrop-blur-md"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                    {stat.label}
                  </p>
                  <p className="mt-1 font-display text-[26px] font-black leading-none tabular-nums text-white">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-[11px] text-[#8e8e93]">{stat.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Glassmorphic Filter Dock + Quick City Strip */}
      <section className="mx-auto mt-7 w-full max-w-[1440px] px-[3.5%]">
        {/* Derived Local / International Switcher + Quick City Strip */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => updateParams({ city: '' })}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors',
                !citySlug
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35 hover:text-white'
              )}
            >
              All Cities
            </button>
            {cityOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateParams({ city: citySlug === opt.value ? '' : opt.value })}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors',
                  citySlug === opt.value
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/12 bg-white/[0.03] text-[#bcbcc2] hover:border-white/30 hover:text-white'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {selectedCountry && (
            <div
              role="group"
              aria-label="Local or International venue scope"
              className="inline-flex shrink-0 rounded-full border border-white/15 bg-[#19191c] p-1"
            >
              {SCOPE_OPTIONS.map((opt) => {
                const active = scope === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateParams({ scope: opt.value, city: '' })}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-colors',
                      active ? 'bg-white text-black' : 'text-[#d4d4d8] hover:text-white'
                    )}
                  >
                    {Icon && <Icon size={12} />}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Multi-facet Filter Dock */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-white/[0.08] bg-[#151518]/90 p-3 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2">
            <GenresDropdown
              label="Country"
              allLabel="All Countries"
              options={countryOptions}
              value={urlCountry}
              onChange={handleCountryChange}
            />
            <GenresDropdown
              label="Brand"
              allLabel="All Brands"
              options={brandOptions}
              value={brandSlug}
              onChange={(val) => updateParams({ brand: val })}
            />
            <GenresDropdown
              label="Projection"
              allLabel="All Projection"
              options={projectionOptions}
              value={projectionCode}
              onChange={(val) => updateParams({ projection: val })}
            />
            <GenresDropdown
              label="Audio"
              allLabel="All Audio"
              options={audioOptions}
              value={audioCode}
              onChange={(val) => updateParams({ audio: val })}
            />
            <GenresDropdown
              label="Experience"
              allLabel="All Experiences"
              options={experienceOptions}
              value={experienceCode}
              onChange={(val) => updateParams({ experience: val })}
            />
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a1a1aa]"
              />
              <input
                id="theaters-search"
                name="q"
                type="search"
                value={searchQuery}
                onChange={(e) => updateParams({ q: e.target.value })}
                placeholder="Search theaters..."
                aria-label="Search theaters"
                className="h-9 w-full rounded-full border border-white/15 bg-black/50 pl-8 pr-7 text-[12.5px] text-white placeholder:text-[#8e8e93] focus:border-white/45 focus:outline-none focus:ring-0 sm:w-56"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => updateParams({ q: '' })}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#a1a1aa] hover:text-white"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-white/15 px-3 text-[12px] font-medium text-[#bcbcc2] hover:border-white/40 hover:text-white"
              >
                <X size={13} />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Capability Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px] text-[#8e8e93]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Projection Format
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Audio System
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Premium Experience
            </span>
          </div>
          {selectedCountryObj && (
            <span>
              Local scope: <strong className="text-[#e5e5e7]">{selectedCountryObj.name}</strong>
            </span>
          )}
        </div>
      </section>

      {/* Active Venues Grid */}
      <section className="mx-auto mt-6 w-full max-w-[1440px] px-[3.5%]">
        {hasDemoVenues && (
          <div className="mb-5 flex items-start gap-2.5 rounded-[12px] border border-amber-400/25 bg-amber-500/[0.07] px-4 py-2.5 text-[12px] text-amber-100/90">
            <FlaskConical size={14} className="mt-0.5 shrink-0 text-amber-300" />
            <span>
              Reference <strong>Demo Venues</strong> shown for discovery &amp; 3D auditorium
              preview. No live charges or real ticket sales are processed.
            </span>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-[19px] font-bold tracking-tight text-white sm:text-[22px]">
            {scope === 'local'
              ? `Local Venues (${selectedCountryObj?.name || selectedCountry})`
              : scope === 'international'
                ? 'International Venues'
                : 'Active Venues'}
          </h2>
          <span className="text-[13px] tabular-nums text-[#a1a1aa]">
            Showing <strong className="text-white">{filteredVenues.length}</strong> of{' '}
            <strong className="text-white">{venues.length}</strong>
          </span>
        </div>

        {venues.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No active theaters published yet"
            description="Once cinema venues are added in Supabase, they will appear here automatically."
          />
        ) : filteredVenues.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No matching theaters found"
            description="Try adjusting your country, city, brand, projection, audio, or experience filters."
            action={
              <Button variant="primary" size="md" className="rounded-full" onClick={clearFilters}>
                Clear All Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredVenues.map((venue) => (
              <TheaterCard
                key={venue.id}
                venue={venue}
                selectedCountry={selectedCountry}
              />
            ))}
          </div>
        )}
      </section>

      {/* Dedicated Live Events & Special Screenings Hub */}
      <section
        id="events"
        className="mx-auto mt-14 w-full max-w-[1440px] scroll-mt-24 px-[3.5%]"
      >
        <div className="overflow-hidden rounded-[22px] border border-white/[0.09] bg-gradient-to-br from-[#1b1214] via-[#131316] to-[#11131a] p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                <Sparkles size={12} />
                Special Screenings &amp; Premieres
              </p>
              <h2 className="mt-1 font-display text-[24px] font-black tracking-tight text-white sm:text-[28px]">
                Live Events
              </h2>
              <p className="mt-1 max-w-2xl text-[13.5px] text-[#bcbcc2]">
                Opening nights, web series finale screenings, anime fan nights, and documentary
                premieres tagged via real showtime event labels.
              </p>
            </div>

            {events.length > 0 && (
              <div className="flex flex-col gap-3 lg:items-end">
                <div className="flex flex-wrap items-center gap-1.5">
                  {EVENT_CATEGORIES.map((cat) => {
                    const count =
                      cat.id === 'all'
                        ? events.filter((ev) => {
                            if (eventCinemaFilter !== 'all' && ev.cinema?.slug !== eventCinemaFilter) return false;
                            if (eventDateFilter !== 'all' && formatEventDayKey(ev.startsAt, ev.cinema?.timezone) !== eventDateFilter) return false;
                            return true;
                          }).length
                        : events.filter((ev) => {
                            if (!cat.types.includes(ev.movie?.content_type)) return false;
                            if (eventCinemaFilter !== 'all' && ev.cinema?.slug !== eventCinemaFilter) return false;
                            if (eventDateFilter !== 'all' && formatEventDayKey(ev.startsAt, ev.cinema?.timezone) !== eventDateFilter) return false;
                            return true;
                          }).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setEventFilter(cat.id)}
                        className={cn(
                          'rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors',
                          eventFilter === cat.id
                            ? 'bg-amber-500 text-black'
                            : 'border border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35'
                        )}
                      >
                        {cat.label} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Cinema Name & Date Quick Filters */}
                <div className="flex flex-wrap items-center gap-2">
                  <GenresDropdown
                    label="Cinema"
                    value={eventCinemaFilter === 'all' ? '' : eventCinemaFilter}
                    options={eventCinemaOptions}
                    allLabel="All Cinemas"
                    onChange={(val) => setEventCinemaFilter(val || 'all')}
                    className="h-9 min-w-[170px] rounded-full border-white/15 bg-white/[0.05] text-[12.5px] font-semibold"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEventDateFilter('all')}
                      className={cn(
                        'rounded-full px-3 py-1 text-[11px] font-semibold transition-colors',
                        eventDateFilter === 'all'
                          ? 'bg-white text-black'
                          : 'border border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35'
                      )}
                    >
                      All Dates
                    </button>
                    {eventDateOptions.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setEventDateFilter(d.key)}
                        className={cn(
                          'rounded-full px-3 py-1 text-[11px] font-semibold transition-colors',
                          eventDateFilter === d.key
                            ? 'bg-primary text-white'
                            : 'border border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35'
                        )}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {groupedEventSections.length > 0 ? (
            <div className="mt-7 space-y-9">
              {groupedEventSections.map((section) => {
                const SectionIcon = section.icon;
                return (
                  <div key={section.id} className="space-y-4">
                    {/* Category Header Divider */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.1] pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.05]">
                          <SectionIcon size={16} className={section.accent} />
                        </span>
                        <h3 className="font-display text-[19px] font-bold tracking-tight text-white">
                          {section.title}
                        </h3>
                        <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#d4d4d8]">
                          {section.items.length}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {section.items.map((ev) => {
                        const cinemaLoc = [ev.cinema.city_ref?.name, ev.cinema.country?.name]
                          .filter(Boolean)
                          .join(', ');
                        return (
                          <div
                            key={ev.id}
                            className="group flex flex-col overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#141416] transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.24] hover:shadow-[0_18px_42px_rgba(0,0,0,0.65)]"
                          >
                            {/* 16:9 Show / Movie / Anime Thumbnail Banner */}
                            <Link
                              to={buildMovieDetailsPath(ev.movie.slug)}
                              className="relative aspect-[16/9] w-full overflow-hidden bg-[#1b1b1e]"
                            >
                              <TitleArtwork
                                movie={ev.movie}
                                variant="card"
                                imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
                              />
                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141416] via-black/15 to-black/35" />

                              <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {ev.eventLabel && (
                                    <span className="rounded-full border border-primary/50 bg-black/75 px-2.5 py-0.5 text-[10.5px] font-bold text-red-200 backdrop-blur-md">
                                      {ev.eventLabel}
                                    </span>
                                  )}
                                  {ev.episodeLabel && (
                                    <span className="rounded-full border border-white/20 bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                                      {ev.episodeLabel}
                                    </span>
                                  )}
                                </div>
                                <span className="rounded-full border border-white/15 bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-[#e5e5e7] backdrop-blur-md">
                                  {formatContentType(ev.movie.content_type)}
                                </span>
                              </div>
                            </Link>

                            <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
                              <div className="space-y-2.5">
                                <Link
                                  to={buildMovieDetailsPath(ev.movie.slug)}
                                  className="line-clamp-1 text-[17px] font-bold text-white hover:underline"
                                >
                                  {ev.movie.title}
                                </Link>

                                {/* Prominent Date & Cinema Box */}
                                <div className="space-y-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                                  <p className="flex items-center gap-1.5 text-[12px] font-bold text-amber-200">
                                    <Calendar size={12} className="shrink-0 text-amber-300" />
                                    {formatEventDate(ev.startsAt, ev.cinema.timezone)}
                                  </p>
                                  <Link
                                    to={buildTheaterDetailsPath(ev.cinema.slug)}
                                    className="flex items-start gap-1.5 text-[12px] font-semibold text-white hover:text-amber-200"
                                  >
                                    <MapPin size={12} className="mt-0.5 shrink-0 text-primary" />
                                    <span className="line-clamp-2">
                                      {ev.cinema.name} ·{' '}
                                      <span className="font-normal text-[#a1a1aa]">
                                        {ev.hall.name}
                                        {cinemaLoc ? ` (${cinemaLoc})` : ''}
                                      </span>
                                    </span>
                                  </Link>
                                </div>

                                <TheaterCapabilityBadges
                                  projectionFormats={ev.projectionFormat ? [ev.projectionFormat] : []}
                                  audioFormats={ev.audioFormat ? [ev.audioFormat] : []}
                                  experiences={ev.experience ? [ev.experience] : []}
                                  compact
                                />
                              </div>

                              <div className="flex items-center justify-between border-t border-white/[0.08] pt-3">
                                <span className="text-[14.5px] font-bold tabular-nums text-white">
                                  {formatMoneyMinor(ev.basePriceMinor, ev.currencyCode, ev.currencyExponent)}
                                </span>
                                <Link
                                  to={buildSeatSelectionPath(ev.movie.slug, ev.id)}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-[12px] font-bold text-black transition-colors hover:bg-amber-400"
                                >
                                  <Ticket size={12} />
                                  Book Event
                                </Link>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : events.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-white/10 bg-black/30 px-4 py-4 text-[13px] text-[#bcbcc2]">
              <span>No live events match the selected category, cinema, or date filter.</span>
              <button
                type="button"
                onClick={() => {
                  setEventFilter('all');
                  setEventCinemaFilter('all');
                  setEventDateFilter('all');
                }}
                className="rounded-full bg-white px-3.5 py-1 text-[12px] font-bold text-black hover:bg-neutral-200"
              >
                Reset Event Filters
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {EVENT_FORMAT_SHOWCASE.map(({ title, desc, icon: Icon, accent }) => (
                  <div
                    key={title}
                    className="rounded-[16px] border border-white/[0.08] bg-black/35 p-5"
                  >
                    <span
                      className={cn(
                        'inline-flex h-10 w-10 items-center justify-center rounded-xl border',
                        accent
                      )}
                    >
                      <Icon size={18} />
                    </span>
                    <h3 className="mt-3.5 text-[15.5px] font-bold text-white">{title}</h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#a1a1aa]">{desc}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-dashed border-white/15 bg-black/25 px-4 py-3 text-[12.5px] text-[#bcbcc2]">
                <span>
                  No live events are currently scheduled in Supabase. Tag any showtime with{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-amber-200">
                    event_label
                  </code>{' '}
                  or{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-amber-200">
                    episode_label
                  </code>{' '}
                  and it will appear here automatically.
                </span>
                {spotlightVenue && (
                  <Link
                    to={buildTheaterDetailsPath(spotlightVenue.slug)}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-300 hover:underline"
                  >
                    View Flagship Venue <ArrowRight size={13} />
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
