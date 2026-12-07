import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Plus } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { apiFetch, ApiRequestError } from '../../services/apiClient';
import type { AdminVenue, Category, EventSummary } from '../../types/api';

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [venueId, setVenueId] = useState('');
  const [startsAt, setStartsAt] = useState('2027-02-14T19:30');
  const [description, setDescription] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: events = [], isLoading } = useQuery<EventSummary[]>({
    queryKey: ['admin', 'events'],
    queryFn: () => apiFetch<EventSummary[]>('/api/v1/admin/events'),
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('/api/v1/categories'),
  });

  const { data: venues = [] } = useQuery<AdminVenue[]>({
    queryKey: ['admin', 'venues'],
    queryFn: () => apiFetch<AdminVenue[]>('/api/v1/admin/venues'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/admin/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          categoryId: categoryId || categories[0]?.id,
          venueId: venueId || venues[0]?.id,
          startsAt: new Date(startsAt).toISOString(),
          description: description || 'Live TicketFlow event.',
          status: 'PUBLISHED',
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setShowCreate(false);
      setFeedback('Event created and published with venue seats initialized.');
      queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => setFeedback(err instanceof ApiRequestError ? err.message : 'Failed to create event'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/v1/admin/events/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`/api/v1/admin/events/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      setFeedback(res.message);
      queryClient.invalidateQueries({ queryKey: ['admin', 'events'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  return (
    <AdminLayout title="Events Management">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#5D6178]">
            Create, publish, or archive events. Events with confirmed bookings cannot be destructively deleted.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Event
          </button>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-[#F0EEFE] border border-[#D5CFF9] text-xs font-medium text-[#4F3ED4]">
            {feedback}
          </div>
        )}

        {showCreate && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="bg-white rounded-2xl border border-[#E7E7F3] p-6 space-y-4"
          >
            <h2 className="text-base font-bold font-display text-[#141526]">Create New Event</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#141526]">Event Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Autumn Chamber Ensemble"
                  className="w-full px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#141526]">Start Date &amp; Time</label>
                <input
                  type="datetime-local"
                  required
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#141526]">Category</label>
                <select
                  value={categoryId || categories[0]?.id || ''}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#141526]">Venue</label>
                <select
                  value={venueId || venues[0]?.id || ''}
                  onChange={(e) => setVenueId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.city})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#141526]">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
                placeholder="Describe the live program and seating tiers..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#F7F7FC] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] rounded-xl cursor-pointer"
              >
                {createMutation.isPending ? 'Creating...' : 'Create & Publish'}
              </button>
            </div>
          </form>
        )}

        <div className="bg-white rounded-2xl border border-[#E7E7F3] overflow-hidden">
          {isLoading ? (
            <div className="h-48 animate-pulse bg-[#F7F7FC]" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7FC] text-[#5D6178] border-b border-[#E7E7F3]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Title</th>
                    <th className="py-3 px-4 font-semibold">Venue</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Available</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F8]">
                  {events.map((ev) => (
                    <tr key={ev.id} className={ev.archivedAt ? 'opacity-50' : ''}>
                      <td className="py-3.5 px-4 font-semibold text-[#141526]">
                        {ev.title}
                        <div className="text-[11px] font-normal text-[#7A7E96]">{ev.categoryName}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#545870]">
                        {ev.venueName} · {ev.city}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#6453E8]">
                        {ev.archivedAt ? 'ARCHIVED' : ev.status}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {ev.availableSeats}/{ev.totalSeats}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        {!ev.archivedAt && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                statusMutation.mutate({
                                  id: ev.id,
                                  status: ev.status === 'PUBLISHED' ? 'CANCELLED' : 'PUBLISHED',
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#F7F7FC] hover:bg-[#ECECF6] font-semibold cursor-pointer"
                            >
                              {ev.status === 'PUBLISHED' ? 'Set Cancelled' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() => archiveMutation.mutate(ev.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] font-semibold cursor-pointer"
                            >
                              <Archive className="w-3 h-3" /> Archive
                            </button>
                          </>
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
