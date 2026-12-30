import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Building2, Clapperboard, Home, Search, Ticket } from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { getActiveProfileObject } from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';
import ProfileAvatar from './ProfileAvatar';

/**
 * Floating glass pill bottom navigation bar for mobile (<768px):
 * Home | Clips | Theaters | Bookings | Search | Active Profile Avatar ("My List")
 * Fluid flex-1 tabs adapt cleanly across narrow (360px) to wide (430px+) phones.
 */
export default function MobileBottomNav() {
  const { pathname } = useLocation();
  const { user } = useEngagement();
  const userId = user?.id || '';
  const [activeProfile, setActiveProfile] = useState(() => getActiveProfileObject(userId));

  useEffect(() => {
    setActiveProfile(getActiveProfileObject(userId));
    const sync = () => setActiveProfile(getActiveProfileObject(userId));
    window.addEventListener('netflix:profiles-updated', sync);
    return () => window.removeEventListener('netflix:profiles-updated', sync);
  }, [userId]);

  const tabs = [
    { label: 'Home', to: ROUTES.HOME, icon: Home },
    { label: 'Clips', to: ROUTES.CLIPS, icon: Clapperboard },
    { label: 'Theaters', to: ROUTES.THEATERS, icon: Building2 },
    { label: 'Bookings', to: ROUTES.MY_BOOKINGS, icon: Ticket },
    { label: 'Search', to: ROUTES.SEARCH, icon: Search },
  ];

  const isTabActive = (to) => {
    if (to === ROUTES.HOME) return pathname === ROUTES.HOME;
    if (to === ROUTES.THEATERS) {
      return pathname === ROUTES.THEATERS || pathname.startsWith('/theaters/');
    }
    if (to === ROUTES.MY_BOOKINGS) {
      return (
        pathname === ROUTES.MY_BOOKINGS ||
        pathname.startsWith('/booking/') ||
        pathname.startsWith('/bookings/')
      );
    }
    return pathname.startsWith(to);
  };

  const myActive = pathname.startsWith(ROUTES.MY_NETFLIX);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-[max(14px,env(safe-area-inset-bottom,14px))] left-1/2 z-50 flex w-[calc(100%-16px)] max-w-[440px] -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/[0.14] bg-[#1a1a1d]/90 px-1.5 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.88)] backdrop-blur-xl md:hidden print:hidden"
    >
      {tabs.map(({ label, to, icon: Icon }) => {
        const active = isTabActive(to);
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 transition-all duration-200 active:scale-95',
              'focus:outline-none focus:ring-2 focus:ring-white/30',
              active ? 'bg-white/[0.15] text-white' : 'text-[#a1a1aa] hover:text-white'
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0 min-[390px]:h-[19px] min-[390px]:w-[19px]" strokeWidth={active ? 2.4 : 1.9} />
            <span
              className={cn(
                'max-w-full truncate whitespace-nowrap text-[9.5px] leading-tight min-[390px]:text-[10px]',
                active ? 'font-bold' : 'font-medium'
              )}
            >
              {label}
            </span>
          </Link>
        );
      })}

      {/* Active Profile Avatar tab */}
      <Link
        to={ROUTES.MY_NETFLIX}
        aria-current={myActive ? 'page' : undefined}
        className={cn(
          'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 transition-all duration-200 active:scale-95',
          'focus:outline-none focus:ring-2 focus:ring-white/30',
          myActive ? 'bg-white/[0.15] text-white' : 'text-[#a1a1aa] hover:text-white'
        )}
      >
        <ProfileAvatar
          presetId={activeProfile?.avatarPreset || 'smile-blue'}
          name={activeProfile?.name || 'My List'}
          className={cn(
            'h-[18px] w-[18px] shrink-0 rounded-[4px] text-[9px] min-[390px]:h-[19px] min-[390px]:w-[19px]',
            myActive && 'ring-1 ring-white'
          )}
        />
        <span
          className={cn(
            'max-w-full truncate whitespace-nowrap text-[9.5px] leading-tight min-[390px]:text-[10px]',
            myActive ? 'font-bold' : 'font-medium'
          )}
        >
          {activeProfile?.name ? 'My List' : 'Profile'}
        </span>
      </Link>
    </nav>
  );
}
