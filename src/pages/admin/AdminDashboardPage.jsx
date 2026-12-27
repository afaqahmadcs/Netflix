import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Clock,
  Eye,
  Film,
  ImageOff,
  Layers,
  MessageSquareWarning,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Tags,
  Users,
} from 'lucide-react';
import { Badge, Button, EmptyState } from '../../components/common';
import { StatCard } from '../../components/admin';
import { useEngagement } from '../../context/EngagementContext';
import {
  fetchAdminDashboardMetrics,
  fetchAdminTitles,
  fetchAdminTrailerHistory,
  fetchEmbedStatusBreakdown,
} from '../../services/adminService';
import { buildAdminMovieEditPath, ROUTES } from '../../routes/routePaths';
import { cn, formatContentType } from '../../utils/formatters';

const STATUS_BADGE = {
  published: { variant: 'success', label: 'Published' },
  upcoming: { variant: 'info', label: 'Upcoming' },
  draft: { variant: 'default', label: 'Draft' },
  archived: { variant: 'warning', label: 'Archived' },
};

const EMBED_ROWS = [
  { key: 'embeddable', label: 'Embeddable', bar: 'bg-emerald-500', text: 'text-emerald-300' },
  { key: 'unverified', label: 'Unverified', bar: 'bg-amber-400', text: 'text-amber-300' },
  { key: 'restricted', label: 'Restricted', bar: 'bg-orange-500', text: 'text-orange-300' },
  { key: 'unavailable', label: 'Unavailable', bar: 'bg-[#E50914]', text: 'text-red-300' },
];

export default function AdminDashboardPage() {
  const { user } = useEngagement();
  const [metrics, setMetrics] = useState(null);
  const [embeds, setEmbeds] = useState(null);
  const [titles, setTitles] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [mRes, eRes, tRes, hRes] = await Promise.all([
      fetchAdminDashboardMetrics(),
      fetchEmbedStatusBreakdown(),
      fetchAdminTitles({ limit: 200 }),
      fetchAdminTrailerHistory({ limit: 8 }),
    ]);

    if (mRes.error) {
      setError(mRes.error.message || 'Unable to load dashboard metrics.');
      setLoading(false);
      return;
    }

    setMetrics(mRes.data);
    setEmbeds(eRes.data || { total: 0, active: 0, unverified: 0, embeddable: 0, restricted: 0, unavailable: 0 });
    setTitles(tRes.data || []);
    setHistory(hRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const healthStats = useMemo(() => {
    let missingTrailers = 0;
    let missingArtwork = 0;
    let missingSynopsis = 0;
    let missingGenres = 0;

    for (const item of titles) {
      if (!item.trailers?.length) missingTrailers += 1;
      if (!item.backdrop_url && !item.poster_url) missingArtwork += 1;
      if (!item.synopsis?.trim() && !item.short_description?.trim()) missingSynopsis += 1;
      if (!item.movie_genres?.length) missingGenres += 1;
    }
    return { missingTrailers, missingArtwork, missingSynopsis, missingGenres };
  }, [titles]);

  const typeEntries = useMemo(() => {
    const raw = metrics?.titles_by_type || {};
    return Object.entries(raw)
      .map(([type, count]) => ({ type, label: formatContentType(type), count: Number(count) || 0 }))
      .sort((a, b) => b.count - a.count);
  }, [metrics]);

  const recentTitles = useMemo(() => titles.slice(0, 8), [titles]);
  const totalTitles = Number(metrics?.total_movies) || 0;

  if (loading) {
    return (
      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        <div className="nf-shimmer h-32 rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="nf-shimmer h-28 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="nf-shimmer h-64 rounded-xl" />
          <div className="nf-shimmer h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center p-6">
        <EmptyState
          icon={ShieldAlert}
          title="Unable to load dashboard"
          description={error}
          className="max-w-lg"
          action={
            <Button variant="primary" size="md" className="rounded-full" onClick={loadDashboard}>
              <RefreshCw size={16} />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-8 p-4 pb-16 sm:p-6 lg:p-8">
      {/* Cinematic Overview Banner */}
      <section
        className="relative overflow-hidden rounded-2xl border border-white/[0.08] p-6 sm:p-8"
        style={{
          background:
            'radial-gradient(ellipse 80% 100% at 85% 0%, rgba(229, 9, 20, 0.24) 0%, rgba(19, 26, 29, 0.85) 45%, #141414 100%)',
        }}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e7]">
              Control Center
            </span>
            <h1 className="font-display text-[1.85rem] font-black tracking-tight text-white sm:text-[2.25rem]">
              Dashboard Overview
            </h1>
            <p className="max-w-xl text-[14px] text-[#bcbcc2]">
              Live catalog metrics, trailer embed health, and recent activity for{' '}
              <span className="font-medium text-white">{user?.email || 'Administrator'}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full border-white/20 bg-black/35 px-4"
              onClick={loadDashboard}
            >
              <RefreshCw size={14} />
              Refresh
            </Button>
            <Link to={ROUTES.ADMIN_MOVIE_NEW}>
              <Button variant="primary" size="sm" className="rounded-full px-5">
                <Plus size={15} />
                Add Title
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid (100% Live Supabase Metrics) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total Titles"
          value={totalTitles}
          subtext={`${metrics?.total_genres || 0} genres · ${metrics?.total_industries || 0} industries`}
          icon={Film}
          accent="red"
        />
        <StatCard
          label="Published"
          value={metrics?.published_movies || 0}
          subtext="Visible across Home, Search & Shorts"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          label="Upcoming"
          value={metrics?.upcoming_movies || 0}
          subtext="Scheduled preview titles"
          icon={CalendarClock}
          accent="sky"
        />
        <StatCard
          label="Total Trailers"
          value={metrics?.total_trailers || 0}
          subtext={`${embeds?.active || 0} active YouTube links`}
          icon={Clapperboard}
          accent="slate"
        />
        <StatCard
          label="Unverified Embeds"
          value={embeds?.unverified || 0}
          subtext="Pending browser playback audit"
          icon={AlertTriangle}
          accent="amber"
        />
        <StatCard
          label="Registered Users"
          value={metrics?.total_customers || 0}
          subtext={`${metrics?.pending_reviews || 0} pending review${metrics?.pending_reviews === 1 ? '' : 's'}`}
          icon={Users}
          accent="slate"
        />
      </section>

      {/* Analytics Row: Content Breakdown + Trailer Embed Health */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Titles by Content Type */}
        <div className="rounded-xl border border-white/[0.07] bg-[#181818] p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-bold text-white">Catalog by Content Type</h2>
              <p className="text-[12.5px] text-[#9e9ea6]">Live breakdown from public.movies</p>
            </div>
            <Layers size={18} className="text-[#E50914]" />
          </div>

          <div className="space-y-3.5">
            {typeEntries.length > 0 ? (
              typeEntries.map((item) => {
                const pct = totalTitles ? Math.round((item.count / totalTitles) * 100) : 0;
                return (
                  <div key={item.type} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[#e5e5e7]">{item.label}</span>
                      <span className="tabular-nums text-[#a1a1aa]">
                        <strong className="text-white">{item.count}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#E50914] to-[#ff4d57] transition-all duration-500"
                        style={{ width: `${Math.max(pct, item.count > 0 ? 3 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-[13px] text-[#9e9ea6]">No content records found.</p>
            )}
          </div>
        </div>

        {/* Trailer Embed Health */}
        <div className="rounded-xl border border-white/[0.07] bg-[#181818] p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-bold text-white">Trailer Embed Health</h2>
              <p className="text-[12.5px] text-[#9e9ea6]">
                {embeds?.total || 0} total YouTube trailers tracked
              </p>
            </div>
            <Clapperboard size={18} className="text-amber-400" />
          </div>

          <div className="space-y-3.5">
            {EMBED_ROWS.map((row) => {
              const count = embeds?.[row.key] || 0;
              const pct = embeds?.total ? Math.round((count / embeds.total) * 100) : 0;
              return (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className={cn('font-medium', row.text)}>{row.label}</span>
                    <span className="tabular-nums text-[#a1a1aa]">
                      <strong className="text-white">{count}</strong> ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', row.bar)}
                      style={{ width: `${Math.max(pct, count > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Platform Data Quality Alerts */}
      <section className="rounded-xl border border-white/[0.07] bg-[#181818] p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-[17px] font-bold text-white">Platform Health Checklist</h2>
          <p className="text-[12.5px] text-[#9e9ea6]">
            Calculated live from Supabase titles (helps prioritize Admin cleanup)
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Missing Trailers', count: healthStats.missingTrailers, icon: Clapperboard },
            { label: 'Missing DB Artwork', count: healthStats.missingArtwork, icon: ImageOff },
            { label: 'Missing Genres', count: healthStats.missingGenres, icon: Tags },
            { label: 'Missing Synopsis', count: healthStats.missingSynopsis, icon: MessageSquareWarning },
          ].map(({ label, count, icon: Icon }) => (
            <div
              key={label}
              className={cn(
                'flex items-center justify-between rounded-lg border px-4 py-3.5',
                count > 0
                  ? 'border-amber-500/25 bg-amber-500/[0.06]'
                  : 'border-emerald-500/20 bg-emerald-500/[0.05]'
              )}
            >
              <div className="flex items-center gap-3">
                <Icon
                  size={17}
                  className={count > 0 ? 'text-amber-400' : 'text-emerald-400'}
                />
                <span className="text-[13px] font-medium text-[#e5e5e7]">{label}</span>
              </div>
              <span className="text-[15px] font-bold tabular-nums text-white">{count}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Grid: Recently Updated Titles + Recent Trailer Views */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[1.45fr_1fr]">
        {/* Recently Updated Titles */}
        <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#181818]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div>
              <h2 className="text-[16.5px] font-bold text-white">Recently Updated Titles</h2>
              <p className="text-[12px] text-[#9e9ea6]">Latest edits in catalog</p>
            </div>
            <Link
              to={ROUTES.ADMIN_MOVIES}
              className="text-[12.5px] font-semibold text-[#7dd3fc] hover:underline"
            >
              Manage All
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-[13px]">
              <thead className="bg-black/25 text-[11px] uppercase tracking-wider text-[#8e8e93]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Title</th>
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Trailers</th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {recentTitles.map((item) => {
                  const statusMeta = STATUS_BADGE[item.status] || STATUS_BADGE.draft;
                  const thumb = item.backdrop_url || item.poster_url || item.trailers?.[0]?.thumbnail_url;
                  return (
                    <tr key={item.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-16 shrink-0 overflow-hidden rounded bg-[#242428]">
                            {thumb ? (
                              <img src={thumb} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#71717a]">
                                <Film size={14} />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[200px] truncate font-semibold text-white">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#8e8e93]">
                              {item.industry?.name || '—'} · {item.release_year || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[#d4d4d8]">
                        {formatContentType(item.content_type)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-[#d4d4d8]">
                        {item.trailers?.length || 0}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={buildAdminMovieEditPath(item.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-medium text-[#e5e5e7] transition-colors hover:border-white/40 hover:text-white"
                        >
                          <Pencil size={11} />
                          Edit
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Trailer Activity */}
        <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#181818]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div>
              <h2 className="text-[16.5px] font-bold text-white">Recent Trailer Views</h2>
              <p className="text-[12px] text-[#9e9ea6]">Signed-in member playback log</p>
            </div>
            <Eye size={17} className="text-[#8e8e93]" />
          </div>

          {history.length > 0 ? (
            <ul className="divide-y divide-white/[0.05]">
              {history.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-white">
                      {row.movie?.title || 'Untitled'}
                    </p>
                    <p className="truncate text-[11.5px] text-[#9e9ea6]">
                      {row.profile?.full_name || 'Member'} · {row.trailer?.title || 'Trailer'}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#8e8e93]">
                    <Clock size={11} />
                    {new Date(row.watched_at).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <Eye size={28} className="mb-2.5 text-[#52525b]" />
              <p className="text-[13.5px] font-medium text-[#d4d4d8]">No trailer views recorded yet</p>
              <p className="mt-1 max-w-xs text-[12px] text-[#8e8e93]">
                Signed-in users&apos; trailer playback will appear here automatically.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
