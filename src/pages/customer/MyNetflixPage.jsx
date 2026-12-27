import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Film,
  HelpCircle,
  Lock,
  LogOut,
  Pencil,
  Play,
  RefreshCw,
  Settings,
  ShieldCheck,
  ThumbsUp,
  User,
  X,
} from 'lucide-react';
import { Badge, Button, EmptyState } from '../../components/common';
import {
  MovieCarousel,
  MovieQuickViewModal,
  RowSkeleton,
  TitleArtwork,
  TrailerPlayerModal,
} from '../../components/customer';
import ProfileAvatar from '../../components/customer/ProfileAvatar';
import { useEngagement } from '../../context/EngagementContext';
import { fetchMyNetflixData } from '../../services';
import { ROUTES } from '../../routes/routePaths';
import { EMBED_STATUS_META, formatTrailerType } from '../../utils/formatters';
import {
  clearSelectedProfile,
  getActiveProfileObject,
  getProfiles,
  setSelectedProfile,
} from '../../utils/profileSelection';
import { useNavigate } from 'react-router-dom';

function SectionEmptyCard({ icon: Icon, message, ctaLabel, ctaTo }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-white/[0.07] bg-[#18181b]/90 px-6 py-12 text-center">
      <div className="mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-[#e5e5e7]">
        <Icon size={24} className="text-primary" />
      </div>
      <p className="max-w-md text-[14px] text-[#bcbcc2]">{message}</p>
      {ctaLabel && ctaTo && (
        <Link to={ctaTo} className="mt-4">
          <Button variant="outline" size="sm" className="rounded-full px-5">
            {ctaLabel}
          </Button>
        </Link>
      )}
    </div>
  );
}

/**
 * My Netflix personal hub (matching reference frames_040 and 041).
 * Strictly backed by Supabase (`watchlist`, `trailer_history`, `title_likes`) when signed in.
 * Never invents fake saved titles or fake viewing history.
 */
export default function MyNetflixPage() {
  const navigate = useNavigate();
  const { user, authReady, isAuthenticated, isAdmin, adminChecked, recordTrailerView, signOut, showToast } = useEngagement();
  const userId = user?.id || '';

  const [data, setData] = useState({ watchlist: [], liked: [], watchedTrailers: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedTitle, setSelectedTitle] = useState(null);
  const [playerState, setPlayerState] = useState({ movie: null, trailer: null });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [profiles, setProfiles] = useState(() => getProfiles(userId));
  const [activeProfile, setActiveProfile] = useState(() => getActiveProfileObject(userId));

  useEffect(() => {
    const sync = () => {
      setProfiles(getProfiles(userId));
      setActiveProfile(getActiveProfileObject(userId));
    };
    sync();
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, [userId]);

  const loadPersonalHub = useCallback(async () => {
    if (!user?.id) {
      setData({ watchlist: [], liked: [], watchedTrailers: [] });
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchMyNetflixData(user.id);
      setData({
        watchlist: result.watchlist,
        liked: result.liked,
        watchedTrailers: result.watchedTrailers,
      });
    } catch (err) {
      setError(err?.message || 'Unable to load your Netflix activity.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (authReady) loadPersonalHub();
  }, [authReady, loadPersonalHub]);

  const handlePlayTrailer = (movie, trailer = null) => {
    if (!movie) return;
    const chosen = trailer || movie.primaryTrailer || movie.trailers?.[0] || null;
    if (chosen) recordTrailerView(movie.id, chosen.id);
    setPlayerState({ movie, trailer: chosen });
  };

  return (
    <div className="min-h-[75vh] w-full bg-[#141414] pb-20 pt-8 sm:pt-10">
      {/* Header */}
      <div className="mb-8 px-[3.5%]">
        <div className="flex items-center justify-between gap-4">
          <div>
            {/* Mobile Profile Sheet Trigger (matches reference sheet_2 #19-20) */}
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="mb-2 inline-flex items-center gap-2 rounded-full md:hidden"
              >
                <ProfileAvatar
                  presetId={activeProfile?.avatarPreset || 'smile-blue'}
                  name={activeProfile?.name || 'Profile'}
                  className="h-8 w-8 rounded-[6px]"
                />
                <span className="text-[19px] font-bold tracking-tight text-white">
                  {activeProfile?.name || 'My Profile'}
                </span>
                <ChevronDown size={17} className="text-white/80" />
              </button>
            )}
            <h1 className="hidden font-display text-[2rem] font-black tracking-tight text-white sm:text-[2.5rem] md:block">
              My Netflix
            </h1>
            <p className="mt-1 text-[13.5px] text-[#a1a1aa] sm:text-[14.5px]">
              Your saved list, trailer viewing history, and liked titles synced with Supabase.
            </p>
          </div>
        </div>

        {/* Honest Authentication Prompt Banner when Signed Out */}
        {authReady && !isAuthenticated && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-white/10 bg-gradient-to-r from-[#221417] via-[#18181b] to-[#18181b] px-5 py-4">
            <div className="space-y-0.5">
              <p className="text-[14.5px] font-semibold text-white">
                You are browsing as a guest
              </p>
              <p className="text-[13px] text-[#bcbcc2]">
                Sign in with Supabase Auth to save titles to My List, like titles, and track trailers you have watched. No fake records are shown here.
              </p>
            </div>
            <Link to={ROUTES.AUTH}>
              <Button variant="primary" size="sm" className="rounded-full px-5">
                Sign In / Register
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="mb-8 px-[3.5%]">
          <EmptyState
            icon={AlertCircle}
            title="Unable to load My Netflix"
            description={error}
            action={
              <Button variant="primary" size="md" onClick={loadPersonalHub}>
                <RefreshCw size={16} />
                Retry
              </Button>
            }
          />
        </div>
      )}

      {/* Loading Skeleton */}
      {(!authReady || loading) ? (
        <div className="space-y-10">
          <RowSkeleton count={5} />
          <RowSkeleton count={5} />
        </div>
      ) : (
        <div className="space-y-12">
          {/* 1. My List */}
          <section className="space-y-3">
            {data.watchlist.length > 0 ? (
              <MovieCarousel
                id="my-list"
                title="My List"
                movies={data.watchlist}
                onSelectMovie={setSelectedTitle}
                onPlayTrailer={handlePlayTrailer}
              />
            ) : (
              <div className="space-y-3 px-[3.5%]">
                <h2 className="text-[20px] font-bold tracking-tight text-white">My List</h2>
                <SectionEmptyCard
                  icon={Bookmark}
                  message={
                    isAuthenticated
                      ? 'Titles you add with the + button will appear here.'
                      : 'Sign in and click the + button on any title to build your personal My List.'
                  }
                  ctaLabel={isAuthenticated ? 'Explore Titles' : 'Sign In'}
                  ctaTo={isAuthenticated ? ROUTES.MOVIES : ROUTES.AUTH}
                />
              </div>
            )}
          </section>

          {/* 2. Trailers You've Watched */}
          <section className="space-y-3 px-[3.5%]">
            <h2 className="text-[20px] font-bold tracking-tight text-white">
              Trailers You&apos;ve Watched
            </h2>

            {data.watchedTrailers.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {data.watchedTrailers.map(({ movie, trailer, watchedAt }) => {
                  const statusMeta =
                    EMBED_STATUS_META[trailer.embedStatus] || EMBED_STATUS_META.unverified;
                  return (
                    <button
                      key={`${movie.id}-${trailer.id}`}
                      type="button"
                      onClick={() => handlePlayTrailer(movie, trailer)}
                      className="group/hist flex flex-col gap-2 text-left"
                    >
                      <div className="relative aspect-video w-full overflow-hidden rounded-[10px] bg-[#181818] ring-1 ring-white/[0.07] transition-all group-hover/hist:ring-white/35">
                        <TitleArtwork
                          movie={movie}
                          src={trailer.thumbnailUrl}
                          alt={trailer.title}
                          variant="thumb"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-85 transition-opacity group-hover/hist:opacity-100">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-black/50 text-white">
                            <Play size={16} fill="currentColor" />
                          </span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <p className="truncate text-[13.5px] font-bold text-white">{movie.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#a1a1aa]">
                          <span>{formatTrailerType(trailer.trailerType)}</span>
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          {watchedAt && (
                            <span>
                              {new Date(watchedAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <SectionEmptyCard
                icon={Film}
                message={
                  isAuthenticated
                    ? 'YouTube trailers you play while signed in will appear here.'
                    : 'Sign in to automatically track trailers you watch inside Netflix.'
                }
                ctaLabel={isAuthenticated ? 'Browse Trailers' : undefined}
                ctaTo={isAuthenticated ? ROUTES.MOVIES : undefined}
              />
            )}
          </section>

          {/* 3. Titles You've Liked (matching reference frame_041 thumbs-up card) */}
          <section className="space-y-3">
            {data.liked.length > 0 ? (
              <MovieCarousel
                id="liked-titles"
                title="Titles You've Liked"
                movies={data.liked}
                onSelectMovie={setSelectedTitle}
                onPlayTrailer={handlePlayTrailer}
              />
            ) : (
              <div className="space-y-3 px-[3.5%]">
                <h2 className="text-[20px] font-bold tracking-tight text-white">
                  Titles You&apos;ve Liked
                </h2>
                <SectionEmptyCard
                  icon={ThumbsUp}
                  message="The titles you give a thumbs up to will appear here."
                  ctaLabel={isAuthenticated ? 'Explore Titles' : 'Sign In'}
                  ctaTo={isAuthenticated ? ROUTES.MOVIES : ROUTES.AUTH}
                />
              </div>
            )}
          </section>
        </div>
      )}

      <MovieQuickViewModal
        movie={selectedTitle}
        onClose={() => setSelectedTitle(null)}
        onSelectMovie={setSelectedTitle}
      />

      <TrailerPlayerModal
        movie={playerState.movie}
        initialTrailer={playerState.trailer}
        open={Boolean(playerState.movie)}
        onClose={() => setPlayerState({ movie: null, trailer: null })}
      />

      {/* Mobile Profile Bottom Sheet (matches reference video sheet_3 #1 & #4) */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end bg-black/75 backdrop-blur-[2px] md:hidden"
          onClick={() => setSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl border-t border-white/10 bg-[#18181b] px-4 pb-8 pt-3 text-white shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />

            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[16px] font-bold">Profile</h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close profile sheet"
                className="rounded-full bg-white/10 p-1.5 text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Active Profile Preview */}
            {activeProfile && (
              <div className="mb-4 flex flex-col items-center gap-2">
                <div className="relative">
                  <ProfileAvatar
                    presetId={activeProfile.avatarPreset}
                    name={activeProfile.name}
                    className="h-20 w-20 rounded-xl text-[32px]"
                  />
                  <Link
                    to={`/profiles/${activeProfile.id}/manage`}
                    onClick={() => setSheetOpen(false)}
                    aria-label="Edit active profile"
                    className="absolute -bottom-1 -right-1 inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#27272a] text-white"
                  >
                    <Pencil size={13} />
                  </Link>
                </div>
                <p className="text-[16px] font-bold">{activeProfile.name}</p>
              </div>
            )}

            {/* Quick Profile Switcher Strip */}
            {profiles.length > 1 && (
              <div className="no-scrollbar mb-4 flex items-center justify-center gap-3 overflow-x-auto pb-1">
                {profiles
                  .filter((p) => p.id !== activeProfile?.id)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSheetOpen(false);
                        if (p.locked && p.pin) {
                          clearSelectedProfile(userId);
                          navigate(ROUTES.PROFILES);
                          return;
                        }
                        setSelectedProfile(p.id, userId);
                        setActiveProfile(p);
                        showToast(`Switched to ${p.name}`);
                      }}
                      className="flex shrink-0 flex-col items-center gap-1"
                    >
                      <span className="relative">
                        <ProfileAvatar
                          presetId={p.avatarPreset}
                          name={p.name}
                          className="h-12 w-12 rounded-lg text-[20px]"
                        />
                        {p.locked && p.pin && (
                          <span className="absolute bottom-1 left-1 rounded-full bg-black/55 p-0.5 text-white">
                            <Lock size={10} />
                          </span>
                        )}
                      </span>
                      <span className="max-w-[60px] truncate text-[11px] text-[#bcbcc2]">
                        {p.name}
                      </span>
                    </button>
                  ))}
              </div>
            )}

            <div className="mb-4 text-center">
              <Link
                to={ROUTES.PROFILES}
                onClick={() => setSheetOpen(false)}
                className="inline-block rounded-lg bg-white/10 px-5 py-2 text-[13.5px] font-semibold text-white"
              >
                Manage Profiles
              </Link>
            </div>

            <div className="divide-y divide-white/[0.08] overflow-hidden rounded-xl bg-[#242428]">
              <Link
                to={ROUTES.SETTINGS}
                onClick={() => setSheetOpen(false)}
                className="flex items-center justify-between px-4 py-3.5 text-[14.5px] font-medium"
              >
                <span className="flex items-center gap-3">
                  <Settings size={18} className="text-[#d4d4d8]" />
                  App Settings
                </span>
                <ChevronRight size={17} className="text-[#71717a]" />
              </Link>
              <Link
                to={ROUTES.ACCOUNT}
                onClick={() => setSheetOpen(false)}
                className="flex items-center justify-between px-4 py-3.5 text-[14.5px] font-medium"
              >
                <span className="flex items-center gap-3">
                  <User size={18} className="text-[#d4d4d8]" />
                  Account
                </span>
                <ChevronRight size={17} className="text-[#71717a]" />
              </Link>
              <Link
                to={ROUTES.HELP}
                onClick={() => setSheetOpen(false)}
                className="flex items-center justify-between px-4 py-3.5 text-[14.5px] font-medium"
              >
                <span className="flex items-center gap-3">
                  <HelpCircle size={18} className="text-[#d4d4d8]" />
                  Help
                </span>
                <ChevronRight size={17} className="text-[#71717a]" />
              </Link>
              {adminChecked && isAdmin && (
                <Link
                  to={ROUTES.ADMIN_DASHBOARD}
                  onClick={() => setSheetOpen(false)}
                  className="flex items-center justify-between px-4 py-3.5 text-[14.5px] font-medium"
                >
                  <span className="flex items-center gap-3">
                    <ShieldCheck size={18} className="text-[#E50914]" />
                    Admin Console
                  </span>
                  <ChevronRight size={17} className="text-[#71717a]" />
                </Link>
              )}
              <button
                type="button"
                onClick={async () => {
                  setSheetOpen(false);
                  await signOut();
                  clearSelectedProfile(userId);
                  navigate(ROUTES.LOGIN, { replace: true });
                }}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[14.5px] font-medium text-red-300"
              >
                <span className="flex items-center gap-3">
                  <LogOut size={18} />
                  Sign Out
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
