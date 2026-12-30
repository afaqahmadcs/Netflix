import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Info,
  Loader2,
  Printer,
  Scissors,
  Ticket,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import {
  TicketStubBack,
  TicketStubFront,
} from '../../components/theaters/NetflixCinemaTicketStub';
import { ROUTES } from '../../routes/routePaths';
import { fetchBookingById } from '../../services/bookingService';
import { cn } from '../../utils/formatters';
import { formatTierName } from '../../utils/seating';

function formatTicketDateTime(iso, tz) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: tz || undefined,
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

const PRINT_MODES = [
  { id: 'both', label: 'Both Sides (Cut & Fold)' },
  { id: 'front', label: 'Front Only (Side A)' },
  { id: 'back', label: 'Back Only (Side B)' },
];

/**
 * Dedicated Separate 2-Sided Printable Cinema Tickets Page (/booking/tickets/:bookingId).
 * Cleanly separated from the receipt so guests can print, cut, fold, or save individual
 * Front + Back scalloped Netflix Cinema Tickets to carry as proof at the cinema gate.
 */
export default function PrintableTicketsPage() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [sideMode, setSideMode] = useState('both'); // 'both' | 'front' | 'back'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchBookingById(bookingId)
      .then((data) => {
        if (!active) return;
        setBooking(data);
        setError(data ? null : 'Tickets not found or access denied.');
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load printable tickets.');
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
        <Loader2 size={28} className="animate-spin text-primary" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-2xl px-[3.5%] py-16">
        <EmptyState
          icon={AlertCircle}
          title="Printable tickets unavailable"
          description={error || 'Unable to load this booking.'}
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

  const currencyCode = String(booking.currency_code || 'PKR').trim().toUpperCase();
  const exp =
    booking.showtime?.hall?.cinema?.country?.currency?.minor_unit_exponent ??
    (currencyCode === 'PKR' || currencyCode === 'KRW' || currencyCode === 'JPY' ? 0 : 2);
  const tz = booking.showtime?.hall?.cinema?.timezone;
  const cinema = booking.showtime?.hall?.cinema;
  const hall = booking.showtime?.hall;
  const movie = booking.showtime?.movie;
  const payment = booking.payments?.[0] || null;
  const showDateLabel = formatTicketDateTime(booking.showtime?.starts_at, tz);

  const seats = (booking.booking_seats || [])
    .filter((bs) => bs.is_active !== false && bs.showtime_seat?.seat)
    .map((bs) => {
      const seat = bs.showtime_seat.seat;
      return {
        id: bs.id,
        label: `${seat.row_label}${seat.seat_number}`,
        section: seat.section?.display_name || 'Standard',
        tier: formatTierName(seat.section?.tier),
        priceMinor: bs.price_minor,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-24 pt-6 sm:pt-8 print:max-w-full print:px-0 print:py-0">
      {/* Screen-Only Toolbar */}
      <div className="mb-6 space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={ROUTES.MY_BOOKINGS}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 text-[12.5px] font-medium text-[#e5e5e7] hover:border-white/35 hover:text-white"
            >
              <ArrowLeft size={14} />
              My Bookings
            </Link>
            <span className="font-mono text-[12px] font-bold text-amber-300">
              {booking.reference_code}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={ROUTES.THEATERS}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-4 text-[12.5px] font-semibold text-white hover:bg-white/[0.12]"
            >
              <Ticket size={14} />
              Browse Theaters
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-[13px] font-bold text-white shadow-lg transition-colors hover:bg-[#c11119]"
            >
              <Printer size={15} />
              Print 2-Sided Tickets ({seats.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#141418] px-4 py-3">
          <div className="space-y-0.5">
            <h1 className="font-display text-[19px] font-black text-white">
              Your Cinema Tickets
            </h1>
            <p className="text-[12px] text-[#a1a1aa]">
              {movie?.title} · {cinema?.name} · {seats.length}{' '}
              {seats.length === 1 ? 'ticket' : 'tickets'} ready to print (Front + Back).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRINT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSideMode(m.id)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors',
                  sideMode === m.id
                    ? 'bg-white text-black'
                    : 'border border-white/15 bg-white/[0.04] text-[#d4d4d8] hover:border-white/35'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-100">
          <Info size={15} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            <strong>Print Tip:</strong> Enable <em>Background Graphics</em> in your print dialog.
            Select <strong>Both Sides (Cut &amp; Fold)</strong> to print Front &amp; Back side by
            side, cut along the dashed border, and fold down the center line for a 2-sided ticket.
            Checkout for this booking was simulated — no real payment was processed.
          </span>
        </div>
      </div>

      {/* Print-Only Minimal Sheet Header */}
      <div className="mb-4 hidden items-center justify-between border-b border-white/20 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#d4d4d8] print:flex">
        <span>Netflix Cinema Pass · Printable Tickets ({seats.length})</span>
        <span>{booking.reference_code} · Cut &amp; Fold Along Dashed Lines</span>
      </div>

      {/* Ticket Pairs (One Cut-Out Sheet Per Seat) */}
      <div className="space-y-6 print:space-y-4">
        {seats.map((seat, idx) => (
          <section
            key={seat.id}
            className="break-inside-avoid rounded-2xl border-2 border-dashed border-white/20 bg-[#0c0c0f] p-4 sm:p-5 print:rounded-xl print:border-white/35 print:p-3.5"
          >
            <div className="mb-3 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#a1a1aa]">
              <span className="inline-flex items-center gap-1.5">
                <Scissors size={12} className="text-primary" />
                Ticket {idx + 1} of {seats.length} · Seat {seat.label} ({seat.tier})
              </span>
              <span className="font-mono text-[#71717a]">
                {sideMode === 'both'
                  ? 'Side A (Front) · Fold Center · Side B (Back)'
                  : sideMode === 'front'
                    ? 'Side A — Front'
                    : 'Side B — Back'}
              </span>
            </div>

            <div
              className={cn(
                'grid grid-cols-1 items-center gap-5',
                sideMode === 'both' ? 'lg:grid-cols-2 lg:gap-4 print:grid-cols-1 print:gap-3' : 'justify-items-center'
              )}
            >
              {(sideMode === 'both' || sideMode === 'front') && (
                <div className="flex w-full flex-col items-center gap-1.5">
                  <TicketStubFront
                    movie={movie}
                    cinemaName={cinema?.name || 'Cinema'}
                    hallName={hall?.name || 'Auditorium'}
                    showDateLabel={showDateLabel}
                    referenceCode={booking.reference_code}
                    seatLabel={seat.label}
                    sectionName={seat.section}
                    tierLabel={seat.tier}
                    priceMinor={seat.priceMinor}
                    currencyCode={currencyCode}
                    currencyExponent={exp}
                    isSimulated={Boolean(payment?.is_simulated)}
                  />
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#71717a]">
                    Side A · Front (Admit One)
                  </span>
                </div>
              )}

              {sideMode === 'both' && (
                <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.24em] text-[#71717a] lg:hidden print:flex">
                  <span className="h-px flex-1 border-t border-dashed border-white/25" />
                  <span>Fold Here for 2-Sided Ticket</span>
                  <span className="h-px flex-1 border-t border-dashed border-white/25" />
                </div>
              )}

              {(sideMode === 'both' || sideMode === 'back') && (
                <div className="flex w-full flex-col items-center gap-1.5">
                  <TicketStubBack
                    cinemaName={cinema?.name || 'Cinema'}
                    cinemaAddress={cinema?.address || ''}
                    hallName={hall?.name || 'Auditorium'}
                    showDateLabel={showDateLabel}
                    referenceCode={booking.reference_code}
                    paymentReference={payment?.reference_code || ''}
                    seatLabel={seat.label}
                    sectionName={seat.section}
                    tierLabel={seat.tier}
                    ticketQrToken={booking.ticket_qr_token || ''}
                    isSimulated={Boolean(payment?.is_simulated)}
                  />
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#71717a]">
                    Side B · Back (QR Gate Verification)
                  </span>
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
