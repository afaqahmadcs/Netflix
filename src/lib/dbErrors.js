/**
 * Normalize Supabase / PostgreSQL errors into safe, user-friendly messages.
 * Never leaks raw SQL, stack traces, or credentials.
 */
const PG_ERROR_MESSAGES = {
  23505: 'A record with this unique value already exists.',
  23503: 'This record is linked to another item and cannot be modified or removed.',
  23514: 'One or more fields failed database validation rules.',
  '23P01': 'This showtime overlaps an existing screening in the same hall.',
  42501: 'You do not have permission to perform this action.',
  PGRST116: 'The requested record could not be found.',
  SUPABASE_NOT_CONFIGURED:
    'Backend is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
};

export function normalizeDbError(error, fallback = 'An unexpected database error occurred.') {
  if (!error) return { code: 'UNKNOWN', message: fallback };
  const code = error.code || 'UNKNOWN';
  const mapped = PG_ERROR_MESSAGES[code];
  if (mapped) {
    return { code, message: mapped };
  }
  // Custom RAISE EXCEPTION errors from our RPC functions use P0001
  if (code === 'P0001' && error.message) {
    return { code, message: error.message };
  }
  return {
    code,
    message: error.message || fallback,
  };
}
