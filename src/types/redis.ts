export type TopologyMode = 'CLUSTER' | 'SENTINEL' | 'REPLICA';
export type NodeRole = 'MASTER' | 'REPLICA' | 'SENTINEL';
export type NodeStatus = 'ONLINE' | 'SDOWN' | 'ODOWN' | 'PROMOTING' | 'OFFLINE';
export type RedisDataType = 'STRING' | 'HASH' | 'LIST' | 'SET' | 'ZSET';

export interface ClusterNodeDto {
  id: string;
  name: string;
  role: NodeRole;
  shardId: string;
  slotStart: number | null;
  slotEnd: number | null;
  host: string;
  port: number;
  status: NodeStatus;
  masterId: string | null;
  replOffset: number;
  lagMs: number;
  votes: number;
  memoryUsedBytes: number;
  opsCount: number;
  updatedAt: string;
}

export interface RedisKeyDto {
  keyName: string;
  dataType: RedisDataType;
  value: unknown;
  slot: number;
  shardId: string;
  ttlSeconds: number;
  ttlExpiresAt: number | null;
  hitCount: number;
  memoryBytes: number;
  version: number;
  updatedAt: string;
}

export interface BotWorkerDto {
  id: string;
  name: string;
  description: string;
  workloadType: string;
  targetMode: TopologyMode;
  intervalMs: number;
  enabled: boolean;
  totalOps: number;
  lastCommand: string | null;
  lastRunAt: string | null;
}

export interface PipelineStage {
  step: number;
  label: string;
  detail: string;
  durationUs: number;
}

export interface CommandExecutionDto {
  id: string;
  actorType: 'USER' | 'BOT';
  actorName: string;
  topologyMode: TopologyMode;
  rawCommand: string;
  commandName: string;
  keyName: string | null;
  crc16Slot: number | null;
  targetNodeId: string;
  replicaNodeId: string | null;
  status: 'OK' | 'ERR';
  resultText: string;
  replyKind: 'simple' | 'integer' | 'bulk' | 'array' | 'error' | 'nil';
  replyLines: string[];
  latencyUs: number;
  stages: PipelineStage[];
  createdAt: string;
}

export interface FailoverEventDto {
  id: string;
  shardId: string;
  oldMasterId: string;
  newMasterId: string | null;
  sentinelQuorum: string;
  phase: 'DETECTED_SDOWN' | 'CONFIRMED_ODOWN' | 'ELECTING_LEADER' | 'PROMOTED' | 'RECOVERED';
  summary: string;
  createdAt: string;
}

export interface CurriculumLessonDto {
  id: string;
  slug: string;
  stepOrder: number;
  title: string;
  category: string;
  mode: TopologyMode;
  complexity: string;
  summary: string;
  conceptNotes: string;
  targetCommand: string;
  sampleCommands: string[];
  completed: boolean;
}

export interface AppSettingsDto {
  replicationLagMs: number;
  globalBotSpeed: number;
  readFromReplica: boolean;
  botsPaused: boolean;
}

export interface DatabaseStatsDto {
  dbPath: string;
  dbSizeBytes: number;
  totalKeys: number;
  totalExecutions: number;
  userExecutions: number;
  botExecutions: number;
  totalFailovers: number;
  activeBots: number;
  healthyNodes: number;
  totalNodes: number;
}

export interface StudioSnapshotDto {
  nodes: ClusterNodeDto[];
  keys: RedisKeyDto[];
  bots: BotWorkerDto[];
  executions: CommandExecutionDto[];
  failovers: FailoverEventDto[];
  lessons: CurriculumLessonDto[];
  settings: AppSettingsDto;
  stats: DatabaseStatsDto;
}

export type StreamMessage =
  | { type: 'snapshot'; payload: StudioSnapshotDto }
  | {
      type: 'command:executed';
      payload: {
        execution: CommandExecutionDto;
        nodes: ClusterNodeDto[];
        stats: DatabaseStatsDto;
        completedLessonId?: string | null;
      };
    }
  | {
      type: 'topology:changed';
      payload: {
        nodes: ClusterNodeDto[];
        failover?: FailoverEventDto;
        stats: DatabaseStatsDto;
      };
    }
  | {
      type: 'bots:changed';
      payload: {
        bots: BotWorkerDto[];
        settings: AppSettingsDto;
        stats: DatabaseStatsDto;
      };
    }
  | {
      type: 'keys:changed';
      payload: {
        keys: RedisKeyDto[];
        stats: DatabaseStatsDto;
      };
    };
