import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AppSettingsDto,
  CommandExecutionDto,
  StreamMessage,
  StudioSnapshotDto,
  TopologyMode,
} from '../types/redis';

export interface LivePacketEvent {
  id: string;
  actorType: 'USER' | 'BOT';
  actorName: string;
  commandName: string;
  targetNodeId: string;
  replicaNodeId: string | null;
  status: 'OK' | 'ERR';
  createdAtMs: number;
}

interface RedisStreamContextValue {
  snapshot: StudioSnapshotDto | null;
  connected: boolean;
  isLoading: boolean;
  error: string | null;
  packets: LivePacketEvent[];
  executeCommand: (
    rawCommand: string,
    mode: TopologyMode,
    forcedTargetNodeId?: string | null,
  ) => Promise<{ execution: CommandExecutionDto; completedLessonId: string | null }>;
  crashNode: (nodeId: string) => Promise<void>;
  recoverNode: (nodeId: string) => Promise<void>;
  reshardSlots: (fromShard: string, toShard: string, slotCount: number) => Promise<void>;
  updateSettings: (patch: Partial<AppSettingsDto>) => Promise<void>;
  toggleBot: (botId: string, enabled: boolean) => Promise<void>;
  triggerBurst: () => Promise<void>;
  deleteKey: (keyName: string) => Promise<void>;
  completeLesson: (lessonId: string) => Promise<void>;
  resetLessons: () => Promise<void>;
  refreshSnapshot: () => Promise<void>;
}

const RedisStreamContext = createContext<RedisStreamContextValue | null>(null);

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body as T;
}

export function RedisStreamProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<StudioSnapshotDto | null>(null);
  const [connected, setConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [packets, setPackets] = useState<LivePacketEvent[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const pushPacket = useCallback((exec: CommandExecutionDto) => {
    const packet: LivePacketEvent = {
      id: exec.id,
      actorType: exec.actorType,
      actorName: exec.actorName,
      commandName: exec.commandName,
      targetNodeId: exec.targetNodeId,
      replicaNodeId: exec.replicaNodeId,
      status: exec.status,
      createdAtMs: Date.now(),
    };
    setPackets((prev) => [packet, ...prev.slice(0, 14)]);
  }, []);

  const refreshSnapshot = useCallback(async () => {
    try {
      const data = await jsonRequest<StudioSnapshotDto>('/api/studio/snapshot');
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Redis studio state');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSnapshot();

    let stopped = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (stopped) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/stream`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as StreamMessage;
          if (msg.type === 'snapshot') {
            setSnapshot(msg.payload);
            setIsLoading(false);
            return;
          }
          if (msg.type === 'command:executed') {
            pushPacket(msg.payload.execution);
            setSnapshot((prev) => {
              if (!prev) return prev;
              const exists = prev.executions.some((e) => e.id === msg.payload.execution.id);
              const nextExecs = exists
                ? prev.executions
                : [msg.payload.execution, ...prev.executions].slice(0, 80);
              const nextLessons = msg.payload.completedLessonId
                ? prev.lessons.map((l) =>
                    l.id === msg.payload.completedLessonId ? { ...l, completed: true } : l,
                  )
                : prev.lessons;
              return {
                ...prev,
                executions: nextExecs,
                nodes: msg.payload.nodes,
                stats: msg.payload.stats,
                lessons: nextLessons,
              };
            });
            return;
          }
          if (msg.type === 'topology:changed') {
            setSnapshot((prev) => {
              if (!prev) return prev;
              const nextFailovers = msg.payload.failover
                ? [msg.payload.failover, ...prev.failovers.filter((f) => f.id !== msg.payload.failover?.id)].slice(
                    0,
                    25,
                  )
                : prev.failovers;
              return {
                ...prev,
                nodes: msg.payload.nodes,
                failovers: nextFailovers,
                stats: msg.payload.stats,
              };
            });
            return;
          }
          if (msg.type === 'bots:changed') {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    bots: msg.payload.bots,
                    settings: msg.payload.settings,
                    stats: msg.payload.stats,
                  }
                : prev,
            );
            return;
          }
          if (msg.type === 'keys:changed') {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    keys: msg.payload.keys,
                    stats: msg.payload.stats,
                  }
                : prev,
            );
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!stopped) {
          reconnectTimer = setTimeout(connect, 1800);
        }
      };
    };

    connect();

    // Prune expired visual packet pulses cleanly
    const pruneTimer = setInterval(() => {
      const cutoff = Date.now() - 1600;
      setPackets((prev) => prev.filter((p) => p.createdAtMs >= cutoff));
    }, 500);

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(pruneTimer);
      wsRef.current?.close();
    };
  }, [pushPacket, refreshSnapshot]);

  const executeCommand = useCallback(
    async (rawCommand: string, mode: TopologyMode, forcedTargetNodeId?: string | null) => {
      const data = await jsonRequest<{
        execution: CommandExecutionDto;
        completedLessonId: string | null;
        snapshot: StudioSnapshotDto;
      }>('/api/studio/execute', {
        method: 'POST',
        body: JSON.stringify({ rawCommand, mode, forcedTargetNodeId: forcedTargetNodeId ?? null }),
      });
      setSnapshot(data.snapshot);
      return { execution: data.execution, completedLessonId: data.completedLessonId };
    },
    [],
  );

  const crashNode = useCallback(async (nodeId: string) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>('/api/studio/topology/crash', {
      method: 'POST',
      body: JSON.stringify({ nodeId }),
    });
    setSnapshot(data.snapshot);
  }, []);

  const recoverNode = useCallback(async (nodeId: string) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>('/api/studio/topology/recover', {
      method: 'POST',
      body: JSON.stringify({ nodeId }),
    });
    setSnapshot(data.snapshot);
  }, []);

  const reshardSlots = useCallback(async (fromShard: string, toShard: string, slotCount: number) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>('/api/studio/topology/reshard', {
      method: 'POST',
      body: JSON.stringify({ fromShard, toShard, slotCount }),
    });
    setSnapshot(data.snapshot);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettingsDto>) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>('/api/studio/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setSnapshot(data.snapshot);
  }, []);

  const toggleBot = useCallback(async (botId: string, enabled: boolean) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>(`/api/studio/bots/${botId}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    setSnapshot(data.snapshot);
  }, []);

  const triggerBurst = useCallback(async () => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>('/api/studio/bots/burst', {
      method: 'POST',
    });
    setSnapshot(data.snapshot);
  }, []);

  const deleteKey = useCallback(async (keyName: string) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>(
      `/api/studio/keys/${encodeURIComponent(keyName)}`,
      { method: 'DELETE' },
    );
    setSnapshot(data.snapshot);
  }, []);

  const completeLesson = useCallback(async (lessonId: string) => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>(
      `/api/studio/lessons/${lessonId}/complete`,
      { method: 'POST' },
    );
    setSnapshot(data.snapshot);
  }, []);

  const resetLessons = useCallback(async () => {
    const data = await jsonRequest<{ snapshot: StudioSnapshotDto }>('/api/studio/lessons/reset', {
      method: 'POST',
    });
    setSnapshot(data.snapshot);
  }, []);

  return (
    <RedisStreamContext.Provider
      value={{
        snapshot,
        connected,
        isLoading,
        error,
        packets,
        executeCommand,
        crashNode,
        recoverNode,
        reshardSlots,
        updateSettings,
        toggleBot,
        triggerBurst,
        deleteKey,
        completeLesson,
        resetLessons,
        refreshSnapshot,
      }}
    >
      {children}
    </RedisStreamContext.Provider>
  );
}

export function useRedisStream(): RedisStreamContextValue {
  const ctx = useContext(RedisStreamContext);
  if (!ctx) throw new Error('useRedisStream must be used within RedisStreamProvider');
  return ctx;
}
