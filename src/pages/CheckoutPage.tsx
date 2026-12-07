import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, CreditCard, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiRequestError } from '../services/apiClient';
import type { BookingResponse, HoldResponse } from '../types/api';
import { formatEventDate } from '../components/EventCard';

export function CheckoutPage() {
  const { holdId } = useParams<{ holdId: string }>();
  const navigate = useNavigate();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'wallet'>('card');
  const [remainingSec, setRemainingSec] = useState<number>(300);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const {
    data: hold,
    isLoading,
    isError,
    error,
  } = useQuery<HoldResponse>({
    queryKey: ['hold', holdId],
    queryFn: () => apiFetch<HoldResponse>(`/api/v1/holds/${holdId}`),
    enabled: Boolean(holdId),
    retry: false,
  });

  useEffect(() => {
    if (!hold?.expiresAt) return;
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(hold.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [hold?.expiresAt]);

  const confirmMutation = useMutation({
    mutationFn: () =>
      apiFetch<BookingResponse>(`/api/v1/holds/${holdId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey, paymentMethod }),
      }),
    onSuccess: (booking) => {
      navigate(`/account/bookings/${booking.bookingRef}`);
    },
    onError: (err) => {
      if (err instanceof ApiRequestError) {
        setConfirmError(err.message);
      } else {
        setConfirmError('Confirmation failed. Please try again.');
      }
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-[840px] mx-auto px-4 sm:px-6 py-12">
        <div className="h-80 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
      </div>
    );
  }

  if (isError || !hold) {
    const msg =
      error instanceof ApiRequestError
        ? error.message
        : 'This seat hold has expired or could not be found.';
    return (
      <div className="max-w-[640px] mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-[24px] border border-[#E7E7F3] p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto" />
          <h1 className="text-2xl font-bold font-display text-[#141526]">Hold Unavailable</h1>
          <p className="text-sm text-[#545870]">{msg}</p>
          <Link
            to="/events"
            className="inline-flex px-5 py-2.5 text-sm font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl"
          >
            Choose Another Seat
          </Link>
        </div>
      </div>
    );
  }

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const expired = remainingSec <= 0;

  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-[#141526]">
            Confirm Your Booking
          </h1>
          <p className="text-sm text-[#5D6178]">
            Simulated checkout commits your booking inside a PostgreSQL transaction.
          </p>
        </div>
        <div
          className={`px-4 py-2 rounded-xl border text-sm font-mono font-bold tabular-nums inline-flex items-center gap-2 ${
            expired
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#F0EEFE] border-[#D5CFF9] text-[#4F3ED4]'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>{expired ? 'EXPIRED' : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`}</span>
        </div>
      </div>

      {confirmError && (
        <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C] flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">Confirmation could not complete</div>
            <div>{confirmError}</div>
            {hold.eventSlug && (
              <Link to={`/events/${hold.eventSlug}`} className="inline-block underline font-semibold pt-1">
                Return to seat map
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-7 bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-6">
          <div className="space-y-2">
            <h2 className="text-base font-bold font-display text-[#141526]">Simulated Payment Method</h2>
            <p className="text-xs text-[#5D6178]">
              No real card is charged in MVP. Confirmation executes server-side hold verification and DB locking.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPaymentMethod('card')}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                paymentMethod === 'card'
                  ? 'border-[#6453E8] bg-[#F0EEFE]/50'
                  : 'border-[#E7E7F3] hover:border-[#C9C3FA]'
              }`}
            >
              <CreditCard className="w-5 h-5 text-[#6453E8] mb-2" />
              <div className="text-sm font-semibold text-[#141526]">Simulated Card</div>
              <div className="text-xs text-[#5D6178]">Visa ···· 4242</div>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('wallet')}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                paymentMethod === 'wallet'
                  ? 'border-[#6453E8] bg-[#F0EEFE]/50'
                  : 'border-[#E7E7F3] hover:border-[#C9C3FA]'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 text-[#6453E8] mb-2" />
              <div className="text-sm font-semibold text-[#141526]">Instant Demo Pass</div>
              <div className="text-xs text-[#5D6178]">Direct sandbox settlement</div>
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F7FC] border border-[#E7E7F3] flex items-start gap-3 text-xs text-[#545870]">
            <ShieldCheck className="w-4 h-4 text-[#6453E8] shrink-0 mt-0.5" />
            <div>
              Idempotency key <code className="font-mono text-[#141526]">{idempotencyKey.slice(0, 12)}...</code> ensures safe retries without duplicate bookings.
            </div>
          </div>
        </div>

        <div className="md:col-span-5 bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-5">
          <div className="space-y-1 pb-4 border-b border-[#F0F0F8]">
            <div className="text-xs font-medium text-[#6453E8]">Order Summary</div>
            <div className="text-base font-bold font-display text-[#141526]">{hold.eventTitle}</div>
            <div className="text-xs text-[#5D6178]">
              {hold.venueName} · {hold.city}
            </div>
            {hold.startsAt && (
              <div className="text-xs text-[#5D6178]">{formatEventDate(hold.startsAt, hold.timezone)}</div>
            )}
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#545870]">
                {hold.sectionName} · Row {hold.rowLabel} · Seat {hold.seatNumber}
              </span>
              <span className="font-mono font-semibold tabular-nums">${(hold.price ?? 0).toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#7A7E96]">
              <span>Service &amp; Infrastructure Fee</span>
              <span className="font-mono tabular-nums">$0.00</span>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[#F0F0F8] font-bold text-base">
              <span>Total</span>
              <span className="font-mono tabular-nums">${(hold.price ?? 0).toFixed(2)} USD</span>
            </div>
          </div>

          <button
            type="button"
            disabled={expired || confirmMutation.isPending}
            onClick={() => confirmMutation.mutate()}
            className="w-full py-3 px-4 bg-[#6453E8] hover:bg-[#5342D6] disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {confirmMutation.isPending ? 'Committing Transaction...' : 'Confirm & Issue Ticket'}
          </button>
        </div>
      </div>
    </div>
  );
}
