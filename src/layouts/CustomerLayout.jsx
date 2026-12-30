import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Compass,
  ExternalLink,
  Film,
  Globe,
  HelpCircle,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Search,
  Smile,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { Logo } from '../components/common';
import { MobileBottomNav } from '../components/customer';
import { AiChatWidget } from '../components/ai';
import ProfileAvatar from '../components/customer/ProfileAvatar';
import { useEngagement } from '../context/EngagementContext';
import { supabase } from '../lib/supabaseClient';
import { ROUTES } from '../routes/routePaths';
import { cn } from '../utils/formatters';
import {
  clearSelectedProfile,
  getActiveProfileObject,
  getProfiles,
  setSelectedProfile,
} from '../utils/profileSelection';

const PRIMARY_NAV = [
  { label: 'Home', to: ROUTES.HOME },
  { label: 'Movies', to: `${ROUTES.MOVIES}?type=movie` },
  { label: 'Shows', to: `${ROUTES.MOVIES}?type=web_series` },
  { label: 'Anime', to: `${ROUTES.MOVIES}?type=anime` },
  { label: 'Theaters', to: ROUTES.THEATERS },
  { label: 'My Bookings', to: ROUTES.MY_BOOKINGS },
  { label: 'My Netflix', to: ROUTES.MY_NETFLIX },
];

const MORE_ITEMS = [
  { label: 'Documentaries', to: `${ROUTES.MOVIES}?type=documentary`, icon: Film },
  { label: 'International', to: `${ROUTES.MOVIES}?international=1`, icon: Globe },
  { label: 'Explore All Titles', to: ROUTES.MOVIES, icon: Compass },
];

const ALERTS = [
  {
    title: 'Discovery Catalog Live',
    detail: 'Explore movies, web series, anime, documentaries & international titles.',
    to: ROUTES.MOVIES,
  },
  {
    title: 'YouTube Trailers Only',
    detail: 'Watch official and submitted YouTube trailers directly inside Netflix.',
    to: `${ROUTES.MOVIES}?type=movie`,
  },
];

export default function CustomerLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const searchInputRef = useRef(null);
  const moreRef = useRef(null);
  const rightZoneRef = useRef(null);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, showToast } = useEngagement();
  const userId = user?.id || '';
  const [profiles, setProfiles] = useState(() => getProfiles(userId));
  const [activeProfile, setActiveProfile] = useState(() => getActiveProfileObject(userId));

  useEffect(() => {
    const syncProfiles = () => {
      setProfiles(getProfiles(userId));
      setActiveProfile(getActiveProfileObject(userId));
    };
    syncProfiles();
    window.addEventListener('netflix:profiles-updated', syncProfiles);
    return () => window.removeEventListener('netflix:profiles-updated', syncProfiles);
  }, [userId]);

  const isNavActive = (to) => {
    if (to === ROUTES.HOME) return pathname === ROUTES.HOME;
    if (to === ROUTES.THEATERS) return pathname === ROUTES.THEATERS || pathname.startsWith('/theaters/');
    if (to === ROUTES.MY_BOOKINGS) return pathname === ROUTES.MY_BOOKINGS || pathname.startsWith('/bookings/');
    if (to === ROUTES.MY_NETFLIX) return pathname === ROUTES.MY_NETFLIX;
    if (to.includes('?')) {
      const [targetPath, targetQuery] = to.split('?');
      return pathname === targetPath && search === `?${targetQuery}`;
    }
    return pathname === to && !search;
  };

  const isMoreActive =
    pathname === ROUTES.MOVIES &&
    (search === '' || search.includes('documentary') || search.includes('international=1'));

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    setMoreOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    const closeMenus = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
      if (rightZoneRef.current && !rightZoneRef.current.contains(e.target)) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', closeMenus);
    return () => document.removeEventListener('mousedown', closeMenus);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchOpen(false);
    navigate(trimmed ? `${ROUTES.MOVIES}?q=${encodeURIComponent(trimmed)}` : ROUTES.MOVIES);
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    clearSelectedProfile();
    setProfileOpen(false);
    showToast('Signed out of Netflix.');
  };

  const isMobileDetailPage = /^\/(movies|theaters)\/[^/]+$/.test(pathname);
  const mobilePageTitle =
    pathname === ROUTES.HOME
      ? 'Home'
      : pathname.startsWith(ROUTES.THEATERS)
        ? 'Theaters'
        : pathname.startsWith(ROUTES.MY_BOOKINGS) || pathname.startsWith('/bookings/')
          ? 'My Bookings'
          : pathname === ROUTES.MY_NETFLIX
        ? activeProfile?.name || 'My List'
        : pathname === ROUTES.SEARCH
          ? 'Search'
          : search.includes('type=web_series')
            ? 'Shows'
            : search.includes('type=anime')
              ? 'Anime'
              : search.includes('type=movie')
                ? 'Movies'
                : 'Explore';

  return (
    <div className="flex min-h-screen w-full max-w-[100vw] flex-col bg-[#141414] text-on-surface overflow-x-clip">
      {/* Dynamic Header: hidden on mobile Title Details (Image 3 uses its own pure back bar!) */}
      <header
        className={cn(
          'sticky top-0 z-50 w-full transition-all duration-300 ease-out print:hidden',
          isMobileDetailPage && 'hidden md:block',
          isScrolled
            ? 'border-b border-white/[0.06] bg-[#070B0C]/95 shadow-[0_8px_30px_rgba(0,0,0,0.55)] backdrop-blur-md'
            : 'border-b border-transparent bg-gradient-to-b from-[#070B0C]/85 via-[#070B0C]/35 to-transparent'
        )}
      >
        <div className="flex h-[62px] w-full items-center justify-between gap-2 px-4 sm:h-[76px] sm:gap-4 sm:px-[3.5%] lg:h-[80px]">
          {/* Left Cluster: Mobile (Logo + Page Name — NO hamburger 3-bars!) | Desktop (Logo + Pill Nav) */}
          <div className="flex items-center gap-2.5 lg:gap-7">
            <Logo to={ROUTES.HOME} size="md" variant="horizontal" className="hidden lg:inline-flex" />
            <div className="flex items-center gap-2.5 lg:hidden">
              <Logo to={ROUTES.HOME} size="md" variant="compact" />
              <span className="text-[20px] font-bold tracking-tight text-white">
                {mobilePageTitle}
              </span>
            </div>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {PRIMARY_NAV.map((item) => {
                const active = isNavActive(item.to);
                return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    className={cn(
                      'rounded-full px-4 py-1.5 text-[14px] whitespace-nowrap transition-all duration-150',
                      active
                        ? 'bg-[#2c2c2f] font-semibold text-white'
                        : 'font-medium text-[#d4d4d8] hover:text-white'
                    )}
                  >
                    {item.label}
                  </NavLink>
                );
              })}

              {/* More ▾ Dropdown */}
              <div ref={moreRef} className="relative">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  onClick={() => setMoreOpen((prev) => !prev)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-[14px] whitespace-nowrap transition-all duration-150',
                    moreOpen || isMoreActive
                      ? 'bg-[#2c2c2f] font-semibold text-white'
                      : 'font-medium text-[#d4d4d8] hover:text-white'
                  )}
                >
                  More
                  <ChevronDown
                    size={14}
                    className={cn('transition-transform duration-150', moreOpen && 'rotate-180')}
                  />
                </button>

                {moreOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-12 z-50 w-56 rounded-xl border border-white/10 bg-[#1b1b1d]/95 p-1.5 shadow-[0_20px_48px_rgba(0,0,0,0.88)] backdrop-blur-xl"
                  >
                    {MORE_ITEMS.map(({ label, to, icon: Icon }) => (
                      <Link
                        key={label}
                        role="menuitem"
                        to={to}
                        onClick={() => setMoreOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <Icon size={15} className="text-[#a1a1aa]" />
                        {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Right Cluster: Search, Alerts, Profile Avatar Dropdown */}
          <div ref={rightZoneRef} className="flex shrink-0 items-center gap-1.5 sm:gap-3.5">
            {/* Expandable Inline Search (hidden on < md because Search lives in the floating bottom dock) */}
            <form onSubmit={handleSearchSubmit} className="hidden items-center md:flex">
              {searchOpen ? (
                <div className="flex items-center rounded-full border border-white/30 bg-[#1c1c1e] px-3 py-1.5 backdrop-blur-sm">
                  <Search size={15} className="mr-2 shrink-0 text-[#e5e5e7]" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Titles, genres, industries"
                    aria-label="Search titles"
                    className="w-28 border-0 bg-transparent p-0 text-[12.5px] text-white placeholder:text-[#8e8e93] focus:ring-0 sm:w-48 sm:text-[13px]"
                  />
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="ml-1 text-[#a1a1aa] hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label="Search titles"
                  onClick={() => setSearchOpen(true)}
                  className="rounded-full p-2 text-white transition-colors hover:bg-white/10"
                >
                  <Search size={19} strokeWidth={2.2} />
                </button>
              )}
            </form>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Discovery notifications"
                aria-expanded={notifOpen}
                onClick={() => {
                  setProfileOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
                className="relative rounded-full p-2 text-white transition-colors hover:bg-white/10"
              >
                <Bell size={19} strokeWidth={2.1} />
                <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-primary ring-2 ring-[#0d0d0e]" />
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-white/10 bg-[#1b1b1d]/95 shadow-[0_20px_48px_rgba(0,0,0,0.88)] backdrop-blur-xl overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                    <span className="text-[13px] font-semibold text-white">Updates</span>
                    <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10.5px] font-semibold text-primary">
                      Discovery
                    </span>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {ALERTS.map((alert) => (
                      <Link
                        key={alert.title}
                        to={alert.to}
                        onClick={() => setNotifOpen(false)}
                        className="block px-4 py-3 transition-colors hover:bg-white/[0.07]"
                      >
                        <p className="text-[13px] font-semibold text-white">{alert.title}</p>
                        <p className="mt-0.5 text-[12px] text-[#a1a1aa]">{alert.detail}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar Menu (hidden on < md because Profile lives in the floating bottom dock) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                aria-label="Account menu"
                aria-expanded={profileOpen}
                onClick={() => {
                  setNotifOpen(false);
                  setProfileOpen((prev) => !prev);
                }}
                className="group flex items-center gap-1.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <ProfileAvatar
                  presetId={activeProfile?.avatarPreset || 'smile-blue'}
                  name={activeProfile?.name || user?.email || 'Account'}
                  className="h-8 w-8 rounded-[6px] ring-1 ring-white/20 transition-all group-hover:ring-white/60"
                />
                <ChevronDown
                  size={14}
                  className={cn(
                    'hidden text-white/80 transition-transform duration-200 sm:block',
                    profileOpen && 'rotate-180'
                  )}
                />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 z-50 w-60 rounded-xl border border-white/10 bg-[#1b1b1d]/95 p-1.5 shadow-[0_20px_48px_rgba(0,0,0,0.88)] backdrop-blur-xl">
                  {/* Profile switcher rows (matches reference profile menu) */}
                  {isAuthenticated && (
                    <div className="space-y-0.5 pb-1">
                      {profiles
                        .filter((p) => p.id !== activeProfile?.id)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              if (p.locked && p.pin) {
                                clearSelectedProfile(userId);
                                setProfileOpen(false);
                                navigate(ROUTES.PROFILES);
                                return;
                              }
                              setSelectedProfile(p.id, userId);
                              setActiveProfile(p);
                              setProfileOpen(false);
                              showToast(`Switched to ${p.name}`);
                            }}
                            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <ProfileAvatar
                                presetId={p.avatarPreset}
                                name={p.name}
                                className="h-7 w-7 rounded-[5px] text-[12px]"
                              />
                              <span className="truncate">{p.name}</span>
                            </span>
                            {p.locked && <Lock size={13} className="shrink-0 text-[#a1a1aa]" />}
                          </button>
                        ))}
                    </div>
                  )}

                  <div className={cn('space-y-0.5 py-1', isAuthenticated && 'border-t border-white/10')}>
                    {isAuthenticated && (
                      <>
                        <Link
                          to={`${ROUTES.ACCOUNT}?tab=profiles`}
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <Pencil size={15} className="text-[#d4d4d8]" />
                          Manage Profiles
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            clearSelectedProfile();
                            setProfileOpen(false);
                            navigate(ROUTES.PROFILES);
                          }}
                          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <ExternalLink size={15} className="text-[#d4d4d8]" />
                          Exit Profile
                        </button>
                        <Link
                          to={`${ROUTES.ACCOUNT}?tab=profiles&panel=transfer`}
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <Smile size={15} className="text-[#d4d4d8]" />
                          Transfer Profile
                        </Link>
                        <Link
                          to={ROUTES.ACCOUNT}
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <User size={15} className="text-[#d4d4d8]" />
                          Account
                        </Link>
                      </>
                    )}
                    <Link
                      to={ROUTES.MY_BOOKINGS}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <Ticket size={15} className="text-primary" />
                      My Bookings
                    </Link>
                    <Link
                      to={ROUTES.HELP}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <HelpCircle size={15} className="text-[#d4d4d8]" />
                      Help Center
                    </Link>
                  </div>

                  <div className="border-t border-white/10 pt-1">
                    {!isAuthenticated ? (
                      <Link
                        to={ROUTES.AUTH}
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center justify-center rounded-lg px-3 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
                      >
                        Sign In / Register
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-[#e5e5e7] transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <LogOut size={14} />
                        Sign out of Netflix
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Slide-Down Drawer */}
        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-white/10 bg-[#111113] px-[4%] py-3 lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {PRIMARY_NAV.map((item) => {
                const active = isNavActive(item.to);
                return (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'rounded-full px-4 py-2 text-[14px] transition-colors',
                      active
                        ? 'bg-[#2c2c2f] font-semibold text-white'
                        : 'font-medium text-[#d4d4d8] hover:bg-white/10 hover:text-white'
                    )}
                  >
                    {item.label}
                  </NavLink>
                );
              })}

              <div className="my-1 border-t border-white/10" />

              {MORE_ITEMS.map(({ label, to }) => (
                <Link
                  key={label}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-full px-4 py-2 text-[14px] font-medium text-[#a1a1aa] hover:bg-white/10 hover:text-white"
                >
                  {label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="min-w-0 w-full flex-1 pb-24 md:pb-0 print:pb-0">
        <Outlet />
      </main>

      {/* Restrained Netflix-style Footer (zero booking links / zero PKR stamp) */}
      <footer id="footer" className="mt-auto border-t border-white/[0.06] bg-[#141414] px-[4%] pb-28 pt-14 text-[#808080] md:pb-10 print:hidden">
        <div className="mx-auto max-w-[1040px]">
          <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Logo to={ROUTES.HOME} size="md" variant="footer" />
            <p className="text-[12px] text-[#808080]">
              Entertainment discovery &amp; YouTube trailers · Movies · Series · Anime · Documentaries
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-4">
            <div className="flex flex-col gap-2.5">
              <Link to={ROUTES.MOVIES} className="hover:underline hover:text-[#b3b3b3]">
                Explore Catalog
              </Link>
              <Link to={`${ROUTES.MOVIES}?type=movie`} className="hover:underline hover:text-[#b3b3b3]">
                Movies
              </Link>
              <Link to={`${ROUTES.MOVIES}?type=web_series`} className="hover:underline hover:text-[#b3b3b3]">
                Shows &amp; Series
              </Link>
            </div>
            <div className="flex flex-col gap-2.5">
              <Link to={`${ROUTES.MOVIES}?type=anime`} className="hover:underline hover:text-[#b3b3b3]">
                Anime
              </Link>
              <Link to={`${ROUTES.MOVIES}?type=documentary`} className="hover:underline hover:text-[#b3b3b3]">
                Documentaries
              </Link>
              <Link to={`${ROUTES.MOVIES}?international=1`} className="hover:underline hover:text-[#b3b3b3]">
                International
              </Link>
            </div>
            <div className="flex flex-col gap-2.5">
              <Link to={ROUTES.MY_NETFLIX} className="hover:underline hover:text-[#b3b3b3]">
                My Netflix
              </Link>
              <Link to={ROUTES.AUTH} className="hover:underline hover:text-[#b3b3b3]">
                Sign In / Register
              </Link>
            </div>
            <div className="flex flex-col gap-2.5">
              <span className="text-[#808080]">YouTube Trailers Only</span>
              <span className="text-[#808080]">No Full Streaming</span>
              <span className="text-[#808080]">Academic Showcase</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-[11px] text-[#a1a1aa]">
              Netflix Discovery Platform
            </span>
            <p className="text-[11px] text-[#6e6e73]">
              © 2026 Netflix. All trademarks belong to their respective owners.
            </p>
          </div>
        </div>
      </footer>
      {/* Mobile Floating Glass Pill Bottom Dock */}
      <MobileBottomNav />
      {/* NETFLIX AI Discovery Companion (self-suppressed on ticket/confirmation routes) */}
      <AiChatWidget />
    </div>
  );
}
