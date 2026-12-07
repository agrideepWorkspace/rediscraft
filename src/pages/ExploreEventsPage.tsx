import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import type { Category, EventSummary } from '../types/api';
import { EventCard } from '../components/EventCard';

export function ExploreEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [queryInput, setQueryInput] = useState(searchParams.get('q') || '');
  const [debouncedQ, setDebouncedQ] = useState(searchParams.get('q') || '');
  const [visibleCount, setVisibleCount] = useState(6);

  const category = searchParams.get('category') || '';
  const city = searchParams.get('city') || '';
  const availability = searchParams.get('availability') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sort = searchParams.get('sort') || 'soonest';

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(queryInput);
      const next = new URLSearchParams(searchParams);
      if (queryInput.trim()) next.set('q', queryInput.trim());
      else next.delete('q');
      setSearchParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('/api/v1/categories'),
  });

  const { data: allEvents = [] } = useQuery<EventSummary[]>({
    queryKey: ['events', 'cities-lookup'],
    queryFn: () => apiFetch<EventSummary[]>('/api/v1/events'),
  });
  const cities = Array.from(new Set(allEvents.map((e) => e.city))).sort();

  const apiParams = new URLSearchParams();
  if (debouncedQ) apiParams.set('q', debouncedQ);
  if (category) apiParams.set('category', category);
  if (city) apiParams.set('city', city);
  if (availability) apiParams.set('availability', availability);
  if (maxPrice) apiParams.set('maxPrice', maxPrice);
  if (sort) apiParams.set('sort', sort);

  const { data: events = [], isLoading, isError, refetch } = useQuery<EventSummary[]>({
    queryKey: ['events', 'explore', apiParams.toString()],
    queryFn: () => apiFetch<EventSummary[]>(`/api/v1/events?${apiParams.toString()}`),
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setQueryInput('');
    setDebouncedQ('');
    setSearchParams({}, { replace: true });
  };

  const hasFilters = Boolean(debouncedQ || category || city || availability || maxPrice || sort !== 'soonest');
  const displayed = events.slice(0, visibleCount);

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-extrabold font-display tracking-tight text-[#141526]">
            Explore Live Events
          </h1>
          <p className="text-sm text-[#5D6178]">
            Search upcoming shows, filter by venue city or budget, and inspect live seat maps.
          </p>
        </div>
        <div className="text-xs font-medium text-[#5D6178] tabular-nums">
          {events.length} {events.length === 1 ? 'event' : 'events'} matching filters
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E7E7F3] p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative flex items-center">
            <Search className="w-4 h-4 text-[#8689A2] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search title, venue, or city..."
              aria-label="Search events"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-transparent focus:border-[#6453E8] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={category}
            onChange={(e) => updateParam('category', e.target.value)}
            aria-label="Category filter"
            className="px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-transparent focus:border-[#6453E8] focus:bg-white focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={city}
            onChange={(e) => updateParam('city', e.target.value)}
            aria-label="City filter"
            className="px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-transparent focus:border-[#6453E8] focus:bg-white focus:outline-none"
          >
            <option value="">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={maxPrice}
            onChange={(e) => updateParam('maxPrice', e.target.value)}
            aria-label="Max starting price"
            className="px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-transparent focus:border-[#6453E8] focus:bg-white focus:outline-none"
          >
            <option value="">Any Price</option>
            <option value="75">Under $75</option>
            <option value="100">Under $100</option>
            <option value="150">Under $150</option>
          </select>

          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Sort events"
            className="px-3 py-2 text-sm bg-[#F7F7FC] rounded-xl border border-transparent focus:border-[#6453E8] focus:bg-white focus:outline-none"
          >
            <option value="soonest">Sort: Soonest</option>
            <option value="newest">Sort: Latest Date</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F0F0F8]">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#545870] cursor-pointer">
            <input
              type="checkbox"
              checked={availability === 'available'}
              onChange={(e) => updateParam('availability', e.target.checked ? 'available' : '')}
              className="rounded border-[#C9C9DE] text-[#6453E8] focus:ring-[#6453E8]"
            />
            Show bookable events with available seats only
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6453E8] hover:text-[#5342D6] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-[#E7E7F3] h-[360px] animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="bg-white rounded-2xl border border-[#E7E7F3] p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#141526]">Failed to fetch event catalogue.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] rounded-xl cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : displayed.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7E7F3] p-12 text-center space-y-4">
          <SlidersHorizontal className="w-8 h-8 text-[#8689A2] mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold font-display text-[#141526]">No matching events</h2>
            <p className="text-sm text-[#5D6178]">
              Try adjusting your search keywords, city, or price filter.
            </p>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {displayed.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
          {events.length > visibleCount && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 6)}
                className="px-6 py-2.5 text-sm font-semibold text-[#141526] bg-white border border-[#E7E7F3] hover:border-[#6453E8] rounded-xl transition-colors cursor-pointer"
              >
                Load More Events
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
