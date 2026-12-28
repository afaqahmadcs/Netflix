import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  FlaskConical,
  Globe,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { GenresDropdown } from '../../components/customer';
import TheaterCard from '../../components/theaters/TheaterCard';
import {
  fetchActiveVenues,
  fetchVenueFilters,
  filterVenuesList,
} from '../../services/venueService';
import { cn } from '../../utils/formatters';

function TheaterCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#181818]">
      <div className="aspect-[16/9] w-full animate-pulse bg-white/[0.06]" />
      <div className="space-y-3 p-4">
        <div className="h-3 w-20 animate-pulse rounded bg-white/[0.06]" />
        <div className="h-5 w-3/4 animate-pulse rounded bg-white/[0.08]" />
        <div className="h-3.5 w-1/2 animate-pulse rounded bg-white/[0.05]" />
        <div className="flex gap-1.5 pt-1">
          <div className="h-5 w-14 animate-pulse rounded-full bg-white/[0.06]" />
          <div className="h-5 w-20 animate-pulse rounded-full bg-white/[0.06]" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-white/[0.06]" />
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

/**
 * Global Venue Discovery page (/theaters).
 * - Uses real Supabase data from Migration 006 tables via venueService.js.
 * - Keeps Brands, Projection Formats, Audio Formats, and Premium Experiences strictly separate.
 * - Derives Local vs. International dynamically from the user's selected country (never stored in DB).
 */
export default function TheatersPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [venues, setVenues] = useState([]);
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
      const [filterData, venueData] = await Promise.all([
        fetchVenueFilters(),
        fetchActiveVenues(),
      ]);
      setFilters(filterData);
      setVenues(venueData);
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

  const hasDemoVenues = useMemo(
    () => filteredVenues.some((v) => v.isDemo),
    [filteredVenues]
  );

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1440px] px-[3.5%] pb-24 pt-6 sm:pt-8">
        <div className="mb-8 space-y-3">
          <div className="h-9 w-52 animate-pulse rounded bg-white/[0.08]" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-white/[0.05]" />
        </div>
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

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#141414] pb-24 overflow-x-clip">
      {/* Header Banner */}
      <section className="relative border-b border-white/[0.07] bg-gradient-to-b from-[#230b0d]/70 via-[#141414] to-[#141414] px-[3.5%] pb-7 pt-6 sm:pt-9">
        <div className="mx-auto max-w-[1440px]">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                Global Cinema Directory
              </p>
              <h1 className="font-display text-[2rem] font-black tracking-tight text-white sm:text-[2.6rem]">
                Theaters
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-[#bcbcc2] sm:text-[15px]">
                Explore cinema operators, auditorium technologies, audio systems, and premium
                seating experiences worldwide. Local and International badges update live from
                your selected country.
              </p>
            </div>

            {/* Derived Local / International Scope Switcher */}
            {selectedCountry && (
              <div className="flex flex-col items-start gap-1.5 lg:items-end">
                <span className="text-[11px] font-medium text-[#8e8e93]">
                  Scope relative to{' '}
                  <strong className="text-[#e5e5e7]">
                    {selectedCountryObj?.name || selectedCountry}
                  </strong>
                </span>
                <div
                  role="group"
                  aria-label="Local or International venue scope"
                  className="inline-flex rounded-full border border-white/15 bg-[#1b1b1d]/90 p-1 backdrop-blur-md"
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
                          'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors',
                          active
                            ? 'bg-white text-black'
                            : 'text-[#d4d4d8] hover:text-white'
                        )}
                      >
                        {Icon && <Icon size={12} />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Filter Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <GenresDropdown
                label="Country"
                allLabel="All Countries"
                options={countryOptions}
                value={urlCountry}
                onChange={handleCountryChange}
              />

              <GenresDropdown
                label="City"
                allLabel="All Cities"
                options={cityOptions}
                value={citySlug}
                onChange={(val) => updateParams({ city: val })}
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

            <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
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
                  className="h-9 w-full rounded-full border border-white/20 bg-[#1b1b1d]/85 pl-8 pr-7 text-[12.5px] text-white placeholder:text-[#8e8e93] backdrop-blur-md focus:border-white/50 focus:outline-none focus:ring-0 sm:w-56"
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
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-white/15 px-3 text-[12px] font-medium text-[#bcbcc2] transition-colors hover:border-white/40 hover:text-white"
                >
                  <X size={13} />
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Capability Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-[#a1a1aa]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Projection Format (IMAX, 4DX, 3D)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Audio System (Dolby Atmos, DTS:X)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Premium Experience (Gold Class, VIP)
            </span>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="mx-auto w-full max-w-[1440px] px-[3.5%] pt-6">
        {hasDemoVenues && (
          <div className="mb-5 flex items-start gap-2.5 rounded-[12px] border border-amber-400/25 bg-amber-500/[0.08] px-4 py-3 text-[12.5px] text-amber-100/90">
            <FlaskConical size={15} className="mt-0.5 shrink-0 text-amber-300" />
            <span>
              Reference <strong>Demo Venues</strong> are shown for discovery preview. No live
              bookings, charges, or real ticket inventories are processed in this release.
            </span>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-[17px] font-bold text-[#f0f0f2] sm:text-[19px]">
            {scope === 'local'
              ? `Local Venues (${selectedCountryObj?.name || selectedCountry})`
              : scope === 'international'
                ? 'International Venues'
                : 'Active Venues'}
          </h2>
          <span className="text-[13px] tabular-nums text-[#a1a1aa]">
            Showing <strong className="text-white">{filteredVenues.length}</strong> of{' '}
            <strong className="text-white">{venues.length}</strong> venues
          </span>
        </div>

        {venues.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No active theaters published yet"
            description="No cinema venues are currently active in Supabase. Once venues are added or seeded, they will appear here automatically."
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
      </div>
    </div>
  );
}
