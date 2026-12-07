import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  GitBranch,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  Terminal,
  Zap,
} from 'lucide-react';
import { useRedisStream } from '../hooks/useRedisStream';
import type { CommandExecutionDto, TopologyMode } from '../types/redis';

interface QuickCommandItem {
  label: string;
  cmd: string;
  desc: string;
  mode?: TopologyMode;
}

const QUICK_COMMANDS: QuickCommandItem[] = [
  { label: 'SET + EX', cmd: 'SET session:studio "active" EX 90', desc: 'Write string with 90s TTL', mode: 'CLUSTER' },
  { label: 'INCR', cmd: 'INCR ratelimit:edge:api', desc: 'Atomic single-threaded counter', mode: 'CLUSTER' },
  { label: 'HSET', cmd: 'HSET user:profile:42 tier "enterprise"', desc: 'Mutate hash field in O(1)', mode: 'CLUSTER' },
  { label: 'LPUSH', cmd: 'LPUSH queue:jobs:ingest "job:video:77"', desc: 'Enqueue job on head of list', mode: 'REPLICA' },
  { label: 'SADD', cmd: 'SADD tags:redis:topics "hyperloglog"', desc: 'Add unique member to set', mode: 'CLUSTER' },
  { label: 'ZINCRBY', cmd: 'ZINCRBY leaderboard:global 25 ada_lovelace', desc: 'Update sorted set leaderboard', mode: 'CLUSTER' },
  { label: 'CLUSTER KEYSLOT', cmd: 'CLUSTER KEYSLOT {user:42}:orders', desc: 'Compute CRC16 % 16384', mode: 'CLUSTER' },
  { label: 'CLUSTER SLOTS', cmd: 'CLUSTER SLOTS', desc: 'Inspect shard slot map', mode: 'CLUSTER' },
  { label: 'INFO replication', cmd: 'INFO replication', desc: 'Inspect master & replica offsets', mode: 'REPLICA' },
  { label: 'SENTINEL masters', cmd: 'SENTINEL masters', desc: 'Inspect Sentinel primary watch', mode: 'SENTINEL' },
  { label: 'SENTINEL ckquorum', cmd: 'SENTINEL ckquorum mymaster', desc: 'Verify 2/3 quorum state', mode: 'SENTINEL' },
];

export function ExecutionConsolePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = (searchParams.get('mode')?.toUpperCase() as TopologyMode) || 'CLUSTER';
  const initialCmd = searchParams.get('cmd') || 'SET session:demo "hello_redis" EX 120';

  const {
    snapshot,
    connected,
    packets,
    executeCommand,
    crashNode,
    recoverNode,
    reshardSlots,
    updateSettings,
    toggleBot,
    triggerBurst,
  } = useRedisStream();

  const [mode, setMode] = useState<TopologyMode>(
    ['CLUSTER', 'SENTINEL', 'REPLICA'].includes(initialMode) ? initialMode : 'CLUSTER',
  );
  const [commandInput, setCommandInput] = useState(initialCmd);
  const [forcedTargetNodeId, setForcedTargetNodeId] = useState<string>('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [activeExecution, setActiveExecution] = useState<CommandExecutionDto | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(-1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lessonBanner, setLessonBanner] = useState<string | null>(null);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [reshardFrom, setReshardFrom] = useState('shard-1');
  const [reshardTo, setReshardTo] = useState('shard-2');

  useEffect(() => {
    const paramMode = searchParams.get('mode')?.toUpperCase();
    if (paramMode === 'CLUSTER' || paramMode === 'SENTINEL' || paramMode === 'REPLICA') {
      setMode(paramMode);
    }
    const paramCmd = searchParams.get('cmd');
    if (paramCmd) setCommandInput(paramCmd);
  }, [searchParams]);

  // Animate pipeline stages smoothly whenever a user command runs
  useEffect(() => {
    if (!activeExecution) return;
    setActiveStageIdx(0);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    activeExecution.stages.forEach((_, idx) => {
      if (idx > 0) {
        timers.push(setTimeout(() => setActiveStageIdx(idx), idx * 160));
      }
    });
    return () => timers.forEach(clearTimeout);
  }, [activeExecution]);

  const handleModeSwitch = (nextMode: TopologyMode) => {
    setMode(nextMode);
    setForcedTargetNodeId('');
    setSearchParams((prev) => {
      prev.set('mode', nextMode);
      return prev;
    });
  };

  const runCommand = async (rawCmd: string, overrideMode?: TopologyMode) => {
    const trimmed = rawCmd.trim();
    if (!trimmed || isExecuting) return;
    const effectiveMode = overrideMode ?? mode;
    if (overrideMode && overrideMode !== mode) setMode(overrideMode);

    setIsExecuting(true);
    setActionError(null);
    setLessonBanner(null);

    try {
      const res = await executeCommand(trimmed, effectiveMode, forcedTargetNodeId || null);
      setActiveExecution(res.execution);
      setCommandInput(trimmed);
      setCmdHistory((prev) => [trimmed, ...prev.filter((c) => c !== trimmed).slice(0, 24)]);
      setHistoryIdx(-1);

      if (res.completedLessonId && snapshot) {
        const lesson = snapshot.lessons.find((l) => l.id === res.completedLessonId);
        if (lesson) {
          setLessonBanner(`Lesson Completed: ${lesson.title}`);
        }
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Execution error');
    } finally {
      setIsExecuting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
      e.preventDefault();
      const next = Math.min(cmdHistory.length - 1, historyIdx + 1);
      setHistoryIdx(next);
      setCommandInput(cmdHistory[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setCommandInput('');
      } else {
        const next = historyIdx - 1;
        setHistoryIdx(next);
        setCommandInput(cmdHistory[next]);
      }
    }
  };

  const nodes = snapshot?.nodes ?? [];
  const masters = useMemo(() => nodes.filter((n) => n.role === 'MASTER'), [nodes]);
  const replicas = useMemo(() => nodes.filter((n) => n.role === 'REPLICA'), [nodes]);
  const sentinels = useMemo(() => nodes.filter((n) => n.role === 'SENTINEL'), [nodes]);
  const bots = snapshot?.bots ?? [];
  const settings = snapshot?.settings;
  const executions = snapshot?.executions ?? [];
  const failovers = snapshot?.failovers ?? [];

  const displayExecution = activeExecution ?? executions[0] ?? null;

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Workspace Bar + Topology Mode Switcher */}
      <div className="bg-white rounded-2xl border border-[#E3E6F0] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-[#DC382C]" />
            <h1 className="text-xl sm:text-2xl font-extrabold font-display text-[#0E1122]">
              Live Execution Console
            </h1>
          </div>
          <p className="text-xs text-[#5B627A]">
            Execute real commands against SQLite-persisted Cluster shards, Sentinel quorums, and Master-Replica nodes while watching autonomous bots live.
          </p>
        </div>

        {/* Mode Switcher: Cluster | Sentinel | Replica */}
        <div className="flex items-center gap-1 p-1 bg-[#F2F4F9] rounded-xl border border-[#E3E6F0] shrink-0">
          {(
            [
              { key: 'CLUSTER', label: 'Cluster', icon: Layers },
              { key: 'SENTINEL', label: 'Sentinel', icon: ShieldAlert },
              { key: 'REPLICA', label: 'Replica', icon: GitBranch },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleModeSwitch(tab.key)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0E1122] text-white shadow-xs'
                    : 'text-[#525870] hover:text-[#0E1122]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Console + Bot Swarm Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left/Center Main Interactive Stage (8 cols) */}
        <div className="xl:col-span-8 space-y-6">
          {/* Interactive Command Executor + Animated Pipeline */}
          <div className="bg-[#0B0F1A] text-white rounded-2xl border border-[#1E263D] overflow-hidden shadow-lg">
            {/* Prompt Input + Explicit Execution Button */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runCommand(commandInput);
              }}
              className="p-4 sm:p-5 border-b border-[#1A2238] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-medium text-[#9AA4C2]">
                  Active Topology: <span className="text-white font-semibold">{mode}</span>
                  <span className="mx-2 text-[#3B4666]">·</span>
                  <span className="font-mono text-[#CBD5E1]">
                    Stream: {connected ? 'LIVE WS' : 'RECONNECTING'}
                  </span>
                </div>

                {/* Target Node Override (great for testing READONLY replica writes) */}
                <div className="flex items-center gap-2">
                  <label htmlFor="target-node-select" className="text-xs text-[#8D97B8]">
                    Route Target:
                  </label>
                  <select
                    id="target-node-select"
                    value={forcedTargetNodeId}
                    onChange={(e) => setForcedTargetNodeId(e.target.value)}
                    className="bg-[#131A2D] border border-[#243052] rounded-lg px-2.5 py-1 text-xs font-mono text-white focus:outline-none focus:border-[#DC382C]"
                  >
                    <option value="">Auto (CRC16 / Mode Default)</option>
                    {nodes
                      .filter((n) => n.role !== 'SENTINEL')
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name} ({n.role} · {n.status})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 flex items-center bg-[#060911] border border-[#263253] focus-within:border-[#DC382C] rounded-xl px-3.5 py-2.5 transition-colors">
                  <span className="font-mono text-xs font-bold text-[#DC382C] mr-2.5 select-none">
                    redis&gt;
                  </span>
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder='SET key "value" EX 60'
                    aria-label="Redis command input"
                    className="w-full bg-transparent text-sm font-mono text-white placeholder:text-[#4F5A7A] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isExecuting}
                  className="px-6 py-2.5 rounded-xl bg-[#DC382C] hover:bg-[#B9281D] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isExecuting ? 'Executing...' : 'Execute Command'}</span>
                </button>
              </div>

              {actionError && (
                <div className="text-xs text-[#FCA5A5] bg-[#2B1218] border border-[#7F1D1D] rounded-lg px-3 py-2">
                  {actionError}
                </div>
              )}

              {lessonBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-xs text-[#6EE7B7] bg-[#0E2921] border border-[#065F46] rounded-lg px-3 py-2 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{lessonBanner}</span>
                </motion.div>
              )}
            </form>

            {/* Step-by-Step Animated Execution Pipeline */}
            {displayExecution && (
              <div className="px-4 sm:px-5 py-4 bg-[#0D1322] border-b border-[#1A2238] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#9AA4C2]">
                    Execution Pipeline · <span className="text-white font-mono">{displayExecution.actorName}</span>
                  </span>
                  <span className="font-mono text-[#8D97B8] tabular-nums">
                    {displayExecution.latencyUs}μs
                    {displayExecution.crc16Slot !== null ? ` · slot ${displayExecution.crc16Slot}` : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {displayExecution.stages.map((stage, idx) => {
                    const reached = activeExecution ? idx <= activeStageIdx : true;
                    return (
                      <motion.div
                        key={`${displayExecution.id}-${stage.step}`}
                        initial={{ opacity: 0.35, scale: 0.97 }}
                        animate={{
                          opacity: reached ? 1 : 0.4,
                          scale: reached ? 1 : 0.97,
                          borderColor: reached ? '#DC382C' : '#1E2740',
                        }}
                        transition={{ duration: 0.18 }}
                        className="rounded-xl bg-[#12192D] border p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-white">
                            0{stage.step}. {stage.label}
                          </span>
                          <span className="font-mono text-[#94A3B8] tabular-nums">{stage.durationUs}μs</span>
                        </div>
                        <p className="text-[11px] text-[#9AA4C2] leading-snug break-words">{stage.detail}</p>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Formatted RESP Output */}
                <div className="rounded-xl bg-[#060911] border border-[#1E263D] p-3.5 font-mono text-xs space-y-1">
                  <div className="text-[#6E7899]">
                    &gt; {displayExecution.rawCommand}
                  </div>
                  <div
                    className={
                      displayExecution.status === 'ERR'
                        ? 'text-[#FCA5A5]'
                        : displayExecution.replyKind === 'integer'
                          ? 'text-[#93C5FD]'
                          : 'text-[#6EE7B7]'
                    }
                  >
                    {displayExecution.replyLines.map((line, i) => (
                      <div key={i} className="whitespace-pre-wrap break-all">
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Quick Command Library with Individual Execute Buttons */}
            <div className="p-4 sm:p-5 bg-[#0B0F1A] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#9AA4C2]">
                  One-Click Command Recipes (Run Individually)
                </h2>
                <span className="text-[11px] text-[#6E7899]">Real SQLite state</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {QUICK_COMMANDS.map((item) => (
                  <div
                    key={item.cmd}
                    className="rounded-xl bg-[#111728] border border-[#1E263D] hover:border-[#2F3B61] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{item.label}</span>
                        <span className="text-[11px] text-[#7F8AA8] truncate">{item.desc}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#A5B4FC] truncate mt-0.5">{item.cmd}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => runCommand(item.cmd, item.mode)}
                      className="px-3 py-1.5 rounded-lg bg-[#1C2540] hover:bg-[#DC382C] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Run</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Topology Inspector Panel (Cluster / Sentinel / Replica) */}
          <div className="bg-white rounded-2xl border border-[#E3E6F0] p-5 sm:p-6 space-y-5">
            {mode === 'CLUSTER' && (
              <>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold font-display text-[#0E1122]">
                      Cluster Hash-Slot Distribution (0 – 16,383)
                    </h2>
                    <p className="text-xs text-[#5B627A] mt-0.5">
                      Each shard serves a contiguous slice of the 16,384 CRC16 hash slots. Reassign slots live below.
                    </p>
                  </div>

                  {/* Live Slot Resharding Control */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={reshardFrom}
                      onChange={(e) => setReshardFrom(e.target.value)}
                      aria-label="Reshard source shard"
                      className="px-2.5 py-1.5 text-xs bg-[#F6F7FB] border border-[#D4D9E8] rounded-lg"
                    >
                      <option value="shard-1">From Shard A</option>
                      <option value="shard-2">From Shard B</option>
                      <option value="shard-3">From Shard C</option>
                    </select>
                    <ArrowRight className="w-3.5 h-3.5 text-[#6B728A]" />
                    <select
                      value={reshardTo}
                      onChange={(e) => setReshardTo(e.target.value)}
                      aria-label="Reshard target shard"
                      className="px-2.5 py-1.5 text-xs bg-[#F6F7FB] border border-[#D4D9E8] rounded-lg"
                    >
                      <option value="shard-2">To Shard B</option>
                      <option value="shard-3">To Shard C</option>
                      <option value="shard-1">To Shard A</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => reshardSlots(reshardFrom, reshardTo, 500)}
                      className="px-3 py-1.5 rounded-lg bg-[#0E1122] hover:bg-[#232946] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Migrate 500 Slots
                    </button>
                  </div>
                </div>

                {/* 3 Shard Cards with Live Packet Pulse Highlights */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {masters.map((master) => {
                    const replica = replicas.find((r) => r.shardId === master.shardId);
                    const isPacketActive = packets.some(
                      (p) => p.targetNodeId === master.id || p.replicaNodeId === replica?.id,
                    );
                    const slotSpan =
                      master.slotStart !== null && master.slotEnd !== null
                        ? master.slotEnd - master.slotStart + 1
                        : 0;
                    const keyCount =
                      snapshot?.keys.filter((k) => k.shardId === master.shardId).length ?? 0;

                    return (
                      <motion.div
                        key={master.id}
                        animate={{
                          scale: isPacketActive ? 1.015 : 1,
                          borderColor: isPacketActive ? '#DC382C' : '#E3E6F0',
                        }}
                        transition={{ duration: 0.16 }}
                        className="rounded-xl border bg-[#FAFBFD] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Server
                              className={`w-4 h-4 ${
                                master.status === 'ONLINE' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                              }`}
                            />
                            <span className="text-sm font-bold text-[#0E1122]">{master.name}</span>
                          </div>
                          <span className="text-[11px] font-mono font-semibold text-[#525870]">
                            {master.status}
                          </span>
                        </div>

                        <div className="text-xs font-mono text-[#0E1122] bg-white rounded-lg border border-[#ECEEF6] px-3 py-2 flex items-center justify-between">
                          <span>
                            Slots {master.slotStart}–{master.slotEnd}
                          </span>
                          <span className="text-[#5B627A] tabular-nums">{slotSpan} slots</span>
                        </div>

                        <div className="flex items-center justify-between text-xs text-[#5B627A] tabular-nums">
                          <span>Keys stored: {keyCount}</span>
                          <span>Ops: {master.opsCount}</span>
                        </div>

                        {replica && (
                          <div className="pt-2 border-t border-[#ECEEF6] flex items-center justify-between text-xs text-[#525870]">
                            <span>Replica: {replica.name}</span>
                            <span className="font-mono tabular-nums">offset {replica.replOffset}</span>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </>
            )}

            {mode === 'SENTINEL' && (
              <>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold font-display text-[#0E1122]">
                      Sentinel Quorum &amp; Automatic Failover Lab
                    </h2>
                    <p className="text-xs text-[#5B627A] mt-0.5">
                      Simulate crashing any Master node to watch Sentinels reach 2/3 ODOWN quorum and promote its Replica.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => runCommand('SENTINEL ckquorum mymaster', 'SENTINEL')}
                    className="px-3.5 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Run SENTINEL ckquorum
                  </button>
                </div>

                {/* 3 Sentinel Watchers */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {sentinels.map((s) => (
                    <div key={s.id} className="rounded-xl bg-[#FAFBFD] border border-[#E3E6F0] p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[#0E1122]">{s.name}</div>
                        <div className="text-[11px] font-mono text-[#5B627A]">
                          {s.host}:{s.port}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-[#16A34A]">
                        {s.status} · votes {s.votes}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Crash / Recover Controls per Node */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {['shard-1', 'shard-2', 'shard-3'].map((shardId) => {
                    const shardMaster = masters.find((m) => m.shardId === shardId);
                    const shardNodes = nodes.filter((n) => n.shardId === shardId);
                    return (
                      <div key={shardId} className="rounded-xl border border-[#E3E6F0] p-4 space-y-3 bg-[#FAFBFD]">
                        <div className="text-xs font-bold text-[#525870] uppercase tracking-wider">
                          {shardId}
                        </div>
                        {shardNodes.map((n) => (
                          <div
                            key={n.id}
                            className="bg-white rounded-lg border border-[#ECEEF6] p-3 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0E1122] truncate">{n.name}</div>
                              <div className="text-[11px] font-mono text-[#5B627A]">
                                {n.role} ·{' '}
                                <span className={n.status === 'ONLINE' ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                                  {n.status}
                                </span>
                              </div>
                            </div>
                            {n.role === 'MASTER' && n.status === 'ONLINE' && (
                              <button
                                type="button"
                                onClick={() => crashNode(n.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Simulate Crash
                              </button>
                            )}
                            {n.status !== 'ONLINE' && (
                              <button
                                type="button"
                                onClick={() => recoverNode(n.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Recover</span>
                              </button>
                            )}
                          </div>
                        ))}
                        {!shardMaster && (
                          <div className="text-[11px] text-[#DC2626] flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>No active master in {shardId}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Persisted Failover Audit Log */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#0E1122]">Failover &amp; Quorum Audit History</h3>
                  {failovers.length === 0 ? (
                    <p className="text-xs text-[#6B728A] bg-[#FAFBFD] border border-[#ECEEF6] rounded-xl p-3">
                      No failover events triggered yet. Click &ldquo;Simulate Crash&rdquo; on any Master above to observe Sentinel election in real time.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {failovers.map((fv) => (
                        <div
                          key={fv.id}
                          className="rounded-xl bg-[#FAFBFD] border border-[#ECEEF6] px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold text-[#0E1122]">
                              {fv.phase} · {fv.sentinelQuorum}
                            </div>
                            <div className="text-[#525870]">{fv.summary}</div>
                          </div>
                          <span className="font-mono text-[11px] text-[#6B728A] shrink-0">
                            {new Date(fv.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {mode === 'REPLICA' && (
              <>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold font-display text-[#0E1122]">
                      Master-Replica Async Replication Monitor
                    </h2>
                    <p className="text-xs text-[#5B627A] mt-0.5">
                      Control replication lag, toggle replica read routing, or attempt a direct write to a replica to trigger READONLY rejection.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-medium text-[#0E1122] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings?.readFromReplica ?? false}
                        onChange={(e) => updateSettings({ readFromReplica: e.target.checked })}
                        className="rounded border-[#D4D9E8] text-[#0284C7]"
                      />
                      <span>Route GET/Reads to Replica</span>
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const targetRep = replicas[0]?.id ?? 'replica-1';
                        setForcedTargetNodeId(targetRep);
                        await executeCommand('SET replica:write:test "blocked"', 'REPLICA', targetRep).then(
                          (res) => setActiveExecution(res.execution),
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Test Write to Replica
                    </button>
                  </div>
                </div>

                {/* Replication Lag Control Slider */}
                <div className="rounded-xl bg-[#FAFBFD] border border-[#E3E6F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <label htmlFor="lag-slider" className="text-xs font-bold text-[#0E1122]">
                      Simulated Replication Lag: {settings?.replicationLagMs ?? 15} ms
                    </label>
                    <p className="text-[11px] text-[#5B627A]">
                      Simulates async network stream delay between Master commit and Replica offset acknowledgment.
                    </p>
                  </div>
                  <input
                    id="lag-slider"
                    type="range"
                    min={0}
                    max={500}
                    step={10}
                    value={settings?.replicationLagMs ?? 15}
                    onChange={(e) => updateSettings({ replicationLagMs: Number(e.target.value) })}
                    className="w-full sm:w-56 accent-[#0284C7] cursor-pointer"
                  />
                </div>

                {/* Master <-> Replica Offset Pairs */}
                <div className="space-y-3">
                  {masters.map((m) => {
                    const r = replicas.find((rep) => rep.shardId === m.shardId);
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[#E3E6F0] bg-[#FAFBFD] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-center"
                      >
                        <div className="bg-white rounded-lg border border-[#ECEEF6] p-3">
                          <div className="text-xs font-bold text-[#0E1122]">{m.name}</div>
                          <div className="text-[11px] font-mono text-[#16A34A]">MASTER · {m.host}:{m.port}</div>
                          <div className="text-xs font-mono text-[#525870] mt-1 tabular-nums">
                            offset: {m.replOffset.toLocaleString()}
                          </div>
                        </div>

                        <div className="text-center space-y-1">
                          <div className="text-[11px] font-mono text-[#0284C7] font-semibold">
                            Async Byte Stream →
                          </div>
                          <div className="text-xs text-[#5B627A] tabular-nums">
                            Lag: {r ? r.lagMs : settings?.replicationLagMs ?? 15} ms
                          </div>
                        </div>

                        {r && (
                          <div className="bg-white rounded-lg border border-[#ECEEF6] p-3">
                            <div className="text-xs font-bold text-[#0E1122]">{r.name}</div>
                            <div className="text-[11px] font-mono text-[#0284C7]">REPLICA · READONLY</div>
                            <div className="text-xs font-mono text-[#525870] mt-1 tabular-nums">
                              offset: {r.replOffset.toLocaleString()}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column: Real-Time Autonomous Bot Swarm & Live Multi-Actor Feed (4 cols) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Bot Swarm Controls */}
          <div className="bg-white rounded-2xl border border-[#E3E6F0] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#10B981]" />
                <h2 className="text-base font-bold font-display text-[#0E1122]">Autonomous Bot Swarm</h2>
              </div>
              <button
                type="button"
                onClick={() => updateSettings({ botsPaused: !(settings?.botsPaused ?? false) })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  settings?.botsPaused
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#F2F4F9] text-[#0E1122] hover:bg-[#E3E6F0]'
                }`}
              >
                {settings?.botsPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{settings?.botsPaused ? 'Resume Bots' : 'Pause Bots'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1 bg-[#F6F7FB] p-1 rounded-xl border border-[#E3E6F0]">
                <Activity className="w-3.5 h-3.5 text-[#5B627A] ml-1.5 mr-1" />
                {[0.5, 1, 2, 3].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => updateSettings({ globalBotSpeed: spd })}
                    className={`px-2 py-1 rounded-lg text-xs font-mono cursor-pointer ${
                      (settings?.globalBotSpeed ?? 1) === spd
                        ? 'bg-[#0E1122] text-white font-semibold'
                        : 'text-[#525870] hover:text-[#0E1122]'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => triggerBurst()}
                className="px-3 py-2 rounded-xl bg-[#DC382C] hover:bg-[#B9281D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Burst 6 Ops</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {bots.map((bot) => (
                <div
                  key={bot.id}
                  className="rounded-xl border border-[#ECEEF6] bg-[#FAFBFD] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0E1122] flex items-center gap-1.5">
                        <span>{bot.name}</span>
                        <span className="font-mono text-[11px] font-normal text-[#6B728A]">
                          · {bot.targetMode}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5B627A] truncate">{bot.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleBot(bot.id, !bot.enabled)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 ${
                        bot.enabled
                          ? 'bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]'
                          : 'bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0]'
                      }`}
                    >
                      {bot.enabled ? 'Active' : 'Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#525870]">
                    <span className="truncate">{bot.lastCommand ?? 'Waiting first tick...'}</span>
                    <span className="shrink-0 tabular-nums font-semibold">{bot.totalOps} ops</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Multi-Actor Execution Stream */}
          <div className="bg-[#0B0F1A] text-white rounded-2xl border border-[#1E263D] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-display">Real-Time Execution Stream</h2>
              <span className="text-[11px] font-mono text-[#9AA4C2] tabular-nums">
                {executions.length} recent
              </span>
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {executions.slice(0, 22).map((exec) => (
                  <motion.div
                    key={exec.id}
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="rounded-xl bg-[#121829] border border-[#1E263D] px-3 py-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-semibold ${
                          exec.actorType === 'USER' ? 'text-[#F87171]' : 'text-[#34D399]'
                        }`}
                      >
                        {exec.actorName}
                      </span>
                      <span className="font-mono text-[#8D97B8] tabular-nums">
                        {exec.targetNodeId} · {exec.latencyUs}μs
                      </span>
                    </div>
                    <div className="text-xs font-mono text-white truncate">{exec.rawCommand}</div>
                    <div
                      className={`text-[11px] font-mono truncate ${
                        exec.status === 'ERR' ? 'text-[#FCA5A5]' : 'text-[#94A3B8]'
                      }`}
                    >
                      ↳ {exec.resultText}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
