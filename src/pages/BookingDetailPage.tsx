import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Ticket } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import type { BookingResponse } from '../types/api';
import { formatEventDate } from '../components/EventCard';

export function BookingDetailPage() {
  const { ref } = useParams<{ ref: string }>();

  const { data: booking, isLoading, isError } = useQuery<BookingResponse>({
    queryKey: ['booking', ref],
    queryFn: () => apiFetch<BookingResponse>(`/api/v1/bookings/${ref}`),
    enabled: Boolean(ref),
  });

  if (isLoading) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-12">
        <div className="h-80 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div className="max-w-[640px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold font-display text-[#141526]">Booking Not Found</h1>
        <p className="text-sm text-[#5D6178]">This booking reference does not exist or belongs to another account.</p>
        <Link
          to="/account/bookings"
          className="inline-flex px-5 py-2.5 text-xs font-semibold text-white bg-[#6453E8] rounded-xl"
        >
          Back to My Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <Link
        to="/account/bookings"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D6178] hover:text-[#6453E8]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to My Bookings
      </Link>

      <div className="bg-white rounded-[24px] border border-[#E7E7F3] overflow-hidden shadow-[0_20px_50px_-20px_rgba(100,83,232,0.2)]">
        <div className="bg-[#6453E8] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85">
              <CheckCircle2 className="w-4 h-4" />
              <span>Booking {booking.status}</span>
            </div>
            <h1 className="text-2xl font-extrabold font-display">{booking.eventTitle}</h1>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs text-white/75">Booking Reference</div>
            <div className="text-xl font-mono font-bold tracking-wider">{booking.bookingRef}</div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#545870]">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-[#6453E8] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#141526]">Event Start</div>
                <div>{formatEventDate(booking.eventStartsAt)}</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#6453E8] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#141526]">{booking.venueName}</div>
                <div>{booking.city}</div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#F0F0F8] pt-5 space-y-3">
            <h2 className="text-sm font-bold text-[#141526]">Reserved Seat Pass</h2>
            {booking.items.map((item) => (
              <div
                key={item.eventSeatId}
                className="p-4 rounded-2xl bg-[#F7F7FC] border border-[#E7E7F3] flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#F0EEFE] text-[#6453E8] flex items-center justify-center">
                    <Ticket className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[#141526]">{item.seatLabel}</div>
                    <div className="text-xs text-[#5D6178]">Confirmed PostgreSQL Allocation</div>
                  </div>
                </div>
                <div className="font-mono font-bold text-sm text-[#141526] tabular-nums">
                  ${item.unitPrice.toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#F0F0F8] pt-4 flex items-center justify-between text-sm">
            <span className="text-[#5D6178]">
              Confirmed on {new Date(booking.createdAt).toLocaleString()}
            </span>
            <span className="font-bold font-mono text-[#141526] tabular-nums">
              Total Paid: ${booking.totalAmount.toFixed(2)} {booking.currency}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
