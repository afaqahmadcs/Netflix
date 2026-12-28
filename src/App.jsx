import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { EngagementProvider, useEngagement } from './context/EngagementContext';
import AppRoutes from './routes/AppRoutes';
import StartupIntro from './components/startup/StartupIntro';
import { ROUTES } from './routes/routePaths';
import { hasSelectedProfile } from './utils/profileSelection';

function ScrollToTopManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTopManager />
      <EngagementProvider>
        <StartupGate />
      </EngagementProvider>
    </BrowserRouter>
  );
}

function StartupGate() {
  const { authReady, isAuthenticated, user } = useEngagement();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const userId = user?.id || '';
  const resolvedRef = useRef(false);
  const [introComplete, setIntroComplete] = useState(() => {
    try {
      return window.sessionStorage.getItem('netflix:intro-played') === '1';
    } catch {
      return false;
    }
  });
  const [routingResolved, setRoutingResolved] = useState(false);

  const isPublicVenueRoute = pathname === ROUTES.THEATERS || pathname.startsWith('/theaters/');

  useEffect(() => {
    if (resolvedRef.current || !introComplete || !authReady) return;
    resolvedRef.current = true;

    if (!isAuthenticated) {
      if (!isPublicVenueRoute && ![ROUTES.AUTH, ROUTES.LOGIN, ROUTES.REGISTER].includes(pathname)) {
        navigate(ROUTES.LOGIN, { replace: true });
      }
    } else if (!hasSelectedProfile(userId)) {
      if (!isPublicVenueRoute && !pathname.startsWith('/profiles') && ![ROUTES.ACCOUNT, ROUTES.SETTINGS, ROUTES.HELP].includes(pathname)) {
        navigate('/profiles', { replace: true });
      }
    } else if ([ROUTES.AUTH, ROUTES.LOGIN, ROUTES.REGISTER, '/profiles'].includes(pathname)) {
      navigate(ROUTES.HOME, { replace: true });
    }

    setRoutingResolved(true);
  }, [authReady, introComplete, isAuthenticated, isPublicVenueRoute, navigate, pathname, userId]);

  useEffect(() => {
    if (!routingResolved || !authReady) return;

    if (!isAuthenticated) {
      if (!isPublicVenueRoute && ![ROUTES.AUTH, ROUTES.LOGIN, ROUTES.REGISTER].includes(pathname)) {
        navigate(ROUTES.LOGIN, { replace: true });
      }
    } else if (!isPublicVenueRoute && !hasSelectedProfile(userId) && !pathname.startsWith('/profiles') && ![ROUTES.ACCOUNT, ROUTES.SETTINGS, ROUTES.HELP].includes(pathname)) {
      navigate('/profiles', { replace: true });
    }
  }, [authReady, isAuthenticated, isPublicVenueRoute, navigate, pathname, routingResolved, userId]);

  if (!introComplete) {
    return <StartupIntro onComplete={() => setIntroComplete(true)} />;
  }

  if (!routingResolved) {
    return <div className="fixed inset-0 bg-black" aria-hidden="true" />;
  }

  return <AppRoutes />;
}
