import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, Database, GitBranch, Layers, Play, ShieldAlert, Terminal } from 'lucide-react';
import { useRedisStream } from '../hooks/useRedisStream';
import { ArchitectureVideoPlayer } from '../components/ArchitectureVideoPlayer';

export function StudioHomePage() {
  const { snapshot, connected, packets } = useRedisStream();

  const stats = snapshot?.stats;
  const latestExec = snapshot?.executions[0];
  const lessons = snapshot?.lessons.slice(0, 4) ?? [];
  const completedCount = snapshot?.lessons.filter((l) => l.completed).length ?? 0;

  return (
    <div className="pb-16">
      {/* Hero Stage + Live Architecture Cinema */}
      <section className="relative overflow-hidden bg-white border-b border-[#E3E6F0]">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 bottom-16 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 80% 50% at 50% 45%, rgba(220, 56, 44, 0.08) 0%, rgba(226, 232, 240, 0.35) 55%, rgba(255, 255, 255, 1) 100%)',
          }}
        />

        <div className="relative max-w-[1320px] mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-12">
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <h1 className="text-[clamp(2.25rem,4.5vw,3.65rem)] font-extrabold font-display tracking-tight leading-[1.08] text-[#0E1122] text-balance">
              Master Redis Internals Through Live Execution
            </h1>
            <p className="text-sm sm:text-base text-[#525870] max-w-2xl mx-auto leading-relaxed">
              Watch every command route across CRC16 Cluster slots, replicate asynchronously to read replicas, and survive Sentinel failover on a real SQLite-persisted database driven by autonomous bots in real time.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/console"
                className="px-6 py-3 rounded-full bg-[#DC382C] hover:bg-[#B9281D] text-white text-sm font-semibold shadow-[0_12px_28px_-8px_rgba(220,56,44,0.45)] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Terminal className="w-4 h-4" />
                <span>Open Execution Console</span>
              </Link>
              <Link
                to="/curriculum"
                className="px-6 py-3 rounded-full bg-white hover:bg-[#F6F7FB] text-[#0E1122] text-sm font-semibold border border-[#D4D9E8] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Explore Curriculum</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* 60fps Architecture Cinema Video Animation */}
          <div className="mt-10 sm:mt-12">
            <ArchitectureVideoPlayer
              packets={packets}
              nodes={snapshot?.nodes ?? []}
              latestExecution={latestExec}
              connected={connected}
            />
          </div>
        </div>
      </section>

      {/* Real-Time SQLite Database & Bot Swarm Pulse Strip */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#E3E6F0] p-5">
            <div className="text-xs font-medium text-[#5B627A]">Persisted Keys</div>
            <div className="mt-1.5 text-2xl font-extrabold font-display text-[#0E1122] tabular-nums">
              {stats ? stats.totalKeys : '—'}
            </div>
            <div className="mt-1 text-xs text-[#6B728A]">SQLite keyspace table</div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E3E6F0] p-5">
            <div className="text-xs font-medium text-[#5B627A]">Committed Executions</div>
            <div className="mt-1.5 text-2xl font-extrabold font-display text-[#0E1122] tabular-nums">
              {stats ? stats.totalExecutions.toLocaleString() : '—'}
            </div>
            <div className="mt-1 text-xs text-[#6B728A] tabular-nums">
              {stats ? `${stats.userExecutions} user · ${stats.botExecutions} bots` : 'Loading telemetry'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E3E6F0] p-5">
            <div className="text-xs font-medium text-[#5B627A]">Healthy Nodes</div>
            <div className="mt-1.5 text-2xl font-extrabold font-display text-[#0E1122] tabular-nums">
              {stats ? `${stats.healthyNodes} / ${stats.totalNodes}` : '—'}
            </div>
            <div className="mt-1 text-xs text-[#6B728A]">Masters · Replicas · Sentinels</div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E3E6F0] p-5">
            <div className="text-xs font-medium text-[#5B627A]">Autonomous Bots</div>
            <div className="mt-1.5 text-2xl font-extrabold font-display text-[#0E1122] tabular-nums">
              {stats ? `${stats.activeBots} running` : '—'}
            </div>
            <div className="mt-1 text-xs font-mono text-[#16A34A] truncate">
              {latestExec ? `Latest: ${latestExec.commandName} (${latestExec.latencyUs}μs)` : 'Connecting...'}
            </div>
          </div>
        </div>
      </section>

      {/* Three Core Redis Architectures: Cluster, Sentinel, Replica */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-[#0E1122] text-balance">
              Three Interactive Topology Modes
            </h2>
            <p className="text-sm text-[#525870] max-w-xl">
              Switch seamlessly inside the execution console to test real sharding, high availability failovers, and replication lag against live bot traffic.
            </p>
          </div>
          <Link
            to="/database"
            className="text-sm font-semibold text-[#DC382C] hover:text-[#B9281D] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            <span>Inspect Real SQLite Database</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            to="/console?mode=CLUSTER"
            className="group bg-white rounded-2xl border border-[#E3E6F0] hover:border-[#DC382C] p-6 transition-colors flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#DC382C] flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <div className="text-xs font-medium text-[#5B627A]">01. Horizontal Sharding</div>
              <h3 className="text-lg font-bold font-display text-[#0E1122]">Redis Cluster (16,384 Slots)</h3>
              <p className="text-sm text-[#525870] leading-relaxed">
                Compute authentic CRC16(key) mod 16384 placements across 3 Master shards, test hash tags like {'{user:42}'}, and reshard slots live.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC382C] group-hover:translate-x-0.5 transition-transform">
              <span>Launch Cluster Mode</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          <Link
            to="/console?mode=SENTINEL"
            className="group bg-white rounded-2xl border border-[#E3E6F0] hover:border-[#D97706] p-6 transition-colors flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFFBEB] text-[#D97706] flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="text-xs font-medium text-[#5B627A]">02. High Availability</div>
              <h3 className="text-lg font-bold font-display text-[#0E1122]">Sentinel Quorum &amp; Failover</h3>
              <p className="text-sm text-[#525870] leading-relaxed">
                Simulate a primary master crash, observe 3 Sentinel observers reach 2/3 ODOWN quorum, and promote a healthy replica automatically.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] group-hover:translate-x-0.5 transition-transform">
              <span>Launch Sentinel Mode</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          <Link
            to="/console?mode=REPLICA"
            className="group bg-white rounded-2xl border border-[#E3E6F0] hover:border-[#0284C7] p-6 transition-colors flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center">
                <GitBranch className="w-5 h-5" />
              </div>
              <div className="text-xs font-medium text-[#5B627A]">03. Asynchronous Streaming</div>
              <h3 className="text-lg font-bold font-display text-[#0E1122]">Master-Replica Sync &amp; Lag</h3>
              <p className="text-sm text-[#525870] leading-relaxed">
                Adjust replication latency sliders, inspect byte offsets via INFO replication, and trigger real READONLY errors by writing directly to replicas.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] group-hover:translate-x-0.5 transition-transform">
              <span>Launch Replica Mode</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
        </div>
      </section>

      {/* Curriculum & Live Bot Swarm Preview */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E3E6F0] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold font-display text-[#0E1122]">Hands-On Curriculum</h2>
              <p className="text-xs text-[#5B627A] mt-0.5">
                {completedCount} of {snapshot?.lessons.length ?? 8} interactive tracks completed
              </p>
            </div>
            <Link
              to="/curriculum"
              className="text-xs font-semibold text-[#DC382C] hover:underline whitespace-nowrap"
            >
              View All Tracks →
            </Link>
          </div>

          <div className="divide-y divide-[#ECEEF6]">
            {lessons.map((lesson) => (
              <div key={lesson.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#5B627A]">
                    <span>0{lesson.stepOrder}.</span>
                    <span>{lesson.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{lesson.complexity}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#0E1122] truncate">{lesson.title}</div>
                </div>
                <Link
                  to={`/console?mode=${lesson.mode}&cmd=${encodeURIComponent(lesson.sampleCommands[0] || '')}`}
                  className="px-3.5 py-2 rounded-xl bg-[#F6F7FB] hover:bg-[#ECEEF6] text-xs font-semibold text-[#0E1122] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-[#DC382C]" />
                  <span>Try Command</span>
                </Link>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0B0F1A] text-white rounded-2xl border border-[#1E263D] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#10B981]" />
              <h2 className="text-lg font-bold font-display">Real-Time Bot Activity</h2>
            </div>
            <Link to="/console" className="text-xs font-medium text-[#9AA4C2] hover:text-white">
              Manage Swarm →
            </Link>
          </div>

          <p className="text-xs text-[#9AA4C2] leading-relaxed">
            Five autonomous bots continuously send live Redis commands through the backend engine right alongside your manual commands.
          </p>

          <div className="space-y-2.5">
            {(snapshot?.executions ?? []).slice(0, 5).map((exec) => (
              <div
                key={exec.id}
                className="px-3.5 py-2.5 rounded-xl bg-[#121829] border border-[#1F2942] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-[#8D97B8] flex items-center gap-1.5">
                    <span className={exec.actorType === 'USER' ? 'text-[#F87171] font-semibold' : 'text-[#34D399] font-semibold'}>
                      {exec.actorName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{exec.targetNodeId}</span>
                  </div>
                  <div className="text-xs font-mono text-white truncate mt-0.5">{exec.rawCommand}</div>
                </div>
                <span className="text-[11px] font-mono text-[#9AA4C2] tabular-nums shrink-0">
                  {exec.latencyUs}μs
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
