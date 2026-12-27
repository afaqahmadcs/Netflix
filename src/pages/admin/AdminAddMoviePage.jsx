import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TitleForm } from '../../components/admin';
import { createAdminTitle } from '../../services/adminService';
import { ROUTES, buildAdminMovieEditPath } from '../../routes/routePaths';

export default function AdminAddMoviePage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (payload, genreIds) => {
    setError('');
    setSubmitting(true);
    const { data, error: err } = await createAdminTitle(payload, genreIds);
    setSubmitting(false);
    if (err) {
      setError(err.message || 'Failed to create title.');
      return;
    }
    if (data?.id) {
      navigate(buildAdminMovieEditPath(data.id), { replace: true });
    } else {
      navigate(ROUTES.ADMIN_MOVIES, { replace: true });
    }
  };

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to={ROUTES.ADMIN_MOVIES}
            className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#9ca3af] hover:text-white"
          >
            <ArrowLeft size={14} />
            Back to Movies &amp; Titles
          </Link>
          <h1 className="text-[26px] font-bold tracking-tight text-white">Add New Title</h1>
          <p className="text-[13px] text-[#9ca3af]">
            Save the title first, then attach YouTube trailers inside the inline Trailer Manager.
          </p>
        </div>
      </div>

      <TitleForm
        onSubmit={handleCreate}
        submitting={submitting}
        submitLabel="Create Title & Add Trailers"
        errorMessage={error}
      />
    </div>
  );
}
