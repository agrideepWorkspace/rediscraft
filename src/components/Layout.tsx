import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, Ticket } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

interface LayoutProps {
  children: React.ReactNode;
}

const INFO_DRAWERS: Record<string, { title: string; body: string }> = {
  about: {
    title: 'About TicketFlow',
    body: 'TicketFlow is an engineering-first live event ticketing platform built to demonstrate atomic Redis seat locks alongside durable PostgreSQL booking transactions and real-time STOMP seat broadcasts.',
  },
  help: {
    title: 'Help & Hold Policy',
    body: 'Selecting an available seat acquires a 5-minute temporary Redis hold. A hold guarantees exclusive checkout access during the countdown, but a seat is only sold once payment confirmation commits in PostgreSQL.',
  },
  terms: {
    title: 'Terms of Service',
    body: 'Tickets confirmed in this preview environment represent simulated checkouts for demonstration and architecture evaluation. Cancellations follow administrator policy rules.',
  },
  privacy: {
    title: 'Privacy & Data Security',
    body: 'Passwords are hashed with BCrypt, authentication sessions use HttpOnly cookies, and public WebSocket topics never broadcast hold-owner user identifiers.',
  },
  contact: {
    title: 'Contact Operations',
    body: 'Venue onboarding and technical inquiries: operations@ticketflow.dev · Architecture documentation is available inside the repository docs directory.',
  },
};

export function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modalKey, setModalKey] = useState<string | null>(null);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FB] text-[#141526]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/90 border-b border-[#ECEEF7] text-[#141526]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight whitespace-nowrap shrink-0 text-[#111328] focus-visible:outline-2 focus-visible:outline-[#5B4DF0] rounded-md"
          >
            <span className="w-8 h-8 rounded-xl bg-[#5B4DF0] text-white flex items-center justify-center">
              <Ticket className="w-4 h-4" />
            </span>
            <span className="font-display">TicketFlow</span>
          </Link>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#545870]">
            <NavLink
              to="/events"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#111328] ${
                  isActive ? 'text-[#5B4DF0] font-semibold' : ''
                }`
              }
            >
              Explore Events
            </NavLink>
            <a
              href="/#features"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#111328]"
            >
              Features
            </a>
            <NavLink
              to="/account/bookings"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#111328] ${
                  isActive ? 'text-[#5B4DF0] font-semibold' : ''
                }`
              }
            >
              My Bookings
            </NavLink>
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#111328] ${
                  isActive ? 'text-[#5B4DF0] font-semibold' : ''
                }`
              }
            >
              Admin Lab
            </NavLink>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            {user ? (
              <div className="flex items-center gap-3">
                <Link
                  to="/account"
                  className="text-sm font-medium text-[#111328] hover:text-[#5B4DF0] transition-colors whitespace-nowrap shrink-0 max-w-[160px] truncate"
                >
                  {user.fullName}
                </Link>
                <button
                  onClick={handleLogout}
                  className="px-4 py-2 text-xs font-semibold text-[#111328] bg-[#EEF0FC] hover:bg-[#E2E5FA] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#111328] hover:bg-[#232645] rounded-full transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-[#111328] hover:bg-[#EEF0FC]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#E7E7F3] bg-white px-4 py-4 space-y-2">
            <Link
              to="/events"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#141526]"
            >
              Explore Events
            </Link>
            <Link
              to="/account/bookings"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#141526]"
            >
              My Bookings
            </Link>
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#141526]"
            >
              Admin Lab
            </Link>
            {user ? (
              <div className="pt-2 border-t border-[#E7E7F3] flex items-center justify-between">
                <Link
                  to="/account"
                  onClick={() => setMobileOpen(false)}
                  className="text-sm font-semibold text-[#5B4DF0]"
                >
                  {user.fullName}
                </Link>
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#EEF0FC] rounded-lg"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="block w-full text-center py-2.5 text-sm font-semibold text-white bg-[#111328] rounded-full"
              >
                Sign In
              </Link>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-[#E7E7F3] mt-16">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2 text-base font-bold text-[#141526]">
                <span className="w-7 h-7 rounded-lg bg-[#6453E8] text-white flex items-center justify-center">
                  <Ticket className="w-3.5 h-3.5" />
                </span>
                <span className="font-display">TicketFlow</span>
              </div>
              <p className="text-sm text-[#5D6178] max-w-md leading-relaxed">
                Real-time venue seat selection backed by atomic Redis temporary holds, PostgreSQL transactions, and STOMP WebSocket broadcasts.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#141526] mb-3">Platform</h3>
              <ul className="space-y-2 text-sm text-[#5D6178]">
                <li>
                  <Link to="/events" className="hover:text-[#6453E8] transition-colors">
                    Explore Events
                  </Link>
                </li>
                <li>
                  <Link to="/account/bookings" className="hover:text-[#6453E8] transition-colors">
                    Booking History
                  </Link>
                </li>
                <li>
                  <Link to="/admin/redis" className="hover:text-[#6453E8] transition-colors">
                    Redis Lab
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#141526] mb-3">Company & Policy</h3>
              <ul className="space-y-2 text-sm text-[#5D6178]">
                {Object.entries(INFO_DRAWERS).map(([key, info]) => (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => setModalKey(key)}
                      className="hover:text-[#6453E8] transition-colors cursor-pointer capitalize"
                    >
                      {key === 'help' ? 'Help & Hold Policy' : key}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-10 pt-6 border-t border-[#E7E7F3] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B7088]">
            <span>© 2026 TicketFlow. Built for precision live ticketing.</span>
            <span>PostgreSQL Source of Truth · Redis Ephemeral Holds · STOMP Realtime</span>
          </div>
        </div>
      </footer>

      {modalKey && INFO_DRAWERS[modalKey] && (
        <div
          className="fixed inset-0 z-50 bg-[#141526]/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalKey(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E7E7F3] shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display text-[#141526]">
                {INFO_DRAWERS[modalKey].title}
              </h3>
              <button
                type="button"
                onClick={() => setModalKey(null)}
                className="p-1.5 rounded-lg text-[#5D6178] hover:bg-[#F7F7FC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#545870] leading-relaxed">{INFO_DRAWERS[modalKey].body}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setModalKey(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
