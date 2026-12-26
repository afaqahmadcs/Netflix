import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

const isPlaceholder = (value) =>
  !value ||
  value.includes('your-project-id') ||
  value.includes('placeholder') ||
  value.includes('your_supabase_anon_key');

/**
 * True only when both public client env vars are configured with non-placeholder values.
 * Never place or read a Supabase service-role key in frontend code.
 */
export const isSupabaseConfigured =
  Boolean(supabaseUrl && supabaseAnonKey) &&
  !isPlaceholder(supabaseUrl) &&
  !isPlaceholder(supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Guard helper for service functions before issuing database calls.
 */
export function requireSupabase() {
  if (!supabase) {
    const error = new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your local .env.local file.'
    );
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }
  return supabase;
}

/**
 * Lightweight, safe connectivity check against a public table (`genres`).
 * Never prints or returns credentials.
 */
export async function checkSupabaseConnection() {
  if (!supabase) {
    return {
      ok: false,
      status: 'unconfigured',
      message:
        'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in local .env.local.',
    };
  }

  try {
    // Use a real GET (not head:true) so PostgREST reliably surfaces PGRST205 / 404
    // when migrations have not been applied yet.
    const { error } = await supabase.from('genres').select('id').limit(1);

    if (error) {
      return {
        ok: false,
        status: 'error',
        code: error.code || 'UNKNOWN',
        message: error.message || 'Database connection check failed.',
      };
    }

    return {
      ok: true,
      status: 'connected',
      message: 'Supabase connection verified.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 'network_error',
      message: err?.message || 'Unable to reach Supabase endpoint.',
    };
  }
}
