export {
  supabase,
  isSupabaseConfigured,
  requireSupabase,
  checkSupabaseConnection,
} from '../lib/supabaseClient';
export { normalizeDbError } from '../lib/dbErrors';
export * from './adminService';
export {
  fetchPublishedCatalog,
  fetchTitleBySlug,
  fetchRelatedTitles,
  fetchFilterOptions,
  buildHomepageSections,
  shuffleArray,
} from './catalogService';
export {
  getCurrentUser,
  fetchUserEngagement,
  toggleWatchlistItem,
  toggleTitleLike,
  recordTrailerHistoryView,
  fetchMyNetflixData,
} from './engagementService';
export {
  fetchVenueFilters,
  fetchActiveVenues,
  fetchVenueBySlug,
  fetchUpcomingEvents,
  filterVenuesList,
} from './venueService';
export {
  fetchShowtimeContext,
  fetchHallPreviewContext,
  fetchShowtimeSeatMap,
  holdSeatsAtomic,
  releaseMySeatHolds,
  createBookingAtomic,
  fetchBookingById,
  fetchMyBookings,
  cancelBookingAtomic,
  fetchCinemaScreenTrailers,
  fetchShowtimesForMovie,
} from './bookingService';
