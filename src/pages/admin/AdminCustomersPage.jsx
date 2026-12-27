import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Info,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  fetchAdminRoles,
  fetchAdminUserProfiles,
  updateAdminUserProfile,
} from '../../services/adminService';
import { useEngagement } from '../../context/EngagementContext';
import { cn } from '../../utils/formatters';

export default function AdminCustomersPage() {
  const { user } = useEngagement();
  const [profiles, setProfiles] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [profRes, rolesRes] = await Promise.all([
      fetchAdminUserProfiles({ limit: 300 }),
      fetchAdminRoles(),
    ]);
    if (profRes.error) setError(profRes.error.message || 'Failed to load user profiles.');
    else setProfiles(profRes.data || []);
    if (rolesRes.data) setRoles(rolesRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.full_name?.toLowerCase().includes(q) ||
        p.city?.toLowerCase().includes(q) ||
        p.phone?.toLowerCase().includes(q) ||
        p.id?.toLowerCase().includes(q) ||
        p.role?.name?.toLowerCase().includes(q)
    );
  }, [profiles, search]);

  const handleRoleChange = async (profile, nextRoleId) => {
    setError('');
    setBusyId(profile.id);
    const { data, error: err } = await updateAdminUserProfile(
      profile.id,
      { role_id: nextRoleId },
      user?.id
    );
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to update role.');
      return;
    }
    setProfiles((prev) => prev.map((p) => (p.id === profile.id ? data : p)));
  };

  const handleToggleActive = async (profile) => {
    setError('');
    setBusyId(profile.id);
    const { data, error: err } = await updateAdminUserProfile(
      profile.id,
      { is_active: !profile.is_active },
      user?.id
    );
    setBusyId(null);
    if (err) {
      setError(err.message || 'Failed to update account status.');
      return;
    }
    setProfiles((prev) => prev.map((p) => (p.id === profile.id ? data : p)));
  };

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#E50914]">
            Access Control
          </p>
          <h1 className="mt-0.5 text-[26px] font-bold tracking-tight text-white">
            Users &amp; Roles{' '}
            <span className="text-[16px] font-medium text-[#9ca3af]">({profiles.length})</span>
          </h1>
          <p className="text-[13px] text-[#9ca3af]">
            Manage registered viewer profiles, roles, and account status. Self-lockout is protected.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-white/10"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Honest Supabase Schema Note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-950/30 px-4 py-3 text-[12.5px] text-sky-200">
        <Info size={16} className="mt-0.5 shrink-0 text-sky-400" />
        <p>
          Account emails live inside Supabase&apos;s protected <code>auth.users</code> table and are not exposed to frontend clients for security. A future admin-only RPC (<code>get_admin_users()</code>) can display emails safely.
        </p>
      </div>

      {/* Search */}
      <div className="rounded-xl border border-white/10 bg-[#111518] p-4">
        <div className="relative max-w-md">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, city, role, or ID…"
            className="w-full rounded-lg border border-white/15 bg-[#0b0e10] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none"
          />
        </div>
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
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="border-b border-white/[0.08] bg-[#0b0e10] text-[11.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
              <tr>
                <th className="px-4 py-3">User Profile</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-4 py-3.5">
                      <div className="h-8 animate-pulse rounded bg-white/[0.05]" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-[#9ca3af]">
                    <Users size={28} className="mx-auto mb-2 text-[#52525b]" />
                    No matching profiles found.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const isSelf = user?.id === p.id;
                  const busy = busyId === p.id;
                  const isAdminRole = p.role?.name === 'admin';
                  return (
                    <tr key={p.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
                              isAdminRole
                                ? 'bg-[#E50914]/20 text-[#E50914]'
                                : 'bg-white/10 text-[#d4d4d8]'
                            )}
                          >
                            {isAdminRole ? <ShieldCheck size={15} /> : (p.full_name?.[0] || 'U').toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-semibold text-white">
                              <span>{p.full_name || 'Unnamed Viewer'}</span>
                              {isSelf && (
                                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-[10.5px] text-[#71717a]">{p.id.slice(0, 12)}…</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-[#b3b3b3]">
                        <p>{p.phone || '—'}</p>
                        <p className="text-[11.5px] text-[#71717a]">{p.city || ''}</p>
                      </td>

                      <td className="px-4 py-3">
                        <select
                          disabled={busy || isSelf}
                          value={p.role_id}
                          onChange={(e) => handleRoleChange(p, e.target.value)}
                          className="rounded-md border border-white/15 bg-[#0b0e10] px-2.5 py-1 text-[12px] font-semibold capitalize text-white disabled:opacity-55"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => handleToggleActive(p)}
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition-colors disabled:opacity-55',
                            p.is_active
                              ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30 hover:bg-emerald-500/25'
                              : 'bg-red-500/15 text-red-300 ring-red-500/30 hover:bg-red-500/25'
                          )}
                        >
                          {p.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>

                      <td className="px-4 py-3 text-right text-[12px] tabular-nums text-[#9ca3af]">
                        {p.created_at
                          ? new Date(p.created_at).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })
                          : '—'}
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
