import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Film,
  Loader2,
  Pencil,
  Play,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAdminTrailer,
  deleteAdminTrailer,
  updateAdminTrailer,
} from '../../services/adminService';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  isValidYouTubeVideoId,
} from '../../utils/youtube';
import { cn, formatTrailerType } from '../../utils/formatters';

const TRAILER_TYPES = [
  { value: 'official_trailer', label: 'Official Trailer' },
  { value: 'teaser', label: 'Teaser' },
  { value: 'clip', label: 'Clip' },
  { value: 'featurette', label: 'Featurette' },
  { value: 'recap', label: 'Recap' },
];

const EMBED_STATUSES = [
  { value: 'unverified', label: 'Unverified', cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300' },
  { value: 'embeddable', label: 'Embeddable', cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' },
  { value: 'restricted', label: 'Restricted', cls: 'border-orange-500/35 bg-orange-500/15 text-orange-300' },
  { value: 'unavailable', label: 'Unavailable', cls: 'border-red-500/35 bg-red-500/15 text-red-300' },
];

const EMPTY_DRAFT = {
  id: null,
  title: '',
  youtube_input: '',
  trailer_type: 'official_trailer',
  embed_status: 'unverified',
  display_order: 0,
  is_primary: false,
  is_active: true,
};

function resolveVideoId(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  if (isValidYouTubeVideoId(trimmed)) return trimmed;
  return extractYouTubeVideoId(trimmed);
}

/**
 * Inline YouTube Trailer Manager Panel used inside AdminEditMoviePage.
 * Supports add, edit, delete, primary trailer switch, embed_status update, and live preview.
 */
export default function TrailerManagerPanel({ movieId, movieTitle, initialTrailers = [], onChange }) {
  const [trailers, setTrailers] = useState(() =>
    [...initialTrailers].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return (a.display_order || 0) - (b.display_order || 0);
    })
  );
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [previewTrailer, setPreviewTrailer] = useState(null);

  const syncList = (next) => {
    const sorted = [...next].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return (a.display_order || 0) - (b.display_order || 0);
    });
    setTrailers(sorted);
    onChange?.(sorted);
  };

  const openAdd = () => {
    setError('');
    setDraft({
      ...EMPTY_DRAFT,
      title: `${movieTitle || 'Title'} — Official Trailer`,
      display_order: trailers.length,
      is_primary: trailers.length === 0,
    });
    setFormOpen(true);
  };

  const openEdit = (t) => {
    setError('');
    setDraft({
      id: t.id,
      title: t.title || '',
      youtube_input: t.youtube_url || t.youtube_video_id || '',
      trailer_type: t.trailer_type || 'official_trailer',
      embed_status: t.embed_status || 'unverified',
      display_order: t.display_order ?? 0,
      is_primary: Boolean(t.is_primary),
      is_active: t.is_active !== false,
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    const videoId = resolveVideoId(draft.youtube_input);
    if (!videoId) {
      setError('Enter a valid YouTube URL or 11-character video ID.');
      return;
    }
    if (!draft.title.trim()) {
      setError('Trailer title is required.');
      return;
    }

    setSaving(true);
    if (draft.id) {
      const { data, error: err } = await updateAdminTrailer(draft.id, {
        movie_id: movieId,
        title: draft.title.trim(),
        youtube_video_id: videoId,
        trailer_type: draft.trailer_type,
        embed_status: draft.embed_status,
        display_order: Number(draft.display_order) || 0,
        is_primary: draft.is_primary,
        is_active: draft.is_active,
      });
      setSaving(false);
      if (err) {
        setError(err.message || 'Failed to update trailer.');
        return;
      }
      const next = trailers.map((row) => {
        if (row.id === data.id) return data;
        if (data.is_primary) return { ...row, is_primary: false };
        return row;
      });
      syncList(next);
    } else {
      const { data, error: err } = await createAdminTrailer({
        movie_id: movieId,
        title: draft.title.trim(),
        youtube_video_id: videoId,
        trailer_type: draft.trailer_type,
        embed_status: draft.embed_status,
        display_order: Number(draft.display_order) || 0,
        is_primary: draft.is_primary,
        is_active: draft.is_active,
      });
      setSaving(false);
      if (err) {
        setError(err.message || 'Failed to add trailer.');
        return;
      }
      const next = data.is_primary
        ? [...trailers.map((r) => ({ ...r, is_primary: false })), data]
        : [...trailers, data];
      syncList(next);
    }
    setFormOpen(false);
    setDraft(EMPTY_DRAFT);
  };

  const handleSetPrimary = async (t) => {
    if (t.is_primary) return;
    setBusyId(t.id);
    const { data, error: err } = await updateAdminTrailer(t.id, {
      movie_id: movieId,
      is_primary: true,
    });
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to set primary trailer.');
      return;
    }
    syncList(trailers.map((r) => (r.id === data.id ? data : { ...r, is_primary: false })));
  };

  const handleStatusChange = async (t, nextStatus) => {
    setBusyId(t.id);
    const { data, error: err } = await updateAdminTrailer(t.id, {
      embed_status: nextStatus,
    });
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to update embed status.');
      return;
    }
    syncList(trailers.map((r) => (r.id === data.id ? data : r)));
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
    syncList(trailers.filter((r) => r.id !== t.id));
  };

  const draftVideoId = resolveVideoId(draft.youtube_input);

  return (
    <section className="rounded-xl border border-white/10 bg-[#111518] p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#E50914]/15 text-[#E50914]">
            <Film size={18} />
          </span>
          <div>
            <h2 className="text-[17px] font-bold text-white">Trailers Manager ({trailers.length})</h2>
            <p className="text-[12px] text-[#9ca3af]">
              Manage YouTube trailers, primary preview selection, and embed verification status.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#f6121d]"
        >
          <Plus size={15} />
          Add Trailer
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-red-500/35 bg-red-950/40 px-3.5 py-2.5 text-[13px] text-red-300">
          {error}
        </p>
      )}

      {/* Add / Edit Inline Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="mb-6 space-y-4 rounded-xl border border-white/15 bg-[#0b0e10] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-white">
              {draft.id ? 'Edit Trailer' : 'Add YouTube Trailer'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-md p-1 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_200px]">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">
                  YouTube URL or 11-char Video ID
                </label>
                <input
                  type="text"
                  required
                  value={draft.youtube_input}
                  onChange={(e) => setDraft((d) => ({ ...d, youtube_input: e.target.value }))}
                  placeholder="https://www.youtube.com/watch?v=... or bK6ldnjE3Y0"
                  className="w-full rounded-lg border border-white/15 bg-[#121619] px-3 py-2 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none"
                />
                {draft.youtube_input && (
                  <p className={cn('mt-1 text-[11.5px]', draftVideoId ? 'text-emerald-400' : 'text-amber-400')}>
                    {draftVideoId ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 size={12} /> Valid Video ID: <code>{draftVideoId}</code>
                      </span>
                    ) : (
                      'Could not detect a valid 11-character YouTube ID yet.'
                    )}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">
                  Trailer Title
                </label>
                <input
                  type="text"
                  required
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-[#121619] px-3 py-2 text-[13px] text-white focus:border-[#E50914] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Type</label>
                  <select
                    value={draft.trailer_type}
                    onChange={(e) => setDraft((d) => ({ ...d, trailer_type: e.target.value }))}
                    className="w-full rounded-lg border border-white/15 bg-[#121619] px-2.5 py-2 text-[13px] text-white"
                  >
                    {TRAILER_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Embed Status</label>
                  <select
                    value={draft.embed_status}
                    onChange={(e) => setDraft((d) => ({ ...d, embed_status: e.target.value }))}
                    className="w-full rounded-lg border border-white/15 bg-[#121619] px-2.5 py-2 text-[13px] text-white"
                  >
                    {EMBED_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Order</label>
                  <input
                    type="number"
                    min={0}
                    value={draft.display_order}
                    onChange={(e) => setDraft((d) => ({ ...d, display_order: e.target.value }))}
                    className="w-full rounded-lg border border-white/15 bg-[#121619] px-3 py-2 text-[13px] text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-[13px] text-[#e5e5e7]">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.is_primary}
                    onChange={(e) => setDraft((d) => ({ ...d, is_primary: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[#E50914]"
                  />
                  Set as Primary Trailer
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.is_active}
                    onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[#E50914]"
                  />
                  Active
                </label>
              </div>
            </div>

            {/* Live Thumbnail Preview */}
            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-semibold text-[#a1a1aa]">Thumbnail Preview</span>
              <div className="aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-[#14171a]">
                {draftVideoId ? (
                  <img
                    src={buildYouTubeThumbnailUrl(draftVideoId, 'hqdefault')}
                    alt="YouTube preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-[11px] text-[#52525b]">
                    Paste URL to preview
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-white/15 px-4 py-2 text-[13px] font-medium text-[#d4d4d8] hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#f6121d] disabled:opacity-60"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {draft.id ? 'Save Changes' : 'Add Trailer'}
            </button>
          </div>
        </form>
      )}

      {/* Trailers List */}
      {trailers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 py-10 text-center text-[13.5px] text-[#9ca3af]">
          No trailers linked yet. Click <strong>Add Trailer</strong> to attach a YouTube trailer.
        </div>
      ) : (
        <div className="space-y-3">
          {trailers.map((t) => {
            const busy = busyId === t.id;
            const statusMeta = EMBED_STATUSES.find((s) => s.value === t.embed_status) || EMBED_STATUSES[0];
            return (
              <div
                key={t.id}
                className={cn(
                  'flex flex-col gap-4 rounded-xl border bg-[#0c1012] p-3.5 sm:flex-row sm:items-center',
                  t.is_primary ? 'border-[#E50914]/50' : 'border-white/[0.08]'
                )}
              >
                <button
                  type="button"
                  onClick={() => setPreviewTrailer(t)}
                  className="group relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-black sm:w-40"
                >
                  <img
                    src={t.thumbnail_url || buildYouTubeThumbnailUrl(t.youtube_video_id, 'hqdefault')}
                    alt={t.title}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-85 transition-opacity group-hover:opacity-100">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#141414]">
                      <Play size={15} fill="currentColor" />
                    </span>
                  </span>
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[14.5px] font-bold text-white">{t.title}</p>
                    {t.is_primary && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E50914]/20 px-2 py-0.5 text-[10.5px] font-bold text-[#ff6b6b] ring-1 ring-[#E50914]/40">
                        <Star size={10} fill="currentColor" /> Primary
                      </span>
                    )}
                    {!t.is_active && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10.5px] text-[#a1a1aa]">Hidden</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9ca3af]">
                    <span>{formatTrailerType(t.trailer_type)}</span>
                    <span>•</span>
                    <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px] text-[#e5e5e7]">
                      {t.youtube_video_id}
                    </code>
                    <a
                      href={buildYouTubeWatchUrl(t.youtube_video_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#7dd3fc] hover:underline"
                    >
                      YouTube <ExternalLink size={11} />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    disabled={busy}
                    value={t.embed_status || 'unverified'}
                    onChange={(e) => handleStatusChange(t, e.target.value)}
                    aria-label="Embed status"
                    className={cn(
                      'rounded-md border px-2.5 py-1.5 text-[12px] font-semibold focus:outline-none',
                      statusMeta.cls
                    )}
                  >
                    {EMBED_STATUSES.map((s) => (
                      <option key={s.value} value={s.value} className="bg-[#121619] text-white">
                        {s.label}
                      </option>
                    ))}
                  </select>

                  {!t.is_primary && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetPrimary(t)}
                      title="Make primary trailer"
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1.5 text-[12px] font-medium text-[#e5e5e7] hover:bg-white/10 disabled:opacity-50"
                    >
                      <Star size={13} />
                      Primary
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEdit(t)}
                    aria-label="Edit trailer"
                    className="rounded-md border border-white/15 p-1.5 text-[#d4d4d8] hover:bg-white/10 hover:text-white"
                  >
                    <Pencil size={14} />
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(t)}
                    aria-label="Delete trailer"
                    className="rounded-md border border-red-500/25 p-1.5 text-red-400 hover:bg-red-500/15"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
              <p className="truncate text-[14px] font-bold text-white">{previewTrailer.title}</p>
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
          </div>
        </div>
      )}
    </section>
  );
}
