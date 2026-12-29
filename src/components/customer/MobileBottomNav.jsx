import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Clapperboard, Home, Search } from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { getActiveProfileObject } from '../../utils/profileSelection';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';
import ProfileAvatar from './ProfileAvatar';

/**
 * Floating glass pill bottom navigation bar for mobile (<768px) matching uploaded Images 2 & 3:
 * Home | Clips | Search | Active Profile Avatar ("My Profile")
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
    { label: 'Search', to: ROUTES.SEARCH, icon: Search },
  ];

  const myActive = pathname.startsWith(ROUTES.MY_NETFLIX);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-3.5 left-1/2 z-50 flex w-[calc(100%-28px)] max-w-[390px] -translate-x-1/2 items-center justify-around rounded-full border border-white/[0.14] bg-[#1a1a1d]/88 px-2 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.88)] backdrop-blur-xl md:hidden print:hidden"
    >
      {tabs.map(({ label, to, icon: Icon }) => {
        const active = to === ROUTES.HOME ? pathname === ROUTES.HOME : pathname.startsWith(to);
        return (
          <Link
            key={to}
            to={to}
            className={cn(
              'flex min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-1.5 transition-all duration-200 active:scale-95',
              active ? 'bg-white/[0.15] text-white' : 'text-[#a1a1aa] hover:text-white'
            )}
          >
            <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
            <span className={cn('text-[10.5px] leading-tight', active ? 'font-bold' : 'font-medium')}>
              {label}
            </span>
          </Link>
        );
      })}

      {/* 4th Tab: Active Profile Avatar matching Images 2 & 3 */}
      <Link
        to={ROUTES.MY_NETFLIX}
        className={cn(
          'flex min-w-[72px] flex-col items-center justify-center gap-0.5 rounded-full px-3 py-1.5 transition-all duration-200 active:scale-95',
          myActive ? 'bg-white/[0.15] text-white' : 'text-[#a1a1aa] hover:text-white'
        )}
      >
        <ProfileAvatar
          presetId={activeProfile?.avatarPreset || 'smile-blue'}
          name={activeProfile?.name || 'My List'}
          className={cn('h-5 w-5 rounded-[4px] text-[10px]', myActive && 'ring-1 ring-white')}
        />
        <span className={cn('max-w-[64px] truncate text-[10.5px] leading-tight', myActive ? 'font-bold' : 'font-medium')}>
          {activeProfile?.name ? 'My List' : 'Profile'}
        </span>
      </Link>
    </nav>
  );
}
