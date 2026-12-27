import { createContext, useCallback, useContext, useEffect, useState } from 'react';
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

const EngagementContext = createContext(null);

/**
 * Shared Supabase Auth + Engagement provider (`watchlist`, `title_likes`, `trailer_history`).
 * - Strictly database-backed when authenticated.
 * - Shows a concise, honest sign-in toast prompt when signed out (no fake local saves).
 */
export function EngagementProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [watchlistIds, setWatchlistIds] = useState(() => new Set());
  const [likedIds, setLikedIds] = useState(() => new Set());
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, { showSignIn = false, tone = 'info' } = {}) => {
    setToast({ message, showSignIn, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const hydrateEngagement = useCallback(async (userId) => {
    if (!userId) {
      setWatchlistIds(new Set());
      setLikedIds(new Set());
      return;
    }
    try {
      const data = await fetchUserEngagement(userId);
      setWatchlistIds(new Set(data.watchlistIds));
      setLikedIds(new Set(data.likedIds));
    } catch {
      // Keep UI functional even if engagement tables fail to load
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const nextUser = data?.session?.user || null;
      setUser(nextUser);
      hydrateEngagement(nextUser?.id || null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user || null;
      setUser(nextUser);
      hydrateEngagement(nextUser?.id || null);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [hydrateEngagement]);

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
    authReady,
    isAuthenticated: Boolean(user),
    watchlistIds,
    likedIds,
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
