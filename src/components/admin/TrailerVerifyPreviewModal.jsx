import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '../../utils/formatters';
import {
  VERIFY_PRESERVATION_NOTICE,
  assessManualReview,
  buildApprovalConfirmationSummary,
  buildDefaultApprovedIds,
  canSafelyApplyRow,
  filterVerifyResults,
  formatVerifyReason,
  hasRegionRestriction,
  isErrorOrInconclusiveRow,
  isUnlistedResult,
  resolvePreservedYouTubeUrl,
} from '../../utils/youtubeVerify';

const STATUS_BADGE = {
  embeddable: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  unverified: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  restricted: 'border-orange-500/35 bg-orange-500/15 text-orange-300',
  unavailable: 'border-red-500/35 bg-red-500/15 text-red-300',
};

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'embeddable', label: 'Embeddable' },
  { key: 'unavailable', label: 'Unavailable' },
  { key: 'region_restricted', label: 'Region Restricted' },
  { key: 'unlisted', label: 'Unlisted' },
  { key: 'manual_review', label: 'Manual Review' },
  { key: 'errors', label: 'API Errors' },
];

function StatusPill({ status }) {
  const safe = STATUS_BADGE[status] ? status : 'unverified';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold capitalize',
        STATUS_BADGE[safe]
      )}
    >
      {safe}
    </span>
  );
}

export default function TrailerVerifyPreviewModal({
  open,
  mode,
  summary,
  loading,
  progressText,
  applying,
  error,
  force,
  syncThumbnail,
  trailerById,
  onToggleForce,
  onToggleSyncThumbnail,
  onRerunPreview,
  onApply,
  onClose,
}) {
  const [confirmingApply, setConfirmingApply] = useState(false);
  const [filterKey, setFilterKey] = useState('all');
  const [approvedIds, setApprovedIds] = useState([]);
  const [applyThumbnailsConfirmed, setApplyThumbnailsConfirmed] = useState(false);

  // Initialize conservative default selection whenever a fresh dry-run preview arrives:
  // excludes unlisted videos, manual-review warnings, and API errors/inconclusive rows.
  useEffect(() => {
    if (!open || !summary?.dryRun) {
      setConfirmingApply(false);
      setApplyThumbnailsConfirmed(false);
      return;
    }
    setFilterKey('all');
    setConfirmingApply(false);
    setApplyThumbnailsConfirmed(false);
    setApprovedIds(buildDefaultApprovedIds(summary.results, trailerById));
  }, [open, summary, trailerById]);

  useEffect(() => {
    if (!open || loading || applying) setConfirmingApply(false);
  }, [open, loading, applying]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !applying) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, applying, onClose]);

  const approvedSet = useMemo(() => new Set(approvedIds), [approvedIds]);

  const filterCounts = useMemo(() => {
    const results = summary?.results || [];
    return {
      all: results.length,
      embeddable: filterVerifyResults(results, 'embeddable', trailerById).length,
      unavailable: filterVerifyResults(results, 'unavailable', trailerById).length,
      region_restricted: filterVerifyResults(results, 'region_restricted', trailerById).length,
      unlisted: filterVerifyResults(results, 'unlisted', trailerById).length,
      manual_review: filterVerifyResults(results, 'manual_review', trailerById).length,
      errors: filterVerifyResults(results, 'errors', trailerById).length,
    };
  }, [summary, trailerById]);

  const filteredRows = useMemo(
    () => filterVerifyResults(summary?.results || [], filterKey, trailerById),
    [summary, filterKey, trailerById]
  );

  const confirmation = useMemo(
    () =>
      buildApprovalConfirmationSummary({
        summary,
        approvedIds,
        trailerById,
        syncThumbnail: Boolean(syncThumbnail && applyThumbnailsConfirmed),
      }),
    [summary, approvedIds, trailerById, syncThumbnail, applyThumbnailsConfirmed]
  );

  const potentialThumbChanges = useMemo(
    () =>
      buildApprovalConfirmationSummary({
        summary,
        approvedIds,
        trailerById,
        syncThumbnail: true,
      }).thumbnailChangeCount,
    [summary, approvedIds, trailerById]
  );

  if (!open) return null;

  const canApply =
    Boolean(summary) &&
    summary.dryRun &&
    confirmation.selectedCount > 0 &&
    !loading &&
    !applying;

  const toggleRow = (id) => {
    setApprovedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectCleanOnly = () => {
    setApprovedIds(buildDefaultApprovedIds(summary?.results || [], trailerById));
  };

  const selectVisibleSafe = () => {
    const idsToAdd = filteredRows.filter((r) => canSafelyApplyRow(r)).map((r) => r.id);
    setApprovedIds((prev) => [...new Set([...prev, ...idsToAdd])]);
  };

  const excludeVisible = () => {
    const dropSet = new Set(filteredRows.map((r) => r.id));
    setApprovedIds((prev) => prev.filter((id) => !dropSet.has(id)));
  };

  const clearAllApproved = () => {
    setApprovedIds([]);
  };

  const handleConfirmApply = () => {
    if (!canApply) return;
    onApply({
      approvedIds: confirmation.approvedTransitions.map((item) => item.id),
      approvedTransitions: confirmation.approvedTransitions,
      applyThumbnails: Boolean(syncThumbnail && applyThumbnailsConfirmed),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="yt-verify-modal-title"
      onClick={() => !applying && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f1315] text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck size={17} className="shrink-0 text-[#E50914]" aria-hidden="true" />
              <h2 id="yt-verify-modal-title" className="text-[17px] font-bold">
                YouTube Verification Preview (Dry Run)
              </h2>
              <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#d4d4d8]">
                {mode === 'selected' ? 'Selected Trailers' : 'Unverified Trailers'}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#9ca3af]">
              {VERIFY_PRESERVATION_NOTICE} Official trailer labels are never set automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onClose}
            aria-label="Close verification preview"
            className="rounded-md p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Preservation Banner */}
        <div className="flex flex-wrap items-center gap-2 border-b border-emerald-500/20 bg-emerald-950/30 px-5 py-2 text-[12px] text-emerald-200">
          <ShieldCheck size={14} className="shrink-0 text-emerald-400" />
          <span className="font-medium">{VERIFY_PRESERVATION_NOTICE}</span>
        </div>

        {/* Options Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#14191d] px-5 py-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#d4d4d8]">
              <input
                type="checkbox"
                checked={syncThumbnail}
                disabled={loading || applying}
                onChange={(e) => {
                  onToggleSyncThumbnail(e.target.checked);
                  setApplyThumbnailsConfirmed(false);
                }}
                className="h-3.5 w-3.5 accent-[#E50914]"
              />
              <span>Preview broken / maxresdefault thumbnail replacements (separate approval)</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#d4d4d8]">
              <input
                type="checkbox"
                checked={force}
                disabled={loading || applying}
                onChange={(e) => onToggleForce(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#E50914]"
              />
              <span>Force re-check (&lt;24h)</span>
            </label>
          </div>

          <button
            type="button"
            disabled={loading || applying}
            onClick={onRerunPreview}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            Re-run Preview
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-[#a1a1aa]">
              <Loader2 size={26} className="animate-spin text-[#E50914]" />
              <p className="text-[13px] font-medium">
                {progressText || 'Checking YouTube Data API v3 in dry-run mode (no database writes)…'}
              </p>
            </div>
          ) : error ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-950/45 p-4 text-[13px] text-red-200">
              <AlertCircle size={17} className="mt-0.5 shrink-0 text-red-400" />
              <div className="space-y-1">
                <p className="font-semibold text-red-100">Verification preview failed</p>
                <p>{error.message}</p>
              </div>
            </div>
          ) : summary ? (
            <div className="space-y-4">
              {/* Status Category Breakdown */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                {[
                  { label: 'Embeddable', value: filterCounts.embeddable, cls: 'text-emerald-300' },
                  { label: 'Unavailable', value: filterCounts.unavailable, cls: 'text-red-300' },
                  { label: 'Unlisted', value: filterCounts.unlisted, cls: 'text-violet-300' },
                  { label: 'Manual Review', value: filterCounts.manual_review, cls: 'text-amber-300' },
                  { label: 'Region Warn', value: filterCounts.region_restricted, cls: 'text-sky-300' },
                  { label: 'Errors / Skip', value: filterCounts.errors + summary.skippedRecent, cls: 'text-[#a1a1aa]' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-[#14191d] px-3 py-2"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                      {stat.label}
                    </p>
                    <p className={cn('mt-0.5 text-[20px] font-bold tabular-nums', stat.cls)}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#9ca3af]">
                <p>
                  Checked <strong className="text-white">{summary.checked}</strong> trailers ·{' '}
                  <strong className="text-white">{confirmation.selectedCount}</strong> approved ·{' '}
                  <strong className="text-amber-200">{confirmation.excludedCount}</strong> excluded ·{' '}
                  <strong className="text-emerald-300">{confirmation.existingUrlsPreservedCount}</strong> existing URLs preserved ·{' '}
                  <strong className="text-sky-300">{summary.apiCallsMade}</strong> YouTube API{' '}
                  {summary.apiCallsMade === 1 ? 'call' : 'calls'}
                </p>

                {summary.dryRun && summary.results.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectCleanOnly}
                      className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                    >
                      Approve Clean Only
                    </button>
                    <button
                      type="button"
                      onClick={selectVisibleSafe}
                      className="rounded border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/10"
                    >
                      Select Visible
                    </button>
                    <button
                      type="button"
                      onClick={excludeVisible}
                      className="rounded border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-[#d4d4d8] hover:bg-white/10"
                    >
                      Exclude Visible
                    </button>
                    <button
                      type="button"
                      onClick={clearAllApproved}
                      className="rounded border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-[#a1a1aa] hover:bg-white/10"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {/* Filter Chips */}
              {summary.results.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter verification results">
                  {FILTER_TABS.map((tab) => {
                    const active = filterKey === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilterKey(tab.key)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors',
                          active
                            ? 'border-[#E50914] bg-[#E50914]/20 text-white'
                            : 'border-white/10 bg-[#14191d] text-[#a1a1aa] hover:border-white/25 hover:text-white'
                        )}
                      >
                        <span>{tab.label}</span>
                        <span className="tabular-nums opacity-80">{filterCounts[tab.key]}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {!summary.dryRun && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-3.5 py-2.5 text-[12.5px] text-emerald-200">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>
                    Updated <strong>{summary.updated}</strong>{' '}
                    {summary.updated === 1 ? 'trailer' : 'trailers'} (status only — existing
                    YouTube embed URLs and movie links preserved).
                  </span>
                </div>
              )}

              {/* Explicit Confirmation Summary Panel */}
              {confirmingApply && summary.dryRun && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-4 text-[12.5px]">
                  <p className="font-bold text-amber-100">Confirm Status-Only Update Summary</p>
                  <p className="mt-0.5 text-[11.5px] text-amber-200/85">
                    {VERIFY_PRESERVATION_NOTICE}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {[
                      { label: 'Selected', value: confirmation.selectedCount, cls: 'text-emerald-300' },
                      { label: 'Excluded', value: confirmation.excludedCount, cls: 'text-[#d4d4d8]' },
                      { label: 'Status Changes', value: confirmation.statusChangeCount, cls: 'text-white' },
                      { label: 'URLs Preserved', value: confirmation.existingUrlsPreservedCount, cls: 'text-emerald-300' },
                      { label: 'Manual Review', value: confirmation.manualReviewCount, cls: 'text-amber-300' },
                      { label: 'Thumbnail Changes', value: confirmation.thumbnailChangeCount, cls: 'text-sky-300' },
                    ].map((item) => (
                      <div key={item.label} className="rounded-lg border border-white/10 bg-[#0f1315] px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                          {item.label}
                        </p>
                        <p className={cn('mt-0.5 text-[18px] font-bold tabular-nums', item.cls)}>
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                  {syncThumbnail && potentialThumbChanges > 0 && (
                    <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-950/30 px-3 py-2 text-[12px] text-sky-200">
                      <input
                        type="checkbox"
                        checked={applyThumbnailsConfirmed}
                        onChange={(e) => setApplyThumbnailsConfirmed(e.target.checked)}
                        className="h-3.5 w-3.5 accent-sky-400"
                      />
                      <span>
                        Separately approve updating <strong>{potentialThumbChanges}</strong>{' '}
                        missing/broken <code>maxresdefault.jpg</code> thumbnails (unchecked = status
                        updates only).
                      </span>
                    </label>
                  )}
                </div>
              )}

              {summary.results.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center text-[13px] text-[#9ca3af]">
                  No trailers needed verification right now
                  {summary.skippedRecent > 0
                    ? ` (${summary.skippedRecent} checked within the last 24 hours — enable "Force re-check" to check again).`
                    : '.'}
                </div>
              ) : filteredRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center text-[13px] text-[#9ca3af]">
                  No trailers match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[820px] text-left text-[12.5px]">
                    <thead className="border-b border-white/[0.08] bg-[#14191d] text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                      <tr>
                        {summary.dryRun && (
                          <th className="w-10 px-3 py-2.5 text-center">Approve</th>
                        )}
                        <th className="px-3.5 py-2.5">Trailer &amp; Existing Embed Link</th>
                        <th className="px-3.5 py-2.5">YouTube Channel</th>
                        <th className="px-3.5 py-2.5">Status Transition</th>
                        <th className="px-3.5 py-2.5">Notes / Manual Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredRows.map((row) => {
                        const local = trailerById?.get(row.id);
                        const review = assessManualReview(row, local);
                        const isErr = isErrorOrInconclusiveRow(row);
                        const safeToApply = canSafelyApplyRow(row);
                        const isApproved = approvedSet.has(row.id);
                        const blocked = row.region_restriction?.blocked || [];
                        const allowed = row.region_restriction?.allowed || [];
                        const hasRegion = hasRegionRestriction(row);
                        const preservedUrl = resolvePreservedYouTubeUrl(row, local);
                        return (
                          <tr
                            key={row.id}
                            className={cn(
                              'align-top hover:bg-white/[0.02]',
                              review.needsReview && 'bg-amber-950/10',
                              !isApproved && summary.dryRun && 'opacity-70'
                            )}
                          >
                            {summary.dryRun && (
                              <td className="px-3 py-3 text-center">
                                <input
                                  type="checkbox"
                                  aria-label={`Approve status update for ${local?.movie?.title || row.youtube_video_id}`}
                                  checked={isApproved}
                                  disabled={!safeToApply || applying}
                                  onChange={() => toggleRow(row.id)}
                                  className="mt-1 h-4 w-4 cursor-pointer accent-[#E50914] disabled:cursor-not-allowed disabled:opacity-35"
                                />
                              </td>
                            )}

                            <td className="px-3.5 py-3">
                              <p className="font-semibold text-white">
                                {local?.movie?.title || local?.title || row.youtube_video_id}
                              </p>
                              <p className="mt-0.5 text-[11.5px] text-[#a1a1aa]">
                                YT: {row.yt_title || '—'}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                {preservedUrl && (
                                  <a
                                    href={preservedUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={preservedUrl}
                                    className="inline-flex items-center gap-1 font-mono text-[10.5px] text-sky-300 hover:underline"
                                  >
                                    {row.youtube_video_id}
                                    <ExternalLink size={10} />
                                  </a>
                                )}
                                <span className="truncate max-w-[260px] text-[10.5px] text-[#71717a]" title={preservedUrl || undefined}>
                                  {preservedUrl || 'No stored URL'}
                                </span>
                              </div>
                            </td>

                            <td className="px-3.5 py-3">
                              <p
                                className="font-medium text-[#e5e5e7]"
                                title={row.channel_id || undefined}
                              >
                                {row.channel_title || '—'}
                              </p>
                              <p className="mt-0.5 text-[10.5px] text-[#71717a]">
                                Manual Official review
                              </p>
                            </td>

                            <td className="px-3.5 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusPill status={row.prev_status} />
                                <ArrowRight size={12} className="text-[#71717a]" />
                                <StatusPill status={isErr ? row.prev_status : row.next_status} />
                              </div>
                              {isUnlistedResult(row) && !isApproved && (
                                <p className="mt-1 text-[10.5px] text-violet-300">
                                  Kept unverified (embed preserved)
                                </p>
                              )}
                              {!isUnlistedResult(row) && review.needsReview && !isApproved && (
                                <p className="mt-1 text-[10.5px] text-amber-300">
                                  Kept unverified (excluded)
                                </p>
                              )}
                            </td>

                            <td className="px-3.5 py-3 space-y-1.5">
                              <p className="text-[11.5px] text-[#d4d4d8]">
                                {formatVerifyReason(row.reason)}
                              </p>
                              {isUnlistedResult(row) && (
                                <span className="inline-flex items-center gap-1 rounded border border-violet-500/35 bg-violet-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-violet-200">
                                  <EyeOff size={10} />
                                  Unlisted — direct embed preserved unless excluded
                                </span>
                              )}
                              {review.needsReview && (
                                <div className="flex flex-wrap gap-1">
                                  {review.reasons
                                    .filter((r) => !r.startsWith('Unlisted video'))
                                    .map((reasonText) => (
                                      <span
                                        key={reasonText}
                                        className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-200"
                                      >
                                        <AlertTriangle size={10} />
                                        {reasonText}
                                      </span>
                                    ))}
                                </div>
                              )}
                              {hasRegion && (
                                <span
                                  title={
                                    blocked.length > 0
                                      ? `Blocked: ${blocked.join(', ')}`
                                      : `Allowed only: ${allowed.join(', ')}`
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-sky-500/35 bg-sky-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-sky-200"
                                >
                                  <Globe size={10} />
                                  {blocked.length > 0
                                    ? `Blocked: ${blocked.slice(0, 6).join(', ')}${blocked.length > 6 ? '…' : ''}`
                                    : `Allowed only: ${allowed.slice(0, 6).join(', ')}${allowed.length > 6 ? '…' : ''}`}
                                </span>
                              )}
                              {(row.update_error || row.api_error) && (
                                <p className="inline-flex items-center gap-1 text-[11px] text-red-300">
                                  <AlertTriangle size={11} />
                                  {row.api_error ? 'API error (kept unchanged)' : 'Update failed'}
                                </p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {summary.invalidIds > 0 && (
                <p className="text-[11.5px] text-amber-300/90">
                  Skipped {summary.invalidIds}{' '}
                  {summary.invalidIds === 1 ? 'row with an invalid' : 'rows with invalid'} YouTube
                  video ID.
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#14191d] px-5 py-3.5">
          <p className="text-[11.5px] text-[#9ca3af]">
            {confirmingApply
              ? `Ready to update status on ${confirmation.selectedCount} selected (${confirmation.excludedCount} excluded, ${confirmation.existingUrlsPreservedCount} URLs preserved, ${confirmation.thumbnailChangeCount} thumbnail changes).`
              : 'Nothing is written to Supabase until you review and confirm Apply Approved Changes.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {confirmingApply && summary?.dryRun ? (
              <>
                <button
                  type="button"
                  autoFocus
                  disabled={applying}
                  onClick={() => setConfirmingApply(false)}
                  className="rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!canApply}
                  onClick={handleConfirmApply}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#c11119] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {applying && <Loader2 size={14} className="animate-spin" />}
                  Confirm Apply ({confirmation.selectedCount})
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={applying}
                  onClick={onClose}
                  className="rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  {summary && !summary.dryRun ? 'Done' : 'Cancel'}
                </button>
                {summary?.dryRun && (
                  <button
                    type="button"
                    disabled={!canApply}
                    onClick={() => setConfirmingApply(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#c11119] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Apply Approved Changes ({confirmation.selectedCount})
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
