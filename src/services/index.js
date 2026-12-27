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
