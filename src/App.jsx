import { useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { EngagementProvider } from './context/EngagementContext';
import AppRoutes from './routes/AppRoutes';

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
        <AppRoutes />
      </EngagementProvider>
    </BrowserRouter>
  );
}
