import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Loader2, Ticket, Trash2 } from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { useEngagement } from '../../context/EngagementContext';
import { buildBookingConfirmationPath, ROUTES } from '../../routes/routePaths';
import { cancelBookingAtomic, fetchMyBookings } from '../../services/bookingService';
import { formatMoneyMinor } from '../../utils/formatters';

export default function MyBookingsPage() {
  const { isAuthenticated } = useEngagement();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  const loadBookings = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchMyBookings();
      setBookings(rows);
    } catch (err) {
      setError(err?.message || 'Unable to load your bookings.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (bookingId) => {
    setCancellingId(bookingId);
    setError(null);
    try {
      await cancelBookingAtomic(bookingId, 'Customer requested cancellation');
      await loadBookings();
    } catch (err) {
      setError(err?.message || 'Unable to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-amber-400" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-[3.5%] pb-24 pt-6 sm:pt-10">
      <div className="mb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
          Digital Tickets
        </p>
        <h1 className="mt-1 font-display text-[2rem] font-black text-white">My Bookings</h1>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-[12px] border border-rose-400/35 bg-rose-950/60 px-4 py-3 text-[13px] text-rose-100">
          <AlertCircle size={15} className="shrink-0" />
          {error}
        </div>
      )}

      {!isAuthenticated ? (
        <EmptyState
          icon={Ticket}
          title="Sign in to view your tickets"
          description="Your cinema reservations and simulated payment receipts are protected by account RLS."
          action={
            <Link to={ROUTES.LOGIN}>
              <Button variant="primary" size="md">
                Sign In
              </Button>
            </Link>
          }
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No cinema bookings yet"
          description="Explore active global theaters and preview 3D halls. Live bookings appear here once you reserve a scheduled showtime."
          action={
            <Link to={ROUTES.THEATERS}>
              <Button variant="primary" size="md">
                Explore Theaters
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const exp = b.showtime?.hall?.cinema?.country?.currency?.minor_unit_exponent ?? 0;
            const seatCount = (b.booking_seats || []).filter((s) => s.is_active !== false).length;
            return (
              <div
                key={b.id}
                className="flex flex-col gap-4 rounded-[14px] border border-white/[0.1] bg-[#181818] p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-bold text-amber-300">
                      {b.reference_code}
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#e5e5e7]">
                      {b.status}
                    </span>
                    {b.payments?.[0]?.is_simulated && (
                      <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                        Simulated
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 truncate text-[18px] font-bold text-white">
                    {b.showtime?.movie?.title || 'Cinema Ticket'}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[#a1a1aa]">
                    {b.showtime?.hall?.cinema?.name} · {b.showtime?.hall?.name} · {seatCount}{' '}
                    {seatCount === 1 ? 'seat' : 'seats'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  <span className="text-[16px] font-bold tabular-nums text-white">
                    {formatMoneyMinor(b.total_minor, b.currency_code, exp)}
                  </span>
                  <Link to={buildBookingConfirmationPath(b.id)}>
                    <Button variant="secondary" size="sm">
                      View Ticket
                    </Button>
                  </Link>
                  {b.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={cancellingId === b.id}
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-400/30 bg-rose-500/10 px-3 text-[11.5px] font-semibold text-rose-200 hover:bg-rose-500/20"
                    >
                      {cancellingId === b.id ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Trash2 size={12} />
                      )}
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
