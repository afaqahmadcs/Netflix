import { cn, formatMoneyMinor } from '../../utils/formatters';
import { TitleArtwork } from '../customer';
import TicketQrCode from './TicketQrCode';

/**
 * Deterministic vertical barcode pattern derived from the real booking reference + seat label.
 * (Visual tear-off stub barcode; official gate verification uses the opaque QR token on Side B.)
 */
function buildBarcodeBars(seedText = '') {
  const seed = String(seedText || 'NF');
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars = [];
  bars.push({ w: 2, dark: true }, { w: 1, dark: false }, { w: 2, dark: true });
  for (let i = 0; i < 36; i += 1) {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    const val = (hash >>> 0) % 4;
    const isDark = i % 2 === 0;
    bars.push({ w: val === 0 ? 1 : val === 1 ? 2 : val === 2 ? 3 : 1.5, dark: isDark });
  }
  bars.push({ w: 2, dark: true }, { w: 1, dark: false }, { w: 2, dark: true });
  return bars;
}

function TicketBarcodeVertical({ value, serial }) {
  const bars = buildBarcodeBars(value);
  const totalHeight = bars.reduce((sum, b) => sum + b.w, 0);
  let y = 0;

  return (
    <div className="flex h-full flex-col items-center justify-between py-2">
      <svg
        viewBox={`0 0 60 ${totalHeight}`}
        preserveAspectRatio="none"
        className="h-[118px] w-[48px] sm:h-[132px] sm:w-[54px]"
        aria-hidden="true"
      >
        {bars.map((b, idx) => {
          const rectY = y;
          y += b.w;
          if (!b.dark) return null;
          return <rect key={idx} x="0" y={rectY} width="60" height={b.w} fill="#141418" />;
        })}
      </svg>
      <span className="mt-1 font-mono text-[9px] font-black tracking-[0.14em] text-[#141418] tabular-nums">
        {serial}
      </span>
    </div>
  );
}

const LEFT_SCALLOP_PATH =
  'M12,0 L6,0 C2,4 2,12 6,16 C2,20 2,28 6,32 C2,36 2,44 6,48 C2,52 2,60 6,64 C2,68 2,76 6,80 C2,84 2,92 6,96 C2,100 2,108 6,112 C2,116 2,124 6,128 C2,132 2,140 6,144 C2,148 2,156 6,160 C2,164 2,172 6,176 L12,180 Z';
const RIGHT_SCALLOP_PATH =
  'M0,0 L6,0 C10,4 10,12 6,16 C10,20 10,28 6,32 C10,36 10,44 6,48 C10,52 10,60 6,64 C10,68 10,76 6,80 C10,84 10,92 6,96 C10,100 10,108 6,112 C10,116 10,124 6,128 C10,132 10,140 6,144 C10,148 10,156 6,160 C10,164 10,172 6,176 L0,180 Z';

/**
 * SIDE A (FRONT) — Classic scalloped-edge Netflix "CINEMA TICKET · ADMIT ONE" collector stub.
 */
export function TicketStubFront({
  movie,
  cinemaName,
  hallName,
  showDateLabel,
  referenceCode,
  seatLabel,
  sectionName,
  tierLabel,
  priceMinor,
  currencyCode,
  currencyExponent,
  isSimulated = true,
  className,
}) {
  const serial = `${String(referenceCode || 'NF').replace(/^NF-/, '').slice(-7)}-${seatLabel || '1'}`;

  return (
    <div
      className={cn(
        'relative flex w-full max-w-[500px] min-h-[188px] break-inside-avoid items-stretch drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)] print:max-w-full print:drop-shadow-none',
        className
      )}
    >
      <svg
        viewBox="0 0 12 180"
        preserveAspectRatio="none"
        className="w-[10px] shrink-0 text-[#1b2026]"
        aria-hidden="true"
      >
        <path d={LEFT_SCALLOP_PATH} fill="currentColor" />
      </svg>

      {/* Main Charcoal Body */}
      <div className="relative flex min-w-0 flex-1 bg-gradient-to-br from-[#232931] via-[#1b2026] to-[#12151a] p-2.5 sm:p-3">
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-white/35 bg-black/15 px-3 py-2.5 sm:gap-3.5 sm:px-3.5">
          {movie && (
            <div className="hidden w-[60px] shrink-0 overflow-hidden rounded-lg bg-[#0d0d10] ring-1 ring-white/25 sm:block">
              <div className="aspect-[9/16] w-full">
                <TitleArtwork
                  movie={movie}
                  variant="thumb"
                  preferPoster
                  showFallbackTitle={false}
                />
              </div>
            </div>
          )}

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <img
                  src="/assets/branding/netflix-mark.png"
                  alt=""
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                />
                <span className="text-[9px] tracking-[0.22em] text-[#e5e5e7]/80">★★★★★</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[8px] font-bold uppercase tracking-[0.16em] text-[#9ca3af]">
                  Front
                </span>
                {isSimulated && (
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-amber-200">
                    Demo
                  </span>
                )}
              </div>
            </div>

            <div>
              <p className="font-display text-[20px] font-black uppercase leading-[0.95] tracking-[0.04em] text-[#E50914] sm:text-[24px]">
                Cinema Ticket
              </p>
              <p className="mt-1 line-clamp-1 text-[12.5px] font-bold text-white">
                {movie?.title || 'Screening'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#d4d4d8]">
              <span className="rounded border border-white/25 bg-white/[0.08] px-1.5 py-0.5 text-white">
                Admit One
              </span>
              <span className="text-amber-300">Seat {seatLabel}</span>
              {tierLabel && <span className="text-[#a1a1aa]">· {tierLabel}</span>}
            </div>

            <div className="flex items-end justify-between gap-2 border-t border-white/10 pt-1.5 text-[9.5px] text-[#bcbcc2]">
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#e5e5e7]">
                  {cinemaName}
                  {hallName ? ` · ${hallName}` : ''}
                </p>
                <p className="truncate text-[#9ca3af]">
                  {showDateLabel}
                  {sectionName ? ` · ${sectionName}` : ''}
                </p>
              </div>
              {priceMinor !== null && priceMinor !== undefined && (
                <span className="shrink-0 font-mono text-[12.5px] font-black tabular-nums text-white">
                  {formatMoneyMinor(priceMinor, currencyCode, currencyExponent)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Perforated Tear Divider */}
      <div className="relative flex w-0 flex-col items-center justify-between">
        <span className="z-10 -mt-1.5 h-3 w-3 rounded-full bg-[#0c0c0f]" />
        <div className="my-1 flex-1 border-l-2 border-dashed border-black/45" />
        <span className="z-10 -mb-1.5 h-3 w-3 rounded-full bg-[#0c0c0f]" />
      </div>

      {/* Ivory Tear-Off Barcode Stub */}
      <div className="flex w-[78px] shrink-0 items-center justify-center bg-[#f3efe6] px-1.5 py-1.5 sm:w-[90px]">
        <TicketBarcodeVertical value={`${referenceCode}-${seatLabel}`} serial={serial} />
      </div>

      <svg
        viewBox="0 0 12 180"
        preserveAspectRatio="none"
        className="w-[10px] shrink-0 text-[#f3efe6]"
        aria-hidden="true"
      >
        <path d={RIGHT_SCALLOP_PATH} fill="currentColor" />
      </svg>
    </div>
  );
}

/**
 * SIDE B (BACK) — Matching scalloped-edge verification & cinema entry rules side.
 * Includes the real scannable QR code encoding the opaque ticket_qr_token,
 * venue address, seat info, and authentic admission instructions.
 */
export function TicketStubBack({
  cinemaName,
  cinemaAddress,
  hallName,
  showDateLabel,
  referenceCode,
  paymentReference,
  seatLabel,
  sectionName,
  tierLabel,
  ticketQrToken,
  isSimulated = true,
  className,
}) {
  return (
    <div
      className={cn(
        'relative flex w-full max-w-[500px] min-h-[188px] break-inside-avoid items-stretch drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)] print:max-w-full print:drop-shadow-none',
        className
      )}
    >
      {/* Left scalloped ivory stub edge (mirrored back for double-sided printing alignment!) */}
      <svg
        viewBox="0 0 12 180"
        preserveAspectRatio="none"
        className="w-[10px] shrink-0 text-[#f3efe6]"
        aria-hidden="true"
      >
        <path d={LEFT_SCALLOP_PATH} fill="currentColor" />
      </svg>

      {/* Ivory Back Stub */}
      <div className="flex w-[78px] shrink-0 flex-col items-center justify-between bg-[#f3efe6] px-2 py-3 text-center sm:w-[90px]">
        <img
          src="/assets/branding/netflix-mark.png"
          alt="Netflix"
          className="h-6 w-6 object-contain"
        />
        <div className="space-y-0.5 text-[#141418]">
          <p className="text-[7.5px] font-black uppercase tracking-[0.18em]">Valid For</p>
          <p className="font-display text-[11px] font-black leading-tight text-[#E50914]">
            1 ENTRY
          </p>
        </div>
        <p className="font-mono text-[8.5px] font-bold tracking-wider text-[#141418]">
          SEAT {seatLabel}
        </p>
      </div>

      {/* Perforated Tear Divider */}
      <div className="relative flex w-0 flex-col items-center justify-between">
        <span className="z-10 -mt-1.5 h-3 w-3 rounded-full bg-[#0c0c0f]" />
        <div className="my-1 flex-1 border-l-2 border-dashed border-black/45" />
        <span className="z-10 -mb-1.5 h-3 w-3 rounded-full bg-[#0c0c0f]" />
      </div>

      {/* Main Charcoal Back Body: Gate QR + Rules */}
      <div className="relative flex min-w-0 flex-1 bg-gradient-to-br from-[#12151a] via-[#1b2026] to-[#232931] p-2.5 sm:p-3">
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-white/35 bg-black/20 px-3 py-2.5 sm:gap-4 sm:px-3.5">
          {/* Real Scannable QR Token */}
          {ticketQrToken ? (
            <div className="flex shrink-0 flex-col items-center gap-1">
              <div className="rounded-lg bg-white p-1.5 shadow">
                <TicketQrCode value={ticketQrToken} size={90} />
              </div>
              <span className="text-[7.5px] font-bold uppercase tracking-[0.14em] text-[#d4d4d8]">
                Scan at Gate
              </span>
            </div>
          ) : (
            <div className="flex h-[102px] w-[102px] shrink-0 items-center justify-center rounded-lg border border-dashed border-white/20 text-[9px] text-[#9ca3af]">
              No QR
            </div>
          )}

          {/* Venue Details & Admission Terms */}
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 text-[9.5px] text-[#d4d4d8]">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <span className="shrink-0 whitespace-nowrap font-display text-[9px] font-black uppercase tracking-[0.14em] text-[#E50914]">
                Entry Pass · Back
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono text-[8.5px] font-bold text-[#a1a1aa]">
                {referenceCode}
              </span>
            </div>

            <div className="space-y-0.5 leading-snug">
              <p className="truncate font-bold text-white">
                {cinemaName}
                {hallName ? ` · ${hallName}` : ''}
              </p>
              {cinemaAddress && (
                <p className="line-clamp-1 text-[8.5px] text-[#a1a1aa]">{cinemaAddress}</p>
              )}
              <p className="text-[8.5px] text-amber-200">{showDateLabel}</p>
              <p className="text-[8.5px] text-[#bcbcc2]">
                Seat <strong className="text-white">{seatLabel}</strong> · {sectionName} (
                {tierLabel})
              </p>
            </div>

            <ul className="space-y-0.5 border-t border-white/10 pt-1 text-[7.8px] leading-tight text-[#9ca3af]">
              <li>• Arrive 15 min prior to screening; single entry only.</li>
              <li>• Present QR code or booking ref at cinema gate.</li>
              <li>
                • {isSimulated ? 'Simulated booking — no real charge.' : 'Paid Entry.'}{' '}
                {paymentReference ? `Ref: ${paymentReference}` : ''}
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Right scalloped dark edge */}
      <svg
        viewBox="0 0 12 180"
        preserveAspectRatio="none"
        className="w-[10px] shrink-0 text-[#1b2026]"
        aria-hidden="true"
      >
        <path d={RIGHT_SCALLOP_PATH} fill="currentColor" />
      </svg>
    </div>
  );
}

/**
 * Compact collector ticket stub showcase used inside Receipt & My Bookings.
 */
export default function NetflixCinemaTicketStubs({
  movie,
  cinemaName,
  hallName,
  showDateLabel,
  referenceCode,
  seats = [],
  currencyCode = 'PKR',
  currencyExponent = 0,
  isSimulated = true,
  compact = false,
}) {
  if (!seats || seats.length === 0) return null;

  return (
    <div className={cn('space-y-3', compact ? 'py-1' : 'py-2')}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a1a1aa]">
          Collectible Tear-Off {seats.length === 1 ? 'Ticket' : `Tickets (${seats.length})`}
        </p>
        <span className="font-mono text-[10px] text-[#71717a]">{referenceCode}</span>
      </div>

      <div
        className={cn(
          'flex flex-col items-center gap-4',
          seats.length > 1 && !compact && 'sm:py-3'
        )}
      >
        {seats.map((seat, idx) => {
          const fanClass =
            !compact && seats.length >= 2
              ? idx % 2 === 0
                ? 'sm:-rotate-[1.6deg] sm:hover:rotate-0 transition-transform duration-300 print:rotate-0'
                : 'sm:rotate-[1.6deg] sm:hover:rotate-0 transition-transform duration-300 print:rotate-0'
              : '';
          return (
            <TicketStubFront
              key={seat.id || `${seat.label}-${idx}`}
              movie={movie}
              cinemaName={cinemaName}
              hallName={hallName}
              showDateLabel={showDateLabel}
              referenceCode={referenceCode}
              seatLabel={seat.label}
              sectionName={seat.section}
              tierLabel={seat.tier}
              priceMinor={seat.priceMinor}
              currencyCode={currencyCode}
              currencyExponent={currencyExponent}
              isSimulated={isSimulated}
              className={fanClass}
            />
          );
        })}
      </div>
    </div>
  );
}
