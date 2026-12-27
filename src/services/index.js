export {
  supabase,
  isSupabaseConfigured,
  requireSupabase,
  checkSupabaseConnection,
} from '../lib/supabaseClient';
export { normalizeDbError } from '../lib/dbErrors';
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
