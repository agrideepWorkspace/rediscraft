import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Pause, Play, RotateCcw, Activity, Radio, ShieldAlert, Cpu } from 'lucide-react';
import type { LivePacketEvent } from '../hooks/useRedisStream';
import type { ClusterNodeDto, CommandExecutionDto } from '../types/redis';

interface ChapterDef {
  id: number;
  startSec: number;
  endSec: number;
  title: string;
  subtitle: string;
  commandSample: string;
  accent: string;
}

const TOTAL_DURATION_SEC = 24;

const CHAPTERS: ChapterDef[] = [
  {
    id: 0,
    startSec: 0,
    endSec: 6,
    title: '01. Client & CRC16 Hash Slots',
    subtitle: 'Client computes CRC16(key) mod 16384 to route directly to the owning Master shard in O(1).',
    commandSample: 'SET user:42 "Ada" EX 300',
    accent: '#DC382C',
  },
  {
    id: 1,
    startSec: 6,
    endSec: 12,
    title: '02. Master-Replica Async Stream',
    subtitle: 'Master executes on its single-threaded loop, commits state, and streams offset deltas to replicas.',
    commandSample: 'ZINCRBY leaderboard:global 15 ada_lovelace',
    accent: '#0EA5E9',
  },
  {
    id: 2,
    startSec: 12,
    endSec: 18,
    title: '03. Sentinel Quorum & Failover',
    subtitle: 'Sentinels detect SDOWN, reach 2/3 ODOWN quorum, and automatically promote the freshest Replica.',
    commandSample: 'SENTINEL failover mymaster',
    accent: '#F59E0B',
  },
  {
    id: 3,
    startSec: 18,
    endSec: 24,
    title: '04. Concurrent Bot Swarm & Persistence',
    subtitle: 'Autonomous bots fire concurrent requests across all 3 shards while SQLite commits every state change.',
    commandSample: 'HINCRBY metrics:realtime requests 1',
    accent: '#10B981',
  },
];

interface ArchitectureVideoPlayerProps {
  packets: LivePacketEvent[];
  nodes: ClusterNodeDto[];
  latestExecution?: CommandExecutionDto;
  connected: boolean;
}

export function ArchitectureVideoPlayer({
  packets,
  nodes,
  latestExecution,
  connected,
}: ArchitectureVideoPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [liveSync, setLiveSync] = useState(true);
  const rafRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      lastFrameMsRef.current = null;
      return;
    }

    const step = (timestamp: number) => {
      if (lastFrameMsRef.current === null) {
        lastFrameMsRef.current = timestamp;
      }
      const deltaSec = ((timestamp - lastFrameMsRef.current) / 1000) * speed;
      lastFrameMsRef.current = timestamp;
      setCurrentTime((prev) => (prev + deltaSec) % TOTAL_DURATION_SEC);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, speed]);

  const activeChapter =
    CHAPTERS.find((c) => currentTime >= c.startSec && currentTime < c.endSec) ?? CHAPTERS[0];
  const chapterProgress = Math.min(
    1,
    Math.max(0, (currentTime - activeChapter.startSec) / (activeChapter.endSec - activeChapter.startSec)),
  );

  const masters = nodes.filter((n) => n.role === 'MASTER');
  const replicas = nodes.filter((n) => n.role === 'REPLICA');
  const sentinels = nodes.filter((n) => n.role === 'SENTINEL');

  // Chapter 3 failover sub-phase (between sec 13.5 and 17.8)
  const inFailoverDemo = activeChapter.id === 2;
  const failoverStage =
    !inFailoverDemo
      ? 'NOMINAL'
      : chapterProgress < 0.28
        ? 'HEARTBEAT'
        : chapterProgress < 0.55
          ? 'SDOWN_ODOWN'
          : 'PROMOTED';

  const formatTime = (sec: number) => {
    const whole = Math.floor(sec);
    const tenths = Math.floor((sec - whole) * 10);
    return `00:${String(whole).padStart(2, '0')}.${tenths}`;
  };

  // Packet animation progress inside current chapter
  const clientPacketX = 110 + chapterProgress * 220;
  const replicaDropY = 190 + Math.max(0, (chapterProgress - 0.35) / 0.65) * 108;

  return (
    <div className="bg-[#0B0F1A] text-white rounded-[26px] border border-[#1E263D] overflow-hidden shadow-[0_32px_90px_-24px_rgba(14,17,34,0.45)]">
      {/* Top Cinema Title Strip */}
      <div className="px-5 py-3.5 border-b border-[#1A2238] flex flex-wrap items-center justify-between gap-4 bg-[#0E1424]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
            <Cpu className="w-4 h-4 text-[#DC382C]" />
            <span className="font-display">Architecture Cinema</span>
          </span>
          <span className="text-[#3E4866]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[#9AA4C2] font-medium">{activeChapter.title}</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLiveSync((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              liveSync
                ? 'bg-[#17213B] text-white border border-[#2C3B63]'
                : 'bg-transparent text-[#8590B0] border border-[#1E263D] hover:text-white'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${liveSync && connected ? 'text-[#10B981]' : 'text-[#6E7899]'}`} />
            <span>{liveSync ? 'Live Stream Overlay: On' : 'Live Stream Overlay: Off'}</span>
          </button>
          <span className="text-xs font-mono text-[#8D97B8] tabular-nums">
            {formatTime(currentTime)} / 00:24.0
          </span>
        </div>
      </div>

      {/* Main 60fps Animated SVG + Motion Viewport */}
      <div className="relative px-4 sm:px-6 pt-5 pb-4 bg-[radial-gradient(ellipse_at_top,rgba(220,56,44,0.08),transparent_60%)]">
        {/* Chapter Narration Overlay Card (Top inside stage) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeChapter.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-1 max-w-2xl"
            >
              <div className="text-base sm:text-lg font-bold font-display text-white">
                {activeChapter.title}
              </div>
              <p className="text-xs sm:text-sm text-[#A5B0CE] leading-relaxed">{activeChapter.subtitle}</p>
            </motion.div>
          </AnimatePresence>

          <div className="bg-[#121829] border border-[#222C47] rounded-xl px-4 py-2.5 shrink-0">
            <div className="text-[11px] text-[#7F8AA8] mb-0.5">
              {liveSync && latestExecution ? `Live (${latestExecution.actorName})` : 'Chapter Frame Command'}
            </div>
            <div className="text-xs font-mono text-[#F8FAFC] max-w-[320px] truncate">
              {liveSync && latestExecution ? latestExecution.rawCommand : activeChapter.commandSample}
            </div>
          </div>
        </div>

        {/* Interactive Animated SVG Architecture Canvas */}
        <div className="relative rounded-2xl bg-[#080C15] border border-[#1B233A] p-2 sm:p-4 overflow-hidden">
          <svg
            viewBox="0 0 960 390"
            className="w-full h-auto select-none"
            role="img"
            aria-label="Animated Redis Cluster, Replication, and Sentinel Architecture Diagram"
          >
            <defs>
              <pattern id="gridPattern" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.05)" strokeWidth="1" />
              </pattern>
              <linearGradient id="crimsonBeam" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#DC382C" stopOpacity="0.2" />
                <stop offset="50%" stopColor="#FF6B5E" stopOpacity="1" />
                <stop offset="100%" stopColor="#DC382C" stopOpacity="0.2" />
              </linearGradient>
              <filter id="glowSoft" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect width="960" height="390" fill="url(#gridPattern)" rx="12" />

            {/* Sentinel Quorum Bar (Top Row) */}
            <g transform="translate(295, 16)">
              <rect
                x="0"
                y="0"
                width="370"
                height="58"
                rx="12"
                fill="#11182B"
                stroke={failoverStage === 'SDOWN_ODOWN' ? '#F59E0B' : '#253152'}
                strokeWidth="1.5"
              />
              <text x="16" y="21" fill="#8D97B8" fontSize="10" fontFamily="Plus Jakarta Sans" fontWeight="600">
                SENTINEL QUORUM WATCH (2/3 MAJORITY)
              </text>
              {(sentinels.length ? sentinels : [{ id: 'sentinel-1', name: 'Sentinel 1' }, { id: 'sentinel-2', name: 'Sentinel 2' }, { id: 'sentinel-3', name: 'Sentinel 3' }]).slice(0, 3).map((s, idx) => {
                const cx = 30 + idx * 116;
                const voting = failoverStage === 'SDOWN_ODOWN' || failoverStage === 'PROMOTED';
                return (
                  <g key={s.id} transform={`translate(${cx}, 38)`}>
                    <circle
                      cx="0"
                      cy="0"
                      r="5"
                      fill={voting ? '#F59E0B' : '#10B981'}
                      filter={voting ? 'url(#glowSoft)' : undefined}
                    />
                    <text x="11" y="4" fill="#E2E8F0" fontSize="11" fontFamily="JetBrains Mono">
                      {s.name.replace('Sentinel ', 'S-')}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Sentinel Monitor Lines down to Shard A */}
            <path
              d="M 480 74 L 405 112"
              stroke={failoverStage === 'SDOWN_ODOWN' ? '#F59E0B' : '#283457'}
              strokeWidth="1.5"
              strokeDasharray="6 6"
              className="animate-wire-flow"
              fill="none"
            />

            {/* Client / Bot Swarm Source Column (Left) */}
            <g transform="translate(26, 128)">
              <rect width="150" height="145" rx="14" fill="#121A2E" stroke="#283457" strokeWidth="1.5" />
              <text x="16" y="26" fill="#FFFFFF" fontSize="12" fontFamily="Plus Jakarta Sans" fontWeight="700">
                Clients &amp; Bots
              </text>
              <text x="16" y="44" fill="#8B96B7" fontSize="10" fontFamily="DM Sans">
                Concurrent writers
              </text>
              <rect x="16" y="58" width="118" height="22" rx="6" fill="#1A2440" />
              <text x="24" y="73" fill="#CBD5E1" fontSize="10" fontFamily="JetBrains Mono">
                Studio Terminal
              </text>
              <rect x="16" y="86" width="118" height="22" rx="6" fill="#1A2440" />
              <text x="24" y="101" fill="#34D399" fontSize="10" fontFamily="JetBrains Mono">
                5 Active Bots
              </text>
              <rect x="16" y="114" width="118" height="20" rx="6" fill="#182038" />
              <text x="24" y="128" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono">
                RESP3 / WS Stream
              </text>
            </g>

            {/* CRC16 Router Hub */}
            <g transform="translate(226, 146)">
              <circle
                cx="48"
                cy="48"
                r="44"
                fill="#11182B"
                stroke={activeChapter.accent}
                strokeWidth="2"
              />
              <circle
                cx="48"
                cy="48"
                r="36"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="3"
                strokeDasharray={`${Math.round(chapterProgress * 226)} 226`}
                transform="rotate(-90 48 48)"
              />
              <text x="48" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="Plus Jakarta Sans" fontWeight="700">
                CRC16
              </text>
              <text x="48" y="58" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono">
                % 16384
              </text>
            </g>

            {/* Wire: Client -> CRC16 Router */}
            <path d="M 176 194 L 228 194" stroke="#2C395E" strokeWidth="2.5" fill="none" />
            <circle
              cx={Math.min(226, clientPacketX)}
              cy="194"
              r="5"
              fill={activeChapter.accent}
              filter="url(#glowSoft)"
            />

            {/* Router -> 3 Master Shards Wires */}
            <path d="M 318 176 C 350 176, 360 138, 392 138" stroke="#2C395E" strokeWidth="2" fill="none" />
            <path d="M 318 194 L 580 194" stroke="#26314F" strokeWidth="1.5" strokeDasharray="5 5" className="animate-wire-flow" fill="none" />
            <path d="M 318 212 C 350 212, 355 248, 768 156" stroke="#26314F" strokeWidth="1.5" strokeDasharray="5 5" className="animate-wire-flow" fill="none" />

            {/* 3 Shards: Masters (Top) + Replicas (Bottom) */}
            {['shard-1', 'shard-2', 'shard-3'].map((shardId, sIdx) => {
              const master = masters.find((m) => m.shardId === shardId);
              const replica = replicas.find((r) => r.shardId === shardId);
              const x = 392 + sIdx * 186;

              const shardMasterDown =
                (inFailoverDemo && sIdx === 0 && failoverStage !== 'HEARTBEAT') ||
                (master && master.status !== 'ONLINE');
              const replicaPromoted = inFailoverDemo && sIdx === 0 && failoverStage === 'PROMOTED';

              const hasLivePacket = packets.some(
                (p) => p.targetNodeId === master?.id || p.replicaNodeId === replica?.id,
              );

              const slotRange =
                master?.slotStart !== null && master?.slotStart !== undefined
                  ? `${master.slotStart}–${master.slotEnd}`
                  : sIdx === 0
                    ? '0–5460'
                    : sIdx === 1
                      ? '5461–10922'
                      : '10923–16383';

              return (
                <g key={shardId} transform={`translate(${x}, 110)`}>
                  {/* Master Card */}
                  <rect
                    width="164"
                    height="82"
                    rx="12"
                    fill={shardMasterDown ? '#24141B' : '#121B31'}
                    stroke={
                      shardMasterDown
                        ? '#EF4444'
                        : hasLivePacket && liveSync
                          ? '#DC382C'
                          : '#2B385C'
                    }
                    strokeWidth={hasLivePacket || shardMasterDown ? '2' : '1.5'}
                  />
                  <text x="12" y="21" fill="#FFFFFF" fontSize="11.5" fontFamily="Plus Jakarta Sans" fontWeight="700">
                    {master ? master.name : `Shard ${sIdx + 1} Master`}
                  </text>
                  <text
                    x="152"
                    y="21"
                    textAnchor="end"
                    fill={shardMasterDown ? '#FCA5A5' : '#34D399'}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono"
                    fontWeight="600"
                  >
                    {shardMasterDown ? 'ODOWN' : 'MASTER'}
                  </text>
                  <text x="12" y="40" fill="#8E99B8" fontSize="10" fontFamily="JetBrains Mono">
                    Slots {slotRange}
                  </text>
                  <text x="12" y="57" fill="#A5B4FC" fontSize="10" fontFamily="JetBrains Mono">
                    offset: {master ? master.replOffset.toLocaleString() : 48200}
                  </text>
                  <text x="12" y="72" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono">
                    ops: {master ? master.opsCount : 120}
                  </text>

                  {/* Replication Stream Wire */}
                  <path
                    d="M 82 82 L 82 140"
                    stroke={replicaPromoted ? '#F59E0B' : hasLivePacket ? '#0EA5E9' : '#2C395E'}
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    className="animate-wire-flow"
                  />
                  {/* Moving Replication Frame Packet */}
                  {!shardMasterDown && (
                    <circle
                      cx="82"
                      cy={Math.min(138, Math.max(86, replicaDropY - 104))}
                      r="4"
                      fill="#38BDF8"
                      filter="url(#glowSoft)"
                    />
                  )}

                  {/* Replica Card */}
                  <g transform="translate(0, 140)">
                    <rect
                      width="164"
                      height="76"
                      rx="12"
                      fill={replicaPromoted ? '#1F1B12' : '#0F1629'}
                      stroke={replicaPromoted ? '#F59E0B' : '#253152'}
                      strokeWidth={replicaPromoted ? '2' : '1.5'}
                    />
                    <text x="12" y="21" fill="#E2E8F0" fontSize="11.5" fontFamily="Plus Jakarta Sans" fontWeight="700">
                      {replica ? replica.name : `Replica ${sIdx + 1}`}
                    </text>
                    <text
                      x="152"
                      y="21"
                      textAnchor="end"
                      fill={replicaPromoted ? '#FBBF24' : '#38BDF8'}
                      fontSize="9.5"
                      fontFamily="JetBrains Mono"
                      fontWeight="600"
                    >
                      {replicaPromoted ? 'PROMOTED' : 'REPLICA'}
                    </text>
                    <text x="12" y="41" fill="#8E99B8" fontSize="10" fontFamily="JetBrains Mono">
                      offset: {replica ? replica.replOffset.toLocaleString() : 48200}
                    </text>
                    <text x="12" y="59" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono">
                      lag: {replica ? replica.lagMs : 12}ms · READONLY
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Live Overlay Packet Badges */}
            {liveSync &&
              packets.slice(0, 3).map((pkt, i) => (
                <g key={pkt.id} transform={`translate(26, ${295 + i * 24})`}>
                  <rect width="335" height="20" rx="6" fill="#121A2E" stroke="#222D4A" />
                  <circle cx="11" cy="10" r="3.5" fill={pkt.status === 'OK' ? '#10B981' : '#EF4444'} />
                  <text x="21" y="13.5" fill="#E2E8F0" fontSize="9.5" fontFamily="JetBrains Mono">
                    {pkt.actorName}: {pkt.commandName} → {pkt.targetNodeId}
                  </text>
                </g>
              ))}
          </svg>

          {/* Failover Banner inside Stage when Chapter 3 hits ODOWN/PROMOTED */}
          {inFailoverDemo && (
            <div className="mt-3 px-4 py-2.5 rounded-xl bg-[#191512] border border-[#F59E0B]/40 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#FCD34D]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  {failoverStage === 'HEARTBEAT' && 'Sentinels polling PING every 1000ms...'}
                  {failoverStage === 'SDOWN_ODOWN' &&
                    'Primary Shard A missed heartbeats — Sentinels voting SDOWN -> 2/3 ODOWN quorum reached!'}
                  {failoverStage === 'PROMOTED' &&
                    'Automatic Failover Complete: Replica A1 promoted to MASTER with zero lost committed writes.'}
                </span>
              </div>
              <span className="font-mono text-[#FBBF24] shrink-0">{failoverStage}</span>
            </div>
          )}
        </div>
      </div>

      {/* Video Player Transport Bar & Scrubber */}
      <div className="px-5 py-4 bg-[#0E1424] border-t border-[#1A2238] space-y-3">
        {/* Interactive Scrubber */}
        <div className="flex items-center gap-3">
          <div
            role="slider"
            aria-label="Architecture animation timeline"
            aria-valuemin={0}
            aria-valuemax={TOTAL_DURATION_SEC}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              setCurrentTime(ratio * TOTAL_DURATION_SEC);
            }}
            className="relative flex-1 h-2.5 bg-[#1B233A] rounded-full cursor-pointer overflow-hidden"
          >
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-none"
              style={{
                width: `${(currentTime / TOTAL_DURATION_SEC) * 100}%`,
                backgroundColor: activeChapter.accent,
              }}
            />
            {[6, 12, 18].map((tick) => (
              <div
                key={tick}
                className="absolute inset-y-0 w-0.5 bg-[#0B0F1A]"
                style={{ left: `${(tick / TOTAL_DURATION_SEC) * 100}%` }}
              />
            ))}
          </div>
        </div>

        {/* Play/Pause, Chapter Buttons & Speed Selector */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="px-4 py-2 rounded-xl bg-[#DC382C] hover:bg-[#C32C21] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause Film' : 'Play Film'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentTime(0)}
              aria-label="Restart architecture film"
              className="p-2 rounded-xl bg-[#161E34] hover:bg-[#202B48] text-[#CBD5E1] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Clickable Chapter Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CHAPTERS.map((chap) => {
              const active = chap.id === activeChapter.id;
              return (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => setCurrentTime(chap.startSec + 0.05)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#0E1122] font-semibold'
                      : 'bg-[#161E34] text-[#9AA4C2] hover:text-white'
                  }`}
                >
                  {chap.title.split(' ')[0]} {chap.title.split(' ')[1]}
                </button>
              );
            })}
          </div>

          {/* Playback Speed */}
          <div className="flex items-center gap-1 bg-[#161E34] p-1 rounded-xl">
            <Activity className="w-3.5 h-3.5 text-[#7F8AA8] ml-1.5 mr-1" />
            {[0.5, 1, 1.5, 2].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`px-2 py-1 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                  speed === s ? 'bg-[#DC382C] text-white font-semibold' : 'text-[#9AA4C2] hover:text-white'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
