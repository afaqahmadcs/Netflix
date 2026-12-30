import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Film, Globe, RefreshCw, Search, X } from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import {
  GenresDropdown,
  HeroBanner,
  HeroSkeleton,
  MovieCard,
  MovieQuickViewModal,
  RowSkeleton,
  TrailerPlayerModal,
} from '../../components/customer';
import { useEngagement } from '../../context/EngagementContext';
import { fetchFilterOptions, fetchPublishedCatalog, shuffleArray } from '../../services';
import { CONTENT_TYPE_LABELS, cn } from '../../utils/formatters';

const PLURAL_HEADINGS = {
  movie: 'Movies',
  web_series: 'Shows',
  tv_show: 'TV Shows',
  documentary: 'Documentaries',
  anime: 'Anime',
  special: 'Specials',
};

/**
 * 2026 Netflix Category / Genre Browsing Page (matching reference frames_031 and 050).
 * - Inline heading + dark translucent Genres & Industries pill dropdowns above rounded inset hero.
 * - Clean rounded-[10px] title grid with live Supabase filtering.
 */
export default function MoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { recordTrailerView } = useEngagement();

  const [titles, setTitles] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [genres, setGenres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedTitle, setSelectedTitle] = useState(null);
  const [playerState, setPlayerState] = useState({ movie: null, trailer: null });

  const searchQuery = searchParams.get('q') || '';
  const selectedType = searchParams.get('type') || '';
  const selectedIndustry = searchParams.get('industry') || '';
  const selectedGenre = searchParams.get('genre') || '';
  const onlyInternational = searchParams.get('international') === '1';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogData, filterData] = await Promise.all([
        fetchPublishedCatalog(),
        fetchFilterOptions(),
      ]);
      setTitles(shuffleArray(catalogData));
      setIndustries(filterData.industries);
      setGenres(filterData.genres);
    } catch (err) {
      setError(err?.message || 'Unable to load the Netflix catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedIndustry || selectedGenre || onlyInternational
  );

  const filteredTitles = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return titles.filter((item) => {
      if (selectedType && item.contentType !== selectedType) return false;
      if (selectedIndustry && item.industry?.slug !== selectedIndustry) return false;
      if (selectedGenre && !item.genres.some((g) => g.slug === selectedGenre)) return false;
      if (onlyInternational && !item.isInternational) return false;
      if (needle) {
        const haystack = [
          item.title,
          item.originalTitle,
          item.description,
          item.language,
          item.country,
          item.industry?.name,
          item.contentTypeLabel,
          ...item.genres.map((g) => g.name),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [titles, searchQuery, selectedType, selectedIndustry, selectedGenre, onlyInternational]);

  const pageHeading = useMemo(() => {
    if (selectedType && PLURAL_HEADINGS[selectedType]) return PLURAL_HEADINGS[selectedType];
    if (onlyInternational) return 'International';
    if (selectedIndustry) {
      const match = industries.find((ind) => ind.slug === selectedIndustry);
      if (match) return match.name;
    }
    return 'Explore';
  }, [selectedType, onlyInternational, selectedIndustry, industries]);

  const genreOptions = useMemo(
    () => genres.map((g) => ({ value: g.slug, label: g.name })),
    [genres]
  );

  const industryOptions = useMemo(
    () => industries.map((ind) => ({ value: ind.slug, label: ind.name })),
    [industries]
  );

  const typeOptions = useMemo(
    () => Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
    []
  );

  const handlePlayTrailer = (movie, trailer = null) => {
    if (!movie) return;
    const chosen = trailer || movie.primaryTrailer || movie.trailers?.[0] || null;
    if (chosen) recordTrailerView(movie.id, chosen.id);
    setPlayerState({ movie, trailer: chosen });
  };

  // Inline header bar matching reference frame_031 (`Movies   Genres ▾`)
  const categoryHeader = (
    <div className="flex min-h-[70px] flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <h1 className="font-display text-[1.75rem] font-black tracking-tight text-white sm:text-[2.15rem]">
          {pageHeading}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <GenresDropdown
            label="Genres"
            allLabel="All Genres"
            options={genreOptions}
            value={selectedGenre}
            onChange={(val) => updateParam('genre', val)}
          />

          <GenresDropdown
            label="Industries"
            allLabel="All Industries"
            options={industryOptions}
            value={selectedIndustry}
            onChange={(val) => updateParam('industry', val)}
          />

          <GenresDropdown
            label="Category"
            allLabel="All Categories"
            options={typeOptions}
            value={selectedType}
            onChange={(val) => updateParam('type', val)}
          />

          <button
            type="button"
            onClick={() => updateParam('international', onlyInternational ? '' : '1')}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-colors backdrop-blur-md',
              onlyInternational
                ? 'border-white/50 bg-white/15 text-white'
                : 'border-white/25 bg-[#1b1b1d]/80 text-[#e5e5e7] hover:border-white/50 hover:bg-[#2a2a2d]/90'
            )}
          >
            <Globe size={13} />
            International
          </button>
        </div>
      </div>

      {/* Compact inline search pill + result count */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a1a1aa]"
          />
          <input
            type="text"
            role="searchbox"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => updateParam('q', e.target.value)}
            placeholder="Filter titles..."
            aria-label="Filter catalog titles"
            className="h-9 w-44 rounded-full border border-white/20 bg-[#1b1b1d]/85 pl-8 pr-7 text-[12.5px] text-white placeholder:text-[#8e8e93] backdrop-blur-md focus:border-white/50 focus:outline-none focus:ring-0 sm:w-52"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => updateParam('q', '')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#a1a1aa] hover:text-white"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {(hasActiveFilters || selectedType) && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-white/15 px-3 text-[12px] font-medium text-[#bcbcc2] transition-colors hover:border-white/40 hover:text-white"
          >
            <X size={13} />
            Reset
          </button>
        )}
      </div>
    </div>
  );

  const heroTitle = useMemo(() => {
    const withArtAndTrailer = filteredTitles.filter(
      (t) => Boolean(t.backdropUrl) && Boolean(t.primaryTrailer?.youtubeVideoId)
    );
    const withArt = filteredTitles.filter((t) => Boolean(t.backdropUrl));
    return withArtAndTrailer[0] || withArt[0] || filteredTitles[0] || null;
  }, [filteredTitles]);

  if (loading) {
    return (
      <div className="flex w-full flex-col gap-6 pb-16">
        <div className="px-[3.5%] pt-4">{categoryHeader}</div>
        <HeroSkeleton />
        <RowSkeleton count={4} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load catalog"
          description={error}
          action={
            <Button variant="primary" size="md" onClick={loadData}>
              <RefreshCw size={16} />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#141414] pb-20 overflow-x-clip">
      {/* Category Hero Billboard with Inline Dropdown Header (frame_031) */}
      {heroTitle ? (
        <HeroBanner
          movie={heroTitle}
          headerSlot={categoryHeader}
          onSelectMovie={setSelectedTitle}
          onPlayTrailer={handlePlayTrailer}
        />
      ) : (
        <div className="px-[3.5%] pb-6 pt-4">{categoryHeader}</div>
      )}

      {/* Result Summary & Grid */}
      <div className="px-[3.5%]">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-[18px] font-bold text-[#f0f0f2] sm:text-[20px]">
            {pageHeading} Catalog
          </h2>
          <span className="text-[13px] tabular-nums text-[#a1a1aa]">
            Showing <strong className="text-white">{filteredTitles.length}</strong> of{' '}
            <strong className="text-white">{titles.length}</strong> titles
          </span>
        </div>

        {filteredTitles.length === 0 ? (
          <EmptyState
            icon={Film}
            title={selectedGenre ? 'No titles mapped to this genre yet' : 'No matching titles found'}
            description={
              selectedGenre
                ? 'Genres are loaded from Supabase, but titles have not been assigned to this genre in movie_genres yet. Try browsing by Industry or Category instead.'
                : 'Try adjusting your search keywords or clearing your active filters.'
            }
            action={
              <Button variant="primary" size="md" className="rounded-full" onClick={clearFilters}>
                Clear All Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-x-2.5 gap-y-5 pb-24 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {filteredTitles.map((item, idx) => (
              <MovieCard
                key={item.id}
                movie={item}
                fluid
                edgeAlign={idx % 4 === 0 ? 'left' : idx % 4 === 3 ? 'right' : 'center'}
                onSelect={setSelectedTitle}
                onPlayTrailer={handlePlayTrailer}
              />
            ))}
          </div>
        )}
      </div>

      {/* 2026 Netflix More Info Modal */}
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
