import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiFetch, ApiRequestError } from '../services/apiClient';
import type { EventSeatsResponse, EventSummary, HoldResponse, SeatDto, SeatUpdateMessage } from '../types/api';
import { useAuth } from '../hooks/useAuth';
import { useSeatStomp } from '../hooks/useSeatStomp';
import { formatEventDate } from '../components/EventCard';

function formatCountdown(expiresAtIso: string | null): string {
  if (!expiresAtIso) return '00:00';
  const diffSec = Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - Date.now()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function EventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [activeHold, setActiveHold] = useState<HoldResponse | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [countdownLabel, setCountdownLabel] = useState<string>('05:00');
  const [imgError, setImgError] = useState(false);

  const {
    data: event,
    isLoading: eventLoading,
    isError: eventError,
  } = useQuery<EventSummary>({
    queryKey: ['event', slug],
    queryFn: () => apiFetch<EventSummary>(`/api/v1/events/${slug}`),
    enabled: Boolean(slug),
  });

  const {
    data: seatData,
    isLoading: seatsLoading,
    refetch: refetchSeats,
  } = useQuery<EventSeatsResponse>({
    queryKey: ['event-seats', event?.id],
    queryFn: () => apiFetch<EventSeatsResponse>(`/api/v1/events/${event!.id}/seats`),
    enabled: Boolean(event?.id),
  });

  const handleSeatUpdate = useCallback(
    (msg: SeatUpdateMessage) => {
      queryClient.setQueryData<EventSeatsResponse>(['event-seats', msg.eventId], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          seats: prev.seats.map((s) =>
            s.seatId === msg.seatId
              ? {
                  ...s,
                  status: msg.status,
                  holdExpiresAt: msg.expiresAt,
                  heldByMe: msg.status === 'HELD' && activeHold?.seatId === msg.seatId ? true : false,
                }
              : s
          ),
        };
      });
      if (activeHold && msg.seatId === activeHold.seatId && msg.status !== 'HELD') {
        setActiveHold(null);
      }
      if (selectedSeatId === msg.seatId && msg.status !== 'AVAILABLE') {
        setSelectedSeatId(null);
      }
    },
    [queryClient, activeHold, selectedSeatId]
  );

  const { connected: stompConnected } = useSeatStomp(event?.id, handleSeatUpdate, () => {
    refetchSeats();
  });

  useEffect(() => {
    if (!activeHold) return;
    setCountdownLabel(formatCountdown(activeHold.expiresAt));
    const timer = setInterval(() => {
      const remaining = new Date(activeHold.expiresAt).getTime() - Date.now();
      if (remaining <= 0) {
        setCountdownLabel('00:00');
        setActiveHold(null);
        setHoldError('Your 5-minute hold expired on the server. Please select an available seat.');
        refetchSeats();
        clearInterval(timer);
      } else {
        setCountdownLabel(formatCountdown(activeHold.expiresAt));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeHold, refetchSeats]);

  const holdMutation = useMutation({
    mutationFn: async (seatId: string) => {
      return apiFetch<HoldResponse>(`/api/v1/events/${event!.id}/seats/${seatId}/holds`, {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
      });
    },
    onSuccess: (hold) => {
      setHoldError(null);
      setActiveHold(hold);
      setSelectedSeatId(null);
      refetchSeats();
    },
    onError: (err) => {
      if (err instanceof ApiRequestError) {
        setHoldError(err.message);
      } else {
        setHoldError('Could not acquire seat hold. Please retry.');
      }
      refetchSeats();
    },
  });

  const releaseMutation = useMutation({
    mutationFn: async (holdId: string) => {
      await apiFetch<void>(`/api/v1/holds/${holdId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      setActiveHold(null);
      setHoldError(null);
      refetchSeats();
    },
  });

  const groupedSections = useMemo(() => {
    const seats = seatData?.seats || [];
    const map = new Map<string, Map<string, SeatDto[]>>();
    for (const s of seats) {
      if (!map.has(s.sectionName)) map.set(s.sectionName, new Map());
      const rows = map.get(s.sectionName)!;
      if (!rows.has(s.rowLabel)) rows.set(s.rowLabel, []);
      rows.get(s.rowLabel)!.push(s);
    }
    return Array.from(map.entries()).map(([sectionName, rows]) => ({
      sectionName,
      rows: Array.from(rows.entries()).map(([rowLabel, rowSeats]) => ({ rowLabel, seats: rowSeats })),
    }));
  }, [seatData]);

  const selectedSeat = useMemo(() => {
    const id = activeHold?.seatId || selectedSeatId;
    return seatData?.seats.find((s) => s.seatId === id) || null;
  }, [seatData, activeHold, selectedSeatId]);

  if (eventLoading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-64 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
        <div className="h-96 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
      </div>
    );
  }

  if (eventError || !event) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold font-display text-[#141526]">Event Not Found</h1>
        <p className="text-sm text-[#5D6178]">This event may have been archived or removed.</p>
        <Link
          to="/events"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#6453E8] rounded-xl"
        >
          Back to Explore Events
        </Link>
      </div>
    );
  }

  const handleRequestHold = () => {
    if (!user) {
      navigate(`/login?redirect=/events/${event.slug}`);
      return;
    }
    if (!selectedSeatId) return;
    setHoldError(null);
    holdMutation.mutate(selectedSeatId);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D6178] hover:text-[#6453E8] transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Explore Events
      </Link>

      {/* Event Hero Card */}
      <div className="bg-white rounded-[24px] border border-[#E7E7F3] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 relative min-h-[240px] bg-[#EDEAFD]">
          {!imgError && event.heroImageUrl ? (
            <img
              src={event.heroImageUrl}
              alt={event.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm font-semibold text-[#6453E8]">
              {event.title}
            </div>
          )}
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6453E8]">
              <span>{event.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#5D6178]">{event.city}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#141526] font-semibold">{event.status}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-[#141526] text-balance">
              {event.title}
            </h1>
            <p className="text-sm text-[#545870] leading-relaxed">{event.description}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#F0F0F8] text-xs text-[#545870]">
            <div className="flex items-start gap-2">
              <Calendar className="w-4 h-4 text-[#6453E8] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#141526]">Date &amp; Time</div>
                <div>{formatEventDate(event.startsAt, event.timezone)}</div>
                <div className="text-[#7A7E96]">Timezone: {event.timezone}</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#6453E8] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#141526]">{event.venueName}</div>
                <div>{event.address}</div>
              </div>
            </div>
          </div>

          {event.accessNotes && (
            <div className="flex items-start gap-2 text-xs text-[#5D6178] bg-[#F7F7FC] p-3 rounded-xl">
              <Info className="w-4 h-4 text-[#6453E8] shrink-0 mt-0.5" />
              <span>{event.accessNotes}</span>
            </div>
          )}
        </div>
      </div>

      {/* Seat Map + Order Summary Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Seat Map */}
        <div className="lg:col-span-8 bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F0F0F8]">
            <div>
              <h2 className="text-lg font-bold font-display text-[#141526]">Venue Seat Map</h2>
              <p className="text-xs text-[#5D6178]">
                Select an available seat to initiate a 5-minute temporary Redis hold.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  stompConnected ? 'text-[#16A34A]' : 'text-[#D97706]'
                }`}
              >
                {stompConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {stompConnected ? 'Live STOMP sync' : 'Reconnecting'}
              </span>
              <button
                type="button"
                onClick={() => refetchSeats()}
                aria-label="Refresh seat map"
                className="p-2 rounded-xl border border-[#E7E7F3] text-[#5D6178] hover:text-[#141526] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Legend (State never conveyed by color alone) */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#545870]">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-[#F0EEFE] border border-[#C9C3FA] inline-block" />
              <span>Available</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-[#6453E8] inline-block" />
              <span>Selected / Yours</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-[#FEF3C7] border border-[#F59E0B] inline-block" />
              <span>Temporarily Held</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-[#E7E7F3] inline-block" />
              <span>Sold / Unavailable</span>
            </div>
          </div>

          {/* Stage Indicator */}
          <div className="w-full py-2.5 rounded-xl bg-[#F7F7FC] border border-[#E7E7F3] text-center text-xs font-semibold tracking-widest text-[#6B7088] uppercase">
            Stage / Performance Area
          </div>

          {seatsLoading ? (
            <div className="h-64 bg-[#F7F7FC] rounded-2xl animate-pulse" />
          ) : groupedSections.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#5D6178]">
              No seats configured for this venue yet.
            </div>
          ) : (
            <div className="space-y-8">
              {groupedSections.map((sec) => (
                <div key={sec.sectionName} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#141526]">{sec.sectionName}</h3>
                    <span className="text-xs text-[#7A7E96] tabular-nums">
                      ${sec.rows[0]?.seats[0]?.price.toFixed(0)}–$
                      {Math.max(...sec.rows.flatMap((r) => r.seats.map((s) => s.price))).toFixed(0)}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {sec.rows.map((row) => (
                      <div key={row.rowLabel} className="flex items-center gap-3 flex-wrap">
                        <span className="w-12 text-xs font-mono font-semibold text-[#6B7088]">
                          Row {row.rowLabel}
                        </span>
                        <div className="flex items-center gap-2 flex-wrap">
                          {row.seats.map((seat) => {
                            const isSelected = selectedSeatId === seat.seatId || activeHold?.seatId === seat.seatId;
                            const isAvailable = seat.status === 'AVAILABLE';
                            const isHeld = seat.status === 'HELD';
                            const disabled = !isAvailable && !(isHeld && seat.heldByMe);

                            let styleClass =
                              'bg-[#F0EEFE] text-[#4F3ED4] border-[#D5CFF9] hover:bg-[#E2DCFD] cursor-pointer';
                            if (isSelected || (isHeld && seat.heldByMe)) {
                              styleClass = 'bg-[#6453E8] text-white border-[#6453E8] shadow-sm cursor-pointer';
                            } else if (isHeld) {
                              styleClass =
                                'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B] cursor-not-allowed opacity-90';
                            } else if (!isAvailable) {
                              styleClass =
                                'bg-[#ECECF4] text-[#989CB0] border-[#E0E0EC] cursor-not-allowed line-through';
                            }

                            return (
                              <button
                                key={seat.seatId}
                                type="button"
                                disabled={disabled || Boolean(activeHold && activeHold.seatId !== seat.seatId)}
                                onClick={() => {
                                  setHoldError(null);
                                  setSelectedSeatId((prev) => (prev === seat.seatId ? null : seat.seatId));
                                }}
                                aria-label={`${sec.sectionName} Row ${row.rowLabel} Seat ${seat.seatNumber} $${seat.price} ${seat.status}`}
                                title={`${sec.sectionName} · Row ${row.rowLabel} · Seat ${seat.seatNumber} ($${seat.price}) — ${seat.status}`}
                                className={`min-w-[44px] h-11 px-2.5 rounded-xl border text-xs font-mono font-semibold transition-all focus-visible:outline-2 focus-visible:outline-[#6453E8] ${styleClass}`}
                              >
                                {seat.seatNumber}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Order & Hold Summary */}
        <aside className="lg:col-span-4 bg-white rounded-[24px] border border-[#E7E7F3] p-6 space-y-5 lg:sticky lg:top-24">
          <div className="space-y-1">
            <h2 className="text-lg font-bold font-display text-[#141526]">Seat Summary</h2>
            <p className="text-xs text-[#5D6178]">
              Holds last 5 minutes (300s). A hold is not a purchase until checkout confirms.
            </p>
          </div>

          {holdError && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{holdError}</span>
            </div>
          )}

          {activeHold ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F0EEFE] border border-[#D5CFF9] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F3ED4]">
                    <CheckCircle2 className="w-4 h-4" /> Seat Temporarily Held
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-mono font-bold text-[#141526] tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#6453E8]" />
                    {countdownLabel}
                  </span>
                </div>
                {selectedSeat && (
                  <div className="text-xs text-[#141526] space-y-1">
                    <div className="font-semibold">
                      {selectedSeat.sectionName} · Row {selectedSeat.rowLabel} · Seat {selectedSeat.seatNumber}
                    </div>
                    <div className="text-[#545870] flex items-center justify-between">
                      <span>{selectedSeat.seatType} Ticket</span>
                      <span className="font-mono font-bold text-[#141526] tabular-nums">
                        ${selectedSeat.price.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate(`/checkout/${activeHold.holdId}`)}
                className="w-full py-3 px-4 bg-[#6453E8] hover:bg-[#5342D6] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Continue to Checkout
              </button>

              <button
                type="button"
                disabled={releaseMutation.isPending}
                onClick={() => releaseMutation.mutate(activeHold.holdId)}
                className="w-full py-2.5 px-4 bg-[#F7F7FC] hover:bg-[#ECECF6] text-[#141526] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {releaseMutation.isPending ? 'Releasing...' : 'Release Hold'}
              </button>
            </div>
          ) : selectedSeat ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F7F7FC] border border-[#E7E7F3] space-y-2">
                <div className="text-xs text-[#5D6178]">Selected Seat</div>
                <div className="text-sm font-bold text-[#141526]">
                  {selectedSeat.sectionName} · Row {selectedSeat.rowLabel} · Seat {selectedSeat.seatNumber}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#E7E7F3] text-sm">
                  <span className="text-[#545870]">{selectedSeat.seatType} Price</span>
                  <span className="font-mono font-bold text-[#141526] tabular-nums">
                    ${selectedSeat.price.toFixed(2)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={holdMutation.isPending || event.status !== 'PUBLISHED'}
                onClick={handleRequestHold}
                className="w-full py-3 px-4 bg-[#6453E8] hover:bg-[#5342D6] disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {holdMutation.isPending
                  ? 'Locking Seat in Redis...'
                  : user
                    ? 'Hold Seat for 5 Minutes'
                    : 'Sign In to Hold Seat'}
              </button>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[#7A7E96] bg-[#F7F7FC] rounded-2xl border border-dashed border-[#D8D8EC]">
              Click any available seat on the map to inspect its price and place a temporary hold.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
