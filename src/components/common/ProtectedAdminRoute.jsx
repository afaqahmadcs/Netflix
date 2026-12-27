import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { ROUTES } from '../../routes/routePaths';
import LoadingSpinner from './LoadingSpinner';
import Button from './Button';

/**
 * Server-backed Admin route guard.
 * - Waits for Supabase session + `public.is_admin()` RPC verification.
 * - Redirects unauthenticated visitors to `/login` preserving destination.
 * - Shows 403 Access Denied for authenticated non-admin accounts (never trusts frontend claims).
 */
export default function ProtectedAdminRoute({ children }) {
  const { authReady, adminChecked, isAuthenticated, isAdmin, refreshAdminStatus, signOut } =
    useEngagement();
  const location = useLocation();

  useEffect(() => {
    if (authReady && isAuthenticated) {
      refreshAdminStatus();
    }
    // Re-verify server-side admin status on admin route entry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, authReady, isAuthenticated]);

  if (!authReady || !adminChecked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#141414] text-white">
        <LoadingSpinner size="lg" />
        <p className="text-[14px] text-[#b3b3b3]">Verifying administrator access...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={ROUTES.LOGIN}
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#141414] px-4 py-12 text-white">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#1b1b1d] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-red-500/15 text-[#E50914]">
            <ShieldAlert size={28} />
          </div>
          <h1 className="text-[22px] font-bold tracking-tight text-white">Access Denied</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[#b3b3b3]">
            This account does not have administrator privileges. Access is verified on the server
            using database-backed permissions (<code>public.is_admin()</code>).
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={ROUTES.HOME}>
              <Button variant="primary" size="md">
                Back to Home
              </Button>
            </Link>
            <Button variant="outline" size="md" onClick={signOut}>
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
