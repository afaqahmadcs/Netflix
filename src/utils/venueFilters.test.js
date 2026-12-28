import test from 'node:test';
import assert from 'node:assert/strict';
import { filterVenuesList } from './venueFilters.js';

const SAMPLE_VENUES = [
  {
    id: 'v1',
    name: 'Cinepax Ocean Mall',
    address: 'Clifton Block 9',
    description: 'Flagship multiplex in Karachi',
    country: { isoCode: 'PK', name: 'Pakistan' },
    city: { slug: 'karachi', name: 'Karachi' },
    brand: { slug: 'cinepax', name: 'Cinepax' },
    projectionFormats: [{ code: '2D', name: '2D' }, { code: 'IMAX', name: 'IMAX' }],
    audioFormats: [{ code: 'DOLBY_ATMOS', name: 'Dolby Atmos' }],
    experiences: [{ code: 'GOLD_CLASS', name: 'Gold Class' }],
  },
  {
    id: 'v2',
    name: 'VOX Mall of the Emirates',
    address: 'Sheikh Zayed Rd',
    description: 'Premium Dubai cinema',
    country: { isoCode: 'AE', name: 'United Arab Emirates' },
    city: { slug: 'dubai', name: 'Dubai' },
    brand: { slug: 'vox', name: 'VOX Cinemas' },
    projectionFormats: [{ code: 'IMAX', name: 'IMAX' }, { code: '4DX', name: '4DX' }],
    audioFormats: [{ code: 'DOLBY_ATMOS', name: 'Dolby Atmos' }],
    experiences: [{ code: 'GOLD_CLASS', name: 'Gold Class' }],
  },
  {
    id: 'v3',
    name: 'ODEON Luxe Leicester Square',
    address: 'Leicester Square',
    description: 'West End landmark',
    country: { isoCode: 'GB', name: 'United Kingdom' },
    city: { slug: 'london', name: 'London' },
    brand: { slug: 'odeon', name: 'ODEON' },
    projectionFormats: [{ code: '2D', name: '2D' }],
    audioFormats: [{ code: 'DTS_X', name: 'DTS:X' }],
    experiences: [{ code: 'VIP_RECLINER', name: 'VIP Recliner' }],
  },
];

test('derives Local and International dynamically from selectedCountry', () => {
  const pkLocal = filterVenuesList(SAMPLE_VENUES, { selectedCountry: 'PK', scope: 'local' });
  assert.deepEqual(pkLocal.map((v) => v.id), ['v1']);

  const pkIntl = filterVenuesList(SAMPLE_VENUES, { selectedCountry: 'PK', scope: 'international' });
  assert.deepEqual(pkIntl.map((v) => v.id), ['v2', 'v3']);

  const aeLocal = filterVenuesList(SAMPLE_VENUES, { selectedCountry: 'ae', scope: 'local' });
  assert.deepEqual(aeLocal.map((v) => v.id), ['v2']);

  const aeIntl = filterVenuesList(SAMPLE_VENUES, { selectedCountry: 'ae', scope: 'international' });
  assert.deepEqual(aeIntl.map((v) => v.id), ['v1', 'v3']);
});

test('returns all venues when scope is all regardless of selectedCountry', () => {
  const all = filterVenuesList(SAMPLE_VENUES, { selectedCountry: 'PK', scope: 'all' });
  assert.equal(all.length, 3);
});

test('filters independently by brand, projection, audio, experience, and city', () => {
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { brandSlug: 'odeon' }).map((v) => v.id),
    ['v3']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { projectionCode: '4DX' }).map((v) => v.id),
    ['v2']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { audioCode: 'DTS_X' }).map((v) => v.id),
    ['v3']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { experienceCode: 'GOLD_CLASS' }).map((v) => v.id),
    ['v1', 'v2']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { citySlug: 'dubai', audioCode: 'DOLBY_ATMOS' }).map((v) => v.id),
    ['v2']
  );
});

test('supports case-insensitive search across venue, brand, city, country, and capabilities', () => {
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { search: 'west end' }).map((v) => v.id),
    ['v3']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { search: 'dolby atmos' }).map((v) => v.id),
    ['v1', 'v2']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { search: 'karachi' }).map((v) => v.id),
    ['v1']
  );
  assert.deepEqual(
    filterVenuesList(SAMPLE_VENUES, { search: 'nonexistent-xyz' }),
    []
  );
});

test('handles venues with missing optional capability arrays safely', () => {
  const minimal = [{ id: 'm1', name: 'Indie Screen' }];
  assert.equal(filterVenuesList(minimal, { scope: 'all' }).length, 1);
  assert.equal(filterVenuesList(minimal, { projectionCode: 'IMAX' }).length, 0);
  assert.equal(filterVenuesList(minimal, { search: 'indie' }).length, 1);
});
