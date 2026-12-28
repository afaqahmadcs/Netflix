import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCurrency, formatMoneyMinor } from './formatters.js';

test('preserves existing formatCurrency behavior', () => {
  assert.equal(formatCurrency(1500), 'Rs 1,500');
  assert.equal(formatCurrency(1500, { code: true }), 'PKR 1,500');
  assert.equal(formatCurrency(null), 'Rs 0');
  assert.equal(formatCurrency(undefined), 'Rs 0');
});

test('formats zero-exponent currencies (PKR, KRW)', () => {
  const pkr = formatMoneyMinor(1500, 'PKR', 0);
  assert.match(pkr, /1,500/);
  assert.doesNotMatch(pkr, /\.00/);

  const krw = formatMoneyMinor(15000, 'KRW', 0);
  assert.match(krw, /15,000/);
  assert.match(krw, /₩/);
  assert.doesNotMatch(krw, /\.00/);
});

test('formats two-exponent currencies (USD, GBP, AED, CAD)', () => {
  assert.equal(formatMoneyMinor(1650, 'USD', 2), '$16.50');
  assert.equal(formatMoneyMinor(1499, 'GBP', 2), '£14.99');

  const aed = formatMoneyMinor(4550, 'AED', 2);
  assert.match(aed, /45\.50/);
  assert.match(aed, /AED/);

  const cad = formatMoneyMinor(1800, 'CAD', 2);
  assert.match(cad, /18\.00/);
  assert.match(cad, /\$/);
});

test('respects explicitly supplied exponent (0 or 2)', () => {
  assert.equal(formatMoneyMinor(1650, 'USD', 0), '$1,650');
  const pkrTwo = formatMoneyMinor(15050, 'PKR', 2);
  assert.match(pkrTwo, /150\.50/);
});

test('preserves valid zero, negative, and numeric string integers', () => {
  assert.equal(formatMoneyMinor(0, 'USD', 2), '$0.00');
  assert.equal(formatMoneyMinor(-0, 'USD', 2), '$0.00');
  assert.equal(formatMoneyMinor(-500, 'USD', 2), '-$5.00');
  assert.equal(formatMoneyMinor('1650', 'USD', 2), '$16.50');
  assert.equal(formatMoneyMinor(' -500 ', 'USD', 2), '-$5.00');
});

test('uses safe default exponent when exponent is omitted or invalid', () => {
  assert.equal(formatMoneyMinor(1650, 'USD'), '$16.50');
  assert.equal(formatMoneyMinor(1650, 'USD', 9), '$16.50');
  assert.match(formatMoneyMinor(1500, 'PKR', -1), /1,500/);
  assert.doesNotMatch(formatMoneyMinor(1500, 'PKR', 'bad'), /\./);
});

test('accepts lowercase/padded valid ISO codes and returns "—" for invalid currency codes', () => {
  assert.equal(formatMoneyMinor(2500, ' usd ', 2), '$25.00');
  assert.equal(formatMoneyMinor(1500, 'XX'), '—');
  assert.equal(formatMoneyMinor(1500, ''), '—');
  assert.equal(formatMoneyMinor(1500, '   '), '—');
  assert.equal(formatMoneyMinor(1500, null), '—');
  assert.equal(formatMoneyMinor(1500, undefined), '—');
  assert.equal(formatMoneyMinor(1500, 123), '—');
  assert.equal(formatMoneyMinor(1500, 'US1'), '—');
});

test('returns "—" for invalid, NaN, Infinity, unsafe, blank, or non-numeric amounts', () => {
  assert.equal(formatMoneyMinor(null, 'USD', 2), '—');
  assert.equal(formatMoneyMinor(undefined, 'USD', 2), '—');
  assert.equal(formatMoneyMinor('', 'USD', 2), '—');
  assert.equal(formatMoneyMinor('   ', 'USD', 2), '—');
  assert.equal(formatMoneyMinor(NaN, 'USD', 2), '—');
  assert.equal(formatMoneyMinor(Infinity, 'USD', 2), '—');
  assert.equal(formatMoneyMinor(-Infinity, 'USD', 2), '—');
  assert.equal(formatMoneyMinor('abc', 'USD', 2), '—');
  assert.equal(formatMoneyMinor(true, 'USD', 2), '—');
  assert.equal(formatMoneyMinor(false, 'USD', 2), '—');
  assert.equal(formatMoneyMinor({}, 'USD', 2), '—');
  assert.equal(formatMoneyMinor([], 'USD', 2), '—');
  assert.equal(formatMoneyMinor(Number.MAX_SAFE_INTEGER + 1, 'USD', 2), '—');
  assert.equal(formatMoneyMinor(Number.MIN_SAFE_INTEGER - 1, 'USD', 2), '—');
});

test('rejects fractional minor-unit amounts instead of truncating', () => {
  assert.equal(formatMoneyMinor(1500.5, 'USD', 2), '—');
  assert.equal(formatMoneyMinor(1500.01, 'PKR', 0), '—');
  assert.equal(formatMoneyMinor('16.50', 'USD', 2), '—');
  assert.equal(formatMoneyMinor(-500.25, 'USD', 2), '—');
});
