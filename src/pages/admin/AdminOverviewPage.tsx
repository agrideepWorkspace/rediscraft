import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/AdminLayout';
import { apiFetch } from '../../services/apiClient';
import type { AdminDashboard } from '../../types/api';

export function AdminOverviewPage() {
  const { data, isLoading, isError, refetch } = useQuery<AdminDashboard>({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => apiFetch<AdminDashboard>('/api/v1/admin/dashboard'),
    refetchInterval: 10_000,
  });

  return (
    <AdminLayout title="Overview">
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
          ))}
        </div>
      ) : isError || !data ? (
        <div className="bg-white rounded-2xl border border-[#E7E7F3] p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#141526]">Unable to load dashboard metrics.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] rounded-xl cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'Total Events', value: data.totalEvents, sub: `${data.publishedEvents} published` },
              { label: 'Registered Customers', value: data.customers, sub: 'Active accounts' },
              { label: 'Confirmed Bookings', value: data.confirmedBookings, sub: 'PostgreSQL commits' },
              {
                label: 'Simulated Gross Value',
                value: `$${data.grossValue.toFixed(2)}`,
                sub: 'USD confirmed total',
              },
              { label: 'Active Redis Holds', value: data.activeHolds, sub: 'Ephemeral NX locks' },
              { label: 'API Health', value: data.apiHealth, sub: 'REST + STOMP broker' },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white rounded-2xl border border-[#E7E7F3] p-5 space-y-1.5">
                <div className="text-xs font-medium text-[#5D6178]">{kpi.label}</div>
                <div className="text-2xl font-extrabold font-mono text-[#141526] tabular-nums">
                  {kpi.value}
                </div>
                <div className="text-xs text-[#7A7E96]">{kpi.sub}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-[#E7E7F3] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold font-display text-[#141526]">
                Redis Key Explorer &amp; Isolated Lab
              </h2>
              <p className="text-xs text-[#5D6178]">
                Inspect live hold keys, memory counters, or run safe eviction policy experiments.
              </p>
            </div>
            <Link
              to="/admin/redis"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl whitespace-nowrap"
            >
              Open Redis Lab
            </Link>
          </div>

          {/* Audit Log */}
          <div className="bg-white rounded-2xl border border-[#E7E7F3] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F0F0F8] flex items-center justify-between">
              <h2 className="text-base font-bold font-display text-[#141526]">Admin Audit Log</h2>
              <span className="text-xs text-[#7A7E96] tabular-nums">{data.auditLogs.length} entries</span>
            </div>
            {data.auditLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5D6178]">
                No admin mutations or Redis Lab commands logged yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7FC] text-[#5D6178] border-b border-[#E7E7F3]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Admin</th>
                      <th className="py-3 px-4 font-semibold">Action</th>
                      <th className="py-3 px-4 font-semibold">Target</th>
                      <th className="py-3 px-4 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0F8]">
                    {data.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F7F7FC]/60">
                        <td className="py-3 px-4 font-mono text-[#5D6178] tabular-nums whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </td>
                        <td className="py-3 px-4 text-[#141526]">{log.adminEmail}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#6453E8]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-[#545870]">
                          {log.targetType} {log.targetId ? `(${log.targetId.slice(0, 8)})` : ''}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#5D6178] max-w-xs truncate">
                          {JSON.stringify(log.metadata)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
