/**
 * Centralized route path constants for Netflix.
 * Covers all 8 customer pages, 6 core admin modules,
 * movie add/edit sub-routes, and the Coming Soon admin settings route.
 */
export const ROUTES = {
  // Customer routes
  HOME: '/',
  MOVIES: '/movies',
  CLIPS: '/clips',
  SEARCH: '/search',
  MY_NETFLIX: '/my-netflix',
  MOVIE_DETAILS: '/movies/:slug',
  THEATERS: '/theaters',
  THEATER_DETAILS: '/theaters/:slug',
  THEATER_HALL_PREVIEW: '/theaters/:slug/halls/:hallId',
  SEAT_SELECTION: '/movies/:slug/seats',
  CHECKOUT: '/checkout',
  BOOKING_CONFIRMATION: '/booking/confirmation/:bookingId',
  BOOKING_TICKETS: '/booking/tickets/:bookingId',
  AUTH: '/auth',
  LOGIN: '/login',
  REGISTER: '/register',
  PROFILES: '/profiles',
  PROFILE_MANAGE: '/profiles/:profileId/manage',
  ACCOUNT: '/account',
  SETTINGS: '/settings',
  HELP: '/help',
  MY_BOOKINGS: '/my-bookings',

  // Admin routes (6 core modules + 2 movie form routes + settings placeholder)
  ADMIN_DASHBOARD: '/admin',
  ADMIN_MOVIES: '/admin/movies',
  ADMIN_MOVIE_NEW: '/admin/movies/new',
  ADMIN_MOVIE_EDIT: '/admin/movies/:id/edit',
  ADMIN_TRAILERS: '/admin/trailers',
  ADMIN_TRAILERS_DISCOVER: '/admin/trailers/discover',
  ADMIN_TAXONOMY: '/admin/taxonomy',
  ADMIN_CINEMAS: '/admin/cinemas',
  ADMIN_SHOWTIMES: '/admin/showtimes',
  ADMIN_BOOKINGS: '/admin/bookings',
  ADMIN_CUSTOMERS: '/admin/customers',
  ADMIN_SETTINGS: '/admin/settings',
};

export const buildMovieDetailsPath = (slug) => `/movies/${slug}`;
export const buildTheaterDetailsPath = (slug) => `/theaters/${slug}`;
export const buildTheaterHallPreviewPath = (slug, hallId) => `/theaters/${slug}/halls/${hallId}`;
export const buildSeatSelectionPath = (slug, showtimeId = '') =>
  showtimeId ? `/movies/${slug}/seats?showtime=${encodeURIComponent(showtimeId)}` : `/movies/${slug}/seats`;
export const buildBookingConfirmationPath = (bookingId) => `/booking/confirmation/${bookingId}`;
export const buildBookingTicketsPath = (bookingId) => `/booking/tickets/${bookingId}`;
export const buildAdminMovieEditPath = (id) => `/admin/movies/${id}/edit`;
