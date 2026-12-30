import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Film,
  Globe,
  Loader2,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import DiscoverAddTrailerModal from '../../components/admin/DiscoverAddTrailerModal';
import { useEngagement } from '../../context/EngagementContext';
import {
  createAdminTrailer,
  fetchAdminTitles,
  fetchAdminTrailers,
} from '../../services/adminService';
import { searchYouTubeTrailers } from '../../services/youtubeDiscoverService';
import { ROUTES } from '../../routes/routePaths';
import {
  DISCOVERY_KEYWORD_PRESETS,
  DISCOVERY_MAX_RESULTS_OPTIONS,
  assessDiscoveryCandidate,
  buildDiscoveryQuery,
  buildExistingTrailerIndex,
  findDuplicateTrailer,
  formatIsoDuration,
  formatPublishDate,
} from '../../utils/youtubeDiscover';
import { cn, formatContentType } from '../../utils/formatters';

const STATUS_BADGE = {
  embeddable: { label: 'Embeddable', cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' },
  unverified: { label: 'Unverified', cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300' },
  restricted: { label: 'Restricted', cls: 'border-orange-500/35 bg-orange-500/15 text-orange-300' },
  unavailable: { label: 'Unavailable', cls: 'border-red-500/35 bg-red-500/15 text-red-300' },
};

export default function AdminDiscoverTrailersPage() {
  const { isAdmin } = useEngagement();

  const [movies, setMovies] = useState([]);
  const [existingTrailers, setExistingTrailers] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [movieSearch, setMovieSearch] = useState('');
  const [selectedMovieId, setSelectedMovieId] = useState('');
  const [keywordPreset, setKeywordPreset] = useState('trailer');
  const [query, setQuery] = useState('');
  const [maxResults, setMaxResults] = useState(8);

  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [lastMeta, setLastMeta] = useState(null);
  const [activeQuery, setActiveQuery] = useState('');

  const [previewCandidate, setPreviewCandidate] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    const [titlesRes, trailersRes] = await Promise.all([
      fetchAdminTitles({ limit: 400 }),
      fetchAdminTrailers({ limit: 600 }),
    ]);
    if (titlesRes.error) setCatalogError(titlesRes.error.message || 'Failed to load movies.');
    else setMovies(titlesRes.data || []);
    if (trailersRes.error) {
      setCatalogError((prev) => prev || trailersRes.error.message || 'Failed to load existing trailers.');
    } else {
      setExistingTrailers(trailersRes.data || []);
    }
    setCatalogLoading(false);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const existingIndex = useMemo(
    () => buildExistingTrailerIndex(existingTrailers),
    [existingTrailers]
  );

  const filteredMovies = useMemo(() => {
    const q = movieSearch.trim().toLowerCase();
    if (!q) return movies;
    return movies.filter(
      (m) => m.title?.toLowerCase().includes(q) || m.slug?.toLowerCase().includes(q)
    );
  }, [movies, movieSearch]);

  const selectedMovie = useMemo(
    () => movies.find((m) => m.id === selectedMovieId) || null,
    [movies, selectedMovieId]
  );

  const handleSelectMovie = (movie) => {
    setSelectedMovieId(movie.id);
    setQuery(buildDiscoveryQuery(movie.title, keywordPreset));
    setSearchError(null);
    setSuccessMsg('');
  };

  const handlePresetClick = (presetKey) => {
    setKeywordPreset(presetKey);
    if (selectedMovie) {
      setQuery(buildDiscoveryQuery(selectedMovie.title, presetKey));
    }
  };

  const runSearch = async ({ pageToken = null, append = false } = {}) => {
    if (!isAdmin) return;
    const targetQuery = append ? activeQuery : query.trim();
    if (!targetQuery) {
      setSearchError({ code: 'INVALID_QUERY', message: 'Select a movie or enter a search query first.' });
      return;
    }

    setSearchError(null);
    setSuccessMsg('');
    if (append) setLoadingMore(true);
    else setSearching(true);

    const res = await searchYouTubeTrailers({
      query: targetQuery,
      maxResults,
      pageToken,
    });

    if (append) setLoadingMore(false);
    else setSearching(false);

    if (res.error) {
      setSearchError(res.error);
      if (!append) {
        setHasSearched(true);
        setResults([]);
        setNextPageToken(null);
      }
      return;
    }

    const payload = res.data;
    setHasSearched(true);
    setActiveQuery(payload.query || targetQuery);
    setNextPageToken(payload.next_page_token || null);
    setLastMeta({
      cached: Boolean(payload.cached),
      apiCallsMade: Number(payload.api_calls_made) || 0,
      quotaUnitsEstimated: Number(payload.quota_units_estimated) || 0,
      totalEstimate: payload.total_results_estimate,
    });

    if (append) {
      setResults((prev) => {
        const seen = new Set(prev.map((r) => r.video_id));
        const additions = (payload.results || []).filter((r) => r.video_id && !seen.has(r.video_id));
        return [...prev, ...additions];
      });
    } else {
      setResults(payload.results || []);
    }
  };

  const handleConfirmAddTrailer = async (insertPayload) => {
    if (!isAdmin || !insertPayload) return;
    setSaving(true);
    setSaveError('');
    setSuccessMsg('');

    // Re-check latest database trailers before insert to block race duplicates.
    const latestRes = await fetchAdminTrailers({ limit: 600 });
    if (!latestRes.error && Array.isArray(latestRes.data)) {
      const latestIndex = buildExistingTrailerIndex(latestRes.data);
      const dup = findDuplicateTrailer(
        { video_id: insertPayload.youtube_video_id, youtube_url: insertPayload.youtube_url },
        latestIndex
      );
      if (dup.isDuplicate) {
        setExistingTrailers(latestRes.data);
        setSaving(false);
        setSaveError('This YouTube video is already in CINEVERSE. Duplicate insert blocked.');
        return;
      }
    }

    const { data, error } = await createAdminTrailer(insertPayload);
    setSaving(false);

    if (error) {
      setSaveError(error.message || 'Failed to add trailer.');
      return;
    }

    const addedRow = {
      ...data,
      movie: selectedMovie
        ? {
            id: selectedMovie.id,
            title: selectedMovie.title,
            slug: selectedMovie.slug,
            content_type: selectedMovie.content_type,
            status: selectedMovie.status,
          }
        : null,
    };
    setExistingTrailers((prev) => [addedRow, ...prev]);
    setPreviewCandidate(null);
    setSuccessMsg(
      `Added "${data.title}" to ${selectedMovie?.title || 'catalog'} as non-primary (${data.embed_status}). Existing trailers were preserved.`
    );
  };

  const previewDuplicate = useMemo(
    () => (previewCandidate ? findDuplicateTrailer(previewCandidate, existingIndex) : null),
    [previewCandidate, existingIndex]
  );

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#E50914]">
            <Compass size={13} />
            Catalog Discovery
          </p>
          <h1 className="mt-0.5 text-[26px] font-bold tracking-tight text-white">
            YouTube Trailer Discovery
          </h1>
          <p className="text-[13px] text-[#9ca3af]">
            Search YouTube for new videos linked to existing CINEVERSE movies. Preview, check duplicates, and approve manually before adding.
          </p>
        </div>

        <Link
          to={ROUTES.ADMIN_TRAILERS}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-white/10"
        >
          <ArrowLeft size={14} />
          Back to Trailers Audit
        </Link>
      </div>

      {/* Quota & Safety Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/25 bg-sky-950/25 px-4 py-3 text-[12px] text-sky-100">
        <div className="flex items-start gap-2">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sky-300" />
          <p>
            <strong>Existing trailers are preserved:</strong> Discovery never deletes, replaces, or changes existing embeds or primary order. Each fresh YouTube search costs <strong>~100 quota units</strong> (10-min server cache reuses repeated queries at 0 units).
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#e5e5e7]">
          {existingTrailers.length} existing trailers indexed
        </span>
      </div>

      {catalogError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-950/40 p-3.5 text-[13px] text-red-200">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-400" />
          <span>{catalogError}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/40 p-3.5 text-[13px] text-emerald-200">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search & Movie Selector Panel */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-[#111518] p-4 lg:grid-cols-[360px_1fr] lg:p-5">
        {/* Step 1: Select CINEVERSE Movie */}
        <div className="flex flex-col space-y-2.5">
          <label htmlFor="discover-movie-filter" className="text-[11.5px] font-bold uppercase tracking-wider text-[#9ca3af]">
            1. Select CINEVERSE Movie ({movies.length})
          </label>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input
              id="discover-movie-filter"
              type="text"
              role="searchbox"
              value={movieSearch}
              onChange={(e) => setMovieSearch(e.target.value)}
              placeholder="Filter catalog titles…"
              className="w-full rounded-lg border border-white/15 bg-[#0b0e10] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none"
            />
          </div>

          <div className="max-h-[260px] space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-[#0b0e10] p-1.5">
            {catalogLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-[12px] text-[#9ca3af]">
                <Loader2 size={15} className="animate-spin text-[#E50914]" />
                Loading catalog…
              </div>
            ) : filteredMovies.length === 0 ? (
              <p className="py-8 text-center text-[12px] text-[#6b7280]">No matching titles.</p>
            ) : (
              filteredMovies.slice(0, 80).map((m) => {
                const active = m.id === selectedMovieId;
                const trailerCount = Array.isArray(m.trailers) ? m.trailers.length : 0;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMovie(m)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[12.5px] transition-colors',
                      active
                        ? 'bg-[#E50914]/20 font-semibold text-white ring-1 ring-[#E50914]/50'
                        : 'text-[#d4d4d8] hover:bg-white/[0.06]'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate">{m.title}</p>
                      <p className="text-[10.5px] text-[#8e8e93]">
                        {formatContentType(m.content_type)}
                        {m.release_year ? ` · ${m.release_year}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums text-[#a1a1aa]">
                      {trailerCount} {trailerCount === 1 ? 'vid' : 'vids'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Step 2: Query Builder & Search */}
        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="discover-youtube-query" className="text-[11.5px] font-bold uppercase tracking-wider text-[#9ca3af]">
                2. Prepare &amp; Edit YouTube Search Query
              </label>
              {selectedMovie && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-[#e5e5e7]">
                  <Film size={11} className="text-[#E50914]" />
                  {selectedMovie.title}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DISCOVERY_KEYWORD_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => handlePresetClick(preset.key)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors',
                    keywordPreset === preset.key
                      ? 'border-[#E50914] bg-[#E50914]/20 text-white'
                      : 'border-white/10 bg-[#0b0e10] text-[#a1a1aa] hover:border-white/25 hover:text-white'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch({ append: false });
              }}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                id="discover-youtube-query"
                type="text"
                maxLength={120}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a YouTube trailer query…"
                className="flex-1 rounded-lg border border-white/15 bg-[#0b0e10] px-3.5 py-2.5 text-[13.5px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none"
              />
              <select
                aria-label="Maximum search results"
                value={maxResults}
                onChange={(e) => setMaxResults(Number(e.target.value))}
                className="rounded-lg border border-white/15 bg-[#0b0e10] py-2.5 pl-3 pr-8 text-[13px] text-white"
              >
                {DISCOVERY_MAX_RESULTS_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} results
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!isAdmin || searching || loadingMore || !query.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#E50914] px-5 py-2.5 text-[13.5px] font-bold text-white hover:bg-[#c11119] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {searching ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                Search YouTube
              </button>
            </form>

            {selectedMovie && (
              <p className="text-[11.5px] text-[#8e8e93]">
                New videos added from this search will be attached to{' '}
                <strong className="text-[#e5e5e7]">{selectedMovie.title}</strong> as non-primary records (<code className="text-[#d4d4d8]">is_primary: false</code>).
                Channel names are never used to auto-mark videos Official.
              </p>
            )}
          </div>

          {lastMeta && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-white/[0.08] bg-[#0b0e10] px-3.5 py-2 text-[11.5px] text-[#9ca3af]">
              <span>
                Query: <strong className="text-white">{activeQuery}</strong>
              </span>
              <span>
                {lastMeta.cached ? (
                  <span className="font-semibold text-emerald-300">Served from cache (0 quota units)</span>
                ) : (
                  <>
                    Estimated quota: <strong className="text-sky-300">{lastMeta.quotaUnitsEstimated} units</strong> ({lastMeta.apiCallsMade} API calls)
                  </>
                )}
              </span>
              {Number.isFinite(lastMeta.totalEstimate) && (
                <span>~{lastMeta.totalEstimate.toLocaleString()} YouTube matches</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Results Section */}
      {searchError && (
        <div
          className={cn(
            'flex items-start gap-2.5 rounded-xl border p-4 text-[13px]',
            searchError.code === 'YOUTUBE_QUOTA_EXHAUSTED' || searchError.code === 'YOUTUBE_QUOTA_GUARD'
              ? 'border-amber-500/40 bg-amber-950/35 text-amber-100'
              : 'border-red-500/35 bg-red-950/40 text-red-200'
          )}
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">
              {searchError.code === 'YOUTUBE_QUOTA_EXHAUSTED' || searchError.code === 'YOUTUBE_QUOTA_GUARD'
                ? 'YouTube API quota limit reached'
                : 'YouTube discovery unavailable'}
            </p>
            <p className="mt-0.5 opacity-90">{searchError.message}</p>
          </div>
        </div>
      )}

      {searching ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#111518] py-16 text-[#9ca3af]">
          <Loader2 size={26} className="animate-spin text-[#E50914]" />
          <p className="text-[13px] font-medium">Searching YouTube Data API v3…</p>
        </div>
      ) : hasSearched && results.length === 0 && !searchError ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
          <Film size={28} className="mx-auto text-[#6b7280]" />
          <p className="mt-2 text-[14px] font-semibold text-white">No YouTube videos found</p>
          <p className="mt-1 text-[12.5px] text-[#9ca3af]">
            Try shortening the search query or picking another keyword preset.
          </p>
        </div>
      ) : results.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-bold text-white">
              Discovered Candidates ({results.length})
            </h2>
            {!selectedMovie && (
              <p className="text-[12px] text-amber-300">
                Select a CINEVERSE movie on the left before clicking Add.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {results.map((video) => {
              const dup = findDuplicateTrailer(video, existingIndex);
              const review = assessDiscoveryCandidate(video, selectedMovie?.title || '');
              const statusMeta = STATUS_BADGE[video.suggested_embed_status] || STATUS_BADGE.unverified;
              const duration = formatIsoDuration(video.duration_iso);
              const published = formatPublishDate(video.published_at);
              const hasRegion =
                (video.region_restriction?.blocked?.length || 0) > 0 ||
                (video.region_restriction?.allowed?.length || 0) > 0;

              return (
                <article
                  key={video.video_id}
                  className={cn(
                    'flex flex-col overflow-hidden rounded-xl border bg-[#111518] transition-colors',
                    dup.isDuplicate
                      ? 'border-emerald-500/35'
                      : review.needsReview
                        ? 'border-amber-500/35'
                        : 'border-white/10 hover:border-white/25'
                  )}
                >
                  {/* Thumbnail */}
                  <button
                    type="button"
                    onClick={() => {
                      setSaveError('');
                      setPreviewCandidate(video);
                    }}
                    className="group relative aspect-video w-full overflow-hidden bg-black text-left"
                  >
                    {video.thumbnail_url && (
                      <img
                        src={video.thumbnail_url}
                        alt={video.yt_title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/45">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/80 bg-black/60 text-white transition-transform group-hover:scale-110">
                        <Play size={18} fill="currentColor" />
                      </span>
                    </span>
                    {duration && (
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/85 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                        <Clock size={10} />
                        {duration}
                      </span>
                    )}
                    {dup.isDuplicate && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-950/90 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
                        <CheckCircle2 size={11} />
                        Already in CINEVERSE
                      </span>
                    )}
                  </button>

                  {/* Metadata */}
                  <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                    <div className="space-y-1">
                      <h3 className="line-clamp-2 text-[13.5px] font-bold leading-snug text-white">
                        {video.yt_title}
                      </h3>
                      <p className="text-[12px] text-[#a1a1aa]">
                        {video.channel_title || 'Unknown channel'}
                        {published ? ` · ${published}` : ''}
                      </p>
                      <a
                        href={video.youtube_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[10.5px] text-sky-300 hover:underline"
                      >
                        {video.video_id}
                        <ExternalLink size={10} />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('rounded-full border px-2 py-0.5 text-[10.5px] font-semibold', statusMeta.cls)}>
                        {statusMeta.label}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-[#a1a1aa]">
                        Manual Official review
                      </span>
                      {hasRegion && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                          <Globe size={10} />
                          Region limit
                        </span>
                      )}
                    </div>

                    {dup.isDuplicate && (
                      <p className="rounded-lg border border-emerald-500/25 bg-emerald-950/25 px-2.5 py-1.5 text-[11px] text-emerald-200">
                        Matched by {dup.matchedBy === 'video_id' ? 'video ID' : 'URL'}
                        {dup.existingTrailer?.movie?.title
                          ? ` on "${dup.existingTrailer.movie.title}"`
                          : ''}
                        .
                      </p>
                    )}

                    {!dup.isDuplicate && review.warnings.length > 0 && (
                      <p className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-950/25 px-2.5 py-1.5 text-[11px] text-amber-200">
                        <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                        <span>{review.warnings[0]}</span>
                      </p>
                    )}

                    <div className="mt-auto flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSaveError('');
                          setPreviewCandidate(video);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-[12px] font-semibold text-white hover:bg-white/10"
                      >
                        <Play size={13} />
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={dup.isDuplicate || !selectedMovie || review.isInvalid}
                        onClick={() => {
                          setSaveError('');
                          setPreviewCandidate(video);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E50914] px-3 py-2 text-[12px] font-bold text-white hover:bg-[#c11119] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {dup.isDuplicate ? (
                          'Already Added'
                        ) : (
                          <>
                            <Plus size={13} />
                            Add
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {nextPageToken && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => runSearch({ pageToken: nextPageToken, append: true })}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
              >
                {loadingMore && <Loader2 size={14} className="animate-spin" />}
                Load More Results (~100 quota units)
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/10 bg-[#111518]/60 px-6 py-14 text-center">
          <Compass size={30} className="mx-auto text-[#6b7280]" />
          <p className="mt-2.5 text-[14px] font-semibold text-white">
            {selectedMovie
              ? `Ready to search YouTube for "${selectedMovie.title}"`
              : 'Select a CINEVERSE movie to start discovery'}
          </p>
          <p className="mt-1 text-[12.5px] text-[#9ca3af]">
            Nothing is queried until you click Search YouTube, protecting your daily quota.
          </p>
        </div>
      )}

      {/* Preview & Explicit Approval Modal */}
      {isAdmin && (
        <DiscoverAddTrailerModal
          open={Boolean(previewCandidate)}
          candidate={previewCandidate}
          movie={selectedMovie}
          duplicateInfo={previewDuplicate}
          saving={saving}
          saveError={saveError}
          onConfirmAdd={handleConfirmAddTrailer}
          onClose={() => !saving && setPreviewCandidate(null)}
        />
      )}
    </div>
  );
}
