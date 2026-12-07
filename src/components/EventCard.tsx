import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin } from 'lucide-react';
import type { EventSummary } from '../types/api';

interface EventCardProps {
  event: EventSummary;
}

export function formatEventDate(iso: string, timezone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || 'UTC',
      timeZoneName: 'short',
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function EventCard({ event }: EventCardProps) {
  const [imgError, setImgError] = useState(false);
  const isBookable = event.status === 'PUBLISHED' && event.availableSeats > 0;

  return (
    <Link
      to={`/events/${event.slug}`}
      className="group bg-white rounded-2xl border border-[#E7E7F3] overflow-hidden transition-all duration-200 hover:border-[#C9C3FA] hover:shadow-[0_14px_34px_-14px_rgba(100,83,232,0.18)] flex flex-col"
    >
      <div className="relative aspect-[4/3] bg-[#EDEAFD] overflow-hidden">
        {!imgError && event.heroImageUrl ? (
          <img
            src={event.heroImageUrl}
            alt={event.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#EDEAFD] to-[#DFD9FC]">
            <span className="text-sm font-semibold text-[#4F3ED4]">{event.title}</span>
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          {/* Zero-Pill Metadata Discipline: clean unboxed text with typographic separators */}
          <div className="flex items-center gap-2 text-xs font-medium text-[#6453E8]">
            <span>{event.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#5D6178]">{event.city}</span>
            {event.status !== 'PUBLISHED' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#C2410C] font-semibold">{event.status}</span>
              </>
            )}
          </div>

          <h3 className="text-lg font-bold font-display text-[#141526] leading-snug group-hover:text-[#6453E8] transition-colors line-clamp-2">
            {event.title}
          </h3>

          <div className="space-y-1 text-xs text-[#5D6178]">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0 text-[#8689A2]" />
              <span className="truncate">{formatEventDate(event.startsAt, event.timezone)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[#8689A2]" />
              <span className="truncate">{event.venueName}</span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-[#F0F0F8] flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-[#7A7E96]">From</div>
            <div className="text-base font-bold text-[#141526] tabular-nums font-mono">
              ${event.startingPrice.toFixed(0)}
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs font-medium text-[#5D6178] tabular-nums mb-1">
              {isBookable ? `${event.availableSeats} seats left` : event.status === 'PUBLISHED' ? 'Sold out' : event.status}
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6453E8] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
              Select Seats <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
