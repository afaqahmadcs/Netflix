import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Globe,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  createAdminGenre,
  createAdminIndustry,
  createAdminOttProvider,
  deleteAdminGenre,
  deleteAdminIndustry,
  deleteAdminOttProvider,
  fetchAdminGenres,
  fetchAdminIndustries,
  fetchAdminOttProviders,
  updateAdminGenre,
  updateAdminIndustry,
  updateAdminOttProvider,
} from '../../services/adminService';
import { cn } from '../../utils/formatters';

const TABS = [
  { id: 'genres', label: 'Genres', icon: Tag },
  { id: 'industries', label: 'Industries', icon: Globe },
  { id: 'ott', label: 'OTT Platforms', icon: Tv },
];

const INPUT_CLS =
  'w-full rounded-lg border border-white/15 bg-[#0b0e10] px-3 py-2 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none';

export default function AdminTaxonomyPage() {
  const [tab, setTab] = useState('genres');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [draft, setDraft] = useState({
    id: null,
    name: '',
    slug: '',
    description: '',
    logo_url: '',
    website_url: '',
    is_active: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const fn =
      tab === 'genres'
        ? fetchAdminGenres
        : tab === 'industries'
          ? fetchAdminIndustries
          : fetchAdminOttProviders;
    const { data, error: err } = await fn();
    if (err) setError(err.message || 'Failed to load items.');
    else setItems(data || []);
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    setFormOpen(false);
    loadData();
  }, [loadData]);

  const openAdd = () => {
    setError('');
    setDraft({
      id: null,
      name: '',
      slug: '',
      description: '',
      logo_url: '',
      website_url: '',
      is_active: true,
    });
    setFormOpen(true);
  };

  const openEdit = (item) => {
    setError('');
    setDraft({
      id: item.id,
      name: item.name || '',
      slug: item.slug || '',
      description: item.description || '',
      logo_url: item.logo_url || '',
      website_url: item.website_url || '',
      is_active: item.is_active !== false,
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    let res;
    if (tab === 'genres') {
      res = draft.id ? await updateAdminGenre(draft.id, draft) : await createAdminGenre(draft);
    } else if (tab === 'industries') {
      res = draft.id ? await updateAdminIndustry(draft.id, draft) : await createAdminIndustry(draft);
    } else {
      res = draft.id ? await updateAdminOttProvider(draft.id, draft) : await createAdminOttProvider(draft);
    }
    setSaving(false);
    if (res.error) {
      setError(res.error.message || 'Failed to save item.');
      return;
    }
    setFormOpen(false);
    loadData();
  };

  const handleToggleActive = async (item) => {
    setBusyId(item.id);
    const fn =
      tab === 'genres'
        ? updateAdminGenre
        : tab === 'industries'
          ? updateAdminIndustry
          : updateAdminOttProvider;
    const { error: err } = await fn(item.id, { is_active: !item.is_active });
    setBusyId(null);
    if (err) setError(err.message || 'Failed to update status.');
    else loadData();
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    setBusyId(item.id);
    const fn =
      tab === 'genres'
        ? deleteAdminGenre
        : tab === 'industries'
          ? deleteAdminIndustry
          : deleteAdminOttProvider;
    const { error: err } = await fn(item.id);
    setBusyId(null);
    if (err) setError(err.message || 'Failed to delete item.');
    else setItems((prev) => prev.filter((r) => r.id !== item.id));
  };

  const labelSingular = tab === 'genres' ? 'Genre' : tab === 'industries' ? 'Industry' : 'OTT Platform';

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#E50914]">
            Catalog Taxonomy
          </p>
          <h1 className="mt-0.5 text-[26px] font-bold tracking-tight text-white">
            Genres, Industries &amp; OTT
          </h1>
          <p className="text-[13px] text-[#9ca3af]">
            Manage categories, regional industries, and streaming availability labels.
          </p>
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
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#f6121d]"
          >
            <Plus size={15} />
            Add {labelSingular}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13.5px] font-semibold transition-colors',
              tab === id
                ? 'bg-[#E50914]/20 text-white ring-1 ring-[#E50914]/45'
                : 'bg-white/[0.04] text-[#a1a1aa] hover:bg-white/[0.09] hover:text-white'
            )}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-950/45 px-4 py-3 text-[13.5px] text-red-300">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* Inline Create / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-white/15 bg-[#111518] p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-white">
              {draft.id ? `Edit ${labelSingular}` : `Add ${labelSingular}`}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded p-1 text-[#a1a1aa] hover:bg-white/10 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Name *</label>
              <input
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Slug (auto if blank)</label>
              <input
                type="text"
                value={draft.slug}
                onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>

          {tab === 'ott' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Website URL</label>
                <input
                  type="url"
                  value={draft.website_url}
                  onChange={(e) => setDraft((d) => ({ ...d, website_url: e.target.value }))}
                  placeholder="https://..."
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Logo URL</label>
                <input
                  type="text"
                  value={draft.logo_url}
                  onChange={(e) => setDraft((d) => ({ ...d, logo_url: e.target.value }))}
                  placeholder="https://... or /assets/..."
                  className={INPUT_CLS}
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[#d4d4d8]">Description</label>
            <input
              type="text"
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="Optional description"
              className={INPUT_CLS}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#e5e5e7]">
              <input
                type="checkbox"
                checked={draft.is_active}
                onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))}
                className="h-4 w-4 rounded accent-[#E50914]"
              />
              Active
            </label>
            <div className="flex gap-2">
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
                className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#f6121d] disabled:opacity-60"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                Save
              </button>
            </div>
          </div>
        </form>
      )}

      {/* List Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111518]">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-white/[0.08] bg-[#0b0e10] text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="hidden px-4 py-3 md:table-cell">Description</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={5} className="px-4 py-3">
                    <div className="h-7 animate-pulse rounded bg-white/[0.05]" />
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-[#9ca3af]">
                  No {tab} found.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const busy = busyId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-semibold text-white">{item.name}</td>
                    <td className="px-4 py-3 font-mono text-[12px] text-[#9ca3af]">{item.slug}</td>
                    <td className="hidden max-w-[260px] truncate px-4 py-3 text-[#a1a1aa] md:table-cell">
                      {item.description || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleActive(item)}
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1',
                          item.is_active
                            ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                            : 'bg-white/10 text-[#a1a1aa] ring-white/15'
                        )}
                      >
                        {item.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEdit(item)}
                          className="rounded-md border border-white/15 p-1.5 text-[#d4d4d8] hover:bg-white/10 hover:text-white"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(item)}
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
  );
}
