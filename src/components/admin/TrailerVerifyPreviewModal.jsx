import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '../../utils/formatters';
import { buildYouTubeWatchUrl } from '../../utils/youtube';
import { formatVerifyReason } from '../../utils/youtubeVerify';

const STATUS_BADGE = {
  embeddable: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  unverified: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  restricted: 'border-orange-500/35 bg-orange-500/15 text-orange-300',
  unavailable: 'border-red-500/35 bg-red-500/15 text-red-300',
};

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

  if (!open) return null;

  const canApply =
    Boolean(summary) &&
    summary.dryRun &&
    summary.applicableIds.length > 0 &&
    !loading &&
    !applying;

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
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f1315] text-white shadow-2xl"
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
              Review proposed embed statuses, real YouTube titles, channels, and region warnings
              before applying. Official trailer labels are never set automatically.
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

        {/* Options Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#14191d] px-5 py-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#d4d4d8]">
              <input
                type="checkbox"
                checked={syncThumbnail}
                disabled={loading || applying}
                onChange={(e) => onToggleSyncThumbnail(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#E50914]"
              />
              <span>Fix missing / maxresdefault thumbnails</span>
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
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {[
                  { label: 'Embeddable', value: summary.categories?.embeddable ?? 0, cls: 'text-emerald-300' },
                  { label: 'Restricted', value: summary.categories?.restricted ?? 0, cls: 'text-orange-300' },
                  { label: 'Unavailable', value: summary.categories?.unavailable ?? 0, cls: 'text-red-300' },
                  { label: 'Skipped (<24h)', value: summary.skippedRecent, cls: 'text-[#a1a1aa]' },
                  { label: 'Inconclusive', value: summary.categories?.inconclusive ?? 0, cls: 'text-amber-300' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-[#14191d] px-3 py-2"
                  >
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                      {stat.label}
                    </p>
                    <p className={cn('mt-0.5 text-[20px] font-bold tabular-nums', stat.cls)}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11.5px] text-[#9ca3af]">
                Checked <strong className="text-white">{summary.checked}</strong> trailers ·{' '}
                <strong className="text-white">{summary.statusChanges}</strong> status changes ·{' '}
                <strong className="text-amber-200">{summary.regionWarnings}</strong> region warnings ·{' '}
                <strong className="text-sky-300">{summary.apiCallsMade}</strong> YouTube API{' '}
                {summary.apiCallsMade === 1 ? 'call' : 'calls'}
              </p>

              {!summary.dryRun && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-3.5 py-2.5 text-[12.5px] text-emerald-200">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>
                    Updated <strong>{summary.updated}</strong>{' '}
                    {summary.updated === 1 ? 'trailer' : 'trailers'} in Supabase.
                  </span>
                </div>
              )}

              {summary.results.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center text-[13px] text-[#9ca3af]">
                  No trailers needed verification right now
                  {summary.skippedRecent > 0
                    ? ` (${summary.skippedRecent} checked within the last 24 hours — enable "Force re-check" to check again).`
                    : '.'}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[720px] text-left text-[12.5px]">
                    <thead className="border-b border-white/[0.08] bg-[#14191d] text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                      <tr>
                        <th className="px-3.5 py-2.5">Trailer &amp; YouTube Metadata</th>
                        <th className="px-3.5 py-2.5">Channel</th>
                        <th className="px-3.5 py-2.5">Status Transition</th>
                        <th className="px-3.5 py-2.5">Notes / Warnings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {summary.results.map((row) => {
                        const local = trailerById?.get(row.id);
                        const blocked = row.region_restriction?.blocked || [];
                        const allowed = row.region_restriction?.allowed || [];
                        const hasRegion = blocked.length > 0 || allowed.length > 0;
                        return (
                          <tr key={row.id} className="align-top hover:bg-white/[0.02]">
                            <td className="px-3.5 py-3">
                              <p className="font-semibold text-white">
                                {local?.movie?.title || local?.title || row.youtube_video_id}
                              </p>
                              <p className="mt-0.5 text-[11.5px] text-[#a1a1aa]">
                                YT: {row.yt_title || '—'}
                              </p>
                              <a
                                href={buildYouTubeWatchUrl(row.youtube_video_id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 font-mono text-[10.5px] text-sky-300 hover:underline"
                              >
                                {row.youtube_video_id}
                                <ExternalLink size={10} />
                              </a>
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
                                <StatusPill status={row.next_status} />
                              </div>
                            </td>

                            <td className="px-3.5 py-3 space-y-1">
                              <p className="text-[11.5px] text-[#d4d4d8]">
                                {formatVerifyReason(row.reason)}
                              </p>
                              {hasRegion && (
                                <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-200">
                                  <Globe size={10} />
                                  {blocked.length > 0
                                    ? `Blocked: ${blocked.slice(0, 6).join(', ')}${blocked.length > 6 ? '…' : ''}`
                                    : `Allowed only: ${allowed.slice(0, 6).join(', ')}${allowed.length > 6 ? '…' : ''}`}
                                </span>
                              )}
                              {row.update_error && (
                                <p className="inline-flex items-center gap-1 text-[11px] text-red-300">
                                  <AlertTriangle size={11} />
                                  Update failed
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
              ? `Confirm writing ${summary?.applicableIds?.length || 0} definitive status updates to Supabase.`
              : 'Nothing is written to Supabase until you confirm Apply Approved Changes.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {confirmingApply && summary?.dryRun ? (
              <>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setConfirmingApply(false)}
                  className="rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!canApply}
                  onClick={onApply}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#c11119] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {applying && <Loader2 size={14} className="animate-spin" />}
                  Confirm Apply ({summary.applicableIds.length})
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
                    Apply Approved Changes ({summary.applicableIds.length})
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
