import { formatMoneyMinor } from './formatters.js';

export const MAX_SELECTABLE_SEATS = 10;

export function getSeatKey(seat) {
  return seat?.showtime_seat_id || seat?.seat_id || seat?.id || '';
}

export function getSeatLabel(seat) {
  if (!seat) return '';
  return `${seat.row_label || ''}${seat.seat_number ?? ''}`;
}

export function formatTierName(tier) {
  const map = {
    standard: 'Standard',
    premium: 'Premium',
    vip: 'VIP',
    suite: 'Suite',
    gold_class: 'Gold Class',
    recliner: 'Recliner',
  };
  const key = String(tier || '').trim().toLowerCase();
  if (!key) return 'Standard';
  return (
    map[key] ||
    String(tier)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

/**
 * Determine whether a seat can be toggled by the user.
 * Never allows booked, disabled, or another user's actively held seat.
 */
export function seatCanBeSelected(seat, mode = 'showtime') {
  if (!seat) return false;
  if (mode === 'preview') {
    return seat.seat_category !== 'disabled';
  }
  const state = seat.effective_state || 'available';
  if (state === 'available') return true;
  if (state === 'held' && seat.is_held_by_me === true) return true;
  return false;
}

/**
 * Return the visual display status for a seat across 2D & 3D renderers.
 */
export function getSeatVisualState(seat, selectedKeySet, mode = 'showtime') {
  const key = getSeatKey(seat);
  if (selectedKeySet?.has?.(key)) return 'selected';
  if (mode === 'preview') {
    return seat?.seat_category === 'disabled' ? 'disabled' : 'available';
  }
  const state = seat?.effective_state || 'available';
  if (state === 'held') return seat?.is_held_by_me ? 'held_me' : 'held_other';
  if (state === 'booked') return 'booked';
  if (state === 'disabled') return 'disabled';
  return 'available';
}

/**
 * Group seats by row_index/row_label sorted front-to-back, seats left-to-right.
 */
export function groupSeatsByRow(seats = []) {
  const map = new Map();
  for (const seat of seats) {
    const rowIdx = Number.isFinite(Number(seat.row_index)) ? Number(seat.row_index) : 999;
    const label = String(seat.row_label || '?');
    const key = `${String(rowIdx).padStart(3, '0')}:${label}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        rowIndex: rowIdx,
        rowLabel: label,
        sectionName: seat.section_name || 'Standard',
        sectionTier: seat.section_tier || 'standard',
        sectionColor: seat.section_color || '#2563eb',
        seats: [],
      });
    }
    map.get(key).seats.push(seat);
  }

  return [...map.values()]
    .sort((a, b) => a.rowIndex - b.rowIndex || a.rowLabel.localeCompare(b.rowLabel))
    .map((row) => ({
      ...row,
      seats: [...row.seats].sort((a, b) => {
        const ax = Number.isFinite(Number(a.grid_x)) ? Number(a.grid_x) : Number(a.seat_number) || 0;
        const bx = Number.isFinite(Number(b.grid_x)) ? Number(b.grid_x) : Number(b.seat_number) || 0;
        return ax - bx || (Number(a.seat_number) || 0) - (Number(b.seat_number) || 0);
      }),
    }));
}

/**
 * Format an integer minor-unit seat price concisely for tight 2D seat tiles
 * (e.g., 1500 PKR -> "1.5k", 1950 USD -> "$19.5", 18000 KRW -> "18k").
 * Uses exact currency rules without ever inventing prices.
 */
export function formatSeatPriceCompact(amountMinor, currencyCode = 'PKR', exponent = 0) {
  const num = Number(amountMinor);
  if (amountMinor === null || amountMinor === undefined || !Number.isSafeInteger(num)) {
    return '—';
  }
  if (num === 0) return 'Base';
  const code = String(currencyCode || 'PKR').trim().toUpperCase();
  const exp = exponent === 0 || exponent === 2 ? exponent : code === 'PKR' || code === 'KRW' || code === 'JPY' ? 0 : 2;
  const major = num / 10 ** exp;

  if (Math.abs(major) >= 1000 && Number.isInteger(major)) {
    const k = major / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  if (exp === 2) {
    return num % 100 === 0
      ? String(Math.round(major))
      : num % 10 === 0
        ? major.toFixed(1)
        : major.toFixed(2);
  }
  return String(Math.round(major));
}

/**
 * Summarize currently selected seats and compute truthful multi-currency totals.
 * In `showtime` mode, uses server `price_minor` directly.
 * In `preview` mode, uses real `section_price_modifier_minor + seat_price_modifier_minor`
 * (never invents a base price!).
 */
export function summarizeSeatSelection(
  seats = [],
  selectedKeys = [],
  currencyCode = 'PKR',
  currencyExponent = 0,
  mode = 'showtime'
) {
  const keySet = new Set(selectedKeys);
  const selectedSeats = seats
    .filter((s) => keySet.has(getSeatKey(s)))
    .sort((a, b) => {
      const ra = String(a.row_label || '');
      const rb = String(b.row_label || '');
      if (ra !== rb) return ra.localeCompare(rb);
      return (Number(a.seat_number) || 0) - (Number(b.seat_number) || 0);
    });

  let totalMinor = 0;
  let hasValidPrice = true;
  const bySection = new Map();
  const itemized = [];

  for (const seat of selectedSeats) {
    const rawMinor =
      mode === 'preview'
        ? (Number(seat.section_price_modifier_minor ?? 0) + Number(seat.seat_price_modifier_minor ?? 0))
        : seat.price_minor;

    const num = Number(rawMinor);
    if (rawMinor === null || rawMinor === undefined || !Number.isSafeInteger(num)) {
      hasValidPrice = false;
    } else {
      totalMinor += num;
    }

    const secName = seat.section_name || 'Standard';
    const secKey = seat.section_code || secName;
    if (!bySection.has(secKey)) {
      bySection.set(secKey, {
        code: secKey,
        name: secName,
        tier: seat.section_tier || 'standard',
        color: seat.section_color || '#2563eb',
        count: 0,
      });
    }
    bySection.get(secKey).count += 1;

    itemized.push({
      key: getSeatKey(seat),
      label: getSeatLabel(seat),
      sectionName: secName,
      tier: seat.section_tier || 'standard',
      tierLabel: formatTierName(seat.section_tier),
      amountMinor: Number.isSafeInteger(num) ? num : null,
      formattedPrice:
        mode === 'preview' && num === 0
          ? 'Base Price'
          : mode === 'preview' && num > 0
            ? `+${formatMoneyMinor(num, currencyCode, currencyExponent)}`
            : formatMoneyMinor(num, currencyCode, currencyExponent),
    });
  }

  return {
    selectedSeats,
    seatCount: selectedSeats.length,
    labels: selectedSeats.map(getSeatLabel),
    itemized,
    totalMinor: hasValidPrice ? totalMinor : null,
    formattedTotal: hasValidPrice
      ? formatMoneyMinor(totalMinor, currencyCode, currencyExponent)
      : '—',
    sectionBreakdown: [...bySection.values()],
  };
}

/**
 * Compute deterministic 3D auditorium layout coordinates from real DB seat metadata.
 * Screen sits at z = -screenDistance, facing +Z toward ascending terraced rows.
 */
export function computeHallGeometry(seats = [], hall = {}) {
  const rows = groupSeatsByRow(seats);
  const rowCount = Math.max(rows.length, 1);
  const maxCols = Math.max(
    ...rows.map((r) => r.seats.length),
    Number(hall?.cols_count) || 1
  );

  const preset = hall?.layout_preset || 'standard_slope';
  const isVipSuite = preset === 'vip_suite';
  const isImax = preset === 'imax_stadium';

  const seatSpacingX = isVipSuite ? 1.55 : 1.18;
  const rowSpacingZ = isVipSuite ? 1.95 : isImax ? 1.52 : 1.58;
  const stepRiseY = isVipSuite ? 0.38 : isImax ? 0.56 : 0.44;
  const aisleGap = maxCols >= 8 ? 0.92 : 0; // symmetric center aisle on wide halls (matches cinema ticketing.mp4)
  const frontRowZ = isImax ? -1.4 : -1.0;

  const halfRowWidth =
    ((maxCols - 1) * seatSpacingX + aisleGap) / 2;

  const positions = [];
  const rowMeta = [];

  for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
    const row = rows[rIdx];
    const z = frontRowZ + rIdx * rowSpacingZ;
    const y = rIdx * stepRiseY;
    const colCount = row.seats.length;
    const splitAfter = aisleGap > 0 && colCount >= 8 ? Math.floor(colCount / 2) - 1 : -1;

    const totalThisRowWidth =
      (colCount - 1) * seatSpacingX + (splitAfter >= 0 ? aisleGap : 0);

    for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
      const seat = row.seats[cIdx];
      const extraGap = splitAfter >= 0 && cIdx > splitAfter ? aisleGap : 0;
      const x = -totalThisRowWidth / 2 + cIdx * seatSpacingX + extraGap;

      // Mild stadium curve so outer seats naturally angle slightly toward screen center
      const angleDeg = Number.isFinite(Number(seat.seat_angle))
        ? Number(seat.seat_angle)
        : 0;
      const curveOffsetZ = -Math.pow(Math.abs(x) / Math.max(halfRowWidth, 1), 2) * (isImax ? 0.42 : 0.18);
      const yawRad = -(angleDeg * Math.PI) / 180;

      positions.push({
        key: getSeatKey(seat),
        seat,
        rowIndex: rIdx,
        colIndex: cIdx,
        x,
        y,
        z: z + curveOffsetZ,
        yawRad,
      });
    }

    rowMeta.push({
      rowLabel: row.rowLabel,
      rowIndex: rIdx,
      y,
      z,
      width: Math.max(totalThisRowWidth + 3.4, halfRowWidth * 2 + 3.4),
    });
  }

  const hallHalfWidth = Math.max(halfRowWidth + 2.6, 5.6);
  const backWallZ = frontRowZ + (rowCount - 1) * rowSpacingZ + 2.9;
  const screenZ = frontRowZ - (isImax ? 5.1 : 4.6);
  const screenAspect = hall?.screen_aspect === '1.90:1' ? 1.9 : 2.39;
  const screenWidth = Math.min(hallHalfWidth * 1.66, isImax ? 12.8 : 11.4);
  const screenHeight = screenWidth / screenAspect;
  const screenY = Math.max(screenHeight / 2 + 0.9, (rowCount - 1) * stepRiseY * 0.48 + 1.5);
  const ceilingHeight = Math.max((rowCount - 1) * stepRiseY + 4.9, screenY + screenHeight / 2 + 1.9);

  return {
    positions,
    rowMeta,
    rowCount,
    maxCols,
    hallHalfWidth,
    frontRowZ,
    backWallZ,
    rowSpacingZ,
    stepRiseY,
    screenZ,
    screenWidth,
    screenHeight,
    screenY,
    ceilingHeight,
    isImax,
    isVipSuite,
    hasCenterAisle: aisleGap > 0 && maxCols >= 8,
  };
}
