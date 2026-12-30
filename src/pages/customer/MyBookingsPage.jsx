import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Ticket,
  Trash2,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { TitleArtwork } from '../../components/customer';
import NetflixCinemaTicketStubs from '../../components/theaters/NetflixCinemaTicketStub';
import TicketQrCode from '../../components/theaters/TicketQrCode';
import { useEngagement } from '../../context/EngagementContext';
import {
  buildBookingTicketsPath,
  ROUTES,
} from '../../routes/routePaths';
import {
  cancelBookingAtomic,
  fetchBookingById,
  fetchMyBookings,
} from '../../services/bookingService';
import { formatMoneyMinor } from '../../utils/formatters';
import { formatTierName } from '../../utils/seating';

function formatBookingDate(iso, tz) {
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

export default function MyBookingsPage() {
  const { isAuthenticated } = useEngagement();
  const [bookings, setBookings] = useState([]);
  const [detailsById, setDetailsById] = useState({});
  const [expandedId, setExpandedId] = useState(null);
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

  const handleToggleDetails = async (bookingId) => {
    if (expandedId === bookingId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(bookingId);
    if (!detailsById[bookingId]) {
      try {
        const full = await fetchBookingById(bookingId);
        if (full) setDetailsById((prev) => ({ ...prev, [bookingId]: full }));
      } catch {
        // Fallback smoothly to summary row
      }
    }
  };

  const handleCancel = async (bookingId) => {
    setCancellingId(bookingId);
    setError(null);
    try {
      await cancelBookingAtomic(bookingId, 'Customer requested cancellation');
      setDetailsById((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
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
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
            Digital Tickets &amp; Receipts
          </p>
          <h1 className="mt-1 font-display text-[2rem] font-black text-white">My Bookings</h1>
        </div>
        <Link
          to={ROUTES.THEATERS}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-amber-500 px-4 text-[12.5px] font-bold text-black hover:bg-amber-400"
        >
          <Ticket size={14} />
          Book More Seats
        </Link>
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
          description="Explore active global theaters, pick any upcoming showtime across the next year, and reserve seats in 3D/2D."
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
            const tz = b.showtime?.hall?.cinema?.timezone;
            const seatCount = (b.booking_seats || []).filter((s) => s.is_active !== false).length;
            const expanded = expandedId === b.id;
            const full = detailsById[b.id];
            const itemizedSeats = (full?.booking_seats || [])
              .filter((bs) => bs.is_active !== false && bs.showtime_seat?.seat)
              .map((bs) => ({
                id: bs.id,
                label: `${bs.showtime_seat.seat.row_label}${bs.showtime_seat.seat.seat_number}`,
                section: bs.showtime_seat.seat.section?.display_name || 'Standard',
                tier: formatTierName(bs.showtime_seat.seat.section?.tier),
                priceMinor: bs.price_minor,
              }))
              .sort((a, c) => a.label.localeCompare(c.label));

            return (
              <div
                key={b.id}
                className="overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#161618]"
              >
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-4">
                    {b.showtime?.movie && (
                      <div className="hidden w-[58px] shrink-0 overflow-hidden rounded-lg bg-[#1d1d20] ring-1 ring-white/15 sm:block">
                        <div className="aspect-[9/16] w-full">
                          <TitleArtwork
                            movie={b.showtime.movie}
                            variant="thumb"
                            preferPoster
                            showFallbackTitle={false}
                          />
                        </div>
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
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
                      <h2 className="truncate text-[18px] font-bold text-white">
                        {b.showtime?.movie?.title || 'Cinema Ticket'}
                      </h2>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-[#a1a1aa]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} />
                          {b.showtime?.hall?.cinema?.name} · {b.showtime?.hall?.name}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} />
                          {formatBookingDate(b.showtime?.starts_at, tz)}
                        </span>
                        <span>
                          {seatCount} {seatCount === 1 ? 'seat' : 'seats'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    <span className="text-[16px] font-black tabular-nums text-white">
                      {formatMoneyMinor(b.total_minor, b.currency_code, exp)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleDetails(b.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-3 text-[11.5px] font-semibold text-white hover:bg-white/[0.12]"
                    >
                      Details
                      {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                    <Link to={buildBookingTicketsPath(b.id)}>
                      <Button variant="primary" size="sm">
                        <Ticket size={13} />
                        Print Ticket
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

                {/* Expandable Booking Details Panel with QR & Per-Seat Prices */}
                {expanded && (
                  <div className="border-t border-white/[0.08] bg-black/35 p-5">
                    {!full ? (
                      <div className="flex items-center gap-2 text-[12.5px] text-[#a1a1aa]">
                        <Loader2 size={14} className="animate-spin text-amber-400" />
                        Loading itemized booking details…
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {itemizedSeats.length > 0 && (
                          <NetflixCinemaTicketStubs
                            movie={b.showtime?.movie}
                            cinemaName={b.showtime?.hall?.cinema?.name || 'Cinema'}
                            hallName={b.showtime?.hall?.name || ''}
                            showDateLabel={formatBookingDate(b.showtime?.starts_at, tz)}
                            referenceCode={b.reference_code}
                            seats={itemizedSeats}
                            currencyCode={full.currency_code}
                            currencyExponent={exp}
                            isSimulated={Boolean(b.payments?.[0]?.is_simulated)}
                            compact
                          />
                        )}
                      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
                        <div className="space-y-2.5 text-[12.5px]">
                          <p className="font-bold uppercase tracking-wider text-[#a1a1aa]">
                            Itemized Seats
                          </p>
                          <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-black/30 px-3">
                            {itemizedSeats.map((s) => (
                              <div key={s.id} className="flex items-center justify-between py-2">
                                <span className="text-[#e5e5e7]">
                                  <strong className="text-amber-300">Seat {s.label}</strong> ·{' '}
                                  {s.section} ({s.tier})
                                </span>
                                <span className="font-semibold tabular-nums text-white">
                                  {formatMoneyMinor(s.priceMinor, full.currency_code, exp)}
                                </span>
                              </div>
                            ))}
                          </div>
                          <p className="text-[11.5px] text-[#8e8e93]">
                            Payment Ref:{' '}
                            <span className="font-mono text-[#d4d4d8]">
                              {full.payments?.[0]?.reference_code || '—'}
                            </span>{' '}
                            · Method: {full.payments?.[0]?.method || 'simulated'}
                          </p>
                        </div>

                        {full.ticket_qr_token && (
                          <TicketQrCode value={full.ticket_qr_token} size={116} />
                        )}
                      </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
