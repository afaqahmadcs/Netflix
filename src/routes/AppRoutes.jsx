import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout, AuthLayout, CustomerLayout } from '../layouts';
import { ProtectedAdminRoute } from '../components/common';
import { ROUTES } from './routePaths';

// Customer pages (8)
import HomePage from '../pages/customer/HomePage';
import MoviesPage from '../pages/customer/MoviesPage';
import ClipsPage from '../pages/customer/ClipsPage';
import SearchPage from '../pages/customer/SearchPage';
import MyNetflixPage from '../pages/customer/MyNetflixPage';
import MovieDetailsPage from '../pages/customer/MovieDetailsPage';
import SeatSelectionPage from '../pages/customer/SeatSelectionPage';
import CheckoutPage from '../pages/customer/CheckoutPage';
import BookingConfirmationPage from '../pages/customer/BookingConfirmationPage';
import AuthPage from '../pages/customer/AuthPage';
import MyBookingsPage from '../pages/customer/MyBookingsPage';
import ProfileSelectionPage from '../pages/customer/ProfileSelectionPage';
import ManageProfilePage from '../pages/customer/ManageProfilePage';
import AccountPage from '../pages/customer/AccountPage';
import AppSettingsPage from '../pages/customer/AppSettingsPage';
import HelpCenterPage from '../pages/customer/HelpCenterPage';

// Admin pages (6 core modules + 2 movie form sub-routes + Coming Soon settings)
import AdminDashboardPage from '../pages/admin/AdminDashboardPage';
import AdminMoviesPage from '../pages/admin/AdminMoviesPage';
import AdminAddMoviePage from '../pages/admin/AdminAddMoviePage';
import AdminEditMoviePage from '../pages/admin/AdminEditMoviePage';
import AdminTrailersPage from '../pages/admin/AdminTrailersPage';
import AdminTaxonomyPage from '../pages/admin/AdminTaxonomyPage';
import AdminCinemasPage from '../pages/admin/AdminCinemasPage';
import AdminShowtimesPage from '../pages/admin/AdminShowtimesPage';
import AdminBookingsPage from '../pages/admin/AdminBookingsPage';
import AdminCustomersPage from '../pages/admin/AdminCustomersPage';
import AdminSettingsPage from '../pages/admin/AdminSettingsPage';

import NotFoundPage from '../pages/NotFoundPage';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path={ROUTES.PROFILES} element={<ProfileSelectionPage />} />
      <Route path={ROUTES.PROFILE_MANAGE} element={<ManageProfilePage />} />
      <Route path={ROUTES.ACCOUNT} element={<AccountPage />} />
      <Route path={ROUTES.SETTINGS} element={<AppSettingsPage />} />
      <Route path={ROUTES.HELP} element={<HelpCenterPage />} />

      {/* Fullscreen Vertical Shorts / Clips Trailer Feed */}
      <Route path={ROUTES.CLIPS} element={<ClipsPage />} />

      {/* Customer Storefront Shell */}
      <Route element={<CustomerLayout />}>
        <Route path={ROUTES.HOME} element={<HomePage />} />
        <Route path={ROUTES.MOVIES} element={<MoviesPage />} />
        <Route path={ROUTES.SEARCH} element={<SearchPage />} />
        <Route path={ROUTES.MY_NETFLIX} element={<MyNetflixPage />} />
        <Route path={ROUTES.MOVIE_DETAILS} element={<MovieDetailsPage />} />
        <Route path={ROUTES.SEAT_SELECTION} element={<SeatSelectionPage />} />
        <Route path={ROUTES.CHECKOUT} element={<CheckoutPage />} />
        <Route path={ROUTES.BOOKING_CONFIRMATION} element={<BookingConfirmationPage />} />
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
        <Route path={ROUTES.ADMIN_TAXONOMY} element={<AdminTaxonomyPage />} />
        <Route path={ROUTES.ADMIN_CINEMAS} element={<AdminCinemasPage />} />
        <Route path={ROUTES.ADMIN_SHOWTIMES} element={<AdminShowtimesPage />} />
        <Route path={ROUTES.ADMIN_BOOKINGS} element={<AdminBookingsPage />} />
        <Route path={ROUTES.ADMIN_CUSTOMERS} element={<AdminCustomersPage />} />
        <Route path={ROUTES.ADMIN_SETTINGS} element={<AdminSettingsPage />} />
        <Route path="/admin/*" element={<Navigate to={ROUTES.ADMIN_DASHBOARD} replace />} />
      </Route>
    </Routes>
  );
}
