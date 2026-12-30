import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Clapperboard,
  Compass,
  ExternalLink,
  Film,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '../components/common';
import { useEngagement } from '../context/EngagementContext';
import { ROUTES } from '../routes/routePaths';
import { cn } from '../utils/formatters';

const NAV_GROUPS = [
  {
    heading: 'Overview',
    items: [
      { label: 'Dashboard', to: ROUTES.ADMIN_DASHBOARD, icon: LayoutDashboard, end: true },
    ],
  },
  {
    heading: 'Catalog',
    items: [
      { label: 'Movies & Titles', to: ROUTES.ADMIN_MOVIES, icon: Film, end: true },
      { label: 'Add New Title', to: ROUTES.ADMIN_MOVIE_NEW, icon: Plus },
      { label: 'Trailers Audit', to: ROUTES.ADMIN_TRAILERS, icon: Clapperboard, end: true },
      { label: 'Discover Trailers', to: ROUTES.ADMIN_TRAILERS_DISCOVER, icon: Compass },
      { label: 'Genres & OTT', to: ROUTES.ADMIN_TAXONOMY, icon: Tag },
    ],
  },
  {
    heading: 'Platform',
    items: [
      { label: 'Users', to: ROUTES.ADMIN_CUSTOMERS, icon: Users },
      { label: 'Settings', to: ROUTES.ADMIN_SETTINGS, icon: Settings, badge: 'Soon' },
    ],
  },
];

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const { user, signOut } = useEngagement();

  const handleSignOut = async () => {
    setSidebarOpen(false);
    await signOut();
    navigate(ROUTES.LOGIN, { replace: true });
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#070B0C]">
      {/* Brand Header */}
      <div className="flex h-[72px] items-center justify-between border-b border-white/[0.06] px-5">
        <Logo to={ROUTES.ADMIN_DASHBOARD} size="sm" showAdminTag />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-[#a1a1aa] hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X size={18} />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav aria-label="Admin navigation" className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="space-y-1.5">
            <p className="px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#71717a]">
              {group.heading}
            </p>
            <div className="space-y-1">
              {group.items.map(({ label, to, icon: Icon, end, badge, inactiveHint }) => (
                <NavLink
                  key={label}
                  to={to}
                  end={end}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center justify-between rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-all duration-150',
                      isActive && !inactiveHint
                        ? 'bg-[#E50914]/15 font-semibold text-white ring-1 ring-[#E50914]/35'
                        : 'text-[#bcbcc2] hover:bg-white/[0.07] hover:text-white'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && !inactiveHint && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full bg-[#E50914]"
                        />
                      )}
                      <span className="flex items-center gap-3">
                        <Icon
                          size={17}
                          className={cn(
                            isActive && !inactiveHint
                              ? 'text-[#E50914]'
                              : 'text-[#8e8e93] transition-colors group-hover:text-white'
                          )}
                        />
                        {label}
                      </span>
                      {badge && (
                        <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9e9ea6]">
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Admin Footer */}
      <div className="space-y-2 border-t border-white/[0.06] p-3">
        <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-3 py-2.5">
          <div className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E50914]/20 text-[#E50914]">
            <ShieldCheck size={16} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-white">
              {user?.email || 'Administrator'}
            </p>
            <p className="text-[10.5px] text-emerald-400">Verified Admin</p>
          </div>
        </div>

        <Link
          to={ROUTES.HOME}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-[#bcbcc2] transition-colors hover:bg-white/[0.07] hover:text-white"
        >
          <ExternalLink size={15} />
          View Storefront
        </Link>

        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-[#bcbcc2] transition-colors hover:bg-red-500/15 hover:text-red-300"
        >
          <LogOut size={15} />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#141414] text-white">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-r border-white/[0.06] lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-[256px] border-r border-white/[0.08]">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Admin Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between gap-3 border-b border-white/[0.06] bg-[#070B0C]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="rounded-lg p-1.5 text-[#d4d4d8] hover:bg-white/10 hover:text-white lg:hidden"
            >
              <Menu size={20} />
            </button>
            <span className="text-[14px] font-semibold tracking-tight text-[#e5e5e7]">
              Admin Studio
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Supabase Live
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to={ROUTES.ADMIN_MOVIE_NEW}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#E50914] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#f6121d]"
            >
              <Plus size={15} strokeWidth={2.5} />
              <span className="hidden sm:inline">Add Title</span>
            </Link>
            <Link
              to={ROUTES.HOME}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-[12.5px] font-medium text-[#e5e5e7] transition-colors hover:border-white/35 hover:text-white"
            >
              <span className="hidden sm:inline">Storefront</span>
              <ExternalLink size={13} />
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
