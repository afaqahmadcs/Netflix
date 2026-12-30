import { Armchair, Globe, Info, MapPin, Monitor, Volume2 } from 'lucide-react';
import { cn } from '../../utils/formatters';

export const LAYOUT_PRESET_LABELS = {
  standard_slope: 'Standard Slope',
  imax_stadium: 'IMAX Stadium',
  dolby_balcony: 'Dolby Balcony',
  vip_suite: 'VIP Suite',
  screenx_wrap: 'ScreenX Wrap',
  fourdx_motion: '4DX Motion',
  recliner_lounge: 'Recliner Lounge',
};

export function formatLayoutPreset(preset) {
  if (!preset) return 'Standard Layout';
  return (
    LAYOUT_PRESET_LABELS[preset] ||
    String(preset)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

/**
 * Truthful badge marking reference venues listed for discovery and auditorium preview.
 */
export function DemoVenueBadge({ className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-200 backdrop-blur-sm',
        className
      )}
    >
      <Info size={11} className="shrink-0" aria-hidden="true" />
      Reference Venue
    </span>
  );
}

/**
 * Derived Local / International indicator computed from the user's selected country.
 * Never persisted as a database field.
 */
export function VenueScopeBadge({ venueCountryCode, selectedCountryCode, className }) {
  const venueCode = String(venueCountryCode || '').trim().toUpperCase();
  const refCode = String(selectedCountryCode || '').trim().toUpperCase();
  if (!venueCode || !refCode) return null;

  const isLocal = venueCode === refCode;

  return (
    <span
      title={`Derived from your selected country (${refCode})`}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide backdrop-blur-sm',
        isLocal
          ? 'border-white/25 bg-black/65 text-white'
          : 'border-indigo-400/35 bg-indigo-500/20 text-indigo-100',
        className
      )}
    >
      {isLocal ? <MapPin size={10} className="shrink-0" /> : <Globe size={10} className="shrink-0" />}
      {isLocal ? 'Local' : 'International'}
    </span>
  );
}

const CAPABILITY_STYLES = {
  projection: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
  audio: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  experience: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
};

function CapabilityPill({ kind, label, icon: Icon }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        CAPABILITY_STYLES[kind]
      )}
    >
      {Icon && <Icon size={10} className="shrink-0 opacity-85" />}
      {label}
    </span>
  );
}

/**
 * Displays separated cinema technologies and experiences so projection formats (IMAX, 4DX),
 * audio formats (Dolby Atmos, DTS:X), and premium experiences (Gold Class, VIP Recliner)
 * are never conflated into one category.
 */
export default function TheaterCapabilityBadges({
  projectionFormats = [],
  audioFormats = [],
  experiences = [],
  compact = false,
  showGroupLabels = false,
  maxCompact = 6,
  className,
}) {
  const hasAny =
    projectionFormats.length > 0 || audioFormats.length > 0 || experiences.length > 0;
  if (!hasAny) return null;

  if (compact) {
    const items = [
      ...projectionFormats.map((item) => ({
        key: `proj-${item.code}`,
        kind: 'projection',
        label: item.name,
        icon: Monitor,
      })),
      ...audioFormats.map((item) => ({
        key: `audio-${item.code}`,
        kind: 'audio',
        label: item.name,
        icon: Volume2,
      })),
      ...experiences.map((item) => ({
        key: `exp-${item.code}`,
        kind: 'experience',
        label: item.name,
        icon: Armchair,
      })),
    ];

    const visible = items.slice(0, maxCompact);
    const overflow = items.length - visible.length;

    return (
      <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
        {visible.map((item) => (
          <CapabilityPill
            key={item.key}
            kind={item.kind}
            label={item.label}
            icon={item.icon}
          />
        ))}
        {overflow > 0 && (
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#bcbcc2]">
            +{overflow}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {projectionFormats.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {showGroupLabels && (
            <span className="w-24 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-sky-300/80">
              Projection
            </span>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {projectionFormats.map((item) => (
              <CapabilityPill
                key={`proj-${item.code}`}
                kind="projection"
                label={item.name}
                icon={Monitor}
              />
            ))}
          </div>
        </div>
      )}

      {audioFormats.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {showGroupLabels && (
            <span className="w-24 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
              Audio
            </span>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {audioFormats.map((item) => (
              <CapabilityPill
                key={`audio-${item.code}`}
                kind="audio"
                label={item.name}
                icon={Volume2}
              />
            ))}
          </div>
        </div>
      )}

      {experiences.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {showGroupLabels && (
            <span className="w-24 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
              Experience
            </span>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {experiences.map((item) => (
              <CapabilityPill
                key={`exp-${item.code}`}
                kind="experience"
                label={item.name}
                icon={Armchair}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
