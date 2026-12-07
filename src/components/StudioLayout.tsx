import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Layers, Menu, X } from 'lucide-react';

interface StudioLayoutProps {
  children: React.ReactNode;
}

const DOC_MODALS: Record<string, { title: string; body: string }> = {
  architecture: {
    title: 'System Architecture',
    body: 'RedisCraft combines a real SQLite relational persistence layer (data/rediscraft.db) with an in-process RESP command parser, authentic CRC16-CCITT % 16384 cluster hash-slot router, Master-Replica offset tracking, and Sentinel quorum failover state transitions streamed live over WebSockets.',
  },
  bots: {
    title: 'Real-Time Autonomous Bot Swarm',
    body: 'Five server-side worker bots continuously execute real Strings, Hashes, Lists, Counters, and Sorted Set commands against the shared database engine. Every user command and bot operation commits to SQLite and streams instantaneously to every connected tab.',
  },
  safety: {
    title: 'Sandbox Execution Safety',
    body: 'All command inputs are tokenized on the server with quote parsing and strict length bounds. Destructive administrative commands (FLUSHALL, SHUTDOWN, DEBUG, EVAL) are safely blocked while Cluster, Sentinel, and Replication introspection commands run authentically.',
  },
};

export function StudioLayout({ children }: StudioLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modalKey, setModalKey] = useState<string | null>(null);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] text-[#0E1122]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/90 border-b border-[#E3E6F0]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight whitespace-nowrap shrink-0 text-[#0E1122] focus-visible:outline-2 focus-visible:outline-[#DC382C] rounded-md"
          >
            <span className="w-8 h-8 rounded-xl bg-[#DC382C] text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <span className="font-display">RedisCraft</span>
          </Link>

          {/* Zone 2: 4 Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525870]">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#0E1122] ${
                  isActive ? 'text-[#DC382C] font-semibold' : ''
                }`
              }
            >
              Studio
            </NavLink>
            <NavLink
              to="/console"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#0E1122] ${
                  isActive ? 'text-[#DC382C] font-semibold' : ''
                }`
              }
            >
              Console
            </NavLink>
            <NavLink
              to="/curriculum"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#0E1122] ${
                  isActive ? 'text-[#DC382C] font-semibold' : ''
                }`
              }
            >
              Curriculum
            </NavLink>
            <NavLink
              to="/database"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 transition-colors hover:text-[#0E1122] ${
                  isActive ? 'text-[#DC382C] font-semibold' : ''
                }`
              }
            >
              Database
            </NavLink>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden md:flex items-center shrink-0">
            <Link
              to="/console"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0E1122] hover:bg-[#1E2440] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              Launch Console
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-[#0E1122] hover:bg-[#ECEEF6] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#E3E6F0] bg-white px-4 py-4 space-y-2">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#0E1122]"
            >
              Studio
            </Link>
            <Link
              to="/console"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#0E1122]"
            >
              Console
            </Link>
            <Link
              to="/curriculum"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#0E1122]"
            >
              Curriculum
            </Link>
            <Link
              to="/database"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#0E1122]"
            >
              Database
            </Link>
            <Link
              to="/console"
              onClick={() => setMobileOpen(false)}
              className="block w-full text-center py-2.5 text-sm font-semibold text-white bg-[#0E1122] rounded-full mt-2"
            >
              Launch Console
            </Link>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-[#E3E6F0] mt-16">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-base font-bold text-[#0E1122]">
                <span className="w-6 h-6 rounded-lg bg-[#DC382C] text-white flex items-center justify-center">
                  <Layers className="w-3.5 h-3.5" />
                </span>
                <span className="font-display">RedisCraft</span>
              </div>
              <p className="text-xs text-[#5B627A] max-w-md">
                Interactive Redis architecture studio powered by SQLite persistence, CRC16 cluster routing, Sentinel quorum simulation, and real-time bot streams.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#525870]">
              <Link to="/console" className="hover:text-[#DC382C] transition-colors">
                Execution Console
              </Link>
              <Link to="/curriculum" className="hover:text-[#DC382C] transition-colors">
                Interactive Lessons
              </Link>
              <Link to="/database" className="hover:text-[#DC382C] transition-colors">
                Live Database
              </Link>
              {Object.keys(DOC_MODALS).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModalKey(key)}
                  className="hover:text-[#DC382C] transition-colors capitalize cursor-pointer"
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#ECEEF6] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B728A]">
            <span>© 2026 RedisCraft Educational Studio</span>
            <span>Cluster Sharding · Sentinel Failover · Master-Replica Stream</span>
          </div>
        </div>
      </footer>

      {modalKey && DOC_MODALS[modalKey] && (
        <div
          className="fixed inset-0 z-50 bg-[#0E1122]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalKey(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E3E6F0] shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display text-[#0E1122]">
                {DOC_MODALS[modalKey].title}
              </h3>
              <button
                type="button"
                onClick={() => setModalKey(null)}
                className="p-1.5 rounded-lg text-[#5B627A] hover:bg-[#F6F7FB] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#4A5068] leading-relaxed">{DOC_MODALS[modalKey].body}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setModalKey(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0E1122] rounded-xl cursor-pointer"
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
