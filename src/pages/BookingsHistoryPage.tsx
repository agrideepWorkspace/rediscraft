import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Ticket } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import type { BookingResponse } from '../types/api';
import { formatEventDate } from '../components/EventCard';

export function BookingsHistoryPage() {
  const { data: bookings = [], isLoading, isError, refetch } = useQuery<BookingResponse[]>({
    queryKey: ['bookings', 'me'],
    queryFn: () => apiFetch<BookingResponse[]>('/api/v1/bookings/me'),
  });

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold font-display tracking-tight text-[#141526]">
            My Bookings
          </h1>
          <p className="text-sm text-[#5D6178]">
            Verified tickets committed in PostgreSQL with seat snapshots and booking references.
          </p>
        </div>
        <Link
          to="/events"
          className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl whitespace-nowrap"
        >
          Browse Events
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="bg-white rounded-2xl border border-[#E7E7F3] p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#141526]">Failed to load your bookings.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] rounded-xl cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-[24px] border border-[#E7E7F3] p-12 text-center space-y-4">
          <Ticket className="w-10 h-10 text-[#6453E8] mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold font-display text-[#141526]">No confirmed bookings yet</h2>
            <p className="text-sm text-[#5D6178]">
              Pick an event, hold your seat for 5 minutes, and complete checkout to see your pass here.
            </p>
          </div>
          <Link
            to="/events"
            className="inline-flex px-5 py-2.5 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl"
          >
            Explore Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <Link
              key={b.id}
              to={`/account/bookings/${b.bookingRef}`}
              className="block bg-white rounded-2xl border border-[#E7E7F3] hover:border-[#C9C3FA] p-5 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="font-bold text-[#6453E8]">{b.bookingRef}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        b.status === 'CONFIRMED' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold font-display text-[#141526]">{b.eventTitle}</h2>
                  <div className="text-xs text-[#5D6178]">
                    {b.venueName} · {b.city} · {formatEventDate(b.eventStartsAt)}
                  </div>
                  <div className="text-xs font-medium text-[#141526]">
                    {b.items.map((i) => i.seatLabel).join(', ')}
                  </div>
                </div>

                <div className="sm:text-right space-y-2 shrink-0">
                  <div className="text-lg font-bold font-mono text-[#141526] tabular-nums">
                    ${b.totalAmount.toFixed(2)} {b.currency}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6453E8]">
                    View Digital Pass <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
