import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BellRing,
  ChevronDown,
  Clock,
  Database,
  Lock,
  Radio,
  Search,
  ShieldCheck,
  Terminal,
  Ticket,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import type { Category, EventSummary } from '../types/api';
import { EventCard } from '../components/EventCard';

const FAQS = [
  {
    q: 'How long does a temporary seat hold last?',
    a: 'Every hold acquired in Redis uses an atomic SET NX EX command with a 5-minute (300-second) server TTL. A hold reserves the seat exclusively while you complete checkout, and is not a completed purchase until PostgreSQL commits your booking.',
  },
  {
    q: 'What happens if two guests click the same seat at once?',
    a: 'Redis executes SET NX atomically on the server. Exactly one guest acquires the hold and receives a 201 Created response; the second guest immediately receives a 409 conflict and sees the seat switch to Held in real time.',
  },
  {
    q: 'What happens if my hold expires during checkout?',
    a: 'When the server TTL elapses, confirmation is safely rejected with a clear message and the seat returns to Available via server reconciliation so another guest can reserve it.',
  },
];

const FEATURE_CARDS = [
  {
    title: 'Atomic Redis Seat Holds',
    desc: 'Acquire single-owner locks with SET NX EX 300 so concurrent requests never double-hold a seat.',
    to: '/events',
    cta: 'Try seat map',
    icon: Lock,
    featured: true,
  },
  {
    title: 'Live STOMP Seat Updates',
    desc: 'Receive real-time seat transitions across browser tabs without refreshing the page.',
    to: '/events',
    cta: 'View live sync',
    icon: Radio,
    featured: false,
  },
  {
    title: 'PostgreSQL Row Locking',
    desc: 'Confirm bookings inside a short ACID transaction using SELECT ... FOR UPDATE constraints.',
    to: '/events',
    cta: 'Inspect flow',
    icon: ShieldCheck,
    featured: false,
  },
  {
    title: '5-Minute Hold Countdown',
    desc: 'Track server-authoritative TTL expiration cleanly with instant release and expiry recovery.',
    to: '/events',
    cta: 'Reserve a seat',
    icon: Clock,
    featured: false,
  },
  {
    title: 'Idempotent Checkout',
    desc: 'Client-generated idempotency keys ensure network retries never create duplicate bookings.',
    to: '/account/bookings',
    cta: 'My bookings',
    icon: Ticket,
    featured: false,
  },
  {
    title: 'Redis Key Explorer',
    desc: 'Scan active hold keys, TTLs, and cache hit ratios safely with redacted owner identifiers.',
    to: '/admin/redis',
    cta: 'Open explorer',
    icon: Database,
    featured: false,
  },
  {
    title: 'Isolated Redis Lab',
    desc: 'Experiment with LRU, LFU, volatile-ttl, and noeviction policies inside a sandboxed namespace.',
    to: '/admin/redis',
    cta: 'Launch lab',
    icon: Terminal,
    featured: false,
  },
  {
    title: 'Role-Based Admin Console',
    desc: 'Manage events, venues, seat availability, policy cancellations, and live audit logs.',
    to: '/admin',
    cta: 'Open console',
    icon: BellRing,
    featured: false,
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [activeCategoryTab, setActiveCategoryTab] = useState('all');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('/api/v1/categories'),
  });

  const { data: events = [], isLoading, isError, refetch } = useQuery<EventSummary[]>({
    queryKey: ['events', 'landing'],
    queryFn: () => apiFetch<EventSummary[]>('/api/v1/events'),
  });

  const cities = Array.from(new Set(events.map((e) => e.city))).sort();
  const filteredFeatured =
    activeCategoryTab === 'all'
      ? events.slice(0, 3)
      : events.filter((e) => e.categorySlug === activeCategoryTab).slice(0, 3);

  const totalAvailableSeats = events.reduce((sum, ev) => sum + ev.availableSeats, 0);
  const heroEvent = events[0];
  const secondaryEvent = events[1] || events[0];

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedCity) params.set('city', selectedCity);
    navigate(`/events${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <div className="pb-14">
      {/* Luminous Sky-Lavender Hero Stage (Selected Section) */}
      <section className="relative overflow-hidden bg-white">
        {/* Soft atmospheric lavender-sky wash behind the showcase window */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 bottom-24 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 62%, rgba(124, 114, 245, 0.22) 0%, rgba(216, 222, 255, 0.45) 48%, rgba(255, 255, 255, 1) 100%)',
          }}
        />

        <div className="relative max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 sm:pt-16">
          {/* Centered Display Headline + Subtitle + Dual CTA Buttons */}
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <h1 className="text-[clamp(2.35rem,4.6vw,3.75rem)] font-extrabold font-display tracking-tight leading-[1.08] text-[#111328] text-balance">
              Simplify Live Ticketing
              <br />
              Reserve Without Conflict
            </h1>

            <p className="text-sm sm:text-base text-[#545870] max-w-xl mx-auto leading-relaxed">
              Discover events, inspect interactive venue seat maps, and lock seats atomically in Redis before confirming in PostgreSQL.
            </p>

            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/events"
                className="px-6 py-3 rounded-full bg-[#5B4DF0] hover:bg-[#493AE0] text-white text-sm font-semibold shadow-[0_12px_28px_-8px_rgba(91,77,240,0.5)] transition-all whitespace-nowrap"
              >
                Explore Events Free
              </Link>
              <Link
                to="/admin/redis"
                className="px-6 py-3 rounded-full bg-white hover:bg-[#F7F8FD] text-[#111328] text-sm font-semibold border border-[#D9DDF0] transition-colors whitespace-nowrap"
              >
                Open Redis Lab
              </Link>
            </div>
          </div>

          {/* Luminous Desktop App Window Mockup (4-Column Live Ticketing Board) */}
          <div className="mt-10 sm:mt-12 bg-white/80 backdrop-blur-md p-2 sm:p-3 rounded-[28px] border border-[#E5E8F7] shadow-[0_32px_90px_-24px_rgba(58,64,148,0.24)]">
            <div className="bg-white rounded-[22px] border border-[#ECEEF7] overflow-hidden">
              {/* App Window Top Bar */}
              <div className="px-5 py-3.5 border-b border-[#F1F2F9] flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[#5B4DF0] text-white flex items-center justify-center">
                    <Ticket className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-sm font-bold font-display text-[#111328]">TicketFlow Seat Board</span>
                </div>

                <div className="hidden md:flex items-center gap-5 text-xs font-medium text-[#6B7088]">
                  <span className="text-[#5B4DF0] font-semibold">Live Discovery</span>
                  <Link to="/events" className="hover:text-[#111328] transition-colors">
                    Seat Maps
                  </Link>
                  <Link to="/account/bookings" className="hover:text-[#111328] transition-colors">
                    Bookings
                  </Link>
                  <Link to="/admin/redis" className="hover:text-[#111328] transition-colors">
                    Redis Lab
                  </Link>
                </div>

                <div className="text-xs font-mono font-medium text-[#545870] tabular-nums">
                  {totalAvailableSeats || 177} seats open
                </div>
              </div>

              {/* Board Toolbar + Integrated Search */}
              <div className="px-5 py-3.5 border-b border-[#F4F5FA] flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFCFF]">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1.5 rounded-lg bg-[#F1F2FA] text-xs font-semibold text-[#111328]">
                    Live Pipeline
                  </span>
                  <span className="text-xs text-[#6B7088] hidden sm:inline">
                    {events.length || 5} active events · STOMP sync ready
                  </span>
                </div>

                <form onSubmit={handleHeroSearch} className="flex flex-wrap items-center gap-2">
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-[#8689A2] absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search events or city..."
                      aria-label="Search events"
                      className="pl-8 pr-3 py-1.5 text-xs bg-white rounded-lg border border-[#E5E8F5] text-[#111328] placeholder:text-[#8689A2] focus:border-[#5B4DF0] focus:outline-none w-48 sm:w-56"
                    />
                  </div>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    aria-label="Category filter"
                    className="px-2.5 py-1.5 text-xs bg-white rounded-lg border border-[#E5E8F5] text-[#111328] focus:border-[#5B4DF0] focus:outline-none"
                  >
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    aria-label="City filter"
                    className="px-2.5 py-1.5 text-xs bg-white rounded-lg border border-[#E5E8F5] text-[#111328] focus:border-[#5B4DF0] focus:outline-none"
                  >
                    <option value="">All cities</option>
                    {cities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#5B4DF0] hover:bg-[#493AE0] rounded-lg transition-colors cursor-pointer"
                  >
                    Search
                  </button>
                </form>
              </div>

              {/* 4-Column Live Ticketing Workflow Grid (Mirrors Reference Board Columns) */}
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-[#F9FAFE]">
                {/* Column 1: Featured Events */}
                <div className="bg-white rounded-2xl border border-[#ECEEF7] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111328]">01. Discover</span>
                    <span className="text-[11px] font-mono text-[#5B4DF0] tabular-nums">
                      {events.length || 5} live
                    </span>
                  </div>
                  <Link
                    to={heroEvent ? `/events/${heroEvent.slug}` : '/events'}
                    className="block rounded-xl border border-[#ECEEF7] p-3 hover:border-[#C9C3FA] transition-colors space-y-1.5 bg-[#FCFCFF]"
                  >
                    <div className="text-[11px] font-medium text-[#5B4DF0]">
                      {heroEvent ? `${heroEvent.categoryName} · ${heroEvent.city}` : 'Music · Hamburg'}
                    </div>
                    <div className="text-xs font-bold text-[#111328] line-clamp-2">
                      {heroEvent ? heroEvent.title : 'Northern Philharmonic: Winter Nocturne'}
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px] text-[#5D6178]">
                      <span>{heroEvent ? heroEvent.venueName : 'Elbphilharmonie'}</span>
                      <span className="font-mono font-bold text-[#111328] tabular-nums">
                        ${heroEvent ? heroEvent.startingPrice : 65}
                      </span>
                    </div>
                  </Link>
                </div>

                {/* Column 2: Select Available Seat */}
                <div className="bg-white rounded-2xl border border-[#ECEEF7] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111328]">02. Select Seat</span>
                    <span className="text-[11px] font-mono text-[#16A34A] tabular-nums">
                      {heroEvent ? heroEvent.availableSeats : 33} open
                    </span>
                  </div>
                  <Link
                    to={secondaryEvent ? `/events/${secondaryEvent.slug}` : '/events'}
                    className="block rounded-xl border border-[#ECEEF7] p-3 hover:border-[#C9C3FA] transition-colors space-y-1.5 bg-[#FCFCFF]"
                  >
                    <div className="text-[11px] font-medium text-[#16A34A]">STOMP Live Map</div>
                    <div className="text-xs font-bold text-[#111328] line-clamp-2">
                      {secondaryEvent ? secondaryEvent.title : 'Distributed Systems Summit Europe'}
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px] text-[#5D6178]">
                      <span>{secondaryEvent ? secondaryEvent.city : 'Stockholm'}</span>
                      <span className="font-mono font-semibold text-[#5B4DF0]">Open map →</span>
                    </div>
                  </Link>
                </div>

                {/* Column 3: Temporary Hold */}
                <div className="bg-white rounded-2xl border border-[#ECEEF7] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111328]">03. Redis Hold</span>
                    <span className="text-[11px] font-mono text-[#D97706] tabular-nums">300s TTL</span>
                  </div>
                  <Link
                    to="/admin/redis"
                    className="block rounded-xl border border-[#ECEEF7] p-3 hover:border-[#C9C3FA] transition-colors space-y-1.5 bg-[#FCFCFF]"
                  >
                    <div className="text-[11px] font-mono font-medium text-[#D97706]">
                      SET NX EX 300
                    </div>
                    <div className="text-xs font-bold text-[#111328]">
                      Single-Owner Seat Lock
                    </div>
                    <p className="text-[11px] text-[#5D6178] leading-relaxed">
                      First guest acquires the lock; concurrent requests receive 409 conflict.
                    </p>
                  </Link>
                </div>

                {/* Column 4: Confirmed Booking */}
                <div className="bg-white rounded-2xl border border-[#ECEEF7] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#111328]">04. Confirmed</span>
                    <span className="text-[11px] font-mono text-[#5B4DF0]">ACID</span>
                  </div>
                  <Link
                    to="/account/bookings"
                    className="block rounded-xl border border-[#ECEEF7] p-3 hover:border-[#C9C3FA] transition-colors space-y-1.5 bg-[#FCFCFF]"
                  >
                    <div className="text-[11px] font-mono font-medium text-[#5B4DF0]">
                      SELECT FOR UPDATE
                    </div>
                    <div className="text-xs font-bold text-[#111328]">
                      PostgreSQL Ticket Pass
                    </div>
                    <p className="text-[11px] text-[#5D6178] leading-relaxed">
                      Idempotent booking reference issued only after database commit.
                    </p>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Endorsement / Architecture Stack Strip (Mirrors Reference 4-box Strip) */}
          <div className="py-10 mt-4 border-b border-[#ECEEF7] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <p className="text-xs font-medium text-[#545870] max-w-[230px] leading-relaxed shrink-0">
              Engineered on an authentic modular monolith ticketing stack.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
              {[
                { name: 'PostgreSQL 16', role: 'Source of Truth' },
                { name: 'Redis 7 + Lettuce', role: 'Atomic NX Holds' },
                { name: 'Spring Boot 3 + STOMP', role: 'Realtime Sync' },
                { name: 'Isolated Redis Lab', role: 'Eviction Sandbox' },
              ].map((tech) => (
                <div
                  key={tech.name}
                  className="bg-white rounded-2xl border border-[#ECEEF7] px-4 py-3 text-center"
                >
                  <div className="text-xs font-bold font-display text-[#111328]">{tech.name}</div>
                  <div className="text-[11px] text-[#6B7088] mt-0.5">{tech.role}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Light Section: 8-Card Feature Grid (Inspired by Reference Lower Section) */}
      <section id="features" className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-8 pb-16">
        <div className="max-w-2xl mx-auto text-center space-y-2.5 mb-10">
          <p className="text-xs font-semibold text-[#1D35E8]">Platform Capabilities</p>
          <h2 className="text-2xl sm:text-4xl font-extrabold font-display tracking-tight text-[#0B1033] text-balance">
            Real-Time Ticketing, Zero Double Bookings
          </h2>
          <p className="text-sm text-[#545870] leading-relaxed">
            Every layer separates fast ephemeral seat holds in Redis from authoritative durable booking commits in PostgreSQL.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                to={card.to}
                className={`group rounded-2xl p-5 border transition-all duration-200 flex flex-col justify-between gap-6 ${
                  card.featured
                    ? 'bg-gradient-to-br from-[#0A1896] to-[#2945FF] border-transparent text-white shadow-[0_18px_40px_-14px_rgba(41,69,255,0.45)]'
                    : 'bg-white border-[#E5E8F5] text-[#141526] hover:border-[#BFC9FA] hover:shadow-[0_12px_30px_-14px_rgba(29,53,232,0.16)]'
                }`}
              >
                <div className="space-y-4">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      card.featured
                        ? 'bg-white/15 text-white'
                        : 'bg-[#EEF2FF] text-[#1D35E8]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h3
                      className={`text-sm font-bold font-display ${
                        card.featured ? 'text-white' : 'text-[#0B1033]'
                      }`}
                    >
                      {card.title}
                    </h3>
                    <p
                      className={`text-xs leading-relaxed ${
                        card.featured ? 'text-[#DCE3FF]' : 'text-[#5D6178]'
                      }`}
                    >
                      {card.desc}
                    </p>
                  </div>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold group-hover:translate-x-0.5 transition-transform ${
                    card.featured ? 'text-white' : 'text-[#1D35E8]'
                  }`}
                >
                  <span>{card.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Events & Category Filter Strip */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-[#0B1033]">
              Featured Upcoming Events
            </h2>
            <p className="text-sm text-[#5D6178]">
              Select any event to inspect its interactive section map and place a 5-minute hold.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E8F5] rounded-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveCategoryTab('all')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeCategoryTab === 'all'
                  ? 'bg-[#1D35E8] text-white'
                  : 'text-[#5D6178] hover:text-[#141526]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryTab(cat.slug)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCategoryTab === cat.slug
                    ? 'bg-[#1D35E8] text-white'
                    : 'text-[#5D6178] hover:text-[#141526]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white rounded-2xl border border-[#E5E8F5] h-[360px] animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="bg-white rounded-2xl border border-[#E5E8F5] p-8 text-center space-y-3">
            <p className="text-sm font-medium text-[#141526]">Unable to load featured events.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D35E8] rounded-xl cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredFeatured.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5E8F5] p-8 text-center space-y-3">
            <p className="text-sm text-[#5D6178]">No published events in this category yet.</p>
            <button
              type="button"
              onClick={() => setActiveCategoryTab('all')}
              className="px-4 py-2 text-xs font-semibold text-[#1D35E8] bg-[#EEF2FF] rounded-xl cursor-pointer"
            >
              Show all events
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {filteredFeatured.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <Link
            to="/events"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#141526] bg-white border border-[#E5E8F5] hover:border-[#1D35E8] hover:text-[#1D35E8] rounded-xl transition-colors"
          >
            View All Events <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* FAQ + Cobalt Callout Band */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-2xl font-extrabold font-display text-[#0B1033] mb-4">
            Booking &amp; Hold Guarantees
          </h2>
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="bg-white rounded-2xl border border-[#E5E8F5] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between text-left gap-4 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-[#141526]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#5D6178] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[#545870] leading-relaxed border-t border-[#F4F6FB] pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-5 bg-gradient-to-br from-[#060C44] to-[#1D35E8] text-white rounded-[24px] p-7 space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#B8C4ED]">
            <Clock className="w-4 h-4" />
            <span>Redis Lab + Live Seat Maps</span>
          </div>
          <h3 className="text-2xl font-bold font-display leading-snug text-balance">
            Test live holds or explore Redis eviction policies.
          </h3>
          <p className="text-sm text-[#DCE3FF] leading-relaxed">
            Reserve a seat across two browser tabs to watch STOMP broadcasts live, or enter the Admin Console to run eviction experiments.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/events"
              className="px-5 py-2.5 text-sm font-semibold text-[#0B1775] bg-white hover:bg-[#EEF2FF] rounded-xl transition-colors whitespace-nowrap"
            >
              Browse Events
            </Link>
            <Link
              to="/signup"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 rounded-xl transition-colors whitespace-nowrap"
            >
              Create Account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
