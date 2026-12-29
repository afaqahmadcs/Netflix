import { cn } from '../../utils/formatters';

/**
 * Local cinema photography mapped per venue slug so EVERY theater card renders
 * a crisp, high-resolution, real luxury auditorium/lobby photograph immediately.
 * Four venues use bespoke unique generated photographs; the other four use
 * distinct brand-matched lighting & architectural crop/mirror treatments until
 * custom photography is uploaded into `cinemas.image_url`.
 */
const VENUE_PHOTO_MAP = {
  'amc-lincoln-square-ny-demo': {
    src: '/assets/venues/amc-lincoln-square-ny-demo.jpg',
    imgClass: 'object-center',
    tint: 'from-[#3b0b12]/35 via-transparent to-[#09090b]/85',
  },
  'cgv-yongsan-seoul-demo': {
    src: '/assets/venues/cgv-yongsan-seoul-demo.jpg',
    imgClass: 'object-center',
    tint: 'from-[#2e1038]/30 via-transparent to-[#09090b]/85',
  },
  'cinepax-centaurus-demo': {
    src: '/assets/venues/cinepax-centaurus-demo.jpg',
    imgClass: 'object-center',
    tint: 'from-[#0d2f2b]/30 via-transparent to-[#09090b]/85',
  },
  'cineplex-scotiabank-to-demo': {
    src: '/assets/venues/cineplex-scotiabank-to-demo.jpg',
    imgClass: 'object-center',
    tint: 'from-[#0e2647]/30 via-transparent to-[#09090b]/85',
  },
  'cue-cinema-gulberg-demo': {
    src: '/assets/venues/amc-lincoln-square-ny-demo.jpg',
    imgClass: 'object-bottom scale-x-[-1] brightness-[0.95] sepia-[0.38] saturate-[1.35] hue-rotate-[-12deg]',
    tint: 'from-[#3a2508]/45 via-amber-950/15 to-[#09090b]/90',
  },
  'nueplex-dha-karachi-demo': {
    src: '/assets/venues/cineplex-scotiabank-to-demo.jpg',
    imgClass: 'object-center scale-x-[-1] brightness-[0.95] saturate-[1.15] hue-rotate-[-22deg]',
    tint: 'from-[#0b2a3c]/45 via-sky-950/10 to-[#09090b]/90',
  },
  'odeon-luxe-london-demo': {
    src: '/assets/venues/cgv-yongsan-seoul-demo.jpg',
    imgClass: 'object-bottom scale-x-[-1] brightness-[0.95] saturate-[1.2] hue-rotate-[-36deg]',
    tint: 'from-[#152458]/45 via-indigo-950/15 to-[#09090b]/90',
  },
  'vox-moe-dubai-demo': {
    src: '/assets/venues/cinepax-centaurus-demo.jpg',
    imgClass: 'object-bottom scale-x-[-1] brightness-[0.92] sepia-[0.42] saturate-[1.45] hue-rotate-[-18deg]',
    tint: 'from-[#421808]/45 via-orange-950/15 to-[#09090b]/90',
  },
  'vox-galleria-abudhabi-demo': {
    src: '/assets/venues/cinepax-centaurus-demo.jpg',
    imgClass: 'object-center brightness-[0.94] sepia-[0.3] saturate-[1.35] hue-rotate-[-6deg]',
    tint: 'from-[#3b1c0a]/40 via-amber-950/15 to-[#09090b]/90',
  },
  'amc-century-city-la-demo': {
    src: '/assets/venues/amc-lincoln-square-ny-demo.jpg',
    imgClass: 'object-bottom scale-x-[-1] brightness-[0.94] saturate-[1.2]',
    tint: 'from-[#450a14]/40 via-rose-950/15 to-[#09090b]/90',
  },
  'regal-city-north-chicago-demo': {
    src: '/assets/venues/cineplex-scotiabank-to-demo.jpg',
    imgClass: 'object-bottom brightness-[0.94] saturate-[1.3] hue-rotate-[12deg]',
    tint: 'from-[#0d2247]/45 via-orange-950/10 to-[#09090b]/90',
  },
  'vue-printworks-manchester-demo': {
    src: '/assets/venues/cgv-yongsan-seoul-demo.jpg',
    imgClass: 'object-center scale-x-[-1] brightness-[0.95] saturate-[1.2] hue-rotate-[18deg]',
    tint: 'from-[#1a1840]/45 via-indigo-950/15 to-[#09090b]/90',
  },
  'cineplex-riverport-vancouver-demo': {
    src: '/assets/venues/cineplex-scotiabank-to-demo.jpg',
    imgClass: 'object-top brightness-[0.95] saturate-[1.1] hue-rotate-[8deg]',
    tint: 'from-[#0a2342]/45 via-sky-950/15 to-[#09090b]/90',
  },
  'toho-shinjuku-tokyo-demo': {
    src: '/assets/venues/cgv-yongsan-seoul-demo.jpg',
    imgClass: 'object-bottom brightness-[0.95] saturate-[1.4] hue-rotate-[42deg]',
    tint: 'from-[#380b2a]/45 via-pink-950/15 to-[#09090b]/90',
  },
  'pvr-inox-mumbai-demo': {
    src: '/assets/venues/cinepax-centaurus-demo.jpg',
    imgClass: 'object-top scale-x-[-1] brightness-[0.94] sepia-[0.28] saturate-[1.35] hue-rotate-[10deg]',
    tint: 'from-[#2e2005]/45 via-amber-950/15 to-[#09090b]/90',
  },
  'pvr-directors-cut-delhi-demo': {
    src: '/assets/venues/amc-lincoln-square-ny-demo.jpg',
    imgClass: 'object-top brightness-[0.93] sepia-[0.45] saturate-[1.4] hue-rotate-[-8deg]',
    tint: 'from-[#3a2008]/45 via-amber-950/15 to-[#09090b]/90',
  },
  'pathe-beaugrenelle-paris-demo': {
    src: '/assets/venues/cgv-yongsan-seoul-demo.jpg',
    imgClass: 'object-top brightness-[0.95] sepia-[0.22] saturate-[1.3] hue-rotate-[28deg]',
    tint: 'from-[#361b08]/45 via-amber-950/15 to-[#09090b]/90',
  },
  'uci-luxe-berlin-demo': {
    src: '/assets/venues/cineplex-scotiabank-to-demo.jpg',
    imgClass: 'object-bottom scale-x-[-1] brightness-[0.92] saturate-[1.25] hue-rotate-[-34deg]',
    tint: 'from-[#0d2a4a]/45 via-cyan-950/15 to-[#09090b]/90',
  },
  'hoyts-eq-sydney-demo': {
    src: '/assets/venues/amc-lincoln-square-ny-demo.jpg',
    imgClass: 'object-center scale-x-[-1] brightness-[0.95] saturate-[1.25] hue-rotate-[8deg]',
    tint: 'from-[#3b0b18]/45 via-red-950/15 to-[#09090b]/90',
  },
  'gv-vivocity-singapore-demo': {
    src: '/assets/venues/cinepax-centaurus-demo.jpg',
    imgClass: 'object-center scale-x-[-1] brightness-[0.95] saturate-[1.25] hue-rotate-[32deg]',
    tint: 'from-[#0b2e26]/45 via-emerald-950/15 to-[#09090b]/90',
  },
  'muvi-boulevard-riyadh-demo': {
    src: '/assets/venues/cinepax-centaurus-demo.jpg',
    imgClass: 'object-bottom brightness-[0.94] sepia-[0.2] saturate-[1.35] hue-rotate-[-40deg]',
    tint: 'from-[#1a123b]/45 via-violet-950/15 to-[#09090b]/90',
  },
  'paribu-zorlu-istanbul-demo': {
    src: '/assets/venues/cgv-yongsan-seoul-demo.jpg',
    imgClass: 'object-center brightness-[0.94] saturate-[1.35] hue-rotate-[-20deg]',
    tint: 'from-[#28123b]/45 via-purple-950/15 to-[#09090b]/90',
  },
};

const BRAND_THEMES = {
  amc: { bg: 'from-[#3b0b12] via-[#170f16] to-[#0a0a0d]', accent: '#f87171' },
  cgv: { bg: 'from-[#2e1038] via-[#141022] to-[#09090d]', accent: '#c084fc' },
  cinepax: { bg: 'from-[#0d2f2b] via-[#0f1718] to-[#090c0e]', accent: '#5eead4' },
  cineplex: { bg: 'from-[#0e2647] via-[#101624] to-[#090b10]', accent: '#60a5fa' },
  'cue-cinema': { bg: 'from-[#3a2508] via-[#1a130b] to-[#0a0908]', accent: '#fbbf24' },
  nueplex: { bg: 'from-[#10263a] via-[#11151d] to-[#090b0f]', accent: '#7dd3fc' },
  odeon: { bg: 'from-[#152a5c] via-[#121626] to-[#090b12]', accent: '#a5b4fc' },
  'vox-cinemas': { bg: 'from-[#3d170c] via-[#1b1210] to-[#0a090a]', accent: '#fb923c' },
  'toho-cinemas': { bg: 'from-[#3b0d24] via-[#1a0d16] to-[#0a090b]', accent: '#f472b6' },
  'pvr-inox': { bg: 'from-[#3b2708] via-[#1a140a] to-[#0a0908]', accent: '#fbbf24' },
  pathe: { bg: 'from-[#3a2008] via-[#1a110a] to-[#0a0908]', accent: '#f59e0b' },
  'uci-cinemas': { bg: 'from-[#0d2847] via-[#0e1522] to-[#090b10]', accent: '#38bdf8' },
  hoyts: { bg: 'from-[#420c18] via-[#1b0e12] to-[#0a090a]', accent: '#fb7185' },
  'golden-village': { bg: 'from-[#0b2e26] via-[#0e1816] to-[#090b0a]', accent: '#34d399' },
  'muvi-cinemas': { bg: 'from-[#211245] via-[#120e22] to-[#09090d]', accent: '#a78bfa' },
  'paribu-cineverse': { bg: 'from-[#2d123d] via-[#160f1e] to-[#09090c]', accent: '#e879f9' },
  'vue-cinemas': { bg: 'from-[#1a1842] via-[#101024] to-[#09090d]', accent: '#818cf8' },
  'regal-cinemas': { bg: 'from-[#3b1b0a] via-[#1a120e] to-[#0a0908]', accent: '#fdba74' },
  default: { bg: 'from-[#2d0c12] via-[#151518] to-[#09090b]', accent: '#fbbf24' },
};

export function getVenueTheme(brandSlug = '') {
  return BRAND_THEMES[String(brandSlug || '').toLowerCase()] || BRAND_THEMES.default;
}

export function getVenuePhoto(venue) {
  const slug = String(venue?.slug || '').toLowerCase();
  const mapped = VENUE_PHOTO_MAP[slug] || null;
  if (venue?.imageUrl && /^https?:\/\//i.test(venue.imageUrl)) {
    return {
      src: venue.imageUrl,
      imgClass: 'object-center',
      tint: mapped?.tint || 'from-black/25 via-transparent to-[#09090b]/85',
    };
  }
  if (mapped) return mapped;
  if (venue?.imageUrl) {
    return {
      src: venue.imageUrl,
      imgClass: 'object-center',
      tint: 'from-black/25 via-transparent to-[#09090b]/85',
    };
  }
  return {
    src: '/assets/venues/amc-lincoln-square-ny-demo.jpg',
    imgClass: 'object-center',
    tint: 'from-black/30 via-transparent to-[#09090b]/85',
  };
}

/**
 * Cinema Venue Photo Banner displaying real luxury theater photography with
 * per-operator atmospheric lighting and subtle editorial overlay.
 */
export default function VenueArtBanner({ venue, className, showMonogram = true }) {
  const theme = getVenueTheme(venue?.brand?.slug);
  const photo = getVenuePhoto(venue);

  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden bg-gradient-to-br',
        theme.bg,
        className
      )}
    >
      <img
        src={photo.src}
        alt={venue?.name || 'Cinema auditorium'}
        loading="lazy"
        decoding="async"
        className={cn(
          'h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105',
          photo.imgClass
        )}
      />

      {/* Brand atmospheric grade overlay */}
      <div
        className={cn('pointer-events-none absolute inset-0 bg-gradient-to-t', photo.tint)}
      />

      {showMonogram && (
        <div className="pointer-events-none absolute inset-x-4 bottom-3 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span
              className="inline-block text-[10px] font-bold uppercase tracking-[0.24em] drop-shadow"
              style={{ color: theme.accent }}
            >
              {venue?.country?.isoCode || 'GLOBAL'} · {venue?.city?.name || 'CINEMA'}
            </span>
            <p className="line-clamp-1 font-display text-[15px] font-black tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {venue?.brand?.name || 'Operator'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
