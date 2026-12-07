import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { apiFetch } from '../../services/apiClient';
import type { AdminVenue, EventSeatsResponse, EventSummary } from '../../types/api';

export function AdminVenuesPage() {
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [showNewVenue, setShowNewVenue] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');

  const { data: venues = [] } = useQuery<AdminVenue[]>({
    queryKey: ['admin', 'venues'],
    queryFn: () => apiFetch<AdminVenue[]>('/api/v1/admin/venues'),
  });

  const { data: events = [] } = useQuery<EventSummary[]>({
    queryKey: ['admin', 'events'],
    queryFn: () => apiFetch<EventSummary[]>('/api/v1/admin/events'),
  });

  const activeEventId = selectedEventId || events[0]?.id || '';

  const { data: seatData } = useQuery<EventSeatsResponse>({
    queryKey: ['admin', 'event-seats', activeEventId],
    queryFn: () => apiFetch<EventSeatsResponse>(`/api/v1/events/${activeEventId}/seats`),
    enabled: Boolean(activeEventId),
  });

  const createVenueMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/admin/venues', {
        method: 'POST',
        body: JSON.stringify({ name, city, address, timezone: 'UTC' }),
      }),
    onSuccess: () => {
      setName('');
      setCity('');
      setAddress('');
      setShowNewVenue(false);
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
    },
  });

  const toggleSeatMutation = useMutation({
    mutationFn: ({ seatId, status }: { seatId: string; status: 'AVAILABLE' | 'UNAVAILABLE' }) =>
      apiFetch(`/api/v1/admin/events/${activeEventId}/seats/${seatId}/availability`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'event-seats', activeEventId] });
      queryClient.invalidateQueries({ queryKey: ['event-seats', activeEventId] });
    },
  });

  return (
    <AdminLayout title="Venues & Seats">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-[#5D6178]">
            Manage venue definitions, section counts, and block/unblock individual seats per event.
          </p>
          <button
            type="button"
            onClick={() => setShowNewVenue((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] rounded-xl cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Venue
          </button>
        </div>

        {showNewVenue && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createVenueMutation.mutate();
            }}
            className="bg-white rounded-2xl border border-[#E7E7F3] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Venue name"
              className="px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
            />
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
            />
            <div className="flex gap-2">
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street address"
                className="flex-1 px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] rounded-xl cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {venues.map((v) => (
            <div key={v.id} className="bg-white rounded-2xl border border-[#E7E7F3] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-[#141526]">{v.name}</h2>
                <span className="text-xs font-mono text-[#6453E8] tabular-nums">{v.seatCount} seats</span>
              </div>
              <div className="text-xs text-[#5D6178]">
                {v.city} · {v.timezone}
              </div>
              <div className="text-xs text-[#7A7E96]">
                Sections: {v.sections.map((s) => s.name).join(', ')}
              </div>
            </div>
          ))}
        </div>

        {/* Seat Availability Controls */}
        <div className="bg-white rounded-2xl border border-[#E7E7F3] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold font-display text-[#141526]">
              Event Seat Availability Controls
            </h2>
            <select
              value={activeEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="px-3 py-2 text-xs bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {seatData?.seats.map((seat) => {
              const isSold = seat.status === 'SOLD' || seat.status === 'HELD';
              const isUnavailable = seat.status === 'UNAVAILABLE';
              return (
                <button
                  key={seat.seatId}
                  type="button"
                  disabled={isSold || toggleSeatMutation.isPending}
                  onClick={() =>
                    toggleSeatMutation.mutate({
                      seatId: seat.seatId,
                      status: isUnavailable ? 'AVAILABLE' : 'UNAVAILABLE',
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                    isSold
                      ? 'bg-[#ECECF4] border-[#E0E0EC] text-[#7A7E96] cursor-not-allowed'
                      : isUnavailable
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] cursor-pointer'
                        : 'bg-[#F7F7FC] border-[#E7E7F3] hover:border-[#6453E8] cursor-pointer'
                  }`}
                >
                  <div className="font-mono font-bold">
                    {seat.rowLabel}-{seat.seatNumber}
                  </div>
                  <div className="text-[11px] truncate">{seat.sectionName}</div>
                  <div className="text-[10px] font-semibold mt-0.5">{seat.status}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
