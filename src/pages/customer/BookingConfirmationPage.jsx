import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Info,
  Loader2,
  MapPin,
  Printer,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { TitleArtwork } from '../../components/customer';
import TicketQrCode from '../../components/theaters/TicketQrCode';
import TheaterCapabilityBadges from '../../components/theaters/TheaterCapabilityBadges';
import { buildBookingTicketsPath, ROUTES } from '../../routes/routePaths';
import { fetchBookingById } from '../../services/bookingService';
import { formatMoneyMinor } from '../../utils/formatters';
import { formatTierName } from '../../utils/seating';

function formatTicketDateTime(iso, tz) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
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
        <Loader2 size={28} className="animate-spin text-primary" />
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

  const currencyCode = String(booking.currency_code || 'PKR').trim().toUpperCase();
  const exp =
    booking.showtime?.hall?.cinema?.country?.currency?.minor_unit_exponent ??
    (currencyCode === 'PKR' || currencyCode === 'KRW' || currencyCode === 'JPY' ? 0 : 2);
  const tz = booking.showtime?.hall?.cinema?.timezone;
  const cinema = booking.showtime?.hall?.cinema;
  const hall = booking.showtime?.hall;
  const movie = booking.showtime?.movie;
  const itemizedSeats = (booking.booking_seats || [])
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
  const payment = booking.payments?.[0] || null;
  const serviceFeeMinor = Number(booking.service_fee_minor || 0);
  const subtotalMinor = Number(booking.subtotal_minor ?? booking.total_minor ?? 0);

  return (
    <div className="mx-auto max-w-[700px] px-4 pb-24 pt-6 sm:pt-8 print:max-w-full print:px-0 print:py-0">
      {/* Screen-only Simulated Checkout Notice Banner */}
      <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-[12px] text-amber-100 print:hidden">
        <Info size={15} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
        <span>
          <strong>Simulated Booking — No Real Charge.</strong> Payment ref{' '}
          <span className="font-mono text-white">{payment?.reference_code || 'SIM'}</span>.
        </span>
      </div>

      {/* Signature Netflix Cinema Pass / Printable Single-Page Receipt */}
      <article className="break-inside-avoid overflow-hidden rounded-[20px] border border-white/[0.14] bg-[#0f0f12] shadow-[0_32px_80px_rgba(0,0,0,0.85)] print:rounded-[16px] print:border-[#2a2a30] print:shadow-none">
        {/* Top Netflix Red Brand Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#E50914] via-[#B20710] to-[#74050B] px-6 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <img
              src="/assets/branding/netflix-logo.png"
              alt="Netflix"
              className="h-6 w-auto object-contain brightness-0 invert drop-shadow"
            />
            <span className="h-4 w-px bg-white/35" aria-hidden="true" />
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.24em] text-white/95">
              Cinema Pass
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white ring-1 ring-white/30">
              <CheckCircle2 size={11} />
              {booking.status}
            </span>
            <span className="font-mono text-[12px] font-extrabold tracking-wider text-white/95">
              {booking.reference_code}
            </span>
          </div>
        </div>

        {/* Title & Venue Showcase with Show Backdrop & Thumbnail */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#231013] via-[#131317] to-[#0f0f12] px-6 py-5 sm:px-7 sm:py-6">
          {movie && (
            <>
              <div className="pointer-events-none absolute inset-0 opacity-30">
                <TitleArtwork
                  movie={movie}
                  variant="hero"
                  showFallbackTitle={false}
                  imgClassName="object-cover object-center blur-[2px] scale-105"
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0f0f12]/95 via-[#0f0f12]/80 to-[#0f0f12]/55"
              />
            </>
          )}

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-2.5">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-amber-300">
                Premiere Admit · {itemizedSeats.length}{' '}
                {itemizedSeats.length === 1 ? 'Guest' : 'Guests'}
              </p>

              <h1 className="font-display text-[26px] font-black leading-[1.08] tracking-tight text-white drop-shadow sm:text-[32px]">
                {movie?.title || 'Cinema Ticket'}
              </h1>

              <div className="space-y-1 text-[13px] text-[#e5e5e7]">
                <p className="flex items-start gap-2 font-semibold text-white">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-[#E50914]" />
                  <span>
                    {cinema?.name || 'Cinema'} · {hall?.name || 'Auditorium'}
                  </span>
                </p>
                {cinema?.address && (
                  <p className="pl-[22px] text-[11.5px] text-[#c4c4ca]">{cinema.address}</p>
                )}
                <p className="flex items-center gap-2 font-medium text-[#e5e5e7]">
                  <Calendar size={14} className="shrink-0 text-amber-300" />
                  <span>{formatTicketDateTime(booking.showtime?.starts_at, tz)}</span>
                </p>
              </div>

              <div className="pt-0.5">
                <TheaterCapabilityBadges
                  projectionFormats={
                    booking.showtime?.projection_format ? [booking.showtime.projection_format] : []
                  }
                  audioFormats={
                    booking.showtime?.audio_format ? [booking.showtime.audio_format] : []
                  }
                  experiences={booking.showtime?.experience ? [booking.showtime.experience] : []}
                  compact
                />
              </div>
            </div>

            {movie && (
              <div className="mx-auto w-[108px] shrink-0 overflow-hidden rounded-xl bg-[#18181b] shadow-[0_14px_34px_rgba(0,0,0,0.8)] ring-1 ring-white/25 sm:mx-0 sm:w-[118px]">
                <div className="aspect-[9/16] w-full">
                  <TitleArtwork
                    movie={movie}
                    variant="thumb"
                    preferPoster
                    loading="eager"
                    showFallbackTitle={false}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Authentic Perforated Ticket Divider */}
        <div className="relative flex items-center bg-[#0f0f12]">
          <span className="h-6 w-3 rounded-r-full border-y border-r border-white/15 bg-[#141414] print:bg-[#0b0b0d]" />
          <div className="h-px flex-1 border-t-2 border-dashed border-white/15" />
          <span className="h-6 w-3 rounded-l-full border-y border-l border-white/15 bg-[#141414] print:bg-[#0b0b0d]" />
        </div>

        {/* Boarding-Pass Stub + QR Verification */}
        <div className="space-y-5 px-6 py-5 sm:px-7">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-[13px]">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e8e93]">
                    Booking Reference
                  </p>
                  <p className="mt-0.5 font-mono text-[15px] font-extrabold text-white">
                    {booking.reference_code}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e8e93]">
                    Payment Reference
                  </p>
                  <p className="mt-0.5 font-mono text-[13px] font-semibold text-[#e5e5e7]">
                    {payment?.reference_code || 'SIM-DEMO'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e8e93]">
                    Payment Mode
                  </p>
                  <p className="mt-0.5 font-semibold text-amber-300">
                    {payment?.is_simulated ? 'Simulated (No Charge)' : payment?.status || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e8e93]">
                    Total Paid ({currencyCode})
                  </p>
                  <p className="mt-0.5 text-[19px] font-black tabular-nums text-white">
                    {formatMoneyMinor(booking.total_minor, currencyCode, exp)}
                  </p>
                </div>
              </div>

              {/* Seat Pill Row */}
              {itemizedSeats.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8e8e93]">
                    Reserved Seats ({itemizedSeats.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {itemizedSeats.map((s) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center rounded-md border border-[#E50914]/50 bg-[#E50914]/15 px-2.5 py-1 font-mono text-[12px] font-bold text-white"
                      >
                        {s.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {booking.ticket_qr_token && (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-black/50 p-3">
                <div className="relative p-1">
                  {/* Red viewfinder corner accents */}
                  <span className="pointer-events-none absolute left-0 top-0 h-3 w-3 rounded-tl border-l-2 border-t-2 border-[#E50914]" />
                  <span className="pointer-events-none absolute right-0 top-0 h-3 w-3 rounded-tr border-r-2 border-t-2 border-[#E50914]" />
                  <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 rounded-bl border-b-2 border-l-2 border-[#E50914]" />
                  <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 rounded-br border-b-2 border-r-2 border-[#E50914]" />
                  <TicketQrCode value={booking.ticket_qr_token} size={126} />
                </div>
                <span className="text-[9.5px] font-bold uppercase tracking-[0.18em] text-[#d4d4d8]">
                  Scan at Cinema Gate
                </span>
              </div>
            )}
          </div>

          {/* Itemized Per-Seat Receipt Table */}
          {itemizedSeats.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#16161a]">
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.03] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#a1a1aa]">
                <span>Itemized Receipt</span>
                <span>Amount ({currencyCode})</span>
              </div>
              <div className="divide-y divide-white/[0.06] px-4">
                {itemizedSeats.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 py-2 text-[12.5px]"
                  >
                    <span className="text-[#e5e5e7]">
                      <strong className="text-white">Seat {s.label}</strong>
                      <span className="text-[#9b9ba1]">
                        {' '}
                        · {s.section} ({s.tier})
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums text-white">
                      {formatMoneyMinor(s.priceMinor, currencyCode, exp)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between py-2 text-[12px] text-[#a1a1aa]">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-[#e5e5e7]">
                    {formatMoneyMinor(subtotalMinor, currencyCode, exp)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-[12px] text-[#a1a1aa]">
                  <span>Service Fee</span>
                  <span className="tabular-nums text-[#e5e5e7]">
                    {formatMoneyMinor(serviceFeeMinor, currencyCode, exp)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5 text-[14px] font-black text-white">
                  <span>Total Paid</span>
                  <span className="tabular-nums text-[#E50914]">
                    {formatMoneyMinor(booking.total_minor, currencyCode, exp)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Security Token & Official Footer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5 text-[10.5px] text-[#8e8e93]">
            <div className="flex items-center gap-2">
              <img
                src="/assets/branding/netflix-mark.png"
                alt=""
                aria-hidden="true"
                className="h-4 w-4 opacity-90"
              />
              <span className="inline-flex items-center gap-1 font-semibold text-[#bcbcc2]">
                <ShieldCheck size={12} className="text-emerald-400" />
                Verified Digital Pass
              </span>
              {booking.ticket_qr_token && (
                <span className="hidden font-mono text-[9.5px] text-[#71717a] sm:inline">
                  · {booking.ticket_qr_token.slice(0, 16)}…
                </span>
              )}
            </div>
            <span className="font-medium text-[#8e8e93]">
              Simulated Booking — No Real Charge · Single Entry
            </span>
          </div>

          {/* Screen-only Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-white px-5 text-[13px] font-bold text-black transition-colors hover:bg-neutral-200"
            >
              <Printer size={14} />
              Print Receipt
            </button>
            <Link
              to={buildBookingTicketsPath(booking.id)}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[#E50914] px-5 text-[13px] font-bold text-white shadow-lg transition-colors hover:bg-[#c11119]"
            >
              <Ticket size={15} />
              Separate 2-Sided Tickets ({itemizedSeats.length})
            </Link>
            <Link to={ROUTES.MY_BOOKINGS}>
              <Button variant="secondary" size="md" className="rounded-md">
                My Bookings
              </Button>
            </Link>
            <Link to={ROUTES.THEATERS}>
              <Button variant="secondary" size="md" className="rounded-md">
                Browse Theaters
              </Button>
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}
