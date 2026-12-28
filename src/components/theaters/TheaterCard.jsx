import { Link } from 'react-router-dom';
import { ArrowRight, Building2, MapPin, Users } from 'lucide-react';
import { buildTheaterDetailsPath } from '../../routes/routePaths';
import TheaterCapabilityBadges, {
  DemoVenueBadge,
  VenueScopeBadge,
} from './TheaterCapabilityBadges';

/**
 * Netflix-styled venue discovery card.
 * Shows only real verified database metadata (no fabricated ratings or showtimes).
 */
export default function TheaterCard({ venue, selectedCountry = '' }) {
  if (!venue) return null;

  const locationLabel = [venue.city?.name, venue.country?.name].filter(Boolean).join(', ');
  const hallLabel = venue.hallCount === 1 ? '1 hall' : `${venue.hallCount} halls`;

  return (
    <Link
      to={buildTheaterDetailsPath(venue.slug)}
      className="group flex h-full flex-col overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#181818] transition-all duration-200 hover:border-white/25 hover:bg-[#1f1f22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
    >
      {/* Visual header */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-[#2a0a0d] via-[#17171a] to-[#0c0c0e]">
        {venue.imageUrl ? (
          <img
            src={venue.imageUrl}
            alt={venue.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[#e5e5e7]">
              <Building2 size={20} />
            </div>
            <span className="line-clamp-1 text-[13px] font-bold uppercase tracking-[0.18em] text-white/80">
              {venue.brand?.name || 'Cinema'}
            </span>
            {venue.city?.name && (
              <span className="mt-0.5 text-[12px] text-[#a1a1aa]">{venue.city.name}</span>
            )}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#181818] via-[#181818]/20 to-black/35" />

        {/* Top overlays */}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {venue.isDemo && <DemoVenueBadge />}
            <VenueScopeBadge
              venueCountryCode={venue.country?.isoCode}
              selectedCountryCode={selectedCountry}
            />
          </div>
          {venue.currencyCode && (
            <span className="shrink-0 rounded-full border border-white/15 bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-[#f0f0f2] backdrop-blur-sm">
              {venue.currencyCode}
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          {venue.brand?.name && (
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">
              {venue.brand.name}
            </p>
          )}
          <h3 className="line-clamp-1 text-[18px] font-bold tracking-tight text-white transition-colors group-hover:text-white">
            {venue.name}
          </h3>
          {locationLabel && (
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#bcbcc2]">
              <MapPin size={13} className="shrink-0 text-[#8e8e93]" />
              <span className="line-clamp-1">{locationLabel}</span>
            </p>
          )}
        </div>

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

        <div className="mt-auto flex items-center justify-between border-t border-white/[0.08] pt-3 text-[13px] font-semibold text-[#e5e5e7] group-hover:text-white">
          <span>Explore Venue</span>
          <ArrowRight
            size={15}
            className="text-[#a1a1aa] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-white"
          />
        </div>
      </div>
    </Link>
  );
}
