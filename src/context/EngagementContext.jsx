import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import {
  fetchUserEngagement,
  recordTrailerHistoryView,
  toggleTitleLike,
  toggleWatchlistItem,
} from '../services/engagementService';
import { ROUTES } from '../routes/routePaths';
import { syncProfilesFromUser } from '../utils/profileSelection';

const EngagementContext = createContext(null);

/**
 * Shared Supabase Auth + Engagement provider (`watchlist`, `title_likes`, `trailer_history`).
 * - Verifies admin privileges exclusively via server-side `public.is_admin()` RPC.
 * - Uses a monotonic request sequence ref to prevent race conditions in React StrictMode.
 * - Shows honest sign-in prompts when signed out (no fake local saves).
 */
export function EngagementProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);
  const [watchlistIds, setWatchlistIds] = useState(() => new Set());
  const [likedIds, setLikedIds] = useState(() => new Set());
  const [watchedMovieIds, setWatchedMovieIds] = useState([]);
  const [toast, setToast] = useState(null);

  const authSeqRef = useRef(0);

  const showToast = useCallback((message, { showSignIn = false, tone = 'info' } = {}) => {
    setToast({ message, showSignIn, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const hydrateEngagement = useCallback(async (userId, seq) => {
    if (!userId) {
      setWatchlistIds(new Set());
      setLikedIds(new Set());
      setWatchedMovieIds([]);
      return;
    }
    try {
      const data = await fetchUserEngagement(userId);
      if (authSeqRef.current !== seq) return;
      setWatchlistIds(new Set(data.watchlistIds));
      setLikedIds(new Set(data.likedIds));
      // Deduplicate movie_ids preserving most-recent watched order for recommendations
      const uniqueWatched = [];
      const seen = new Set();
      for (const row of data.historyRows || []) {
        if (row.movie_id && !seen.has(row.movie_id)) {
          seen.add(row.movie_id);
          uniqueWatched.push(row.movie_id);
        }
      }
      setWatchedMovieIds(uniqueWatched);
    } catch {
      // Keep UI functional even if engagement tables fail to load
    }
  }, []);

  const verifyAdminRole = useCallback(async (userId, seq) => {
    if (!supabase || !userId) {
      if (authSeqRef.current === seq) {
        setIsAdmin(false);
        setAdminChecked(true);
      }
      return false;
    }
    try {
      const { data, error } = await supabase.rpc('is_admin');
      const allowed = !error && data === true;
      if (authSeqRef.current === seq) {
        setIsAdmin(allowed);
        setAdminChecked(true);
      }
      return allowed;
    } catch {
      if (authSeqRef.current === seq) {
        setIsAdmin(false);
        setAdminChecked(true);
      }
      return false;
    }
  }, []);

  const applySession = useCallback(
    async (nextSession) => {
      const seq = ++authSeqRef.current;
      const nextUser = nextSession?.user || null;
      setSession(nextSession || null);
      setUser(nextUser);
      setAdminChecked(false);
      setIsAdmin(false);
      if (nextUser) {
        syncProfilesFromUser(nextUser);
      }
      await Promise.all([
        hydrateEngagement(nextUser?.id || null, seq),
        verifyAdminRole(nextUser?.id || null, seq),
      ]);
      if (authSeqRef.current === seq) {
        setAuthReady(true);
      }
    },
    [hydrateEngagement, verifyAdminRole]
  );

  const refreshAdminStatus = useCallback(async () => {
    if (!supabase || !user?.id) {
      setIsAdmin(false);
      setAdminChecked(true);
      return false;
    }
    const seq = ++authSeqRef.current;
    return verifyAdminRole(user.id, seq);
  }, [user?.id, verifyAdminRole]);

  const signOut = useCallback(async () => {
    if (!supabase) return { error: new Error('Supabase client is not configured.') };
    const { error } = await supabase.auth.signOut();
    if (error) {
      showToast(error.message || 'Unable to sign out.', { tone: 'error' });
      return { error };
    }
    ++authSeqRef.current;
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setAdminChecked(true);
    setWatchlistIds(new Set());
    setLikedIds(new Set());
    setWatchedMovieIds([]);
    showToast('Signed out successfully.');
    return { error: null };
  }, [showToast]);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      setAdminChecked(true);
      return undefined;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      applySession(data?.session || null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      applySession(nextSession || null);
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [applySession]);

  const toggleWatchlist = useCallback(
    async (movieId, movieTitle) => {
      if (!user) {
        showToast('Sign in to save titles to My List.', { showSignIn: true });
        return false;
      }
      const currentlySaved = watchlistIds.has(movieId);
      try {
        const nowSaved = await toggleWatchlistItem(user.id, movieId, currentlySaved);
        setWatchlistIds((prev) => {
          const next = new Set(prev);
          if (nowSaved) next.add(movieId);
          else next.delete(movieId);
          return next;
        });
        showToast(
          nowSaved
            ? `Added "${movieTitle || 'title'}" to My List`
            : `Removed "${movieTitle || 'title'}" from My List`
        );
        return nowSaved;
      } catch (err) {
        showToast(err?.message || 'Unable to update My List.', { tone: 'error' });
        return currentlySaved;
      }
    },
    [user, watchlistIds, showToast]
  );

  const toggleLike = useCallback(
    async (movieId, movieTitle) => {
      if (!user) {
        showToast('Sign in to like titles and build your recommendations.', { showSignIn: true });
        return false;
      }
      const currentlyLiked = likedIds.has(movieId);
      try {
        const nowLiked = await toggleTitleLike(user.id, movieId, currentlyLiked);
        setLikedIds((prev) => {
          const next = new Set(prev);
          if (nowLiked) next.add(movieId);
          else next.delete(movieId);
          return next;
        });
        showToast(
          nowLiked
            ? `Liked "${movieTitle || 'title'}"`
            : `Removed like from "${movieTitle || 'title'}"`
        );
        return nowLiked;
      } catch (err) {
        showToast(err?.message || 'Unable to update like.', { tone: 'error' });
        return currentlyLiked;
      }
    },
    [user, likedIds, showToast]
  );

  const recordTrailerView = useCallback(
    async (movieId, trailerId) => {
      if (!user || !movieId || !trailerId) return;
      // Immediately bubble this movie to front so personalized Home feed updates live
      setWatchedMovieIds((prev) => [movieId, ...prev.filter((id) => id !== movieId)].slice(0, 30));
      try {
        await recordTrailerHistoryView(user.id, movieId, trailerId);
      } catch {
        // Non-blocking: never interrupt trailer playback if history logging fails
      }
    },
    [user]
  );

  const value = {
    user,
    session,
    authReady,
    isAuthenticated: Boolean(user),
    isAdmin,
    adminChecked,
    refreshAdminStatus,
    signOut,
    watchlistIds,
    likedIds,
    watchedMovieIds,
    isInWatchlist: (id) => watchlistIds.has(id),
    isLiked: (id) => likedIds.has(id),
    toggleWatchlist,
    toggleLike,
    recordTrailerView,
    showToast,
  };

  return (
    <EngagementContext.Provider value={value}>
      {children}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-[80] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#1f1f22]/95 px-4 py-3 text-[13px] text-white shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-md"
        >
          <div className="min-w-0 flex-1">
            <p className={toast.tone === 'error' ? 'text-red-300' : 'text-white'}>
              {toast.message}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {toast.showSignIn && (
              <Link
                to={ROUTES.AUTH}
                onClick={() => setToast(null)}
                className="rounded-full bg-white px-3 py-1 text-[12px] font-bold text-[#141414] transition-colors hover:bg-white/85"
              >
                Sign In
              </Link>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-full p-1 text-muted hover:bg-white/10 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </EngagementContext.Provider>
  );
}

export function useEngagement() {
  const ctx = useContext(EngagementContext);
  if (!ctx) {
    throw new Error('useEngagement must be used inside EngagementProvider');
  }
  return ctx;
}
