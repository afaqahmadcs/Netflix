import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  CreditCard,
  FlaskConical,
  Loader2,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { Button, EmptyState } from '../../components/common';
import { useEngagement } from '../../context/EngagementContext';
import {
  buildBookingConfirmationPath,
  buildSeatSelectionPath,
  ROUTES,
} from '../../routes/routePaths';
import {
  createBookingAtomic,
  fetchShowtimeContext,
  fetchShowtimeSeatMap,
} from '../../services/bookingService';
import { cn } from '../../utils/formatters';
import { getSeatKey, summarizeSeatSelection } from '../../utils/seating';

const SIMULATED_METHODS = [
  { id: 'simulated_card', label: 'Simulated Card (Demo)' },
  { id: 'simulated_easypaisa', label: 'Simulated EasyPaisa (Demo)' },
  { id: 'simulated_jazzcash', label: 'Simulated JazzCash (Demo)' },
  { id: 'simulated_bank', label: 'Simulated Bank Transfer (Demo)' },
];

export default function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useEngagement();

  const showtimeId = searchParams.get('showtime') || '';
  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const [context, setContext] = useState(null);
  const [heldSeats, setHeldSeats] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('simulated_card');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadCheckout = useCallback(async () => {
    if (!showtimeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ctx, seatRows] = await Promise.all([
        fetchShowtimeContext(showtimeId),
        fetchShowtimeSeatMap(showtimeId),
      ]);
      setContext(ctx);
      setHeldSeats(seatRows.filter((s) => s.is_held_by_me && s.effective_state === 'held'));
    } catch (err) {
      setError(err?.message || 'Unable to load checkout details.');
    } finally {
      setLoading(false);
    }
  }, [showtimeId]);

  useEffect(() => {
    loadCheckout();
  }, [loadCheckout]);

  const holdExpiry = useMemo(() => {
    if (heldSeats.length === 0) return null;
    return heldSeats.map((s) => s.my_hold_expires_at).filter(Boolean).sort()[0] || null;
  }, [heldSeats]);

  useEffect(() => {
    if (!holdExpiry) return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [holdExpiry]);

  const secondsLeft = holdExpiry
    ? Math.max(0, Math.floor((new Date(holdExpiry).getTime() - nowMs) / 1000))
    : 0;
  const countdown = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  const summary = useMemo(
    () =>
      summarizeSeatSelection(
        heldSeats,
        heldSeats.map(getSeatKey),
        context?.currencyCode || 'PKR',
        context?.currencyExponent ?? 0,
        'showtime'
      ),
    [heldSeats, context]
  );

  const handleConfirm = async () => {
    if (!showtimeId || heldSeats.length === 0 || secondsLeft <= 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await createBookingAtomic({
        showtimeId,
        showtimeSeatIds: heldSeats.map(getSeatKey),
        paymentMethod,
        idempotencyKey: idempotencyKeyRef.current,
      });
      if (result?.booking_id) {
        navigate(buildBookingConfirmationPath(result.booking_id), { replace: true });
      } else {
        setError('Booking could not be confirmed.');
      }
    } catch (err) {
      setError(err?.message || 'Unable to complete simulated booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-amber-400" />
      </div>
    );
  }

  if (!showtimeId || !context) {
    return (
      <div className="mx-auto max-w-2xl px-[3.5%] py-16">
        <EmptyState
          icon={Ticket}
          title="No active seat hold to check out"
          description="Choose a real scheduled showtime and hold seats in the 3D/2D auditorium first."
          action={
            <Link to={ROUTES.THEATERS}>
              <Button variant="primary" size="md">
                Explore Theaters
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl px-[3.5%] py-16">
        <EmptyState
          icon={ShieldCheck}
          title="Sign in required for checkout"
          description="Please sign in to finalize your held seats."
          action={
            <Link to={ROUTES.LOGIN}>
              <Button variant="primary" size="md">
                Sign In
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (heldSeats.length === 0 || secondsLeft <= 0) {
    return (
      <div className="mx-auto max-w-2xl px-[3.5%] py-16">
        <EmptyState
          icon={Clock}
          title="Seat hold expired"
          description="Your temporary seat reservation has expired or was released. Please re-select your seats."
          action={
            <Link to={buildSeatSelectionPath(context.movie?.slug || 'movie', showtimeId)}>
              <Button variant="primary" size="md">
                Back to Seat Selection
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-[3.5%] pb-24 pt-6 sm:pt-10">
      <Link
        to={buildSeatSelectionPath(context.movie?.slug || 'movie', showtimeId)}
        className="mb-5 inline-flex items-center gap-2 text-[13px] font-medium text-[#bcbcc2] hover:text-white"
      >
        <ArrowLeft size={15} />
        Back to Seat Selection
      </Link>

      {/* Honest Demo / Simulated Payment Banner */}
      <div className="mb-6 flex items-start gap-3 rounded-[14px] border border-amber-400/35 bg-amber-500/12 px-4 py-3.5 text-[13px] text-amber-100">
        <FlaskConical size={17} className="mt-0.5 shrink-0 text-amber-300" />
        <div>
          <p className="font-bold">Demo / Simulated Payment — No Real Charge</p>
          <p className="mt-0.5 text-[12px] text-amber-100/80">
            This transaction uses Migration 006&apos;s atomic booking RPC with simulated payment
            recording. No card or wallet will be charged.
          </p>
        </div>
      </div>

      <div className="space-y-6 rounded-[18px] border border-white/[0.1] bg-[#181818] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
              Order Summary
            </p>
            <h1 className="mt-1 text-[24px] font-black text-white">
              {context.movie?.title}
            </h1>
            <p className="mt-1 text-[13px] text-[#bcbcc2]">
              {context.cinema?.name} · {context.hall?.name}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/45 bg-primary/15 px-3 py-1 text-[12px] font-bold tabular-nums text-red-100">
            <Clock size={13} />
            Hold expires in {countdown}
          </span>
        </div>

        <div className="space-y-2.5 text-[14px]">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#a1a1aa]">Held Seats ({summary.seatCount})</span>
            <span className="font-bold text-amber-300">{summary.labels.join(', ')}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#a1a1aa]">Currency</span>
            <span className="font-semibold text-white">{context.currencyCode}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] pt-3 text-[16px]">
            <span className="font-bold text-white">Total (Simulated)</span>
            <span className="font-black tabular-nums text-white">{summary.formattedTotal}</span>
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          <p className="text-[12px] font-bold uppercase tracking-wider text-[#a1a1aa]">
            Simulated Payment Method
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SIMULATED_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMethod(m.id)}
                className={cn(
                  'flex items-center gap-2.5 rounded-[12px] border px-3.5 py-3 text-left text-[13px] font-semibold transition-colors',
                  paymentMethod === m.id
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-[#121214] text-[#d4d4d8] hover:border-white/25'
                )}
              >
                <CreditCard size={15} className="shrink-0" />
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-[10px] border border-rose-400/35 bg-rose-950/70 px-3.5 py-2.5 text-[12.5px] text-rose-100">
            <AlertCircle size={15} className="shrink-0" />
            {error}
          </div>
        )}

        <Button
          variant="primary"
          size="lg"
          disabled={submitting}
          onClick={handleConfirm}
          className="w-full rounded-full bg-amber-500 font-bold text-black hover:bg-amber-400"
        >
          {submitting ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
          Confirm Simulated Booking · {summary.formattedTotal}
        </Button>
      </div>
    </div>
  );
}
