import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Film, RefreshCw } from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import {
  HeroBanner,
  HomePageSkeleton,
  MobileHomeView,
  MovieCarousel,
  MovieQuickViewModal,
  TrailerPlayerModal,
} from '../../components/customer';
import { useEngagement } from '../../context/EngagementContext';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { buildHomepageSections, fetchPublishedCatalog, shuffleArray } from '../../services';
import { buildPersonalizedRows } from '../../utils/recommendations';
import { buildMovieDetailsPath, ROUTES } from '../../routes/routePaths';

export default function HomePage() {
  const navigate = useNavigate();
  const { recordTrailerView, watchedMovieIds, likedIds, watchlistIds } = useEngagement();
  const isDesktop = useIsDesktop();

  // On mobile, ALWAYS open the clean full-page MobileDetailsView (matches Netflix Lupin!) instead of desktop modal
  const handleSelectTitle = useCallback(
    (movie) => {
      if (!movie) return;
      if (!isDesktop) {
        navigate(buildMovieDetailsPath(movie.slug));
        return;
      }
      setSelectedTitle(movie);
    },
    [isDesktop, navigate]
  );
  const [titles, setTitles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTitle, setSelectedTitle] = useState(null);
  const [playerState, setPlayerState] = useState({ movie: null, trailer: null });

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublishedCatalog();
      setTitles(data);
    } catch (err) {
      setError(err?.message || 'Unable to load titles from Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Shuffled fresh on every page entry / refresh
  const sections = useMemo(() => buildHomepageSections(titles, { shuffle: true }), [titles]);

  // Real personalized rows based on user's actual watch history, likes & My List
  const personalized = useMemo(
    () =>
      buildPersonalizedRows(titles, {
        watchedMovieIds,
        likedIds: [...likedIds],
        watchlistIds: [...watchlistIds],
      }),
    [titles, watchedMovieIds, likedIds, watchlistIds]
  );

  // Shuffle discovery rows fresh on each load while pinning personalized recommendations on TOP
  const rows = useMemo(() => {
    const hasPersonalizedTop = personalized.rows.some((r) => r.id === 'personalized-top-picks');
    const baseRows = [
      ...(hasPersonalizedTop
        ? []
        : [{ id: 'todays-picks', title: "Today's Top Picks for You", actionLabel: 'Explore All', actionTo: ROUTES.MOVIES, movies: sections.todaysPicks }]),
      { id: 'critically-acclaimed-shows', title: 'Critically Acclaimed TV Shows', actionLabel: 'Explore Shows', actionTo: `${ROUTES.MOVIES}?type=web_series`, movies: sections.criticallyAcclaimedShows },
      { id: 'new-releases', title: 'New Releases', actionLabel: 'Explore New', actionTo: ROUTES.MOVIES, movies: sections.newReleases },
      { id: 'top-rated', title: 'Top Rated', actionLabel: 'Explore All', actionTo: ROUTES.MOVIES, movies: sections.topRated },
      { id: 'we-think-youll-love', title: "We Think You'll Love These", actionLabel: 'Explore All', actionTo: ROUTES.MOVIES, movies: sections.weThinkYoullLove },
      { id: 'intl-action-adventure', title: 'International TV Action & Adventure', actionLabel: 'More International', actionTo: `${ROUTES.MOVIES}?international=1`, movies: sections.intlActionAdventure },
      { id: 'scifi-shows', title: "Sci-Fi Shows You Can't Stop Watching", actionLabel: 'More Sci-Fi', actionTo: `${ROUTES.MOVIES}?genre=sci-fi`, movies: sections.scifiShows },
      { id: 'suspenseful-thrillers', title: 'Suspenseful Thrillers', actionLabel: 'More Thrillers', actionTo: `${ROUTES.MOVIES}?genre=thriller`, movies: sections.suspensefulThrillers },
      { id: 'holiday-wonderland', title: 'Holiday Wonderland', actionLabel: 'Explore Holiday', actionTo: ROUTES.MOVIES, movies: sections.holiday },
      { id: 'tv-dramas', title: 'TV Dramas', actionLabel: 'More Drama', actionTo: `${ROUTES.MOVIES}?genre=drama`, movies: sections.tvDramas },
      { id: 'tv-thrillers-mysteries', title: 'TV Thrillers & Mysteries', actionLabel: 'More Mystery', actionTo: `${ROUTES.MOVIES}?genre=crime-mystery`, movies: sections.tvThrillersMysteries },
      { id: 'adrenaline-movies', title: 'Adrenaline Rush Movies', actionLabel: 'More Action', actionTo: `${ROUTES.MOVIES}?genre=action`, movies: sections.adrenalineMovies },
      { id: 'exciting-tv-shows', title: 'Exciting TV Shows', actionLabel: 'Explore Shows', actionTo: `${ROUTES.MOVIES}?type=web_series`, movies: sections.excitingTvShows },
      { id: 'scifi-fantasy', title: 'Sci-Fi & Fantasy', actionLabel: 'More Sci-Fi', actionTo: `${ROUTES.MOVIES}?genre=sci-fi`, movies: sections.scifiFantasyAll },
      { id: 'action-crime', title: 'Action & Crime', actionLabel: 'More Action', actionTo: `${ROUTES.MOVIES}?genre=action`, movies: sections.actionCrime },
      { id: 'romance-drama', title: 'Romance & Drama', actionLabel: 'More Drama', actionTo: `${ROUTES.MOVIES}?genre=drama`, movies: sections.romanceDrama },
      { id: 'horror-mystery-scifi', title: 'Horror, Mystery & Sci-Fi', actionLabel: 'More Sci-Fi', actionTo: `${ROUTES.MOVIES}?genre=sci-fi`, movies: sections.horrorMysteryScifi },
      { id: 'animation-anime', title: 'Animation & Anime', actionLabel: 'Explore Anime', actionTo: `${ROUTES.MOVIES}?type=anime`, movies: sections.animationAnime },
      { id: 'comedy-family', title: 'Comedy & Family', actionLabel: 'Explore All', actionTo: ROUTES.MOVIES, movies: sections.comedyFamily },
      { id: 'crime-dramas', title: 'Relentless Crime Dramas', actionLabel: 'More Crime', actionTo: `${ROUTES.MOVIES}?genre=crime-mystery`, movies: sections.crimeDramas },
      { id: 'international-tv-shows', title: 'International TV Shows', actionLabel: 'Explore International', actionTo: `${ROUTES.MOVIES}?international=1`, movies: sections.internationalTvShows },
      { id: 'korean-wave', title: 'Korean Spotlight', actionLabel: 'More Korean', actionTo: `${ROUTES.MOVIES}?industry=korean`, movies: sections.koreanWave },
      { id: 'bollywood-spotlight', title: 'South Asian Spotlight', actionLabel: 'More Bollywood', actionTo: `${ROUTES.MOVIES}?industry=bollywood`, movies: sections.bollywoodSouthAsia },
      { id: 'documentaries-specials', title: 'Documentaries & Specials', actionLabel: 'Explore Docs', actionTo: `${ROUTES.MOVIES}?type=documentary`, movies: sections.documentariesAndSpecials },
      { id: 'upcoming-releases', title: 'Coming Soon', actionLabel: 'Explore All', actionTo: ROUTES.MOVIES, movies: sections.upcomingReleases },
      { id: 'movies', title: 'Movies', actionLabel: 'Explore Movies', actionTo: `${ROUTES.MOVIES}?type=movie`, movies: sections.movies },
      { id: 'tv-shows', title: 'Bingeworthy TV Shows', actionLabel: 'Explore Shows', actionTo: `${ROUTES.MOVIES}?type=web_series`, movies: sections.tvShows },
      { id: 'more-discoveries', title: 'Classics & Hidden Gems', actionLabel: 'Explore All', actionTo: ROUTES.MOVIES, movies: sections.moreDiscoveries },
    ]
      .filter((row) => row.movies.length > 0)
      .map((row) => ({ ...row, movies: shuffleArray(row.movies) }));

    return [...personalized.rows, ...shuffleArray(baseRows)];
  }, [sections, personalized.rows]);

  const handlePlayTrailer = (movie, trailer = null) => {
    if (!movie) return;
    const chosen = trailer || movie.primaryTrailer || movie.trailers?.[0] || null;
    if (chosen) recordTrailerView(movie.id, chosen.id);
    setPlayerState({ movie, trailer: chosen });
  };

  if (loading) {
    return <HomePageSkeleton />;
  }

  if (error) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load Netflix catalog"
          description={error}
          className="w-full max-w-lg"
          action={
            <Button variant="primary" size="md" className="rounded-full" onClick={loadCatalog}>
              <RefreshCw size={16} />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (!titles.length) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-[3.5%] py-16">
        <EmptyState
          icon={Film}
          title="No published titles yet"
          description="Published movies, series, anime, and documentaries from Supabase will appear here automatically."
          className="w-full max-w-lg"
          action={
            <Button variant="outline" size="md" className="rounded-full" onClick={loadCatalog}>
              <RefreshCw size={16} />
              Refresh
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#141414] pb-6 md:pb-20 overflow-x-clip">
      {!isDesktop ? (
        /* Dedicated Mobile Home (<768px): mounts ONLY mobile tree (50%+ lighter DOM & faster!) */
        <MobileHomeView
          heroMovie={sections.heroTitles[0]}
          rows={rows}
          onSelectMovie={handleSelectTitle}
          onPlayTrailer={handlePlayTrailer}
        />
      ) : (
        /* Desktop Home (>=768px): mounts ONLY desktop tree (no hidden duplicate images/videos) */
        <div className="flex w-full min-w-0 flex-col">
          {/* 1. Shuffled 2026 Netflix Rounded Inset Billboard Hero */}
          <HeroBanner
            movie={sections.heroTitles[0]}
            movies={sections.heroTitles}
            onSelectMovie={setSelectedTitle}
            onPlayTrailer={handlePlayTrailer}
          />

          {/* 2. Rich Dynamic Shuffled Netflix-Style Rows */}
          <div className="relative z-20 mt-2 flex min-w-0 flex-col gap-9 sm:gap-10">
            {rows.map((row) => (
              <MovieCarousel
                key={row.id}
                id={row.id}
                title={row.title}
                actionLabel={row.actionLabel}
                actionTo={row.actionTo}
                movies={row.movies}
                onSelectMovie={setSelectedTitle}
                onPlayTrailer={handlePlayTrailer}
              />
            ))}
          </div>
        </div>
      )}

      {/* 2026 Netflix More Info Modal (Image 1) */}
      <MovieQuickViewModal
        movie={selectedTitle}
        onClose={() => setSelectedTitle(null)}
        onSelectMovie={setSelectedTitle}
      />

      {/* Embedded YouTube Trailer Player Modal */}
      <TrailerPlayerModal
        movie={playerState.movie}
        initialTrailer={playerState.trailer}
        open={Boolean(playerState.movie)}
        onClose={() => setPlayerState({ movie: null, trailer: null })}
      />
    </div>
  );
}
