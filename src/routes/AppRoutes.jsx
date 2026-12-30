import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout, AuthLayout, CustomerLayout } from '../layouts';
import { ProtectedAdminRoute } from '../components/common';
import { ROUTES } from './routePaths';

// Eagerly keep primary Home lightweight; code-split everything else for blazing-fast mobile loads
import HomePage from '../pages/customer/HomePage';

const MoviesPage = lazy(() => import('../pages/customer/MoviesPage'));
const TheatersPage = lazy(() => import('../pages/customer/TheatersPage'));
const TheaterDetailsPage = lazy(() => import('../pages/customer/TheaterDetailsPage'));
const ClipsPage = lazy(() => import('../pages/customer/ClipsPage'));
const SearchPage = lazy(() => import('../pages/customer/SearchPage'));
const MyNetflixPage = lazy(() => import('../pages/customer/MyNetflixPage'));
const MovieDetailsPage = lazy(() => import('../pages/customer/MovieDetailsPage'));
const SeatSelectionPage = lazy(() => import('../pages/customer/SeatSelectionPage'));
const CheckoutPage = lazy(() => import('../pages/customer/CheckoutPage'));
const PrintableTicketsPage = lazy(() => import('../pages/customer/PrintableTicketsPage'));
const AuthPage = lazy(() => import('../pages/customer/AuthPage'));
const MyBookingsPage = lazy(() => import('../pages/customer/MyBookingsPage'));
const ProfileSelectionPage = lazy(() => import('../pages/customer/ProfileSelectionPage'));
const ManageProfilePage = lazy(() => import('../pages/customer/ManageProfilePage'));
const AccountPage = lazy(() => import('../pages/customer/AccountPage'));
const AppSettingsPage = lazy(() => import('../pages/customer/AppSettingsPage'));
const HelpCenterPage = lazy(() => import('../pages/customer/HelpCenterPage'));

// Admin pages (code-split so mobile viewers NEVER download admin JS)
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'));
const AdminMoviesPage = lazy(() => import('../pages/admin/AdminMoviesPage'));
const AdminAddMoviePage = lazy(() => import('../pages/admin/AdminAddMoviePage'));
const AdminEditMoviePage = lazy(() => import('../pages/admin/AdminEditMoviePage'));
const AdminTrailersPage = lazy(() => import('../pages/admin/AdminTrailersPage'));
const AdminDiscoverTrailersPage = lazy(() => import('../pages/admin/AdminDiscoverTrailersPage'));
const AdminTaxonomyPage = lazy(() => import('../pages/admin/AdminTaxonomyPage'));
const AdminCinemasPage = lazy(() => import('../pages/admin/AdminCinemasPage'));
const AdminShowtimesPage = lazy(() => import('../pages/admin/AdminShowtimesPage'));
const AdminBookingsPage = lazy(() => import('../pages/admin/AdminBookingsPage'));
const AdminCustomersPage = lazy(() => import('../pages/admin/AdminCustomersPage'));
const AdminSettingsPage = lazy(() => import('../pages/admin/AdminSettingsPage'));

const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center bg-[#141414]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-[#E50914]" />
    </div>
  );
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
      <Route path={ROUTES.PROFILES} element={<ProfileSelectionPage />} />
      <Route path={ROUTES.PROFILE_MANAGE} element={<ManageProfilePage />} />
      <Route path={ROUTES.ACCOUNT} element={<AccountPage />} />
      <Route path={ROUTES.SETTINGS} element={<AppSettingsPage />} />
      <Route path={ROUTES.HELP} element={<HelpCenterPage />} />

      {/* Fullscreen Vertical Shorts / Clips Trailer Feed */}
      <Route path={ROUTES.CLIPS} element={<ClipsPage />} />

      {/* Fullscreen Cinematic 3D/2D Interactive Seat Selection (matches cinema ticketing.mp4) */}
      <Route path={ROUTES.THEATER_HALL_PREVIEW} element={<SeatSelectionPage />} />
      <Route path={ROUTES.SEAT_SELECTION} element={<SeatSelectionPage />} />

      {/* Customer Storefront Shell */}
      <Route element={<CustomerLayout />}>
        <Route path={ROUTES.HOME} element={<HomePage />} />
        <Route path={ROUTES.MOVIES} element={<MoviesPage />} />
        <Route path={ROUTES.THEATERS} element={<TheatersPage />} />
        <Route path={ROUTES.THEATER_DETAILS} element={<TheaterDetailsPage />} />
        <Route path={ROUTES.SEARCH} element={<SearchPage />} />
        <Route path={ROUTES.MY_NETFLIX} element={<MyNetflixPage />} />
        <Route path={ROUTES.MOVIE_DETAILS} element={<MovieDetailsPage />} />
        <Route path={ROUTES.CHECKOUT} element={<CheckoutPage />} />
        <Route path={ROUTES.BOOKING_CONFIRMATION} element={<PrintableTicketsPage />} />
        <Route path={ROUTES.BOOKING_TICKETS} element={<PrintableTicketsPage />} />
        <Route path={ROUTES.MY_BOOKINGS} element={<MyBookingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Authentication Shell */}
      <Route element={<AuthLayout />}>
        <Route path={ROUTES.AUTH} element={<AuthPage defaultMode="login" />} />
        <Route path={ROUTES.LOGIN} element={<AuthPage defaultMode="login" />} />
        <Route path={ROUTES.REGISTER} element={<AuthPage defaultMode="register" />} />
      </Route>

      {/* Admin Management Shell (server-backed ProtectedAdminRoute via public.is_admin()) */}
      <Route
        element={
          <ProtectedAdminRoute>
            <AdminLayout />
          </ProtectedAdminRoute>
        }
      >
        <Route path={ROUTES.ADMIN_DASHBOARD} element={<AdminDashboardPage />} />
        <Route path={ROUTES.ADMIN_MOVIES} element={<AdminMoviesPage />} />
        <Route path={ROUTES.ADMIN_MOVIE_NEW} element={<AdminAddMoviePage />} />
        <Route path={ROUTES.ADMIN_MOVIE_EDIT} element={<AdminEditMoviePage />} />
        <Route path={ROUTES.ADMIN_TRAILERS} element={<AdminTrailersPage />} />
        <Route path={ROUTES.ADMIN_TRAILERS_DISCOVER} element={<AdminDiscoverTrailersPage />} />
        <Route path={ROUTES.ADMIN_TAXONOMY} element={<AdminTaxonomyPage />} />
        <Route path={ROUTES.ADMIN_CINEMAS} element={<AdminCinemasPage />} />
        <Route path={ROUTES.ADMIN_SHOWTIMES} element={<AdminShowtimesPage />} />
        <Route path={ROUTES.ADMIN_BOOKINGS} element={<AdminBookingsPage />} />
        <Route path={ROUTES.ADMIN_CUSTOMERS} element={<AdminCustomersPage />} />
        <Route path={ROUTES.ADMIN_SETTINGS} element={<AdminSettingsPage />} />
        <Route path="/admin/*" element={<Navigate to={ROUTES.ADMIN_DASHBOARD} replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
