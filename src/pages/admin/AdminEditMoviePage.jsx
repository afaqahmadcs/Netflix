import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import { TitleForm, TrailerManagerPanel } from '../../components/admin';
import {
  deleteAdminTitle,
  fetchAdminTitleById,
  updateAdminTitle,
} from '../../services/adminService';
import { ROUTES, buildMovieDetailsPath } from '../../routes/routePaths';

export default function AdminEditMoviePage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [titleData, setTitleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTitle = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await fetchAdminTitleById(id);
    if (err || !data) {
      setError(err?.message || 'Title not found.');
    } else {
      setTitleData(data);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadTitle();
  }, [loadTitle]);

  const handleUpdate = async (payload, genreIds) => {
    setSaveError('');
    setSaveSuccess('');
    setSubmitting(true);
    const { data, error: err } = await updateAdminTitle(id, payload, genreIds);
    setSubmitting(false);
    if (err) {
      setSaveError(err.message || 'Failed to update title.');
      return;
    }
    setTitleData((prev) => ({ ...prev, ...data }));
    setSaveSuccess('Title updated successfully.');
    window.setTimeout(() => setSaveSuccess(''), 3500);
  };

  const handleDelete = async () => {
    if (!titleData) return;
    if (!window.confirm(`Permanently delete "${titleData.title}" and all linked trailers?`)) return;
    const { error: err } = await deleteAdminTitle(id);
    if (err) {
      setSaveError(err.message || 'Failed to delete title.');
      return;
    }
    navigate(ROUTES.ADMIN_MOVIES, { replace: true });
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-[#a1a1aa]">
        <Loader2 size={24} className="animate-spin text-[#E50914]" />
      </div>
    );
  }

  if (error || !titleData) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-950/35 p-8 text-center">
        <p className="text-[16px] font-bold text-white">Unable to load title</p>
        <p className="mt-1 text-[13.5px] text-red-300">{error}</p>
        <Link
          to={ROUTES.ADMIN_MOVIES}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-[13px] font-semibold text-white hover:bg-white/20"
        >
          <ArrowLeft size={14} />
          Back to Movies &amp; Titles
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-7 p-4 pb-16 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to={ROUTES.ADMIN_MOVIES}
            className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#9ca3af] hover:text-white"
          >
            <ArrowLeft size={14} />
            Back to Movies &amp; Titles
          </Link>
          <h1 className="text-[26px] font-bold tracking-tight text-white">{titleData.title}</h1>
          <p className="text-[12.5px] text-[#9ca3af]">
            Slug: <code className="text-[#e5e5e7]">{titleData.slug}</code>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to={buildMovieDetailsPath(titleData.slug)}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-white/10"
          >
            <ExternalLink size={14} />
            View Live
          </Link>
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-[13px] font-semibold text-red-300 hover:bg-red-500/20"
          >
            <Trash2 size={14} />
            Delete Title
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-4 py-3 text-[13.5px] font-medium text-emerald-300">
          {saveSuccess}
        </div>
      )}

      <TitleForm
        key={titleData.id}
        initialData={titleData}
        onSubmit={handleUpdate}
        submitting={submitting}
        submitLabel="Save Changes"
        errorMessage={saveError}
      />

      {/* Inline YouTube Trailer Manager Panel */}
      <TrailerManagerPanel
        movieId={titleData.id}
        movieTitle={titleData.title}
        initialTrailers={titleData.trailers || []}
        onChange={(nextTrailers) =>
          setTitleData((prev) => ({ ...prev, trailers: nextTrailers }))
        }
      />
    </div>
  );
}
