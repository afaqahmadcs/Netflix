import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Search, X } from 'lucide-react';
import {
  MovieQuickViewModal,
  TitleArtwork,
  TrailerPlayerModal,
} from '../../components/customer';
import { useEngagement } from '../../context/EngagementContext';
import { fetchPublishedCatalog, shuffleArray } from '../../services';
import { buildMovieDetailsPath } from '../../routes/routePaths';

/**
 * Dedicated mobile Search screen (/search) matching uploaded screenshot 1000659972.jpg:
 * - Minimal top search bar with back arrow.
 * - Vertical list of recommended / matching titles: left 16:9 thumbnail, title, right Play circle.
 */
export default function SearchPage() {
  const navigate = useNavigate();
  const { recordTrailerView } = useEngagement();
  const [titles, setTitles] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedTitle, setSelectedTitle] = useState(null);
  const [playerState, setPlayerState] = useState({ movie: null, trailer: null });

  const loadTitles = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchPublishedCatalog();
      setTitles(shuffleArray(data));
    } catch {
      setTitles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTitles();
  }, [loadTitles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return titles.slice(0, 30);
    return titles.filter((item) => {
      const haystack = [
        item.title,
        item.description,
        item.language,
        item.country,
        item.industry?.name,
        item.contentTypeLabel,
        ...(item.genres || []).map((g) => g.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [titles, query]);

  const handlePlay = (movie, e) => {
    e.preventDefault();
    e.stopPropagation();
    const trailer = movie.primaryTrailer || movie.trailers?.[0] || null;
    if (trailer) {
      recordTrailerView(movie.id, trailer.id);
      setPlayerState({ movie, trailer });
    } else {
      setSelectedTitle(movie);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#141414] pb-28 text-white">
      {/* Search Bar */}
      <div className="sticky top-[68px] z-30 flex items-center gap-2.5 border-b border-white/[0.06] bg-[#141414]/95 px-3.5 py-3 backdrop-blur-md sm:top-[80px]">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10"
        >
          <ArrowLeft size={20} />
        </button>

        <div className="flex flex-1 items-center gap-2 rounded-lg bg-[#2a2a2d] px-3 py-2">
          <Search size={17} className="shrink-0 text-[#a1a1aa]" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shows, movies, anime..."
            aria-label="Search titles"
            className="w-full border-0 bg-transparent p-0 text-[15px] text-white placeholder:text-[#8e8e93] focus:outline-none focus:ring-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="text-[#a1a1aa] hover:text-white"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Results List */}
      <div className="mx-auto max-w-3xl px-3.5 pt-4">
        <h1 className="mb-3 text-[17px] font-bold text-white">
          {query.trim() ? `Results (${filtered.length})` : 'Recommended Shows & Movies'}
        </h1>

        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="nf-shimmer h-[70px] w-[124px] shrink-0 rounded-[6px]" />
                <div className="nf-shimmer h-5 flex-1 rounded" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-16 text-center text-[14px] text-[#a1a1aa]">
            No titles found for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.04]">
            {filtered.map((movie) => (
              <li key={movie.id}>
                <Link
                  to={buildMovieDetailsPath(movie.slug)}
                  className="flex items-center gap-3 py-2 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="relative aspect-video w-[122px] shrink-0 overflow-hidden rounded-[6px] bg-[#1b1b1e]">
                    <TitleArtwork
                      movie={movie}
                      variant="thumb"
                      imgClassName="object-top"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold text-white">
                      {movie.title}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-[#a1a1aa]">
                      {[movie.contentTypeLabel, movie.releaseYear, movie.industry?.name]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handlePlay(movie, e)}
                    aria-label={`Play ${movie.title} trailer`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/70 bg-black/30 text-white transition active:scale-90 hover:bg-white/15"
                  >
                    <Play size={16} fill="currentColor" />
                  </button>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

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
    </div>
  );
}
