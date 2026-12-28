import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  QrCode,
  Ticket,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { ROUTES } from '../../routes/routePaths';
import { fetchBookingById } from '../../services/bookingService';
import { formatMoneyMinor } from '../../utils/formatters';

export default function BookingConfirmationPage() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchBookingById(bookingId)
      .then((data) => {
        if (!active) return;
        setBooking(data);
        setError(data ? null : 'Booking not found or access denied.');
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load booking.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-amber-400" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-2xl px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Booking confirmation unavailable"
          description={error || 'Unable to load this ticket.'}
          action={
            <Link to={ROUTES.MY_BOOKINGS}>
              <Button variant="primary" size="md">
                My Bookings
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const exp = booking.showtime?.hall?.cinema?.country?.currency?.minor_unit_exponent ?? 0;
  const seats = (booking.booking_seats || [])
    .filter((bs) => bs.is_active !== false && bs.showtime_seat?.seat)
    .map((bs) => `${bs.showtime_seat.seat.row_label}${bs.showtime_seat.seat.seat_number}`)
    .sort();
  const payment = booking.payments?.[0] || null;

  return (
    <div className="mx-auto max-w-2xl px-[3.5%] pb-24 pt-8">
      <div className="mb-5 flex items-start gap-2.5 rounded-[12px] border border-amber-400/35 bg-amber-500/12 px-4 py-3 text-[12.5px] text-amber-100">
        <FlaskConical size={15} className="mt-0.5 shrink-0 text-amber-300" />
        <span>
          <strong>Demo / Simulated Payment — No Real Charge.</strong> Reference{' '}
          {payment?.reference_code || 'SIM'}.
        </span>
      </div>

      <div className="overflow-hidden rounded-[20px] border border-white/[0.12] bg-[#181818]">
        <div className="bg-gradient-to-br from-amber-500/20 via-[#1f1812] to-[#181818] p-6 sm:p-8">
          <div className="flex items-center gap-2 text-emerald-300">
            <CheckCircle2 size={20} />
            <span className="text-[12px] font-bold uppercase tracking-[0.18em]">
              Booking {booking.status}
            </span>
          </div>
          <h1 className="mt-2 text-[26px] font-black text-white">
            {booking.showtime?.movie?.title || 'Cinema Ticket'}
          </h1>
          <p className="mt-1 text-[13.5px] text-[#d4d4d8]">
            {booking.showtime?.hall?.cinema?.name} · {booking.showtime?.hall?.name}
          </p>
        </div>

        <div className="space-y-4 p-6 sm:p-8">
          <div className="grid grid-cols-2 gap-4 text-[13px]">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8e8e93]">Reference</p>
              <p className="mt-0.5 font-mono text-[14px] font-bold text-white">
                {booking.reference_code}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8e8e93]">Seats</p>
              <p className="mt-0.5 font-bold text-amber-300">{seats.join(', ') || '—'}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8e8e93]">Total (Simulated)</p>
              <p className="mt-0.5 font-bold tabular-nums text-white">
                {formatMoneyMinor(booking.total_minor, booking.currency_code, exp)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8e8e93]">Payment Status</p>
              <p className="mt-0.5 font-semibold text-amber-200">
                {payment?.is_simulated ? 'Simulated Paid' : payment?.status || '—'}
              </p>
            </div>
          </div>

          {booking.ticket_qr_token && (
            <div className="rounded-[12px] border border-white/10 bg-[#111113] p-4">
              <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                <QrCode size={14} />
                Opaque Ticket Verification Token
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-[#e5e5e7]">
                {booking.ticket_qr_token}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link to={ROUTES.MY_BOOKINGS}>
              <Button variant="primary" size="md">
                <Ticket size={15} />
                My Bookings
              </Button>
            </Link>
            <Link to={ROUTES.THEATERS}>
              <Button variant="secondary" size="md">
                Browse Theaters
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
