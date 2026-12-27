import { Link, useLocation } from 'react-router-dom';
import { Clapperboard, Home, Search, User } from 'lucide-react';
import { ROUTES } from '../../routes/routePaths';
import { cn } from '../../utils/formatters';

const MOBILE_TABS = [
  { label: 'Home', to: ROUTES.HOME, icon: Home },
  { label: 'Shorts', to: ROUTES.CLIPS, icon: Clapperboard },
  { label: 'Search', to: ROUTES.SEARCH, icon: Search },
  { label: 'My List', to: ROUTES.MY_NETFLIX, icon: User },
];

/**
 * Floating glass pill bottom navigation bar for mobile (<768px) matching the
 * uploaded mobile reference screenshots (1000659967–1000659973).
 */
export default function MobileBottomNav() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-3.5 left-1/2 z-50 flex w-[calc(100%-28px)] max-w-[390px] -translate-x-1/2 items-center justify-around rounded-full border border-white/[0.14] bg-[#1a1a1d]/85 px-2 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.88)] backdrop-blur-xl md:hidden"
    >
      {MOBILE_TABS.map(({ label, to, icon: Icon }) => {
        const active =
          to === ROUTES.HOME ? pathname === ROUTES.HOME : pathname.startsWith(to);
        return (
          <Link
            key={to}
            to={to}
            className={cn(
              'flex min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-1.5 transition-all duration-200 active:scale-95',
              active
                ? 'bg-white/[0.14] text-white'
                : 'text-[#a1a1aa] hover:text-white'
            )}
          >
            <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
            <span className={cn('text-[10.5px] leading-tight', active ? 'font-bold' : 'font-medium')}>
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
