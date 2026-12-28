/**
 * Pure helper to filter normalized venues using derived Local/International logic
 * (never stored as a permanent column in the database).
 */
export function filterVenuesList(
  venues = [],
  {
    selectedCountry = '',
    scope = 'all',
    citySlug = '',
    brandSlug = '',
    projectionCode = '',
    audioCode = '',
    experienceCode = '',
    search = '',
  } = {}
) {
  const refCountry = String(selectedCountry || '').trim().toUpperCase();
  const needle = String(search || '').trim().toLowerCase();

  return venues.filter((venue) => {
    const venueCountry = venue.country?.isoCode || '';
    if (refCountry && scope === 'local' && venueCountry !== refCountry) return false;
    if (refCountry && scope === 'international' && venueCountry === refCountry) return false;
    if (citySlug && venue.city?.slug !== citySlug) return false;
    if (brandSlug && venue.brand?.slug !== brandSlug) return false;
    if (
      projectionCode &&
      !(venue.projectionFormats || []).some((f) => f.code === projectionCode)
    ) {
      return false;
    }
    if (
      audioCode &&
      !(venue.audioFormats || []).some((a) => a.code === audioCode)
    ) {
      return false;
    }
    if (
      experienceCode &&
      !(venue.experiences || []).some((e) => e.code === experienceCode)
    ) {
      return false;
    }

    if (needle) {
      const haystack = [
        venue.name,
        venue.address,
        venue.description,
        venue.brand?.name,
        venue.city?.name,
        venue.country?.name,
        ...(venue.projectionFormats || []).map((f) => f.name),
        ...(venue.audioFormats || []).map((a) => a.name),
        ...(venue.experiences || []).map((e) => e.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }

    return true;
  });
}
