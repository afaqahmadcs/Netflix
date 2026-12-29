import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHallGeometry,
  formatSeatPriceCompact,
  getSeatVisualState,
  groupSeatsByRow,
  seatCanBeSelected,
  summarizeSeatSelection,
} from './seating.js';

const MOCK_SEATS = [
  { showtime_seat_id: 's1', row_label: 'A', seat_number: 2, row_index: 1, grid_x: 2, section_code: 'vip-front', section_name: 'VIP Front Row', section_tier: 'vip', section_color: '#f59e0b', price_minor: 2500, section_price_modifier_minor: 1000, effective_state: 'available', is_held_by_me: false },
  { showtime_seat_id: 's2', row_label: 'A', seat_number: 1, row_index: 1, grid_x: 1, section_code: 'vip-front', section_name: 'VIP Front Row', section_tier: 'vip', section_color: '#f59e0b', price_minor: 2500, section_price_modifier_minor: 1000, effective_state: 'booked', is_held_by_me: false },
  { showtime_seat_id: 's3', row_label: 'B', seat_number: 1, row_index: 2, grid_x: 1, section_code: 'standard-bowl', section_name: 'Standard Bowl', section_tier: 'standard', section_color: '#2563eb', price_minor: 1500, section_price_modifier_minor: 0, effective_state: 'held', is_held_by_me: false },
  { showtime_seat_id: 's4', row_label: 'B', seat_number: 2, row_index: 2, grid_x: 2, section_code: 'standard-bowl', section_name: 'Standard Bowl', section_tier: 'standard', section_color: '#2563eb', price_minor: 1500, section_price_modifier_minor: 0, effective_state: 'held', is_held_by_me: true },
  { showtime_seat_id: 's5', row_label: 'C', seat_number: 1, row_index: 3, grid_x: 1, section_code: 'premium-suite', section_name: 'Premium Suites', section_tier: 'suite', section_color: '#c2410c', price_minor: 2200, section_price_modifier_minor: 700, effective_state: 'available', seat_category: 'disabled' },
];

test('groups rows front-to-back and sorts seats left-to-right', () => {
  const rows = groupSeatsByRow(MOCK_SEATS);
  assert.deepEqual(rows.map((r) => r.rowLabel), ['A', 'B', 'C']);
  assert.deepEqual(rows[0].seats.map((s) => s.seat_number), [1, 2]);
});

test('enforces strict seat selectability rules across showtime & preview modes', () => {
  assert.equal(seatCanBeSelected(MOCK_SEATS[0], 'showtime'), true); // available
  assert.equal(seatCanBeSelected(MOCK_SEATS[1], 'showtime'), false); // booked
  assert.equal(seatCanBeSelected(MOCK_SEATS[2], 'showtime'), false); // held by other
  assert.equal(seatCanBeSelected(MOCK_SEATS[3], 'showtime'), true); // held by me
  assert.equal(seatCanBeSelected(MOCK_SEATS[4], 'preview'), false); // disabled
  assert.equal(seatCanBeSelected(MOCK_SEATS[1], 'preview'), true); // preview ignores mock booked state
});

test('maps visual seat states accurately', () => {
  const sel = new Set(['s1']);
  assert.equal(getSeatVisualState(MOCK_SEATS[0], sel, 'showtime'), 'selected');
  assert.equal(getSeatVisualState(MOCK_SEATS[1], sel, 'showtime'), 'booked');
  assert.equal(getSeatVisualState(MOCK_SEATS[2], sel, 'showtime'), 'held_other');
  assert.equal(getSeatVisualState(MOCK_SEATS[3], sel, 'showtime'), 'held_me');
});

test('computes multi-currency totals truthfully in showtime & preview modes', () => {
  const showtimeSum = summarizeSeatSelection(MOCK_SEATS, ['s1', 's4'], 'PKR', 0, 'showtime');
  assert.equal(showtimeSum.seatCount, 2);
  assert.deepEqual(showtimeSum.labels, ['A2', 'B2']);
  assert.equal(showtimeSum.totalMinor, 4000);
  assert.match(showtimeSum.formattedTotal, /4,000/);

  const previewSum = summarizeSeatSelection(MOCK_SEATS, ['s1', 's4'], 'USD', 2, 'preview');
  assert.equal(previewSum.totalMinor, 1000);
  assert.equal(previewSum.formattedTotal, '$10.00');
});

test('formats compact seat tile prices safely across currencies', () => {
  assert.equal(formatSeatPriceCompact(1500, 'PKR', 0), '1.5k');
  assert.equal(formatSeatPriceCompact(18000, 'KRW', 0), '18k');
  assert.equal(formatSeatPriceCompact(1950, 'USD', 2), '19.5');
  assert.equal(formatSeatPriceCompact(1450, 'GBP', 2), '14.5');
  assert.equal(formatSeatPriceCompact(0, 'PKR', 0), 'Base');
  assert.equal(formatSeatPriceCompact(null, 'PKR', 0), '—');
});

test('computes ascending 3D auditorium geometry facing screen at -Z', () => {
  const geo = computeHallGeometry(MOCK_SEATS, { layout_preset: 'imax_stadium', cols_count: 10, screen_aspect: '1.90:1' });
  assert.equal(geo.rowCount, 3);
  assert.ok(geo.screenZ < geo.frontRowZ);
  assert.ok(geo.rowMeta[2].y > geo.rowMeta[0].y);
  assert.ok(geo.rowMeta[2].z > geo.rowMeta[0].z);
  assert.equal(geo.positions.length, MOCK_SEATS.length);
});
