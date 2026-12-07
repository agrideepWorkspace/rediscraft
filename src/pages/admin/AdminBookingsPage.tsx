import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { apiFetch } from '../../services/apiClient';
import type { BookingResponse } from '../../types/api';

export function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data: bookings = [], isLoading } = useQuery<BookingResponse[]>({
    queryKey: ['admin', 'bookings', search],
    queryFn: () => apiFetch<BookingResponse[]>(`/api/v1/admin/bookings?q=${encodeURIComponent(search)}`),
  });

  const cancelMutation = useMutation({
    mutationFn: (ref: string) =>
      apiFetch(`/api/v1/admin/bookings/${ref}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
  });

  return (
    <AdminLayout title="Bookings Lookup">
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-[#E7E7F3] p-4 flex items-center gap-3">
          <Search className="w-4 h-4 text-[#8689A2]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by booking reference (TF-...), customer email, or event title..."
            className="flex-1 text-sm bg-transparent focus:outline-none"
          />
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E7F3] overflow-hidden">
          {isLoading ? (
            <div className="h-48 animate-pulse bg-[#F7F7FC]" />
          ) : bookings.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#5D6178]">
              No bookings match your search query yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7FC] text-[#5D6178] border-b border-[#E7E7F3]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Reference</th>
                    <th className="py-3 px-4 font-semibold">Customer</th>
                    <th className="py-3 px-4 font-semibold">Event &amp; Seat</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold text-right">Policy Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F8]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#6453E8]">{b.bookingRef}</td>
                      <td className="py-3.5 px-4 text-[#141526]">
                        {b.userName || 'Customer'}
                        <div className="text-[11px] text-[#7A7E96]">{b.userEmail}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#545870]">
                        {b.eventTitle}
                        <div className="text-[11px] text-[#7A7E96]">
                          {b.items.map((i) => i.seatLabel).join(', ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold">{b.status}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        ${b.totalAmount.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {b.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            disabled={cancelMutation.isPending}
                            onClick={() => cancelMutation.mutate(b.bookingRef)}
                            className="px-3 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] font-semibold cursor-pointer"
                          >
                            Cancel &amp; Free Seat
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
