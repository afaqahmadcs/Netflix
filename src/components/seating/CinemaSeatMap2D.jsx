import { useMemo } from 'react';
import {
  formatSeatPriceCompact,
  formatTierName,
  getSeatKey,
  getSeatLabel,
  getSeatVisualState,
  groupSeatsByRow,
  seatCanBeSelected,
} from '../../utils/seating';
import { cn, formatMoneyMinor } from '../../utils/formatters';

const STATE_STYLES = {
  available_standard: 'border-[#7c2d31] bg-[#4a1a1c] text-[#f5d8d9] hover:bg-[#692427] hover:border-amber-300/70',
  available_premium: 'border-[#b45309] bg-[#6c3018] text-[#fde6d2] hover:bg-[#8a3e1f] hover:border-amber-300/80',
  available_vip: 'border-[#d4af37]/70 bg-[#2b1a18] text-[#f5d77c] hover:bg-[#3f2622] hover:border-[#f59e0b]',
  selected: 'border-[#fbbf24] bg-[#f59e0b] text-black shadow-[0_0_16px_rgba(245,158,11,0.72)] scale-105',
  held_me: 'border-primary bg-primary/85 text-white shadow-[0_0_12px_rgba(229,9,20,0.55)]',
  held_other: 'cursor-not-allowed border-slate-600/50 bg-slate-700/50 text-slate-400',
  booked: 'cursor-not-allowed border-white/[0.06] bg-[#18181b] text-[#52525b]',
  disabled: 'cursor-not-allowed border-sky-800/40 bg-sky-950/50 text-sky-400/60',
};

function getEffectiveSeatMinor(seat, mode) {
  if (mode === 'preview') {
    return (
      Number(seat?.section_price_modifier_minor ?? 0) +
      Number(seat?.seat_price_modifier_minor ?? 0)
    );
  }
  return seat?.price_minor;
}

/**
 * Interactive 2D Auditorium Seat Map sharing the exact same Supabase inventory,
 * showing EVERY INDIVIDUAL SEAT's price directly inside the seat tile plus a tier price range legend.
 */
export default function CinemaSeatMap2D({
  seats = [],
  hall = {},
  selectedIds = [],
  mode = 'showtime',
  currencyCode = 'PKR',
  currencyExponent = 0,
  onToggleSeat,
  embedded = false,
}) {
  const rows = useMemo(() => groupSeatsByRow(seats), [seats]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const maxCols = Math.max(...rows.map((r) => r.seats.length), 1);
  const splitAfter = maxCols >= 8 ? Math.floor(maxCols / 2) - 1 : -1;

  const getSeatPriceText = (seat) => {
    const minor = getEffectiveSeatMinor(seat, mode);
    if (mode === 'preview') {
      const num = Number(minor);
      if (num === 0) return 'Base Price';
      const formatted = formatMoneyMinor(num, currencyCode, currencyExponent);
      return formatted === '—' ? '—' : num > 0 ? `+${formatted}` : formatted;
    }
    return formatMoneyMinor(minor, currencyCode, currencyExponent);
  };

  // Compute min–max price range per section tier for transparent upfront pricing
  const tierRanges = useMemo(() => {
    const buckets = new Map();
    for (const s of seats) {
      const tier = String(s.section_tier || 'standard').toLowerCase();
      const label = formatTierName(tier);
      const val = Number(getEffectiveSeatMinor(s, mode));
      if (!Number.isSafeInteger(val)) continue;
      if (!buckets.has(tier)) {
        buckets.set(tier, { tier, label, min: val, max: val, color: s.section_color || '#2563eb' });
      } else {
        const b = buckets.get(tier);
        if (val < b.min) b.min = val;
        if (val > b.max) b.max = val;
      }
    }
    return [...buckets.values()];
  }, [seats, mode]);

  const formatRange = (min, max) => {
    if (mode === 'preview') {
      if (min === 0 && max === 0) return 'Base';
      const fMin = min === 0 ? 'Base' : `+${formatMoneyMinor(min, currencyCode, currencyExponent)}`;
      const fMax = `+${formatMoneyMinor(max, currencyCode, currencyExponent)}`;
      return min === max ? fMin : `${fMin}–${fMax}`;
    }
    const fMin = formatMoneyMinor(min, currencyCode, currencyExponent);
    const fMax = formatMoneyMinor(max, currencyCode, currencyExponent);
    return min === max ? fMin : `${fMin}–${fMax}`;
  };

  return (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-start',
        embedded ? 'bg-transparent px-1 py-2' : 'min-h-full bg-[#0c0a0a] px-4 pb-12 pt-4'
      )}
    >
      {/* Curved Cinema Screen */}
      <div className="mb-8 w-full max-w-2xl">
        <div
          className={cn(
            'mx-auto h-2.5 w-[88%] rounded-t-[100%]',
            embedded
              ? 'bg-gradient-to-b from-[#E50914] via-[#ff4d57]/70 to-transparent shadow-[0_8px_40px_rgba(229,9,20,0.55)]'
              : 'bg-gradient-to-b from-[#f3dec4]/90 to-[#f3dec4]/20 shadow-[0_8px_36px_rgba(243,222,196,0.35)]'
          )}
        />
        <p className="mt-2.5 text-center text-[11px] font-bold uppercase tracking-[0.34em] text-[#e5e5e7]/80">
          {hall?.screen_aspect ? `Screen · ${hall.screen_aspect}` : 'Cinema Screen'}
        </p>
      </div>

      {/* Seat Rows */}
      <div className="flex min-w-fit flex-col gap-2.5">
        {rows.map((row, rIdx) => {
          const prevTier = rIdx > 0 ? rows[rIdx - 1].sectionTier : null;
          const showSectionHeader = rIdx === 0 || prevTier !== row.sectionTier;

          return (
            <div key={row.key}>
              {showSectionHeader && (
                <div
                  className={cn(
                    'flex items-center justify-center gap-3 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#a1a1aa]',
                    rIdx === 0 ? 'mb-3' : 'my-3'
                  )}
                >
                  <span className="h-px w-12 bg-white/10" />
                  <span>{row.sectionName}</span>
                  <span className="h-px w-12 bg-white/10" />
                </div>
              )}

              <div className="flex items-center justify-center gap-3">
                <span className="w-5 text-center text-[12px] font-bold text-[#a1a1aa]">
                  {row.rowLabel}
                </span>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  {row.seats.map((seat, cIdx) => {
                    const key = getSeatKey(seat);
                    const vs = getSeatVisualState(seat, selectedSet, mode);
                    const selectable = seatCanBeSelected(seat, mode);
                    const tier = String(seat.section_tier || 'standard').toLowerCase();
                    const tierKey =
                      tier === 'vip' || tier === 'gold_class'
                        ? 'available_vip'
                        : tier === 'suite' || tier === 'premium'
                          ? 'available_premium'
                          : 'available_standard';
                    const styleKey = vs === 'available' ? tierKey : vs;
                    const seatMinor = getEffectiveSeatMinor(seat, mode);
                    const compactPrice = formatSeatPriceCompact(
                      seatMinor,
                      currencyCode,
                      currencyExponent
                    );

                    return (
                      <div
                        key={key}
                        className={cn(
                          'flex items-center',
                          splitAfter >= 0 && cIdx === splitAfter && 'mr-5 sm:mr-8'
                        )}
                      >
                        <button
                          type="button"
                          disabled={!selectable}
                          aria-label={`Seat ${getSeatLabel(seat)}, ${seat.section_name || formatTierName(tier)}, ${getSeatPriceText(seat)}`}
                          aria-pressed={vs === 'selected'}
                          title={`Seat ${getSeatLabel(seat)} · ${seat.section_name} (${formatTierName(tier)}) · ${getSeatPriceText(seat)}`}
                          onClick={() => onToggleSeat?.(seat, key)}
                          className={cn(
                            'flex h-11 w-10 flex-col items-center justify-center gap-0.5 rounded-t-[9px] rounded-b-[4px] border transition-all duration-150 sm:h-12 sm:w-11',
                            STATE_STYLES[styleKey]
                          )}
                        >
                          <span className="text-[11px] font-black leading-none">
                            {seat.seat_number}
                          </span>
                          <span
                            className={cn(
                              'text-[8px] font-semibold leading-none tabular-nums opacity-85',
                              vs === 'selected' ? 'text-black/80' : 'text-white/75'
                            )}
                          >
                            {mode === 'preview' && Number(seatMinor) > 0
                              ? `+${compactPrice}`
                              : compactPrice}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                <span className="w-5 text-center text-[12px] font-bold text-[#a1a1aa]">
                  {row.rowLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Per-Tier Price Range Legend */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-[#bcbcc2]">
        {tierRanges.map((tr) => {
          const swatchKey =
            tr.tier === 'vip' || tr.tier === 'gold_class'
              ? 'available_vip'
              : tr.tier === 'suite' || tr.tier === 'premium'
                ? 'available_premium'
                : 'available_standard';
          return (
            <span key={tr.tier} className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  'h-3.5 w-3.5 rounded-t border pointer-events-none',
                  STATE_STYLES[swatchKey]
                )}
              />
              <span className="font-semibold text-white">{tr.label}:</span>
              <span className="tabular-nums text-[#d4d4d8]">{formatRange(tr.min, tr.max)}</span>
            </span>
          );
        })}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-t border border-[#fbbf24] bg-[#f59e0b]" />
          Selected
        </span>
        {mode === 'showtime' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-t border border-slate-600/50 bg-slate-700/50" />
              Held
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-t border border-white/10 bg-[#18181b]" />
              Booked
            </span>
          </>
        )}
      </div>
    </div>
  );
}
