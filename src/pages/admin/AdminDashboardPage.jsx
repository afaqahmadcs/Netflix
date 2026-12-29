import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Calendar,
  Clapperboard,
  Clock,
  Film,
  Globe,
  Pencil,
  RefreshCw,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react';
import {
  fetchAdminDashboardMetrics,
  fetchAdminTitles,
  fetchAdminTrailerHistory,
  fetchEmbedStatusBreakdown,
} from '../../services/adminService';
import { fetchActiveVenues, fetchUpcomingEvents } from '../../services/venueService';
import {
  ROUTES,
  buildAdminMovieEditPath,
  buildTheaterDetailsPath,
} from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

const TYPE_META = {
  movie: { label: 'Movies', color: '#E50914' },
  web_series: { label: 'Web Series', color: '#3b82f6' },
  anime: { label: 'Anime', color: '#a855f7' },
  tv_show: { label: 'TV Shows', color: '#14b8a6' },
  documentary: { label: 'Documentaries', color: '#f59e0b' },
  special: { label: 'Specials', color: '#ec4899' },
};

function DonutChart({ segments = [], total = 0 }) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative flex h-[168px] w-[168px] shrink-0 items-center justify-center">
      <div className="pointer-events-none absolute inset-4 rounded-full bg-primary/10 blur-xl" />
      <svg viewBox="0 0 144 144" className="relative h-full w-full -rotate-90">
        <circle
          cx="72"
          cy="72"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="15"
        />
        {total > 0 &&
          segments.map((seg) => {
            const pct = seg.value / total;
            const dash = Math.max(0, pct * circumference);
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={seg.key}
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="15"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
                strokeLinecap="butt"
              />
            );
          })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-[30px] font-black leading-none tabular-nums text-white">
          {total}
        </span>
        <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9ca3af]">
          Titles
        </span>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState(null);
  const [embedStats, setEmbedStats] = useState(null);
  const [publishedTitles, setPublishedTitles] = useState([]);
  const [recentViews, setRecentViews] = useState([]);
  const [venues, setVenues] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const [mRes, eRes, tRes, hRes, vRes, evRes] = await Promise.all([
      fetchAdminDashboardMetrics(),
      fetchEmbedStatusBreakdown(),
      fetchAdminTitles({ status: 'published', limit: 6 }),
      fetchAdminTrailerHistory({ limit: 6 }),
      fetchActiveVenues().catch(() => []),
      fetchUpcomingEvents(10).catch(() => []),
    ]);

    if (mRes.error) {
      setError(mRes.error.message || 'Unable to load dashboard metrics.');
    } else {
      setMetrics(mRes.data);
    }
    if (eRes.data) setEmbedStats(eRes.data);
    if (tRes.data) setPublishedTitles(tRes.data);
    if (hRes.data) setRecentViews(hRes.data);
    setVenues(Array.isArray(vRes) ? vRes : []);
    setEvents(Array.isArray(evRes) ? evRes : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const typeSegments = useMemo(() => {
    const raw = metrics?.titles_by_type || {};
    return Object.entries(raw)
      .filter(([, count]) => Number(count) > 0)
      .map(([key, count]) => ({
        key,
        label: TYPE_META[key]?.label || key,
        color: TYPE_META[key]?.color || '#6b7280',
        value: Number(count),
      }))
      .sort((a, b) => b.value - a.value);
  }, [metrics]);

  const typeTotal = typeSegments.reduce((sum, s) => sum + s.value, 0);

  const venuesByCountry = useMemo(() => {
    const map = new Map();
    for (const v of venues) {
      const code = v.country?.isoCode || 'INTL';
      const name = v.country?.name || 'Global';
      if (!map.has(code)) {
        map.set(code, { code, name, venues: 0, halls: 0, seats: 0, sampleSlug: v.slug });
      }
      const entry = map.get(code);
      entry.venues += 1;
      entry.halls += v.hallCount || 0;
      entry.seats += v.totalCapacity || 0;
    }
    return [...map.values()].sort((a, b) => b.seats - a.seats);
  }, [venues]);

  const totalSeats = useMemo(
    () => venues.reduce((sum, v) => sum + (v.totalCapacity || 0), 0),
    [venues]
  );
  const totalHalls = useMemo(
    () => venues.reduce((sum, v) => sum + (v.hallCount || 0), 0),
    [venues]
  );

  const healthItems = useMemo(() => {
    if (!embedStats) return [];
    return [
      { key: 'embeddable', label: 'Embeddable', value: embedStats.embeddable || 0, color: '#10b981', text: 'text-emerald-400' },
      { key: 'unverified', label: 'Unverified', value: embedStats.unverified || 0, color: '#f59e0b', text: 'text-amber-400' },
      { key: 'restricted', label: 'Restricted', value: embedStats.restricted || 0, color: '#f97316', text: 'text-orange-400' },
      { key: 'unavailable', label: 'Unavailable', value: embedStats.unavailable || 0, color: '#ef4444', text: 'text-red-400' },
    ];
  }, [embedStats]);

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  if (loading) {
    return (
      <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
        <div className="h-36 w-full animate-pulse rounded-[22px] bg-white/[0.05]" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/[0.05]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-2xl bg-white/[0.05]" />
          <div className="h-72 animate-pulse rounded-2xl bg-white/[0.05]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-red-500/30 bg-[#121417] p-8 text-center">
          <AlertCircle size={32} className="mx-auto text-red-400" />
          <h2 className="mt-3 text-[18px] font-bold text-white">Couldn&apos;t load dashboard</h2>
          <p className="mt-1 text-[13.5px] text-[#a1a1aa]">{error}</p>
          <button
            type="button"
            onClick={loadAll}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#E50914] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#f6121d]"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Published Titles',
      value: metrics?.published_movies ?? 0,
      hint: `${metrics?.total_genres ?? 0} genres · ${metrics?.total_industries ?? 0} industries`,
      icon: Film,
      glow: 'from-[#E50914]/20 to-transparent',
      accent: 'text-[#E50914] bg-[#E50914]/15',
      to: ROUTES.ADMIN_MOVIES,
    },
    {
      label: 'Active Trailers',
      value: embedStats?.active ?? 0,
      hint: `${metrics?.total_trailers ?? 0} total YouTube links`,
      icon: Clapperboard,
      glow: 'from-emerald-500/20 to-transparent',
      accent: 'text-emerald-400 bg-emerald-500/15',
      to: ROUTES.ADMIN_TRAILERS,
    },
    {
      label: 'Global Venues',
      value: venues.length,
      hint: `${totalHalls} halls · ${totalSeats.toLocaleString()} seats`,
      icon: Building2,
      glow: 'from-amber-500/20 to-transparent',
      accent: 'text-amber-300 bg-amber-500/15',
      to: ROUTES.THEATERS,
    },
    {
      label: 'Registered Users',
      value: metrics?.total_customers ?? 0,
      hint: `${events.length} live events · ${metrics?.pending_reviews ?? 0} reviews`,
      icon: Users,
      glow: 'from-sky-500/20 to-transparent',
      accent: 'text-sky-400 bg-sky-500/15',
      to: ROUTES.ADMIN_CUSTOMERS,
    },
  ];

  const quickActions = [
    { label: 'Manage Titles', sub: 'Edit & publish', to: ROUTES.ADMIN_MOVIES, icon: Film },
    { label: 'Audit Trailers', sub: 'Embed health', to: ROUTES.ADMIN_TRAILERS, icon: Clapperboard },
    { label: 'Global Theaters', sub: '3D auditoriums', to: ROUTES.THEATERS, icon: Globe },
    { label: 'Live Events', sub: 'Premieres hub', to: `${ROUTES.THEATERS}#events`, icon: Calendar },
    { label: 'Genres & OTT', sub: 'Taxonomies', to: ROUTES.ADMIN_TAXONOMY, icon: Tag },
    { label: 'Manage Users', sub: 'Roles & status', to: ROUTES.ADMIN_CUSTOMERS, icon: Users },
  ];

  return (
    <div className="space-y-6 p-4 pb-16 sm:p-6 lg:p-8">
      {/* Luxury Command Center Hero */}
      <div className="relative overflow-hidden rounded-[22px] border border-white/[0.09] bg-gradient-to-br from-[#2b0c12] via-[#131317] to-[#0e1015] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)] sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-12 h-52 w-52 rounded-full bg-[#E50914]/15 blur-3xl" />

        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
              <Sparkles size={12} />
              {todayLabel}
            </p>
            <h1 className="mt-1 font-display text-[28px] font-black tracking-tight text-white sm:text-[36px]">
              Studio Command Center
            </h1>
            <p className="mt-1 max-w-xl text-[13.5px] text-[#c4c4ca]">
              Live snapshot of your streaming catalog, YouTube trailer health, global 3D cinema
              network, and upcoming live events.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={ROUTES.THEATERS}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/15 px-4 text-[12.5px] font-bold text-amber-200 transition hover:bg-amber-500/25"
            >
              <Globe size={13} />
              View Theaters
            </Link>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 text-[12.5px] font-semibold text-white backdrop-blur-md transition hover:bg-white/[0.12]"
            >
              <RefreshCw size={13} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Gradient KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
        {kpis.map(({ label, value, hint, icon: Icon, glow, accent, to }) => (
          <Link
            key={label}
            to={to}
            className="group relative overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#111316] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/25 hover:bg-[#15181d] sm:p-5"
          >
            <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b opacity-60', glow)} />
            <div className="relative flex items-start justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#a1a1aa]">{label}</span>
              <span className={cn('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', accent)}>
                <Icon size={16} />
              </span>
            </div>
            <div className="relative mt-3">
              <p className="font-display text-[32px] font-black leading-none tracking-tight tabular-nums text-white sm:text-[36px]">
                {value}
              </p>
              <p className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-[#8e8e93]">
                <span className="truncate">{hint}</span>
                <ArrowUpRight size={13} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              </p>
            </div>
          </Link>
        ))}
      </div>

      {/* Bento Analytics Row: Donut Breakdown + Global Cinema Network */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Catalog Breakdown Donut */}
        <section className="rounded-[20px] border border-white/[0.08] bg-[#111316] p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-[16.5px] font-bold text-white">Catalog Breakdown</h2>
              <p className="text-[12px] text-[#71717a]">Movies, series, anime, shows &amp; docs</p>
            </div>
            <Link to={ROUTES.ADMIN_MOVIES} className="text-[12px] font-semibold text-[#7dd3fc] hover:underline">
              View all
            </Link>
          </div>

          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <DonutChart segments={typeSegments} total={typeTotal} />
            <div className="w-full flex-1 space-y-3">
              {typeSegments.map((seg) => {
                const pct = typeTotal > 0 ? Math.round((seg.value / typeTotal) * 100) : 0;
                return (
                  <div key={seg.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="flex items-center gap-2 text-[#e5e5e7]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: seg.color }}
                        />
                        {seg.label}
                      </span>
                      <span className="tabular-nums text-[#a1a1aa]">
                        <strong className="font-bold text-white">{seg.value}</strong> · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: seg.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Global Cinema Network by Country */}
        <section className="rounded-[20px] border border-white/[0.08] bg-[#111316] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-[16.5px] font-bold text-white">Global Cinema Network</h2>
              <p className="text-[12px] text-[#71717a]">
                {venues.length} active venues · {venuesByCountry.length} countries
              </p>
            </div>
            <Link to={ROUTES.THEATERS} className="text-[12px] font-semibold text-amber-300 hover:underline">
              Open directory
            </Link>
          </div>

          {venuesByCountry.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#71717a]">
              No active cinemas found in Supabase.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {venuesByCountry.map((c) => {
                const sharePct = totalSeats > 0 ? Math.round((c.seats / totalSeats) * 100) : 0;
                return (
                  <Link
                    key={c.code}
                    to={buildTheaterDetailsPath(c.sampleSlug)}
                    className="group rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5 transition-colors hover:border-amber-400/35 hover:bg-amber-500/[0.06]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[13px] font-bold text-white">
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-200">
                          {c.code}
                        </span>
                        {c.name}
                      </span>
                      <ArrowUpRight size={13} className="text-[#71717a] group-hover:text-amber-200" />
                    </div>
                    <p className="mt-1.5 text-[11.5px] tabular-nums text-[#a1a1aa]">
                      {c.venues} {c.venues === 1 ? 'venue' : 'venues'} · {c.halls} halls ·{' '}
                      <strong className="text-[#e5e5e7]">{c.seats}</strong> seats
                    </p>
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${Math.max(8, sharePct)}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Trailer Health + 6 Quick Command Shortcuts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
        <section className="rounded-[20px] border border-white/[0.08] bg-[#111316] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-[16.5px] font-bold text-white">Trailer Health</h2>
              <p className="text-[12px] text-[#71717a]">
                {embedStats?.total ?? 0} total YouTube trailer links
              </p>
            </div>
            <Link to={ROUTES.ADMIN_TRAILERS} className="text-[12px] font-semibold text-[#7dd3fc] hover:underline">
              Audit queue
            </Link>
          </div>

          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            {(embedStats?.total || 0) > 0 &&
              healthItems.map((h) => {
                const pct = (h.value / embedStats.total) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={h.key}
                    style={{ width: `${pct}%`, backgroundColor: h.color }}
                    title={`${h.label}: ${h.value}`}
                  />
                );
              })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {healthItems.map((h) => (
              <div key={h.key} className="rounded-xl border border-white/[0.05] bg-white/[0.025] px-3 py-2.5">
                <p className="text-[11px] font-medium text-[#9ca3af]">{h.label}</p>
                <p className={cn('mt-0.5 text-[20px] font-black tabular-nums', h.text)}>{h.value}</p>
              </div>
            ))}
          </div>

          {(embedStats?.unverified || 0) + (embedStats?.unavailable || 0) > 0 && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.07] px-3.5 py-2.5 text-[12px] text-amber-100/90">
              <AlertTriangle size={14} className="shrink-0 text-amber-300" />
              <span>
                <strong>{(embedStats?.unverified || 0) + (embedStats?.unavailable || 0)}</strong>{' '}
                trailer(s) need embed verification before production launch.
              </span>
            </div>
          )}
        </section>

        <section className="rounded-[20px] border border-white/[0.08] bg-[#111316] p-5 sm:p-6">
          <h2 className="mb-4 text-[16.5px] font-bold text-white">Quick Commands</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {quickActions.map(({ label, sub, to, icon: Icon }) => (
              <Link
                key={label}
                to={to}
                className="group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 transition-all hover:border-white/20 hover:bg-white/[0.07]"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E50914]/15 text-[#E50914] transition-transform group-hover:scale-105">
                  <Icon size={15} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-bold text-white">{label}</p>
                  <p className="truncate text-[11px] text-[#71717a]">{sub}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Row: Live Titles & Recent Viewer Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="rounded-[20px] border border-white/[0.08] bg-[#111316] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-[16.5px] font-bold text-white">Live Titles</h2>
              <p className="text-[12px] text-[#71717a]">Recently updated published titles</p>
            </div>
            <Link to={ROUTES.ADMIN_MOVIES} className="text-[12px] font-semibold text-[#7dd3fc] hover:underline">
              Manage all
            </Link>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {publishedTitles.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#71717a]">No published titles yet.</p>
            ) : (
              publishedTitles.map((item) => {
                const trs = item.trailers || [];
                const primary = trs.find((t) => t.is_primary) || trs[0];
                const thumb = item.thumbnail_url || item.backdrop_url || primary?.thumbnail_url || null;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-10 w-[72px] shrink-0 overflow-hidden rounded-md bg-black ring-1 ring-white/10">
                        {thumb ? (
                          <img src={thumb} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#52525b]">
                            <Film size={14} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-white">{item.title}</p>
                        <p className="truncate text-[11.5px] text-[#71717a]">
                          {TYPE_META[item.content_type]?.label || item.content_type}
                          {item.release_year ? ` · ${item.release_year}` : ''} · {trs.length}{' '}
                          {trs.length === 1 ? 'trailer' : 'trailers'}
                        </p>
                      </div>
                    </div>

                    <Link
                      to={buildAdminMovieEditPath(item.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[12px] font-medium text-[#e5e5e7] hover:bg-white/12 hover:text-white"
                    >
                      <Pencil size={12} />
                      Edit
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-[20px] border border-white/[0.08] bg-[#111316] p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-[16.5px] font-bold text-white">Recent Trailer Views</h2>
            <p className="text-[12px] text-[#71717a]">Latest signed-in member activity</p>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {recentViews.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#71717a]">
                No trailer views recorded yet.
              </p>
            ) : (
              recentViews.map((v) => (
                <div key={v.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-white">
                      {v.movie?.title || 'Title'}
                    </p>
                    <p className="truncate text-[11.5px] text-[#71717a]">
                      {v.profile?.full_name || 'Viewer'}
                      {v.trailer?.title ? ` · ${v.trailer.title}` : ''}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] tabular-nums text-[#71717a]">
                    <Clock size={11} />
                    {v.watched_at
                      ? new Date(v.watched_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })
                      : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
