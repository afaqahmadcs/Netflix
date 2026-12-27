import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ExternalLink,
  Film,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import {
  deleteAdminTitle,
  fetchAdminIndustries,
  fetchAdminTitles,
  updateAdminTitle,
} from '../../services/adminService';
import {
  ROUTES,
  buildAdminMovieEditPath,
  buildMovieDetailsPath,
} from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

const STATUS_BADGE = {
  published: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  draft: 'bg-white/10 text-[#d4d4d8] ring-white/15',
  upcoming: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  archived: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
};

const TYPE_LABEL = {
  movie: 'Movie',
  web_series: 'Web Series',
  tv_show: 'TV Show',
  anime: 'Anime',
  documentary: 'Documentary',
  special: 'Special',
};

const EMBED_DOT = {
  embeddable: 'bg-emerald-400',
  unverified: 'bg-amber-400',
  restricted: 'bg-orange-400',
  unavailable: 'bg-red-400',
};

export default function AdminMoviesPage() {
  const [titles, setTitles] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [titlesRes, indRes] = await Promise.all([
      fetchAdminTitles({
        contentTypes: typeFilter ? [typeFilter] : null,
        status: statusFilter || null,
        industryId: industryFilter || null,
        search,
        limit: 300,
      }),
      fetchAdminIndustries(),
    ]);
    if (titlesRes.error) {
      setError(titlesRes.error.message || 'Failed to load catalog.');
    } else {
      setTitles(titlesRes.data || []);
    }
    if (indRes.data) setIndustries(indRes.data);
    setLoading(false);
  }, [typeFilter, statusFilter, industryFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadData, search ? 260 : 0);
    return () => clearTimeout(t);
  }, [loadData, search]);

  const handleToggleFeatured = async (row) => {
    setBusyId(row.id);
    const { data, error: err } = await updateAdminTitle(row.id, {
      is_featured: !row.is_featured,
    });
    setBusyId(null);
    if (!err && data) {
      setTitles((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, is_featured: data.is_featured } : item))
      );
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Permanently delete "${row.title}" and its linked trailers?`)) return;
    setBusyId(row.id);
    const { error: err } = await deleteAdminTitle(row.id);
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to delete title.');
      return;
    }
    setTitles((prev) => prev.filter((item) => item.id !== row.id));
  };

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#E50914]">
            Catalog Management
          </p>
          <h1 className="mt-0.5 text-[26px] font-bold tracking-tight text-white">
            Movies &amp; Titles{' '}
            <span className="text-[16px] font-medium text-[#9ca3af]">({titles.length})</span>
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-white/10"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <Link
            to={ROUTES.ADMIN_MOVIE_NEW}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white transition-colors hover:bg-[#f6121d]"
          >
            <Plus size={15} />
            Add Title
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#111518] p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or slug…"
            className="w-full rounded-lg border border-white/15 bg-[#0b0e10] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white"
        >
          <option value="">All Content Types</option>
          {Object.entries(TYPE_LABEL).map(([val, label]) => (
            <option key={val} value={val}>{label}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white"
        >
          <option value="">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="upcoming">Upcoming</option>
          <option value="archived">Archived</option>
        </select>

        <select
          value={industryFilter}
          onChange={(e) => setIndustryFilter(e.target.value)}
          className="rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white"
        >
          <option value="">All Industries</option>
          {industries.map((ind) => (
            <option key={ind.id} value={ind.id}>{ind.name}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-950/45 px-4 py-3 text-[13.5px] text-red-300">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111518]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-[13px]">
            <thead className="border-b border-white/[0.08] bg-[#0b0e10] text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Industry</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Trailers</th>
                <th className="px-4 py-3 text-center">Featured</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="px-4 py-3.5">
                      <div className="h-9 animate-pulse rounded-lg bg-white/[0.05]" />
                    </td>
                  </tr>
                ))
              ) : titles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#9ca3af]">
                    <Film size={28} className="mx-auto mb-2 text-[#52525b]" />
                    No matching titles found.
                  </td>
                </tr>
              ) : (
                titles.map((row) => {
                  const rowTrailers = row.trailers || [];
                  const primary = rowTrailers.find((t) => t.is_primary) || rowTrailers[0];
                  const thumb = row.thumbnail_url || row.backdrop_url || primary?.thumbnail_url || null;
                  const busy = busyId === row.id;

                  return (
                    <tr key={row.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-[70px] shrink-0 overflow-hidden rounded bg-[#0a0c0e] ring-1 ring-white/10">
                            {thumb ? (
                              <img src={thumb} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#52525b]">
                                <Film size={14} />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-white max-w-[230px]">{row.title}</p>
                            <p className="truncate text-[11.5px] text-[#71717a] max-w-[230px]">
                              {row.release_year ? `${row.release_year} • ` : ''}{row.slug}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-[#d4d4d8]">
                        {TYPE_LABEL[row.content_type] || row.content_type}
                      </td>

                      <td className="px-4 py-3 text-[#a1a1aa]">
                        {row.industry?.name || '—'}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ring-1',
                            STATUS_BADGE[row.status] || STATUS_BADGE.draft
                          )}
                        >
                          {row.status}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-[#e5e5e7]">
                          <span
                            className={cn(
                              'h-2 w-2 rounded-full',
                              primary ? EMBED_DOT[primary.embed_status] || 'bg-zinc-500' : 'bg-zinc-600'
                            )}
                          />
                          <span className="tabular-nums">{rowTrailers.length}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleFeatured(row)}
                          aria-label="Toggle featured"
                          className={cn(
                            'rounded-md p-1.5 transition-colors',
                            row.is_featured
                              ? 'text-amber-400 hover:bg-amber-500/15'
                              : 'text-[#52525b] hover:bg-white/10 hover:text-white'
                          )}
                        >
                          <Star size={15} fill={row.is_featured ? 'currentColor' : 'none'} />
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={buildMovieDetailsPath(row.slug)}
                            target="_blank"
                            title="Open on storefront"
                            className="rounded-md border border-white/10 p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
                          >
                            <ExternalLink size={14} />
                          </Link>
                          <Link
                            to={buildAdminMovieEditPath(row.id)}
                            title="Edit title & trailers"
                            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-white/15"
                          >
                            <Pencil size={13} />
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(row)}
                            title="Delete title"
                            className="rounded-md border border-red-500/25 p-1.5 text-red-400 hover:bg-red-500/15 disabled:opacity-50"
                          >
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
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
    </div>
  );
}
