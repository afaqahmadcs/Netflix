import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Film,
  Loader2,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { buildYouTubeEmbedUrl, buildYouTubeWatchUrl } from '../../utils/youtube';
import {
  DISCOVERY_TRAILER_TYPE_OPTIONS,
  assessDiscoveryCandidate,
  buildNewTrailerPayload,
  formatIsoDuration,
  formatPublishDate,
} from '../../utils/youtubeDiscover';

export default function DiscoverAddTrailerModal({
  open,
  candidate,
  movie,
  duplicateInfo,
  saving,
  saveError,
  onConfirmAdd,
  onClose,
}) {
  const [title, setTitle] = useState('');
  const [trailerType, setTrailerType] = useState('clip');
  const [initialStatus, setInitialStatus] = useState('unverified');
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (!open || !candidate) return;
    setTitle(String(candidate.yt_title || '').trim().slice(0, 180));
    setTrailerType('clip'); // Intentionally never auto-selects official_trailer.
    setInitialStatus(
      candidate.suggested_embed_status === 'restricted' || candidate.suggested_embed_status === 'unavailable'
        ? candidate.suggested_embed_status
        : 'unverified'
    );
    setConfirmStep(false);
  }, [open, candidate]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open || !candidate) return null;

  const embedUrl = buildYouTubeEmbedUrl(candidate.video_id);
  const watchUrl = buildYouTubeWatchUrl(candidate.video_id);
  const durationLabel = formatIsoDuration(candidate.duration_iso);
  const publishedLabel = formatPublishDate(candidate.published_at);
  const review = assessDiscoveryCandidate(candidate, movie?.title || '');
  const isDuplicate = Boolean(duplicateInfo?.isDuplicate);

  const built = buildNewTrailerPayload({
    movieId: movie?.id,
    title,
    videoId: candidate.video_id,
    trailerType,
    thumbnailUrl: candidate.thumbnail_url,
    initialEmbedStatus: initialStatus,
  });

  const canProceed = built.ok && !isDuplicate && !review.isInvalid && !saving;

  const handleSubmit = () => {
    if (!canProceed) return;
    onConfirmAdd(built.payload);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="discover-add-modal-title"
      onClick={() => !saving && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f1315] text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2 id="discover-add-modal-title" className="text-[17px] font-bold">
              Preview &amp; Add Discovered Video
            </h2>
            <p className="mt-0.5 text-[12px] text-[#9ca3af]">
              Adds a new trailer record only. Existing trailers, URLs, and primary ordering are never modified.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close video preview"
            className="rounded-md p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* 16:9 Safe YouTube Preview */}
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black">
            {embedUrl ? (
              <iframe
                src={embedUrl}
                title={candidate.yt_title || 'YouTube preview'}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-[13px] text-[#9ca3af]">
                Invalid YouTube video ID — preview unavailable.
              </div>
            )}
          </div>

          {/* Source Metadata */}
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#14191d] px-4 py-3 text-[12.5px]">
            <div className="min-w-0 space-y-1">
              <p className="font-semibold text-white">{candidate.yt_title}</p>
              <p className="text-[#a1a1aa]">
                Channel: <span className="text-[#e5e5e7]">{candidate.channel_title || 'Unknown'}</span>
                {publishedLabel ? ` · Published ${publishedLabel}` : ''}
                {durationLabel ? ` · ${durationLabel}` : ''}
              </p>
              <p className="font-mono text-[11px] text-sky-300">
                {watchUrl || candidate.youtube_url}
              </p>
            </div>
            {watchUrl && (
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/10"
              >
                Open on YouTube <ExternalLink size={12} />
              </a>
            )}
          </div>

          {/* Duplicate Block */}
          {isDuplicate && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/35 p-3.5 text-[12.5px] text-emerald-200">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-semibold">Already in CINEVERSE</p>
                <p className="mt-0.5 text-emerald-200/85">
                  Matched existing trailer by {duplicateInfo.matchedBy === 'video_id' ? 'YouTube video ID' : 'normalized URL'}
                  {duplicateInfo.existingTrailer?.movie?.title
                    ? ` under "${duplicateInfo.existingTrailer.movie.title}"`
                    : ''}
                  . Duplicate insertion is blocked to preserve existing records.
                </p>
              </div>
            </div>
          )}

          {/* Review Warnings */}
          {review.warnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-amber-500/35 bg-amber-950/25 p-3.5 text-[12px] text-amber-200">
              <p className="flex items-center gap-1.5 font-semibold text-amber-100">
                <AlertTriangle size={14} /> Manual review required
              </p>
              <ul className="list-disc space-y-0.5 pl-5 text-amber-200/90">
                {review.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Approval Form */}
          {!isDuplicate && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                  Parent CINEVERSE Movie
                </label>
                <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#14191d] px-3 py-2 text-[13px] font-semibold text-white">
                  <Film size={15} className="shrink-0 text-[#E50914]" />
                  <span className="truncate">{movie?.title || 'No movie selected'}</span>
                  {movie?.release_year && (
                    <span className="text-[11.5px] font-normal text-[#9ca3af]">({movie.release_year})</span>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="discover-trailer-title" className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                  Display Title
                </label>
                <input
                  id="discover-trailer-title"
                  type="text"
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="discover-trailer-type" className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                  Trailer Type (manual)
                </label>
                <select
                  id="discover-trailer-type"
                  value={trailerType}
                  onChange={(e) => setTrailerType(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white focus:border-[#E50914] focus:outline-none"
                >
                  {DISCOVERY_TRAILER_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] text-[#71717a]">
                  Never auto-marked Official from channel name.
                </p>
              </div>

              <div>
                <label htmlFor="discover-embed-status" className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                  Initial Verification Status
                </label>
                <select
                  id="discover-embed-status"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white focus:border-[#E50914] focus:outline-none"
                >
                  <option value="unverified">Unverified (recommended default)</option>
                  <option value="restricted">Restricted</option>
                  <option value="unavailable">Unavailable</option>
                </select>
                <p className="mt-1 text-[10.5px] text-[#71717a]">
                  Added as non-primary (<code className="text-[#a1a1aa]">is_primary: false</code>).
                </p>
              </div>
            </div>
          )}

          {saveError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-950/45 p-3 text-[12.5px] text-red-200">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-red-400" />
              <span>{saveError}</span>
            </div>
          )}

          {confirmStep && built.ok && !isDuplicate && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-3.5 text-[12px] text-amber-100">
              <p className="flex items-center gap-1.5 font-bold">
                <ShieldCheck size={14} className="text-emerald-400" />
                Confirm Insert New Trailer Record
              </p>
              <p className="mt-1 text-amber-200/90">
                Movie: <strong>{movie?.title}</strong> · Type: <strong>{built.payload.trailer_type}</strong> ·
                Status: <strong>{built.payload.embed_status}</strong> · Primary: <strong>No</strong> (existing primary preserved)
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-sky-300">
                URL: {built.payload.youtube_url}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#14191d] px-5 py-3.5">
          <p className="text-[11.5px] text-[#9ca3af]">
            {isDuplicate
              ? 'Already linked — duplicate insertion blocked.'
              : confirmStep
                ? 'Explicit admin confirmation required before saving.'
                : 'Nothing is saved until you confirm insertion.'}
          </p>
          <div className="flex items-center gap-2">
            {confirmStep && !isDuplicate ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmStep(false)}
                  className="rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!canProceed}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#c11119] disabled:opacity-50"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  Confirm Insert
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  Close
                </button>
                {!isDuplicate && (
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={() => setConfirmStep(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#c11119] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Plus size={14} />
                    Add to CINEVERSE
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
