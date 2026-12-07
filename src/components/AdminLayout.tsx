import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Building2, CalendarDays, Database, LayoutDashboard, Lock, ReceiptText } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const ADMIN_LINKS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/events', label: 'Events', icon: CalendarDays, end: false },
  { to: '/admin/venues', label: 'Venues & Seats', icon: Building2, end: false },
  { to: '/admin/bookings', label: 'Bookings', icon: ReceiptText, end: false },
  { to: '/admin/redis', label: 'Redis & Lab', icon: Database, end: false },
];

export function AdminLayout({ title, children }: { title: string; children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
        <div className="h-64 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
      </div>
    );
  }

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="max-w-[600px] mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-[24px] border border-[#E7E7F3] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F0EEFE] text-[#6453E8] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold font-display text-[#141526]">Admin Authorization Required</h1>
          <p className="text-sm text-[#545870] leading-relaxed">
            {user
              ? `Signed in as ${user.email} (${user.role}). Every admin endpoint and Redis Lab action requires ADMIN role enforcement on the server.`
              : 'Sign in as an Administrator (or claim first-run Admin access on the Sign In page) to access the Admin Console and Redis Lab.'}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              to="/login?redirect=/admin"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl"
            >
              Go to Admin Sign In
            </Link>
            <Link
              to="/events"
              className="px-5 py-2.5 text-sm font-semibold text-[#141526] bg-[#F7F7FC] hover:bg-[#ECECF6] rounded-xl"
            >
              Browse Events
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* 240px Sidebar */}
        <aside className="w-full lg:w-[240px] shrink-0 bg-white rounded-2xl border border-[#E7E7F3] p-3 lg:sticky lg:top-24">
          <div className="px-3 py-2 text-xs font-semibold text-[#7A7E96]">Admin Console</div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto">
            {ADMIN_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#6453E8] text-white'
                        : 'text-[#545870] hover:bg-[#F7F7FC] hover:text-[#141526]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          <div className="bg-white rounded-2xl border border-[#E7E7F3] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[#7A7E96]">Admin Console / {title}</div>
              <h1 className="text-xl font-extrabold font-display text-[#141526]">{title}</h1>
            </div>
            <div className="text-xs text-[#5D6178]">
              Operator: <span className="font-semibold text-[#141526]">{user.email}</span>
            </div>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
