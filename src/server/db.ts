import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type {
  AppSettingsDto,
  BotWorkerDto,
  ClusterNodeDto,
  CommandExecutionDto,
  CurriculumLessonDto,
  DatabaseStatsDto,
  FailoverEventDto,
  PipelineStage,
  RedisDataType,
  RedisKeyDto,
  StudioSnapshotDto,
  TopologyMode,
} from '../types/redis';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const DB_PATH = path.join(DATA_DIR, 'rediscraft.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Standard CRC16-CCITT lookup table used for 16,384 hash slot routing
const CRC16_TABLE = new Uint16Array(256);
for (let i = 0; i < 256; i++) {
  let crc = i << 8;
  for (let j = 0; j < 8; j++) {
    crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  CRC16_TABLE[i] = crc;
}

export function crc16Slot(key: string): number {
  const start = key.indexOf('{');
  let target = key;
  if (start !== -1) {
    const end = key.indexOf('}', start + 1);
    if (end !== -1 && end > start + 1) {
      target = key.slice(start + 1, end);
    }
  }
  let crc = 0;
  const buf = Buffer.from(target, 'utf8');
  for (let i = 0; i < buf.length; i++) {
    crc = ((crc << 8) ^ CRC16_TABLE[((crc >> 8) ^ buf[i]) & 0xff]) & 0xffff;
  }
  return crc % 16384;
}

export function resolveShardForSlot(slot: number): string {
  const row = db
    .prepare(
      `SELECT shard_id FROM cluster_nodes
       WHERE role = 'MASTER' AND slot_start IS NOT NULL AND slot_end IS NOT NULL
         AND ? BETWEEN slot_start AND slot_end
       LIMIT 1`,
    )
    .get(slot) as { shard_id: string } | undefined;
  if (row) return row.shard_id;
  if (slot <= 5460) return 'shard-1';
  if (slot <= 10922) return 'shard-2';
  return 'shard-3';
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cluster_nodes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('MASTER', 'REPLICA', 'SENTINEL')),
      shard_id TEXT NOT NULL,
      slot_start INTEGER,
      slot_end INTEGER,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'ONLINE',
      master_id TEXT,
      repl_offset INTEGER NOT NULL DEFAULT 0,
      lag_ms INTEGER NOT NULL DEFAULT 0,
      votes INTEGER NOT NULL DEFAULT 0,
      memory_used_bytes INTEGER NOT NULL DEFAULT 262144,
      ops_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS redis_keys (
      key_name TEXT PRIMARY KEY,
      data_type TEXT NOT NULL CHECK (data_type IN ('STRING', 'HASH', 'LIST', 'SET', 'ZSET')),
      value_json TEXT NOT NULL,
      slot INTEGER NOT NULL,
      shard_id TEXT NOT NULL,
      ttl_expires_at INTEGER,
      hit_count INTEGER NOT NULL DEFAULT 0,
      memory_bytes INTEGER NOT NULL DEFAULT 64,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_redis_keys_shard ON redis_keys(shard_id);
    CREATE INDEX IF NOT EXISTS idx_redis_keys_type ON redis_keys(data_type);

    CREATE TABLE IF NOT EXISTS bot_workers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      workload_type TEXT NOT NULL,
      target_mode TEXT NOT NULL,
      interval_ms INTEGER NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      total_ops INTEGER NOT NULL DEFAULT 0,
      last_command TEXT,
      last_run_at TEXT
    );

    CREATE TABLE IF NOT EXISTS command_executions (
      id TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL CHECK (actor_type IN ('USER', 'BOT')),
      actor_name TEXT NOT NULL,
      topology_mode TEXT NOT NULL,
      raw_command TEXT NOT NULL,
      command_name TEXT NOT NULL,
      key_name TEXT,
      crc16_slot INTEGER,
      target_node_id TEXT NOT NULL,
      replica_node_id TEXT,
      status TEXT NOT NULL,
      result_text TEXT NOT NULL,
      reply_kind TEXT NOT NULL,
      reply_lines_json TEXT NOT NULL,
      latency_us INTEGER NOT NULL,
      stages_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_exec_created_at ON command_executions(created_at DESC);

    CREATE TABLE IF NOT EXISTS failover_events (
      id TEXT PRIMARY KEY,
      shard_id TEXT NOT NULL,
      old_master_id TEXT NOT NULL,
      new_master_id TEXT,
      sentinel_quorum TEXT NOT NULL,
      phase TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS curriculum_lessons (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      step_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      mode TEXT NOT NULL,
      complexity TEXT NOT NULL,
      summary TEXT NOT NULL,
      concept_notes TEXT NOT NULL,
      target_command TEXT NOT NULL,
      sample_commands_json TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  const nodeCount = (db.prepare('SELECT COUNT(*) as cnt FROM cluster_nodes').get() as { cnt: number }).cnt;
  if (nodeCount === 0) {
    const insertNode = db.prepare(`
      INSERT INTO cluster_nodes (
        id, name, role, shard_id, slot_start, slot_end, host, port, status,
        master_id, repl_offset, lag_ms, votes, memory_used_bytes, ops_count, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedNodes = [
      ['master-1', 'Primary Shard A', 'MASTER', 'shard-1', 0, 5460, '10.0.1.11', 6379, 'ONLINE', null, 48210, 0, 0, 1420000, 142, now],
      ['master-2', 'Primary Shard B', 'MASTER', 'shard-2', 5461, 10922, '10.0.1.12', 6380, 'ONLINE', null, 46950, 0, 0, 1280000, 119, now],
      ['master-3', 'Primary Shard C', 'MASTER', 'shard-3', 10923, 16383, '10.0.1.13', 6381, 'ONLINE', null, 44180, 0, 0, 1190000, 98, now],
      ['replica-1', 'Replica A1', 'REPLICA', 'shard-1', 0, 5460, '10.0.2.11', 6389, 'ONLINE', 'master-1', 48210, 12, 0, 1412000, 64, now],
      ['replica-2', 'Replica B1', 'REPLICA', 'shard-2', 5461, 10922, '10.0.2.12', 6390, 'ONLINE', 'master-2', 46950, 14, 0, 1274000, 52, now],
      ['replica-3', 'Replica C1', 'REPLICA', 'shard-3', 10923, 16383, '10.0.2.13', 6391, 'ONLINE', 'master-3', 44180, 11, 0, 1185000, 47, now],
      ['sentinel-1', 'Sentinel Alpha', 'SENTINEL', 'quorum', null, null, '10.0.3.11', 26379, 'ONLINE', 'master-1', 0, 0, 1, 512000, 0, now],
      ['sentinel-2', 'Sentinel Beta', 'SENTINEL', 'quorum', null, null, '10.0.3.12', 26380, 'ONLINE', 'master-1', 0, 0, 1, 512000, 0, now],
      ['sentinel-3', 'Sentinel Gamma', 'SENTINEL', 'quorum', null, null, '10.0.3.13', 26381, 'ONLINE', 'master-1', 0, 0, 1, 512000, 0, now],
    ];

    const tx = db.transaction(() => {
      for (const n of seedNodes) insertNode.run(...n);
    });
    tx();
  }

  const settingsCount = (db.prepare('SELECT COUNT(*) as cnt FROM app_settings').get() as { cnt: number }).cnt;
  if (settingsCount === 0) {
    const insertSetting = db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)');
    insertSetting.run('replication_lag_ms', '15');
    insertSetting.run('global_bot_speed', '1');
    insertSetting.run('read_from_replica', '0');
    insertSetting.run('bots_paused', '0');
  }

  const keyCount = (db.prepare('SELECT COUNT(*) as cnt FROM redis_keys').get() as { cnt: number }).cnt;
  if (keyCount === 0) {
    const insertKey = db.prepare(`
      INSERT INTO redis_keys (
        key_name, data_type, value_json, slot, shard_id, ttl_expires_at,
        hit_count, memory_bytes, version, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedKeys: Array<[string, RedisDataType, unknown, number | null]> = [
      ['session:user:104', 'STRING', 'token_92a8e4f1_active', Date.now() + 3600_000],
      ['config:cache:ttl', 'STRING', '300', null],
      ['ratelimit:edge:api', 'STRING', '42', Date.now() + 90_000],
      ['cache:sku:409', 'STRING', '{"sku":"409","stock":18,"price":49.5}', Date.now() + 600_000],
      [
        'user:profile:42',
        'HASH',
        { name: 'Elena Rostova', tier: 'pro', region: 'eu-west', logins: '19' },
        null,
      ],
      [
        'metrics:realtime',
        'HASH',
        { requests: '1240', cache_hits: '1108', evictions: '0' },
        null,
      ],
      [
        'queue:jobs:ingest',
        'LIST',
        ['job:resize:881', 'job:index:882', 'job:notify:883'],
        null,
      ],
      [
        'tags:redis:topics',
        'SET',
        ['clustering', 'sentinel', 'replication', 'pipelining', 'streams'],
        null,
      ],
      [
        'leaderboard:global',
        'ZSET',
        [
          { member: 'ada_lovelace', score: 980 },
          { member: 'grace_hopper', score: 925 },
          { member: 'linus_torvalds', score: 860 },
          { member: 'barbara_liskov', score: 810 },
        ],
        null,
      ],
    ];

    const tx = db.transaction(() => {
      for (const [k, t, val, exp] of seedKeys) {
        const slot = crc16Slot(k);
        const shard = resolveShardForSlot(slot);
        const json = JSON.stringify(val);
        insertKey.run(k, t, json, slot, shard, exp, 3, Math.max(48, Buffer.byteLength(json) * 2), 1, now);
      }
    });
    tx();
  }

  const botCount = (db.prepare('SELECT COUNT(*) as cnt FROM bot_workers').get() as { cnt: number }).cnt;
  if (botCount === 0) {
    const insertBot = db.prepare(`
      INSERT INTO bot_workers (
        id, name, description, workload_type, target_mode, interval_ms, enabled, total_ops, last_command, last_run_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const bots = [
      ['bot-cache', 'CacheWarmBot', 'Reads and refreshes product SKU strings across hash slots', 'STRING_CACHE', 'CLUSTER', 3200, 1, 0, null, null],
      ['bot-rank', 'LeaderboardBot', 'Updates live ZSET player scores and reads top 3 rankings', 'ZSET_RANKING', 'CLUSTER', 4100, 1, 0, null, null],
      ['bot-queue', 'QueueWorkerBot', 'Pushes and pops background jobs using LPUSH / LPOP', 'LIST_QUEUE', 'REPLICA', 4700, 1, 0, null, null],
      ['bot-rate', 'RateGuardBot', 'Tracks fixed-window edge traffic counters with INCR & TTL', 'ATOMIC_COUNTER', 'CLUSTER', 3700, 1, 0, null, null],
      ['bot-hash', 'AnalyticsHashBot', 'Increments real-time metric fields inside HASH buckets', 'HASH_METRICS', 'SENTINEL', 5200, 1, 0, null, null],
    ];

    const tx = db.transaction(() => {
      for (const b of bots) insertBot.run(...b);
    });
    tx();
  }

  const lessonCount = (db.prepare('SELECT COUNT(*) as cnt FROM curriculum_lessons').get() as { cnt: number }).cnt;
  if (lessonCount === 0) {
    const insertLesson = db.prepare(`
      INSERT INTO curriculum_lessons (
        id, slug, step_order, title, category, mode, complexity, summary,
        concept_notes, target_command, sample_commands_json, completed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    const lessons = [
      [
        'les-1',
        'strings-and-ttl',
        1,
        'Strings, Atomic Counters & TTL Expiration',
        'Data Structures',
        'CLUSTER',
        'O(1)',
        'Store binary-safe strings, increment counters atomically, and schedule automatic key eviction with EX.',
        'Every SET with EX writes both the key payload and an expiration timestamp into the server expires dictionary. INCR executes on a single thread so race conditions never drop counts.',
        'SET',
        JSON.stringify(['SET session:demo "active" EX 120', 'INCR ratelimit:edge:api', 'TTL session:demo']),
      ],
      [
        'les-2',
        'hashes-and-objects',
        2,
        'Hashes for Memory-Compact Object Fields',
        'Data Structures',
        'CLUSTER',
        'O(1) per field',
        'Group structured fields under one key so individual fields update without rewriting serialized JSON.',
        'Hashes store field-value maps in a compact listpack for small objects and transition to a hashtable as fields grow, letting HSET and HINCRBY mutate single properties in O(1).',
        'HSET',
        JSON.stringify(['HSET user:profile:42 tier "enterprise"', 'HINCRBY user:profile:42 logins 1', 'HGETALL user:profile:42']),
      ],
      [
        'les-3',
        'lists-and-queues',
        3,
        'Doubly-Linked Lists & Job Queues',
        'Data Structures',
        'REPLICA',
        'O(1) head/tail',
        'Build FIFO or LIFO worker queues with constant-time head/tail pushes and pops.',
        'Redis Lists use quicklist nodes (linked listpacks), delivering O(1) LPUSH/RPUSH/LPOP operations regardless of total list length.',
        'LPUSH',
        JSON.stringify(['LPUSH queue:jobs:ingest "job:email:901"', 'LRANGE queue:jobs:ingest 0 4', 'LPOP queue:jobs:ingest']),
      ],
      [
        'les-4',
        'sets-uniqueness',
        4,
        'Sets for O(1) Membership & Deduplication',
        'Data Structures',
        'CLUSTER',
        'O(1) add/check',
        'Track unique tags, active feature flags, or online users without duplicates.',
        'Sets enforce element uniqueness via an underlying hash table (or intset for integers), enabling constant-time SISMEMBER checks.',
        'SADD',
        JSON.stringify(['SADD tags:redis:topics "hyperloglog" "streams"', 'SISMEMBER tags:redis:topics "sentinel"', 'SMEMBERS tags:redis:topics']),
      ],
      [
        'les-5',
        'sorted-sets-skiplist',
        5,
        'Sorted Sets, Skip Lists & Live Leaderboards',
        'Data Structures',
        'CLUSTER',
        'O(log N)',
        'Maintain score-ordered rankings using paired hash tables and probabilistic skip lists.',
        'ZSETs pair a dict (O(1) score lookup by member) with a multi-level skip list (O(log N) range queries via ZREVRANGE).',
        'ZADD',
        JSON.stringify(['ZADD leaderboard:global 1040 margaret_hamilton', 'ZREVRANGE leaderboard:global 0 4 WITHSCORES']),
      ],
      [
        'les-6',
        'replication-stream',
        6,
        'Master-Replica Async Streaming & Read Offsets',
        'High Availability',
        'REPLICA',
        'Async Stream',
        'Inspect monotonic replication offsets, lag propagation, and why replicas enforce READONLY writes.',
        'Primary nodes stream write commands asynchronously to replicas using a replication backlog offset. Replicas reject mutations with READONLY unless promoted.',
        'INFO',
        JSON.stringify(['INFO replication', 'ROLE', 'GET cache:sku:409']),
      ],
      [
        'les-7',
        'sentinel-failover',
        7,
        'Sentinel Quorum, SDOWN/ODOWN & Failover',
        'High Availability',
        'SENTINEL',
        '2/3 Quorum',
        'Simulate a master failure and watch Sentinel nodes elect a leader and promote an up-to-date replica.',
        'Sentinels exchange HELLO and PING checks. One Sentinel flags SDOWN; once quorum agrees, it becomes ODOWN and the elected Sentinel promotes the replica with the highest offset.',
        'SENTINEL',
        JSON.stringify(['SENTINEL masters', 'SENTINEL ckquorum mymaster', 'SENTINEL replicas mymaster']),
      ],
      [
        'les-8',
        'cluster-crc16',
        8,
        'Cluster Sharding, CRC16 Slots & Hash Tags',
        'Distributed',
        'CLUSTER',
        '16,384 Slots',
        'Compute exact CRC16(key) % 16384 placements and group related keys onto one shard via {hashTags}.',
        'Redis Cluster partitions keyspace into 16,384 hash slots across primary shards. Braces like {user:42}:orders force co-location on the same shard.',
        'CLUSTER',
        JSON.stringify(['CLUSTER KEYSLOT {user:42}:cart', 'CLUSTER SLOTS', 'CLUSTER NODES']),
      ],
    ];

    const tx = db.transaction(() => {
      for (const l of lessons) insertLesson.run(...l);
    });
    tx();
  }
}

export function getNodes(): ClusterNodeDto[] {
  const rows = db.prepare('SELECT * FROM cluster_nodes ORDER BY role, id').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    role: r.role as ClusterNodeDto['role'],
    shardId: String(r.shard_id),
    slotStart: r.slot_start === null ? null : Number(r.slot_start),
    slotEnd: r.slot_end === null ? null : Number(r.slot_end),
    host: String(r.host),
    port: Number(r.port),
    status: r.status as ClusterNodeDto['status'],
    masterId: r.master_id === null ? null : String(r.master_id),
    replOffset: Number(r.repl_offset),
    lagMs: Number(r.lag_ms),
    votes: Number(r.votes),
    memoryUsedBytes: Number(r.memory_used_bytes),
    opsCount: Number(r.ops_count),
    updatedAt: String(r.updated_at),
  }));
}

export function purgeExpiredKeys(): number {
  const now = Date.now();
  const info = db
    .prepare('DELETE FROM redis_keys WHERE ttl_expires_at IS NOT NULL AND ttl_expires_at <= ?')
    .run(now);
  return info.changes;
}

export function getKeys(): RedisKeyDto[] {
  purgeExpiredKeys();
  const now = Date.now();
  const rows = db.prepare('SELECT * FROM redis_keys ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => {
    const expiresAt = r.ttl_expires_at === null ? null : Number(r.ttl_expires_at);
    const ttlSeconds = expiresAt === null ? -1 : Math.max(0, Math.ceil((expiresAt - now) / 1000));
    return {
      keyName: String(r.key_name),
      dataType: r.data_type as RedisDataType,
      value: JSON.parse(String(r.value_json)),
      slot: Number(r.slot),
      shardId: String(r.shard_id),
      ttlSeconds,
      ttlExpiresAt: expiresAt,
      hitCount: Number(r.hit_count),
      memoryBytes: Number(r.memory_bytes),
      version: Number(r.version),
      updatedAt: String(r.updated_at),
    };
  });
}

export function getBots(): BotWorkerDto[] {
  const rows = db.prepare('SELECT * FROM bot_workers ORDER BY id').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description),
    workloadType: String(r.workload_type),
    targetMode: r.target_mode as TopologyMode,
    intervalMs: Number(r.interval_ms),
    enabled: Number(r.enabled) === 1,
    totalOps: Number(r.total_ops),
    lastCommand: r.last_command === null ? null : String(r.last_command),
    lastRunAt: r.last_run_at === null ? null : String(r.last_run_at),
  }));
}

export function getExecutions(limit = 40): CommandExecutionDto[] {
  const rows = db
    .prepare('SELECT * FROM command_executions ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    actorType: r.actor_type as 'USER' | 'BOT',
    actorName: String(r.actor_name),
    topologyMode: r.topology_mode as TopologyMode,
    rawCommand: String(r.raw_command),
    commandName: String(r.command_name),
    keyName: r.key_name === null ? null : String(r.key_name),
    crc16Slot: r.crc16_slot === null ? null : Number(r.crc16_slot),
    targetNodeId: String(r.target_node_id),
    replicaNodeId: r.replica_node_id === null ? null : String(r.replica_node_id),
    status: r.status as 'OK' | 'ERR',
    resultText: String(r.result_text),
    replyKind: r.reply_kind as CommandExecutionDto['replyKind'],
    replyLines: JSON.parse(String(r.reply_lines_json)) as string[],
    latencyUs: Number(r.latency_us),
    stages: JSON.parse(String(r.stages_json)) as PipelineStage[],
    createdAt: String(r.created_at),
  }));
}

export function getFailovers(limit = 20): FailoverEventDto[] {
  const rows = db
    .prepare('SELECT * FROM failover_events ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    shardId: String(r.shard_id),
    oldMasterId: String(r.old_master_id),
    newMasterId: r.new_master_id === null ? null : String(r.new_master_id),
    sentinelQuorum: String(r.sentinel_quorum),
    phase: r.phase as FailoverEventDto['phase'],
    summary: String(r.summary),
    createdAt: String(r.created_at),
  }));
}

export function getLessons(): CurriculumLessonDto[] {
  const rows = db.prepare('SELECT * FROM curriculum_lessons ORDER BY step_order ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    stepOrder: Number(r.step_order),
    title: String(r.title),
    category: String(r.category),
    mode: r.mode as TopologyMode,
    complexity: String(r.complexity),
    summary: String(r.summary),
    conceptNotes: String(r.concept_notes),
    targetCommand: String(r.target_command),
    sampleCommands: JSON.parse(String(r.sample_commands_json)) as string[],
    completed: Number(r.completed) === 1,
  }));
}

export function getSettings(): AppSettingsDto {
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    replicationLagMs: Number(map.get('replication_lag_ms') || 15),
    globalBotSpeed: Number(map.get('global_bot_speed') || 1),
    readFromReplica: map.get('read_from_replica') === '1',
    botsPaused: map.get('bots_paused') === '1',
  };
}

export function updateSetting(key: string, value: string): void {
  db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    value,
  );
}

export function getStats(): DatabaseStatsDto {
  purgeExpiredKeys();
  const totalKeys = (db.prepare('SELECT COUNT(*) as cnt FROM redis_keys').get() as { cnt: number }).cnt;
  const totalExecutions = (db.prepare('SELECT COUNT(*) as cnt FROM command_executions').get() as { cnt: number }).cnt;
  const userExecutions = (
    db.prepare("SELECT COUNT(*) as cnt FROM command_executions WHERE actor_type = 'USER'").get() as { cnt: number }
  ).cnt;
  const botExecutions = (
    db.prepare("SELECT COUNT(*) as cnt FROM command_executions WHERE actor_type = 'BOT'").get() as { cnt: number }
  ).cnt;
  const totalFailovers = (db.prepare('SELECT COUNT(*) as cnt FROM failover_events').get() as { cnt: number }).cnt;
  const activeBots = (db.prepare('SELECT COUNT(*) as cnt FROM bot_workers WHERE enabled = 1').get() as { cnt: number }).cnt;
  const totalNodes = (db.prepare('SELECT COUNT(*) as cnt FROM cluster_nodes').get() as { cnt: number }).cnt;
  const healthyNodes = (
    db.prepare("SELECT COUNT(*) as cnt FROM cluster_nodes WHERE status = 'ONLINE'").get() as { cnt: number }
  ).cnt;
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }
  return {
    dbPath: 'data/rediscraft.db',
    dbSizeBytes,
    totalKeys,
    totalExecutions,
    userExecutions,
    botExecutions,
    totalFailovers,
    activeBots,
    healthyNodes,
    totalNodes,
  };
}

export function getFullSnapshot(): StudioSnapshotDto {
  return {
    nodes: getNodes(),
    keys: getKeys(),
    bots: getBots(),
    executions: getExecutions(50),
    failovers: getFailovers(20),
    lessons: getLessons(),
    settings: getSettings(),
    stats: getStats(),
  };
}
