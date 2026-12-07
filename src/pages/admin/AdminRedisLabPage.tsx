import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Play, RefreshCw, RotateCcw, ShieldAlert, Terminal } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { apiFetch } from '../../services/apiClient';
import type { LabExecuteResponse, LabState, RedisOverview } from '../../types/api';

const ALLOWED_COMMANDS = [
  { name: 'SET', hint: 'key value [EX seconds]' },
  { name: 'GET', hint: 'key' },
  { name: 'INCR', hint: 'key' },
  { name: 'DECR', hint: 'key' },
  { name: 'EXPIRE', hint: 'key seconds' },
  { name: 'TTL', hint: 'key' },
  { name: 'PTTL', hint: 'key' },
  { name: 'EXISTS', hint: 'key' },
  { name: 'DEL', hint: 'key' },
  { name: 'HSET', hint: 'key field value' },
  { name: 'HGETALL', hint: 'key' },
  { name: 'LPUSH', hint: 'key value' },
  { name: 'LRANGE', hint: 'key start stop' },
  { name: 'SADD', hint: 'key member' },
  { name: 'SMEMBERS', hint: 'key' },
  { name: 'INFO', hint: 'memory | stats | server' },
  { name: 'SCAN', hint: '(lists session namespace keys)' },
];

const POLICIES = ['allkeys-lru', 'allkeys-lfu', 'volatile-ttl', 'noeviction'] as const;

interface HistoryEntry {
  id: string;
  command: string;
  args: string[];
  allowed: boolean;
  output: string;
  latencyMs: number;
}

export function AdminRedisLabPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'lab'>('lab');
  const [prefix, setPrefix] = useState('tf:');
  const [memoryCap, setMemoryCap] = useState(1024);
  const [labState, setLabState] = useState<LabState | null>(null);
  const [command, setCommand] = useState('SET');
  const [argsInput, setArgsInput] = useState('greeting hello-ticketflow EX 120');
  const [policyNotice, setPolicyNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [recipeRunning, setRecipeRunning] = useState(false);

  const { data: overview, isLoading: overviewLoading, refetch: refetchOverview } = useQuery<RedisOverview>({
    queryKey: ['admin', 'redis-overview', prefix],
    queryFn: () => apiFetch<RedisOverview>(`/api/v1/admin/redis/overview?prefix=${encodeURIComponent(prefix)}`),
    refetchInterval: 8000,
  });

  const createSessionMutation = useMutation({
    mutationFn: () =>
      apiFetch<LabState>('/api/v1/admin/redis-lab/sessions', {
        method: 'POST',
        body: JSON.stringify({ maxMemoryBytes: memoryCap }),
      }),
    onSuccess: (state) => {
      setLabState(state);
      setHistory([]);
      setPolicyNotice(`Created isolated namespace ${state.session.namespacePrefix} with ${state.session.maxMemoryBytes}B cap.`);
    },
  });

  const resetSessionMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch<LabState>(`/api/v1/admin/redis-lab/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: (state) => {
      setLabState(state);
      setPolicyNotice(`Reset namespace ${state.session.namespacePrefix}.`);
    },
  });

  const policyMutation = useMutation({
    mutationFn: ({ sessionId, policy }: { sessionId: string; policy: string }) =>
      apiFetch<{ message: string; state: LabState }>('/api/v1/admin/redis-lab/policy', {
        method: 'POST',
        body: JSON.stringify({ sessionId, policy }),
      }),
    onSuccess: (res) => {
      setLabState(res.state);
      setPolicyNotice(res.message);
    },
  });

  const runCommand = async (cmdName: string, args: string[]) => {
    if (!labState) return;
    const res = await apiFetch<LabExecuteResponse>('/api/v1/admin/redis-lab/execute', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: labState.session.sessionId,
        command: cmdName,
        args,
      }),
    });
    setLabState(res.state);
    setHistory((prev) => [
      {
        id: crypto.randomUUID(),
        command: cmdName,
        args,
        allowed: res.allowed,
        output: res.error ? `ERR: ${res.error}` : JSON.stringify(res.result),
        latencyMs: res.latencyMs,
      },
      ...prev.slice(0, 29),
    ]);
  };

  const handleExecuteForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labState) return;
    const tokens = argsInput
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 0);
    await runCommand(command, tokens);
  };

  const runRecipe = async (recipe: 'ttl' | 'lfu_seed' | 'fill' | 'blocked') => {
    if (!labState || recipeRunning) return;
    setRecipeRunning(true);
    try {
      if (recipe === 'ttl') {
        await runCommand('SET', ['session:demo', 'active-hold', 'EX', '45']);
        await runCommand('TTL', ['session:demo']);
        await runCommand('GET', ['session:demo']);
      } else if (recipe === 'lfu_seed') {
        await runCommand('SET', ['hot:concert', 'tier-1-featured']);
        await runCommand('GET', ['hot:concert']);
        await runCommand('GET', ['hot:concert']);
        await runCommand('SET', ['cold:archive', 'low-access', 'EX', '20']);
      } else if (recipe === 'fill') {
        const bigPayload = 'x'.repeat(240);
        for (let i = 1; i <= 6; i++) {
          await runCommand('SET', [`fill:item-${i}`, bigPayload, 'EX', String(30 + i * 15)]);
        }
      } else if (recipe === 'blocked') {
        await runCommand('FLUSHALL', []);
      }
    } finally {
      setRecipeRunning(false);
    }
  };

  const hitRatio =
    overview && overview.hits + overview.misses > 0
      ? ((overview.hits / (overview.hits + overview.misses)) * 100).toFixed(1)
      : '0.0';

  const currentHint = ALLOWED_COMMANDS.find((c) => c.name === command)?.hint || '';

  return (
    <AdminLayout title="Redis Overview & Isolated Lab">
      <div className="space-y-6">
        {/* Mode Switcher */}
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E7E7F3] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('lab')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'lab' ? 'bg-[#6453E8] text-white' : 'text-[#5D6178] hover:text-[#141526]'
            }`}
          >
            Redis Lab Sandbox
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'overview' ? 'bg-[#6453E8] text-white' : 'text-[#5D6178] hover:text-[#141526]'
            }`}
          >
            Live Redis Overview &amp; Key Explorer
          </button>
        </div>

        {activeTab === 'overview' ? (
          <div className="space-y-6">
            {overviewLoading || !overview ? (
              <div className="h-48 bg-white rounded-2xl border border-[#E7E7F3] animate-pulse" />
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Status', value: overview.connected ? 'CONNECTED' : 'DOWN', sub: `Redis ${overview.version}` },
                    {
                      label: 'Used Memory',
                      value: `${(overview.usedMemoryBytes / 1024).toFixed(1)} KB`,
                      sub: `Cap ${(overview.maxMemoryBytes / (1024 * 1024)).toFixed(0)} MB`,
                    },
                    {
                      label: 'Cache Hit Ratio',
                      value: `${hitRatio}%`,
                      sub: `${overview.hits} hits / ${overview.misses} misses`,
                    },
                    {
                      label: 'Expired / Evicted',
                      value: `${overview.expiredKeys} / ${overview.evictedKeys}`,
                      sub: `${overview.connectedClients} clients`,
                    },
                  ].map((m) => (
                    <div key={m.label} className="bg-white rounded-2xl border border-[#E7E7F3] p-4 space-y-1">
                      <div className="text-xs text-[#5D6178]">{m.label}</div>
                      <div className="text-lg font-extrabold font-mono text-[#141526] tabular-nums">
                        {m.value}
                      </div>
                      <div className="text-[11px] text-[#7A7E96]">{m.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Live Key Explorer */}
                <div className="bg-white rounded-2xl border border-[#E7E7F3] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#F0F0F8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold font-display text-[#141526]">
                        Live Key Explorer (SCAN Prefix)
                      </h2>
                      <p className="text-xs text-[#5D6178]">
                        Hold-owner user IDs are redacted. Never runs KEYS * in production.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={prefix}
                        onChange={(e) => setPrefix(e.target.value)}
                        aria-label="Key prefix filter"
                        className="px-3 py-1.5 text-xs font-mono bg-[#F7F7FC] rounded-lg border border-[#E7E7F3]"
                      />
                      <button
                        type="button"
                        onClick={() => refetchOverview()}
                        className="p-2 rounded-lg border border-[#E7E7F3] hover:bg-[#F7F7FC] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {overview.keys.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#5D6178]">
                      No live keys matching prefix <code className="font-mono">{prefix}</code> right now. Hold a seat on an event page to inspect live <code className="font-mono">tf:hold:*</code> keys!
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F7F7FC] text-[#5D6178] border-b border-[#E7E7F3]">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Key</th>
                            <th className="py-2.5 px-4 font-semibold">Type</th>
                            <th className="py-2.5 px-4 font-semibold text-right">TTL (s)</th>
                            <th className="py-2.5 px-4 font-semibold">Sanitized Preview</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F0F8] font-mono">
                          {overview.keys.map((k) => (
                            <tr key={k.key}>
                              <td className="py-2.5 px-4 text-[#6453E8] font-semibold">{k.key}</td>
                              <td className="py-2.5 px-4 text-[#5D6178]">{k.type}</td>
                              <td className="py-2.5 px-4 text-right tabular-nums">{k.ttlSeconds}</td>
                              <td className="py-2.5 px-4 text-[#141526] truncate max-w-xs">{k.preview}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Session Setup Card */}
            <div className="bg-white rounded-2xl border border-[#E7E7F3] p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold font-display text-[#141526]">
                    Isolated Redis Lab Session
                  </h2>
                  <p className="text-xs text-[#5D6178]">
                    Commands execute strictly inside <code className="font-mono">lab:&#123;sessionId&#125;:*</code> with server-side allowlisting and memory caps.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={memoryCap}
                    onChange={(e) => setMemoryCap(Number(e.target.value))}
                    aria-label="Session memory cap"
                    className="px-3 py-2 text-xs font-mono bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
                  >
                    <option value={512}>Cap: 512 B</option>
                    <option value={1024}>Cap: 1024 B</option>
                    <option value={2048}>Cap: 2048 B</option>
                    <option value={4096}>Cap: 4096 B</option>
                  </select>
                  <button
                    type="button"
                    disabled={createSessionMutation.isPending}
                    onClick={() => createSessionMutation.mutate()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl cursor-pointer"
                  >
                    {labState ? 'New Lab Session' : 'Start Isolated Session'}
                  </button>
                  {labState && (
                    <button
                      type="button"
                      onClick={() => resetSessionMutation.mutate(labState.session.sessionId)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#F7F7FC] hover:bg-[#ECECF6] rounded-xl cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Namespace
                    </button>
                  )}
                </div>
              </div>

              {policyNotice && (
                <div className="p-3 rounded-xl bg-[#F0EEFE] text-xs text-[#4F3ED4] font-medium">
                  {policyNotice}
                </div>
              )}
            </div>

            {labState && (
              <>
                {/* Memory Monitor & Eviction Policy Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E7E7F3] p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#141526]">Memory &amp; Eviction Monitor</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-mono tabular-nums">
                        <span>Used: {labState.metrics.usedMemoryBytes} B</span>
                        <span>Cap: {labState.metrics.maxMemoryBytes} B</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#ECECF4] overflow-hidden">
                        <div
                          className="h-full bg-[#6453E8] transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (labState.metrics.usedMemoryBytes / Math.max(1, labState.metrics.maxMemoryBytes)) * 100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3 pt-1 text-center">
                      <div className="p-2.5 rounded-xl bg-[#F7F7FC]">
                        <div className="text-[11px] text-[#5D6178]">Keys</div>
                        <div className="text-base font-bold font-mono tabular-nums">{labState.metrics.keyCount}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#F7F7FC]">
                        <div className="text-[11px] text-[#5D6178]">Evicted</div>
                        <div className="text-base font-bold font-mono text-[#D97706] tabular-nums">
                          {labState.metrics.evictedKeys}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#F7F7FC]">
                        <div className="text-[11px] text-[#5D6178]">Expired</div>
                        <div className="text-base font-bold font-mono tabular-nums">{labState.metrics.expiredKeys}</div>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E7E7F3] p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#141526]">Eviction Policy</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {POLICIES.map((pol) => (
                        <button
                          key={pol}
                          type="button"
                          onClick={() =>
                            policyMutation.mutate({
                              sessionId: labState.session.sessionId,
                              policy: pol,
                            })
                          }
                          className={`px-3 py-2 text-xs font-mono font-semibold rounded-xl border transition-colors cursor-pointer ${
                            labState.session.evictionPolicy === pol
                              ? 'bg-[#6453E8] text-white border-[#6453E8]'
                              : 'bg-[#F7F7FC] text-[#141526] border-[#E7E7F3] hover:border-[#6453E8]'
                          }`}
                        >
                          {pol}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#5D6178] leading-relaxed">
                      {labState.metrics.note} Under <code className="font-mono">noeviction</code>, writes exceeding capacity fail with OOM.
                    </p>
                  </div>
                </div>

                {/* Guided Recipes */}
                <div className="bg-white rounded-2xl border border-[#E7E7F3] p-5 space-y-3">
                  <div className="text-xs font-semibold text-[#5D6178]">Guided Lab Recipes</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={recipeRunning}
                      onClick={() => runRecipe('ttl')}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#F0EEFE] text-[#4F3ED4] hover:bg-[#E4E0FC] rounded-xl cursor-pointer"
                    >
                      1. SET / GET &amp; EXPIRE TTL
                    </button>
                    <button
                      type="button"
                      disabled={recipeRunning}
                      onClick={() => runRecipe('lfu_seed')}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#F0EEFE] text-[#4F3ED4] hover:bg-[#E4E0FC] rounded-xl cursor-pointer"
                    >
                      2. Seed Hot vs Cold Access Keys
                    </button>
                    <button
                      type="button"
                      disabled={recipeRunning}
                      onClick={() => runRecipe('fill')}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#F0EEFE] text-[#4F3ED4] hover:bg-[#E4E0FC] rounded-xl cursor-pointer"
                    >
                      3. Fill Memory &amp; Trigger Eviction
                    </button>
                    <button
                      type="button"
                      disabled={recipeRunning}
                      onClick={() => runRecipe('blocked')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] rounded-xl cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" /> 4. Test Blocked FLUSHALL
                    </button>
                  </div>
                </div>

                {/* Command Console + Key Browser */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E7E7F3] p-5 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#141526]">
                      <Terminal className="w-4 h-4 text-[#6453E8]" />
                      <span>Allowlisted Command Console</span>
                    </div>

                    <form onSubmit={handleExecuteForm} className="space-y-3">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={command}
                          onChange={(e) => setCommand(e.target.value)}
                          aria-label="Allowed Redis command"
                          className="px-3 py-2 text-xs font-mono font-bold bg-[#F7F7FC] rounded-xl border border-[#E7E7F3]"
                        >
                          {ALLOWED_COMMANDS.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={argsInput}
                          onChange={(e) => setArgsInput(e.target.value)}
                          placeholder={currentHint}
                          aria-label="Command arguments"
                          className="flex-1 px-3 py-2 text-xs font-mono bg-[#F7F7FC] rounded-xl border border-[#E7E7F3] focus:border-[#6453E8] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6453E8] hover:bg-[#5342D6] rounded-xl cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" /> Run
                        </button>
                      </div>
                      <div className="text-[11px] text-[#7A7E96] font-mono">Syntax: {command} {currentHint}</div>
                    </form>

                    <div className="space-y-2 max-h-72 overflow-y-auto pt-2 border-t border-[#F0F0F8]">
                      {history.length === 0 ? (
                        <div className="text-xs text-[#7A7E96] py-4 text-center">
                          Run a command or recipe above to view server-validated execution output.
                        </div>
                      ) : (
                        history.map((h) => (
                          <div
                            key={h.id}
                            className={`p-3 rounded-xl border text-xs font-mono space-y-1 ${
                              h.allowed ? 'bg-[#F7F7FC] border-[#E7E7F3]' : 'bg-[#FEF2F2] border-[#FECACA]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#141526]">
                                &gt; {h.command} {h.args.join(' ')}
                              </span>
                              <span className="text-[11px] text-[#7A7E96] tabular-nums">{h.latencyMs}ms</span>
                            </div>
                            <div className={h.output.startsWith('ERR:') ? 'text-[#B91C1C]' : 'text-[#4F3ED4]'}>
                              {h.output}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Lab Key Browser */}
                  <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E7E7F3] overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#F0F0F8] flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#141526]">
                        Namespace Keys ({labState.session.namespacePrefix}*)
                      </h3>
                      <span className="text-xs font-mono text-[#7A7E96] tabular-nums">
                        {labState.keys.length} keys
                      </span>
                    </div>
                    {labState.keys.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#5D6178]">
                        Namespace is empty. Execute SET, HSET, LPUSH, or run a Guided Recipe.
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-96 overflow-y-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="bg-[#F7F7FC] text-[#5D6178] border-b border-[#E7E7F3]">
                            <tr>
                              <th className="py-2 px-3">Key</th>
                              <th className="py-2 px-3">Type</th>
                              <th className="py-2 px-3 text-right">TTL</th>
                              <th className="py-2 px-3 text-right">Hits</th>
                              <th className="py-2 px-3 text-right">Bytes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0F0F8]">
                            {labState.keys.map((k) => (
                              <tr key={k.key}>
                                <td className="py-2 px-3 text-[#6453E8] truncate max-w-[160px]" title={k.key}>
                                  {k.key.replace(labState.session.namespacePrefix, '')}
                                </td>
                                <td className="py-2 px-3 text-[#5D6178]">{k.type}</td>
                                <td className="py-2 px-3 text-right tabular-nums">{k.ttlSeconds}s</td>
                                <td className="py-2 px-3 text-right tabular-nums">{k.accessCount}</td>
                                <td className="py-2 px-3 text-right tabular-nums">{k.estimatedBytes}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
