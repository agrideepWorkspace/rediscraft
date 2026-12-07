import React, { useMemo, useState } from 'react';
import { Database, RefreshCw, Search, Server, Trash2 } from 'lucide-react';
import { useRedisStream } from '../hooks/useRedisStream';
import type { RedisDataType } from '../types/redis';

type InspectorTab = 'keys' | 'executions' | 'nodes';

export function DatabaseInspectorPage() {
  const { snapshot, deleteKey, refreshSnapshot } = useRedisStream();
  const [tab, setTab] = useState<InspectorTab>('keys');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | RedisDataType>('ALL');
  const [shardFilter, setShardFilter] = useState<string>('ALL');
  const [actorFilter, setActorFilter] = useState<'ALL' | 'USER' | 'BOT'>('ALL');

  const keys = snapshot?.keys ?? [];
  const executions = snapshot?.executions ?? [];
  const nodes = snapshot?.nodes ?? [];
  const stats = snapshot?.stats;

  const filteredKeys = useMemo(() => {
    return keys.filter((k) => {
      if (typeFilter !== 'ALL' && k.dataType !== typeFilter) return false;
      if (shardFilter !== 'ALL' && k.shardId !== shardFilter) return false;
      if (search.trim() && !k.keyName.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [keys, typeFilter, shardFilter, search]);

  const filteredExecutions = useMemo(() => {
    return executions.filter((e) => {
      if (actorFilter !== 'ALL' && e.actorType !== actorFilter) return false;
      if (search.trim() && !e.rawCommand.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [executions, actorFilter, search]);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Header + Real SQLite File Proof */}
      <div className="bg-white rounded-2xl border border-[#E3E6F0] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#DC382C]">
            <Database className="w-4 h-4" />
            <span>SQLite Persistent Engine · {stats?.dbPath ?? 'data/rediscraft.db'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-[#0E1122]">
            Live Database &amp; Keyspace Inspector
          </h1>
          <p className="text-sm text-[#525870] max-w-2xl">
            Every key, CRC16 hash slot, node state, and user or bot execution is committed to a relational SQLite database and streamed live over WebSockets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-[#F6F7FB] border border-[#E3E6F0]">
            <div className="text-[11px] text-[#5B627A]">DB File Size</div>
            <div className="text-sm font-mono font-bold text-[#0E1122] tabular-nums">
              {stats ? formatBytes(stats.dbSizeBytes) : '—'}
            </div>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-[#F6F7FB] border border-[#E3E6F0]">
            <div className="text-[11px] text-[#5B627A]">Total Executions</div>
            <div className="text-sm font-mono font-bold text-[#0E1122] tabular-nums">
              {stats ? stats.totalExecutions.toLocaleString() : '—'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => refreshSnapshot()}
            className="px-4 py-2.5 rounded-xl bg-[#0E1122] hover:bg-[#1E2440] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Now</span>
          </button>
        </div>
      </div>

      {/* Table Switcher + Filters */}
      <div className="bg-white rounded-2xl border border-[#E3E6F0] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#F2F4F9] rounded-xl w-fit">
          {(
            [
              { key: 'keys', label: `redis_keys (${keys.length})` },
              { key: 'executions', label: `command_executions (${executions.length})` },
              { key: 'nodes', label: `cluster_nodes (${nodes.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold font-mono cursor-pointer transition-colors whitespace-nowrap ${
                tab === t.key ? 'bg-white text-[#0E1122] shadow-xs' : 'text-[#525870] hover:text-[#0E1122]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#6B728A] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter rows..."
              aria-label="Filter database rows"
              className="pl-8 pr-3 py-1.5 text-xs bg-[#F6F7FB] border border-[#D4D9E8] rounded-lg focus:outline-none focus:border-[#DC382C]"
            />
          </div>

          {tab === 'keys' && (
            <>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | RedisDataType)}
                aria-label="Filter by Redis data type"
                className="px-2.5 py-1.5 text-xs bg-[#F6F7FB] border border-[#D4D9E8] rounded-lg"
              >
                <option value="ALL">All Types</option>
                <option value="STRING">STRING</option>
                <option value="HASH">HASH</option>
                <option value="LIST">LIST</option>
                <option value="SET">SET</option>
                <option value="ZSET">ZSET</option>
              </select>
              <select
                value={shardFilter}
                onChange={(e) => setShardFilter(e.target.value)}
                aria-label="Filter by Cluster shard"
                className="px-2.5 py-1.5 text-xs bg-[#F6F7FB] border border-[#D4D9E8] rounded-lg"
              >
                <option value="ALL">All Shards</option>
                <option value="shard-1">shard-1</option>
                <option value="shard-2">shard-2</option>
                <option value="shard-3">shard-3</option>
              </select>
            </>
          )}

          {tab === 'executions' && (
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value as 'ALL' | 'USER' | 'BOT')}
              aria-label="Filter by actor"
              className="px-2.5 py-1.5 text-xs bg-[#F6F7FB] border border-[#D4D9E8] rounded-lg"
            >
              <option value="ALL">All Actors</option>
              <option value="USER">User Commands</option>
              <option value="BOT">Autonomous Bots</option>
            </select>
          )}
        </div>
      </div>

      {/* Data Tables */}
      <div className="bg-white rounded-2xl border border-[#E3E6F0] overflow-hidden">
        {tab === 'keys' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3E6F0] bg-[#FAFBFD] text-[#5B627A]">
                  <th className="py-3 px-4 font-semibold">Key Name</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">CRC16 Slot / Shard</th>
                  <th className="py-3 px-4 font-semibold">TTL</th>
                  <th className="py-3 px-4 font-semibold">Live Value Payload</th>
                  <th className="py-3 px-4 font-semibold text-right">Hits</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF6]">
                {filteredKeys.map((k) => (
                  <tr key={k.keyName} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#0E1122]">{k.keyName}</td>
                    <td className="py-3 px-4 font-mono text-[#DC382C] font-semibold">{k.dataType}</td>
                    <td className="py-3 px-4 font-mono text-[#525870] tabular-nums">
                      {k.slot} · {k.shardId}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#525870] tabular-nums">
                      {k.ttlSeconds === -1 ? 'persistent' : `${k.ttlSeconds}s`}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#0E1122] max-w-sm truncate">
                      {JSON.stringify(k.value)}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[#525870] tabular-nums">
                      {k.hitCount}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteKey(k.keyName)}
                        aria-label={`Delete key ${k.keyName}`}
                        className="p-1.5 rounded-lg text-[#6B728A] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredKeys.length === 0 && (
              <div className="p-8 text-center text-xs text-[#5B627A]">No keys match the active filters.</div>
            )}
          </div>
        )}

        {tab === 'executions' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3E6F0] bg-[#FAFBFD] text-[#5B627A]">
                  <th className="py-3 px-4 font-semibold">Actor</th>
                  <th className="py-3 px-4 font-semibold">Mode</th>
                  <th className="py-3 px-4 font-semibold">Command</th>
                  <th className="py-3 px-4 font-semibold">Node</th>
                  <th className="py-3 px-4 font-semibold">Reply</th>
                  <th className="py-3 px-4 font-semibold text-right">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF6]">
                {filteredExecutions.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-4 font-semibold text-[#0E1122]">
                      <span className={ex.actorType === 'USER' ? 'text-[#DC382C]' : 'text-[#059669]'}>
                        {ex.actorName}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#525870]">{ex.topologyMode}</td>
                    <td className="py-3 px-4 font-mono text-[#0E1122] max-w-xs truncate">{ex.rawCommand}</td>
                    <td className="py-3 px-4 font-mono text-[#525870]">{ex.targetNodeId}</td>
                    <td
                      className={`py-3 px-4 font-mono max-w-xs truncate ${
                        ex.status === 'ERR' ? 'text-[#DC2626]' : 'text-[#0E1122]'
                      }`}
                    >
                      {ex.resultText}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[#525870] tabular-nums">
                      {ex.latencyUs}μs
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'nodes' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3E6F0] bg-[#FAFBFD] text-[#5B627A]">
                  <th className="py-3 px-4 font-semibold">Node</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Endpoint</th>
                  <th className="py-3 px-4 font-semibold">Slots</th>
                  <th className="py-3 px-4 font-semibold text-right">Repl Offset</th>
                  <th className="py-3 px-4 font-semibold text-right">Ops</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF6]">
                {nodes.map((n) => (
                  <tr key={n.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3 px-4 font-semibold text-[#0E1122] flex items-center gap-2">
                      <Server className="w-3.5 h-3.5 text-[#5B627A]" />
                      <span>{n.name}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#525870]">{n.role}</td>
                    <td
                      className={`py-3 px-4 font-mono font-semibold ${
                        n.status === 'ONLINE' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {n.status}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#525870]">
                      {n.host}:{n.port}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#525870] tabular-nums">
                      {n.slotStart !== null && n.slotEnd !== null ? `${n.slotStart}–${n.slotEnd}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[#0E1122] tabular-nums">
                      {n.replOffset.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[#0E1122] tabular-nums">
                      {n.opsCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
