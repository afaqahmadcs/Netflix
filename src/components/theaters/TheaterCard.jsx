import { Link } from 'react-router-dom';
import { ArrowRight, Box, Building2, MapPin, Users } from 'lucide-react';
import {
  buildTheaterDetailsPath,
  buildTheaterHallPreviewPath,
} from '../../routes/routePaths';
import TheaterCapabilityBadges, {
  DemoVenueBadge,
  VenueScopeBadge,
} from './TheaterCapabilityBadges';
import VenueArtBanner from './VenueArtBanner';

/**
 * Unique architectural cinema venue card with per-operator ambient lighting,
 * instant 3D Hall launcher, and strictly real verified Supabase metadata.
 */
export default function TheaterCard({ venue, selectedCountry = '' }) {
  if (!venue) return null;

  const locationLabel = [venue.city?.name, venue.country?.name].filter(Boolean).join(', ');
  const hallLabel = venue.hallCount === 1 ? '1 hall' : `${venue.hallCount} halls`;
  const primaryHall = venue.halls?.[0] || null;

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#141416] shadow-[0_12px_36px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:border-white/25 hover:bg-[#19191d] hover:shadow-[0_22px_54px_rgba(0,0,0,0.72)]">
      {/* Bespoke Visual Header */}
      <Link
        to={buildTheaterDetailsPath(venue.slug)}
        className="relative block aspect-[16/9] w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
      >
        <VenueArtBanner venue={venue} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141416] via-[#141416]/15 to-black/30" />

        {/* Top Badges */}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {venue.isDemo && <DemoVenueBadge />}
            <VenueScopeBadge
              venueCountryCode={venue.country?.isoCode}
              selectedCountryCode={selectedCountry}
            />
          </div>
          {venue.currencyCode && (
            <span className="shrink-0 rounded-full border border-white/20 bg-black/70 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider text-white backdrop-blur-md">
              {venue.currencyCode}
            </span>
          )}
        </div>
      </Link>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Link to={buildTheaterDetailsPath(venue.slug)} className="min-w-0">
          <h3 className="line-clamp-1 text-[17.5px] font-bold tracking-tight text-white transition-colors group-hover:text-amber-100">
            {venue.name}
          </h3>
          {locationLabel && (
            <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#bcbcc2]">
              <MapPin size={13} className="shrink-0 text-[#8e8e93]" />
              <span className="line-clamp-1">{locationLabel}</span>
            </p>
          )}
        </Link>

        <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#a1a1aa]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Building2 size={13} className="text-[#8e8e93]" />
            {hallLabel}
          </span>
          {venue.totalCapacity > 0 && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Users size={13} className="text-[#8e8e93]" />
              {venue.totalCapacity.toLocaleString()} seats
            </span>
          )}
        </div>

        <TheaterCapabilityBadges
          projectionFormats={venue.projectionFormats}
          audioFormats={venue.audioFormats}
          experiences={venue.experiences}
          compact
          maxCompact={5}
        />

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
          <Link
            to={buildTheaterDetailsPath(venue.slug)}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#e5e5e7] transition-colors hover:text-white"
          >
            Explore Venue
            <ArrowRight
              size={14}
              className="text-[#a1a1aa] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-white"
            />
          </Link>

          {primaryHall && (
            <Link
              to={buildTheaterHallPreviewPath(venue.slug, primaryHall.id)}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition-colors hover:border-amber-400/70 hover:bg-amber-500/25 hover:text-white"
            >
              <Box size={11} />
              3D Hall
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
