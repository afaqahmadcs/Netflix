import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  ExternalLink,
  Film,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import TrailerVerifyPreviewModal from '../../components/admin/TrailerVerifyPreviewModal';
import { useEngagement } from '../../context/EngagementContext';
import {
  deleteAdminTrailer,
  fetchAdminTrailers,
  fetchEmbedStatusBreakdown,
  updateAdminTrailer,
} from '../../services/adminService';
import { verifyTrailersWithYouTube } from '../../services/youtubeVerifyService';
import {
  YOUTUBE_VERIFY_MAX_BATCH,
  mergeVerifySummaries,
  pruneSelectionToVisible,
  splitIntoVerifyBatches,
} from '../../utils/youtubeVerify';
import { ROUTES, buildAdminMovieEditPath } from '../../routes/routePaths';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
} from '../../utils/youtube';
import { cn, formatTrailerType } from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'unverified', label: 'Unverified', cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300' },
  { value: 'embeddable', label: 'Embeddable', cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' },
  { value: 'restricted', label: 'Restricted', cls: 'border-orange-500/35 bg-orange-500/15 text-orange-300' },
  { value: 'unavailable', label: 'Unavailable', cls: 'border-red-500/35 bg-red-500/15 text-red-300' },
];

export default function AdminTrailersPage() {
  const { isAdmin } = useEngagement();
  const [trailers, setTrailers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [previewTrailer, setPreviewTrailer] = useState(null);

  // Batch YouTube verification state
  const [selectedIds, setSelectedIds] = useState([]);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyMode, setVerifyMode] = useState('unverified');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyProgress, setVerifyProgress] = useState('');
  const [verifyApplying, setVerifyApplying] = useState(false);
  const [verifyError, setVerifyError] = useState(null);
  const [verifySummary, setVerifySummary] = useState(null);
  const [verifyForce, setVerifyForce] = useState(false);
  const [verifySyncThumb, setVerifySyncThumb] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [listRes, sumRes] = await Promise.all([
      fetchAdminTrailers({ embedStatus: statusFilter || null, limit: 400 }),
      fetchEmbedStatusBreakdown(),
    ]);
    if (listRes.error) setError(listRes.error.message || 'Failed to load trailers.');
    else setTrailers(listRes.data || []);
    if (sumRes.data) setSummary(sumRes.data);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trailers;
    return trailers.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.youtube_video_id?.toLowerCase().includes(q) ||
        t.movie?.title?.toLowerCase().includes(q)
    );
  }, [trailers, search]);

  const trailerById = useMemo(() => {
    const map = new Map();
    for (const t of trailers) map.set(t.id, t);
    return map;
  }, [trailers]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleIds = useMemo(
    () => filtered.slice(0, YOUTUBE_VERIFY_MAX_BATCH).map((t) => t.id),
    [filtered]
  );
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));

  // Prune stale selections when filters or search change
  useEffect(() => {
    const filteredIds = filtered.map((t) => t.id);
    setSelectedIds((prev) => {
      const pruned = pruneSelectionToVisible(prev, filteredIds);
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [filtered]);

  const toggleSelectRow = (id) => {
    setError('');
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= YOUTUBE_VERIFY_MAX_BATCH) {
        setError(`You can select up to ${YOUTUBE_VERIFY_MAX_BATCH} trailers per verification batch.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const toggleSelectVisible = () => {
    setError('');
    if (allVisibleSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(visibleIds);
  };

  const runDryRunPreview = useCallback(
    async (mode, { force = verifyForce, syncThumbnail = verifySyncThumb } = {}) => {
      if (!isAdmin) return;
      setVerifyMode(mode);
      setVerifyOpen(true);
      setVerifyLoading(true);
      setVerifyProgress('');
      setVerifyError(null);
      setVerifySummary(null);
      setSuccessMsg('');

      const targetIds =
        mode === 'selected'
          ? selectedIds
          : trailers
              .filter((t) => t.is_active && t.embed_status === 'unverified')
              .map((t) => t.id);

      const batches =
        mode === 'selected'
          ? splitIntoVerifyBatches(targetIds)
          : targetIds.length > 0
            ? splitIntoVerifyBatches(targetIds)
            : [];

      if (mode === 'unverified' && batches.length === 0) {
        setVerifyLoading(false);
        setVerifySummary(mergeVerifySummaries([]));
        return;
      }

      const collected = [];
      for (let i = 0; i < batches.length; i += 1) {
        if (i > 0) {
          setVerifyProgress(
            `Batch ${i + 1} of ${batches.length} — waiting 10s backend cooldown before next dry-run…`
          );
          await new Promise((r) => window.setTimeout(r, 10_500));
        }
        setVerifyProgress(
          batches.length > 1
            ? `Checking batch ${i + 1} of ${batches.length} (${batches[i].length} trailers, dry-run)…`
            : `Checking ${batches[i].length} ${batches[i].length === 1 ? 'trailer' : 'trailers'} in dry-run mode…`
        );

        const res = await verifyTrailersWithYouTube({
          mode: 'selected',
          trailerIds: batches[i],
          dryRun: true,
          force,
          syncThumbnail,
        });

        if (res.error) {
          setVerifyLoading(false);
          setVerifyProgress('');
          setVerifyError(res.error);
          if (collected.length > 0) {
            setVerifySummary(mergeVerifySummaries(collected));
          }
          return;
        }
        collected.push(res.data);
      }

      setVerifyLoading(false);
      setVerifyProgress('');
      setVerifySummary(mergeVerifySummaries(collected));
    },
    [isAdmin, selectedIds, trailers, verifyForce, verifySyncThumb]
  );

  const handleApplyVerifiedUpdates = async ({
    approvedIds = [],
    approvedTransitions = [],
    applyThumbnails = false,
  } = {}) => {
    if (!isAdmin || !verifySummary?.dryRun) return;
    const transitionMap = new Map(
      (Array.isArray(approvedTransitions) ? approvedTransitions : []).map((t) => [t.id, t])
    );
    const idsToApply = (Array.isArray(approvedIds) ? approvedIds : []).filter((id) =>
      transitionMap.has(id)
    );
    if (idsToApply.length === 0) return;

    setVerifyApplying(true);
    setVerifyError(null);

    // Status-only updates via caller JWT + RLS (`updateAdminTrailer`).
    // Explicitly preserves youtube_url, youtube_video_id, movie_id, title, trailer_type,
    // is_active, is_primary, display_order, and never updates thumbnail_url unless
    // separately approved.
    let updatedCount = 0;
    const updatedResults = [];
    const failedIds = [];

    for (const row of verifySummary.results || []) {
      const approved = transitionMap.get(row.id);
      if (!approved) {
        updatedResults.push(row);
        continue;
      }

      const patch = { embed_status: approved.nextStatus };
      const local = trailerById.get(row.id);
      if (
        applyThumbnails &&
        approved.thumbnailUrl &&
        /^https:\/\/(i|i9|img)\.ytimg\.com\//i.test(approved.thumbnailUrl) &&
        (!local?.thumbnail_url || /maxresdefault\.jpg/i.test(local.thumbnail_url))
      ) {
        patch.thumbnail_url = approved.thumbnailUrl;
      }

      const { error: updErr } = await updateAdminTrailer(row.id, patch);
      if (updErr) {
        failedIds.push(row.id);
        updatedResults.push({ ...row, updated: false, update_error: updErr.message || 'update_failed' });
      } else {
        updatedCount += 1;
        updatedResults.push({ ...row, updated: true, update_error: null });
      }
    }

    setVerifyApplying(false);
    setVerifySummary({
      ...verifySummary,
      dryRun: false,
      updated: updatedCount,
      results: updatedResults,
    });
    if (failedIds.length > 0) {
      setVerifyError({
        code: 'PARTIAL_UPDATE_ERROR',
        message: `Updated ${updatedCount} trailers; ${failedIds.length} failed without altering existing embed URLs.`,
      });
    } else {
      setSuccessMsg(
        `Applied status-only updates to ${updatedCount} ${updatedCount === 1 ? 'trailer' : 'trailers'}. Existing YouTube embed links and movie associations were preserved.`
      );
    }
    setSelectedIds([]);
    await loadData();
  };

  const handleStatusChange = async (t, nextStatus) => {
    setBusyId(t.id);
    const { data, error: err } = await updateAdminTrailer(t.id, { embed_status: nextStatus });
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to update embed status.');
      return;
    }
    setTrailers((prev) => prev.map((row) => (row.id === t.id ? { ...row, ...data } : row)));
    fetchEmbedStatusBreakdown().then((r) => r.data && setSummary(r.data));
  };

  const handleToggleActive = async (t) => {
    setBusyId(t.id);
    const { data, error: err } = await updateAdminTrailer(t.id, { is_active: !t.is_active });
    setBusyId(null);
    if (!err && data) {
      setTrailers((prev) => prev.map((row) => (row.id === t.id ? { ...row, is_active: data.is_active } : row)));
    }
  };

  const handleDelete = async (t) => {
    if (!window.confirm(`Delete trailer "${t.title}"?`)) return;
    setBusyId(t.id);
    const { error: err } = await deleteAdminTrailer(t.id);
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to delete trailer.');
      return;
    }
    setTrailers((prev) => prev.filter((row) => row.id !== t.id));
    fetchEmbedStatusBreakdown().then((r) => r.data && setSummary(r.data));
  };

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#E50914]">
            Playback &amp; QA
          </p>
          <h1 className="mt-0.5 text-[26px] font-bold tracking-tight text-white">
            Trailers Audit Queue
          </h1>
          <p className="text-[13px] text-[#9ca3af]">
            Preview YouTube embeds, update verification status, and catch unavailable links across all titles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <Link
                to={ROUTES.ADMIN_TRAILERS_DISCOVER}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3.5 py-2 text-[13px] font-semibold text-sky-200 hover:bg-sky-500/20"
              >
                <Compass size={14} />
                Discover Trailers
              </Link>
              <button
                type="button"
                disabled={selectedIds.length === 0 || verifyLoading || verifyApplying}
                onClick={() => runDryRunPreview('selected')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ShieldCheck size={14} className="text-amber-300" />
                Verify Selected{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
              </button>
              <button
                type="button"
                disabled={verifyLoading || verifyApplying}
                onClick={() => runDryRunPreview('unverified')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-3.5 py-2 text-[13px] font-bold text-white hover:bg-[#c11119] disabled:opacity-50"
              >
                <ShieldCheck size={14} />
                Verify Unverified
              </button>
            </>
          )}
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-white/10"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Total', value: summary.total, cls: 'text-white' },
            { label: 'Embeddable', value: summary.embeddable, cls: 'text-emerald-300' },
            { label: 'Unverified', value: summary.unverified, cls: 'text-amber-300' },
            { label: 'Restricted', value: summary.restricted, cls: 'text-orange-300' },
            { label: 'Unavailable', value: summary.unavailable, cls: 'text-red-300' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-white/10 bg-[#111518] px-4 py-3"
            >
              <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                {item.label}
              </p>
              <p className={cn('mt-1 text-[24px] font-bold tabular-nums', item.cls)}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#111518] p-4 sm:grid-cols-[1.5fr_240px]">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by movie title, trailer title, or YouTube ID…"
            className="w-full rounded-lg border border-white/15 bg-[#0b0e10] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white"
        >
          <option value="">All Embed Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </div>

      {selectedIds.length > 0 && isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-4 py-2 text-[12.5px] text-amber-100">
          <span>
            <strong>{selectedIds.length}</strong>{' '}
            {selectedIds.length === 1 ? 'trailer' : 'trailers'} selected (max{' '}
            {YOUTUBE_VERIFY_MAX_BATCH} per batch).
          </span>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="text-[12px] font-semibold text-amber-200 underline hover:text-white"
          >
            Clear selection
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-4 py-3 text-[13px] text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            aria-label="Dismiss success notice"
            className="text-emerald-200 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-950/45 px-4 py-3 text-[13.5px] text-red-300">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111518]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="border-b border-white/[0.08] bg-[#0b0e10] text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
              <tr>
                {isAdmin && (
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={visibleIds.length === 0}
                      onChange={toggleSelectVisible}
                      aria-label="Select visible trailers (up to 100)"
                      className="h-4 w-4 rounded border-white/25 bg-[#0b0e10] accent-[#E50914]"
                    />
                  </th>
                )}
                <th className="px-4 py-3">Trailer</th>
                <th className="px-4 py-3">Parent Title</th>
                <th className="px-4 py-3">Video ID</th>
                <th className="px-4 py-3">Embed Status</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={isAdmin ? 7 : 6} className="px-4 py-3.5">
                      <div className="h-9 animate-pulse rounded-lg bg-white/[0.05]" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-12 text-center text-[#9ca3af]">
                    <Film size={28} className="mx-auto mb-2 text-[#52525b]" />
                    No matching trailers found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const busy = busyId === t.id;
                  const statusMeta = STATUS_OPTIONS.find((s) => s.value === t.embed_status) || STATUS_OPTIONS[0];
                  return (
                    <tr key={t.id} className="hover:bg-white/[0.03]">
                      {isAdmin && (
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(t.id)}
                            onChange={() => toggleSelectRow(t.id)}
                            aria-label={`Select trailer ${t.title}`}
                            className="h-4 w-4 rounded border-white/25 bg-[#0b0e10] accent-[#E50914]"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setPreviewTrailer(t)}
                            className="group relative h-10 w-[70px] shrink-0 overflow-hidden rounded bg-black ring-1 ring-white/10"
                          >
                            <img
                              src={t.thumbnail_url || buildYouTubeThumbnailUrl(t.youtube_video_id, 'hqdefault')}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-80 group-hover:opacity-100">
                              <Play size={13} fill="currentColor" className="text-white" />
                            </span>
                          </button>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-semibold text-white">
                              <span className="truncate max-w-[200px]">{t.title}</span>
                              {t.is_primary && <Star size={12} fill="currentColor" className="shrink-0 text-[#E50914]" />}
                            </p>
                            <p className="text-[11px] text-[#71717a]">{formatTrailerType(t.trailer_type)}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {t.movie ? (
                          <Link
                            to={buildAdminMovieEditPath(t.movie.id)}
                            className="font-medium text-[#d4d4d8] hover:text-white hover:underline"
                          >
                            {t.movie.title}
                          </Link>
                        ) : (
                          <span className="text-[#71717a]">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <a
                          href={buildYouTubeWatchUrl(t.youtube_video_id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[11.5px] text-[#7dd3fc] hover:bg-white/[0.12]"
                        >
                          {t.youtube_video_id}
                          <ExternalLink size={10} />
                        </a>
                      </td>

                      <td className="px-4 py-3">
                        <select
                          disabled={busy}
                          value={t.embed_status || 'unverified'}
                          onChange={(e) => handleStatusChange(t, e.target.value)}
                          className={cn(
                            'rounded-md border px-2.5 py-1 text-[12px] font-semibold focus:outline-none',
                            statusMeta.cls
                          )}
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value} className="bg-[#121619] text-white">
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleActive(t)}
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition-colors',
                            t.is_active
                              ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30 hover:bg-emerald-500/25'
                              : 'bg-white/10 text-[#a1a1aa] ring-white/15 hover:bg-white/20'
                          )}
                        >
                          {t.is_active ? 'Active' : 'Hidden'}
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewTrailer(t)}
                            title="Preview embed"
                            className="rounded-md border border-white/15 p-1.5 text-white hover:bg-white/10"
                          >
                            <Play size={13} />
                          </button>
                          {t.movie && (
                            <Link
                              to={buildAdminMovieEditPath(t.movie.id)}
                              title="Edit parent title"
                              className="rounded-md border border-white/15 p-1.5 text-[#d4d4d8] hover:bg-white/10 hover:text-white"
                            >
                              <Pencil size={13} />
                            </Link>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(t)}
                            title="Delete trailer"
                            className="rounded-md border border-red-500/25 p-1.5 text-red-400 hover:bg-red-500/15"
                          >
                            {busy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Preview Modal */}
      {previewTrailer && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewTrailer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl overflow-hidden rounded-xl border border-white/15 bg-[#0f1315] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-white">{previewTrailer.title}</p>
                <p className="text-[11.5px] text-[#9ca3af]">{previewTrailer.movie?.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTrailer(null)}
                className="rounded-md p-1 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={buildYouTubeEmbedUrl(previewTrailer.youtube_video_id)}
                title={previewTrailer.title}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-[12.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#9ca3af]">Mark as:</span>
                {STATUS_OPTIONS.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => {
                      handleStatusChange(previewTrailer, s.value);
                      setPreviewTrailer((p) => ({ ...p, embed_status: s.value }));
                    }}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-[11.5px] font-semibold',
                      previewTrailer.embed_status === s.value ? s.cls : 'border-white/15 text-[#d4d4d8] hover:bg-white/10'
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <a
                href={buildYouTubeWatchUrl(previewTrailer.youtube_video_id)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#7dd3fc] hover:underline"
              >
                Open on YouTube <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      )}
      {/* Dry-Run YouTube Verification Preview Modal */}
      {isAdmin && (
        <TrailerVerifyPreviewModal
          open={verifyOpen}
          mode={verifyMode}
          summary={verifySummary}
          loading={verifyLoading}
          progressText={verifyProgress}
          applying={verifyApplying}
          error={verifyError}
          force={verifyForce}
          syncThumbnail={verifySyncThumb}
          trailerById={trailerById}
          onToggleForce={setVerifyForce}
          onToggleSyncThumbnail={setVerifySyncThumb}
          onRerunPreview={() =>
            runDryRunPreview(verifyMode, { force: verifyForce, syncThumbnail: verifySyncThumb })
          }
          onApply={handleApplyVerifiedUpdates}
          onClose={() => !verifyApplying && setVerifyOpen(false)}
        />
      )}
    </div>
  );
}
