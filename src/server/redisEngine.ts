import crypto from 'crypto';
import {
  crc16Slot,
  db,
  getNodes,
  getSettings,
  purgeExpiredKeys,
  resolveShardForSlot,
} from './db';
import type {
  ClusterNodeDto,
  CommandExecutionDto,
  FailoverEventDto,
  PipelineStage,
  RedisDataType,
  TopologyMode,
} from '../types/redis';

const BLOCKED_COMMANDS = new Set([
  'FLUSHALL',
  'FLUSHDB',
  'SHUTDOWN',
  'DEBUG',
  'MODULE',
  'EVAL',
  'EVALSHA',
  'SCRIPT',
  'SLAVEOF',
  'REPLICAOF',
  'MIGRATE',
  'SAVE',
  'BGSAVE',
  'CONFIG',
]);

export function tokenizeCommand(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escape = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escape) {
      current += ch;
      escape = false;
      continue;
    }
    if (ch === '\\' && quote !== null) {
      escape = true;
      continue;
    }
    if ((ch === '"' || ch === "'") && quote === null) {
      quote = ch;
      continue;
    }
    if (ch === quote) {
      quote = null;
      continue;
    }
    if (/\s/.test(ch) && quote === null) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (quote !== null) {
    throw new Error('ERR Unbalanced quotes in command input');
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

interface KeyRow {
  key_name: string;
  data_type: RedisDataType;
  value_json: string;
  slot: number;
  shard_id: string;
  ttl_expires_at: number | null;
  hit_count: number;
  memory_bytes: number;
  version: number;
  updated_at: string;
}

function readKey(keyName: string): KeyRow | null {
  purgeExpiredKeys();
  const row = db.prepare('SELECT * FROM redis_keys WHERE key_name = ?').get(keyName) as KeyRow | undefined;
  if (!row) return null;
  if (row.ttl_expires_at !== null && row.ttl_expires_at <= Date.now()) {
    db.prepare('DELETE FROM redis_keys WHERE key_name = ?').run(keyName);
    return null;
  }
  return row;
}

function writeKey(
  keyName: string,
  dataType: RedisDataType,
  value: unknown,
  ttlExpiresAt: number | null,
  incrementHit = true,
): void {
  const slot = crc16Slot(keyName);
  const shardId = resolveShardForSlot(slot);
  const json = JSON.stringify(value);
  const memBytes = Math.max(48, Buffer.byteLength(json, 'utf8') * 2 + Buffer.byteLength(keyName, 'utf8'));
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO redis_keys (
      key_name, data_type, value_json, slot, shard_id, ttl_expires_at,
      hit_count, memory_bytes, version, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 1, ?)
    ON CONFLICT(key_name) DO UPDATE SET
      data_type = excluded.data_type,
      value_json = excluded.value_json,
      slot = excluded.slot,
      shard_id = excluded.shard_id,
      ttl_expires_at = excluded.ttl_expires_at,
      hit_count = redis_keys.hit_count + ?,
      memory_bytes = excluded.memory_bytes,
      version = redis_keys.version + 1,
      updated_at = excluded.updated_at
  `).run(keyName, dataType, json, slot, shardId, ttlExpiresAt, memBytes, now, incrementHit ? 1 : 0);
}

function isWriteCommand(cmd: string): boolean {
  return new Set([
    'SET',
    'INCR',
    'DECR',
    'DEL',
    'EXPIRE',
    'HSET',
    'HINCRBY',
    'HDEL',
    'LPUSH',
    'RPUSH',
    'LPOP',
    'RPOP',
    'SADD',
    'SREM',
    'ZADD',
    'ZINCRBY',
  ]).has(cmd);
}

function extractPrimaryKey(cmd: string, args: string[]): string | null {
  if (args.length === 0) return null;
  if (cmd === 'CLUSTER') {
    if (args[0]?.toUpperCase() === 'KEYSLOT' && args[1]) return args[1];
    return null;
  }
  if (['PING', 'DBSIZE', 'KEYS', 'INFO', 'ROLE', 'SENTINEL'].includes(cmd)) {
    return null;
  }
  return args[0] ?? null;
}

export interface ExecuteCommandInput {
  rawCommand: string;
  mode: TopologyMode;
  actorType: 'USER' | 'BOT';
  actorName: string;
  forcedTargetNodeId?: string | null;
}

export interface ExecuteCommandOutcome {
  execution: CommandExecutionDto;
  completedLessonId: string | null;
}

export function executeRedisCommand(input: ExecuteCommandInput): ExecuteCommandOutcome {
  const startNs = process.hrtime.bigint();
  const trimmed = input.rawCommand.trim();
  const settings = getSettings();
  const nodes = getNodes();

  let tokens: string[] = [];
  let cmd = '';
  let args: string[] = [];

  try {
    tokens = tokenizeCommand(trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ERR Syntax error';
    return recordFailure(input, 'PARSE', null, null, 'master-1', null, msg, startNs);
  }

  if (tokens.length === 0) {
    return recordFailure(input, 'EMPTY', null, null, 'master-1', null, 'ERR Empty command', startNs);
  }

  cmd = tokens[0].toUpperCase();
  args = tokens.slice(1);

  if (BLOCKED_COMMANDS.has(cmd)) {
    return recordFailure(
      input,
      cmd,
      null,
      null,
      'master-1',
      null,
      `ERR Command '${cmd}' is blocked in educational sandbox safety mode`,
      startNs,
    );
  }

  const keyName = extractPrimaryKey(cmd, args);
  if (keyName && keyName.length > 256) {
    return recordFailure(input, cmd, keyName, null, 'master-1', null, 'ERR Key length exceeds 256 bytes', startNs);
  }

  const slot = keyName ? crc16Slot(keyName) : null;
  const shardId = slot !== null ? resolveShardForSlot(slot) : 'shard-1';
  const shardMaster =
    nodes.find((n) => n.role === 'MASTER' && n.shardId === shardId && n.status === 'ONLINE') ??
    nodes.find((n) => n.role === 'MASTER' && n.shardId === shardId) ??
    nodes.find((n) => n.role === 'MASTER');
  const shardReplica =
    nodes.find((n) => n.role === 'REPLICA' && n.shardId === shardId && n.status === 'ONLINE') ??
    nodes.find((n) => n.role === 'REPLICA' && n.shardId === shardId) ??
    null;

  let targetNode: ClusterNodeDto = shardMaster ?? nodes[0];
  let replicaNodeId: string | null = shardReplica ? shardReplica.id : null;

  // Determine routing by mode
  if (input.forcedTargetNodeId) {
    const forced = nodes.find((n) => n.id === input.forcedTargetNodeId);
    if (forced) targetNode = forced;
  } else if (input.mode === 'REPLICA' && !isWriteCommand(cmd) && settings.readFromReplica && shardReplica) {
    targetNode = shardReplica;
  } else if (input.mode === 'SENTINEL' && cmd === 'SENTINEL') {
    targetNode = nodes.find((n) => n.role === 'SENTINEL' && n.status === 'ONLINE') ?? targetNode;
  }

  // Enforce topology write/availability rules
  if (targetNode.status !== 'ONLINE') {
    return recordFailure(
      input,
      cmd,
      keyName,
      slot,
      targetNode.id,
      replicaNodeId,
      `CLUSTERDOWN Node ${targetNode.name} (${targetNode.id}) is currently ${targetNode.status}. Trigger failover or recover node.`,
      startNs,
    );
  }

  if (targetNode.role === 'REPLICA' && isWriteCommand(cmd)) {
    return recordFailure(
      input,
      cmd,
      keyName,
      slot,
      targetNode.id,
      null,
      `READONLY You can't write against a read only replica (${targetNode.name}). Route mutation to Master.`,
      startNs,
    );
  }

  let status: 'OK' | 'ERR' = 'OK';
  let replyKind: CommandExecutionDto['replyKind'] = 'simple';
  let replyLines: string[] = [];

  try {
    const res = runCommandLogic(cmd, args, nodes, shardMaster?.id ?? targetNode.id);
    replyKind = res.kind;
    replyLines = res.lines;
    if (res.kind === 'error') status = 'ERR';
  } catch (err) {
    status = 'ERR';
    replyKind = 'error';
    replyLines = [err instanceof Error ? err.message : 'ERR Command execution failed'];
  }

  const endNs = process.hrtime.bigint();
  const baseLatencyUs = Math.max(45, Number((endNs - startNs) / 1000n));
  const latencyUs =
    targetNode.role === 'REPLICA' ? baseLatencyUs + settings.replicationLagMs * 1000 : baseLatencyUs;

  const writeOp = status === 'OK' && isWriteCommand(cmd);
  const now = new Date().toISOString();

  // Persist replication offsets & op counters in SQLite inside transaction
  const updateMetrics = db.transaction(() => {
    db.prepare('UPDATE cluster_nodes SET ops_count = ops_count + 1, updated_at = ? WHERE id = ?').run(
      now,
      targetNode.id,
    );
    if (writeOp) {
      const byteIncrement = Math.max(32, Buffer.byteLength(trimmed, 'utf8') * 2);
      db.prepare(
        'UPDATE cluster_nodes SET repl_offset = repl_offset + ?, updated_at = ? WHERE id = ?',
      ).run(byteIncrement, now, targetNode.id);
      if (shardReplica && shardReplica.status === 'ONLINE') {
        db.prepare(
          'UPDATE cluster_nodes SET repl_offset = repl_offset + ?, lag_ms = ?, updated_at = ? WHERE id = ?',
        ).run(byteIncrement, settings.replicationLagMs, now, shardReplica.id);
      }
    }
  });
  updateMetrics();

  const stages: PipelineStage[] = buildStages(
    cmd,
    keyName,
    slot,
    targetNode,
    writeOp ? shardReplica : null,
    latencyUs,
    settings.replicationLagMs,
  );

  const execution: CommandExecutionDto = {
    id: crypto.randomUUID(),
    actorType: input.actorType,
    actorName: input.actorName,
    topologyMode: input.mode,
    rawCommand: trimmed,
    commandName: cmd,
    keyName,
    crc16Slot: slot,
    targetNodeId: targetNode.id,
    replicaNodeId: writeOp && shardReplica ? shardReplica.id : null,
    status,
    resultText: replyLines.join('\n'),
    replyKind,
    replyLines,
    latencyUs,
    stages,
    createdAt: now,
  };

  insertExecutionRow(execution);

  // Check curriculum completion when USER succeeds
  let completedLessonId: string | null = null;
  if (input.actorType === 'USER' && status === 'OK') {
    const lesson = db
      .prepare('SELECT id, completed FROM curriculum_lessons WHERE target_command = ? LIMIT 1')
      .get(cmd) as { id: string; completed: number } | undefined;
    if (lesson && lesson.completed === 0) {
      db.prepare('UPDATE curriculum_lessons SET completed = 1 WHERE id = ?').run(lesson.id);
      completedLessonId = lesson.id;
    }
  }

  return { execution, completedLessonId };
}

function runCommandLogic(
  cmd: string,
  args: string[],
  nodes: ClusterNodeDto[],
  targetMasterId: string,
): { kind: CommandExecutionDto['replyKind']; lines: string[] } {
  switch (cmd) {
    case 'PING':
      return { kind: 'simple', lines: [args[0] ? `"${args[0]}"` : 'PONG'] };

    case 'DBSIZE': {
      purgeExpiredKeys();
      const cnt = (db.prepare('SELECT COUNT(*) as c FROM redis_keys').get() as { c: number }).c;
      return { kind: 'integer', lines: [`(integer) ${cnt}`] };
    }

    case 'KEYS': {
      purgeExpiredKeys();
      const pattern = args[0] ?? '*';
      const rows = db.prepare('SELECT key_name FROM redis_keys ORDER BY key_name ASC LIMIT 200').all() as Array<{
        key_name: string;
      }>;
      const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
      const regex = new RegExp(`^${escaped}$`);
      const matched = rows.map((r) => r.key_name).filter((k) => regex.test(k));
      return {
        kind: 'array',
        lines: matched.length ? matched.map((k, idx) => `${idx + 1}) "${k}"`) : ['(empty array)'],
      };
    }

    case 'SET': {
      if (args.length < 2) throw new Error('ERR wrong number of arguments for SET');
      const key = args[0];
      const val = args[1];
      let ttlExpiresAt: number | null = null;
      if (args.length >= 4 && args[2].toUpperCase() === 'EX') {
        const sec = Number(args[3]);
        if (!Number.isFinite(sec) || sec <= 0) throw new Error('ERR invalid expire time in SET');
        ttlExpiresAt = Date.now() + sec * 1000;
      }
      writeKey(key, 'STRING', val, ttlExpiresAt);
      return { kind: 'simple', lines: ['OK'] };
    }

    case 'GET': {
      if (args.length !== 1) throw new Error('ERR wrong number of arguments for GET');
      const row = readKey(args[0]);
      if (!row) return { kind: 'nil', lines: ['(nil)'] };
      if (row.data_type !== 'STRING') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      db.prepare('UPDATE redis_keys SET hit_count = hit_count + 1 WHERE key_name = ?').run(args[0]);
      return { kind: 'bulk', lines: [`"${String(JSON.parse(row.value_json))}"`] };
    }

    case 'MGET': {
      if (args.length === 0) throw new Error('ERR wrong number of arguments for MGET');
      const lines = args.slice(0, 12).map((k, idx) => {
        const row = readKey(k);
        if (!row || row.data_type !== 'STRING') return `${idx + 1}) (nil)`;
        return `${idx + 1}) "${String(JSON.parse(row.value_json))}"`;
      });
      return { kind: 'array', lines };
    }

    case 'INCR':
    case 'DECR': {
      if (args.length !== 1) throw new Error(`ERR wrong number of arguments for ${cmd}`);
      const delta = cmd === 'INCR' ? 1 : -1;
      const row = readKey(args[0]);
      let num = 0;
      let exp: number | null = null;
      if (row) {
        if (row.data_type !== 'STRING') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
        const parsed = Number(JSON.parse(row.value_json));
        if (!Number.isInteger(parsed)) throw new Error('ERR value is not an integer or out of range');
        num = parsed;
        exp = row.ttl_expires_at;
      }
      const next = num + delta;
      writeKey(args[0], 'STRING', String(next), exp);
      return { kind: 'integer', lines: [`(integer) ${next}`] };
    }

    case 'EXPIRE': {
      if (args.length !== 2) throw new Error('ERR wrong number of arguments for EXPIRE');
      const sec = Number(args[1]);
      if (!Number.isFinite(sec)) throw new Error('ERR value is not an integer');
      const row = readKey(args[0]);
      if (!row) return { kind: 'integer', lines: ['(integer) 0'] };
      if (sec <= 0) {
        db.prepare('DELETE FROM redis_keys WHERE key_name = ?').run(args[0]);
      } else {
        db.prepare('UPDATE redis_keys SET ttl_expires_at = ?, updated_at = ? WHERE key_name = ?').run(
          Date.now() + sec * 1000,
          new Date().toISOString(),
          args[0],
        );
      }
      return { kind: 'integer', lines: ['(integer) 1'] };
    }

    case 'TTL': {
      if (args.length !== 1) throw new Error('ERR wrong number of arguments for TTL');
      const row = readKey(args[0]);
      if (!row) return { kind: 'integer', lines: ['(integer) -2'] };
      if (row.ttl_expires_at === null) return { kind: 'integer', lines: ['(integer) -1'] };
      return {
        kind: 'integer',
        lines: [`(integer) ${Math.max(0, Math.ceil((row.ttl_expires_at - Date.now()) / 1000))}`],
      };
    }

    case 'EXISTS': {
      if (args.length < 1) throw new Error('ERR wrong number of arguments for EXISTS');
      let count = 0;
      for (const k of args) if (readKey(k)) count++;
      return { kind: 'integer', lines: [`(integer) ${count}`] };
    }

    case 'DEL': {
      if (args.length < 1) throw new Error('ERR wrong number of arguments for DEL');
      let deleted = 0;
      for (const k of args) {
        const info = db.prepare('DELETE FROM redis_keys WHERE key_name = ?').run(k);
        deleted += info.changes;
      }
      return { kind: 'integer', lines: [`(integer) ${deleted}`] };
    }

    case 'HSET': {
      if (args.length < 3 || (args.length - 1) % 2 !== 0) {
        throw new Error('ERR wrong number of arguments for HSET');
      }
      const row = readKey(args[0]);
      let obj: Record<string, string> = {};
      if (row) {
        if (row.data_type !== 'HASH') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
        obj = JSON.parse(row.value_json) as Record<string, string>;
      }
      let added = 0;
      for (let i = 1; i < args.length; i += 2) {
        if (!(args[i] in obj)) added++;
        obj[args[i]] = args[i + 1];
      }
      writeKey(args[0], 'HASH', obj, row?.ttl_expires_at ?? null);
      return { kind: 'integer', lines: [`(integer) ${added}`] };
    }

    case 'HGET': {
      if (args.length !== 2) throw new Error('ERR wrong number of arguments for HGET');
      const row = readKey(args[0]);
      if (!row) return { kind: 'nil', lines: ['(nil)'] };
      if (row.data_type !== 'HASH') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const obj = JSON.parse(row.value_json) as Record<string, string>;
      if (!(args[1] in obj)) return { kind: 'nil', lines: ['(nil)'] };
      return { kind: 'bulk', lines: [`"${obj[args[1]]}"`] };
    }

    case 'HINCRBY': {
      if (args.length !== 3) throw new Error('ERR wrong number of arguments for HINCRBY');
      const delta = Number(args[2]);
      if (!Number.isInteger(delta)) throw new Error('ERR value is not an integer');
      const row = readKey(args[0]);
      let obj: Record<string, string> = {};
      if (row) {
        if (row.data_type !== 'HASH') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
        obj = JSON.parse(row.value_json) as Record<string, string>;
      }
      const curr = args[1] in obj ? Number(obj[args[1]]) : 0;
      if (!Number.isInteger(curr)) throw new Error('ERR hash value is not an integer');
      const next = curr + delta;
      obj[args[1]] = String(next);
      writeKey(args[0], 'HASH', obj, row?.ttl_expires_at ?? null);
      return { kind: 'integer', lines: [`(integer) ${next}`] };
    }

    case 'HGETALL': {
      if (args.length !== 1) throw new Error('ERR wrong number of arguments for HGETALL');
      const row = readKey(args[0]);
      if (!row) return { kind: 'array', lines: ['(empty array)'] };
      if (row.data_type !== 'HASH') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const obj = JSON.parse(row.value_json) as Record<string, string>;
      const entries = Object.entries(obj);
      const lines: string[] = [];
      let idx = 1;
      for (const [k, v] of entries) {
        lines.push(`${idx++}) "${k}"`);
        lines.push(`${idx++}) "${v}"`);
      }
      return { kind: 'array', lines: lines.length ? lines : ['(empty array)'] };
    }

    case 'LPUSH':
    case 'RPUSH': {
      if (args.length < 2) throw new Error(`ERR wrong number of arguments for ${cmd}`);
      const row = readKey(args[0]);
      let arr: string[] = [];
      if (row) {
        if (row.data_type !== 'LIST') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
        arr = JSON.parse(row.value_json) as string[];
      }
      for (const v of args.slice(1)) {
        if (cmd === 'LPUSH') arr.unshift(v);
        else arr.push(v);
      }
      if (arr.length > 200) arr = arr.slice(0, 200);
      writeKey(args[0], 'LIST', arr, row?.ttl_expires_at ?? null);
      return { kind: 'integer', lines: [`(integer) ${arr.length}`] };
    }

    case 'LPOP':
    case 'RPOP': {
      if (args.length !== 1) throw new Error(`ERR wrong number of arguments for ${cmd}`);
      const row = readKey(args[0]);
      if (!row) return { kind: 'nil', lines: ['(nil)'] };
      if (row.data_type !== 'LIST') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const arr = JSON.parse(row.value_json) as string[];
      if (arr.length === 0) return { kind: 'nil', lines: ['(nil)'] };
      const popped = cmd === 'LPOP' ? arr.shift() : arr.pop();
      writeKey(args[0], 'LIST', arr, row.ttl_expires_at);
      return { kind: 'bulk', lines: [`"${popped}"`] };
    }

    case 'LRANGE': {
      if (args.length !== 3) throw new Error('ERR wrong number of arguments for LRANGE');
      const row = readKey(args[0]);
      if (!row) return { kind: 'array', lines: ['(empty array)'] };
      if (row.data_type !== 'LIST') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const arr = JSON.parse(row.value_json) as string[];
      const start = Math.max(0, Number(args[1]));
      const rawStop = Number(args[2]);
      const stop = rawStop < 0 ? arr.length + rawStop : rawStop;
      const slice = arr.slice(start, stop + 1);
      return {
        kind: 'array',
        lines: slice.length ? slice.map((v, i) => `${i + 1}) "${v}"`) : ['(empty array)'],
      };
    }

    case 'LLEN': {
      if (args.length !== 1) throw new Error('ERR wrong number of arguments for LLEN');
      const row = readKey(args[0]);
      if (!row) return { kind: 'integer', lines: ['(integer) 0'] };
      if (row.data_type !== 'LIST') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const arr = JSON.parse(row.value_json) as string[];
      return { kind: 'integer', lines: [`(integer) ${arr.length}`] };
    }

    case 'SADD': {
      if (args.length < 2) throw new Error('ERR wrong number of arguments for SADD');
      const row = readKey(args[0]);
      const set = new Set<string>(row ? (JSON.parse(row.value_json) as string[]) : []);
      if (row && row.data_type !== 'SET') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      let added = 0;
      for (const m of args.slice(1)) {
        if (!set.has(m)) {
          set.add(m);
          added++;
        }
      }
      writeKey(args[0], 'SET', Array.from(set), row?.ttl_expires_at ?? null);
      return { kind: 'integer', lines: [`(integer) ${added}`] };
    }

    case 'SMEMBERS': {
      if (args.length !== 1) throw new Error('ERR wrong number of arguments for SMEMBERS');
      const row = readKey(args[0]);
      if (!row) return { kind: 'array', lines: ['(empty array)'] };
      if (row.data_type !== 'SET') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const arr = JSON.parse(row.value_json) as string[];
      return { kind: 'array', lines: arr.length ? arr.map((v, i) => `${i + 1}) "${v}"`) : ['(empty array)'] };
    }

    case 'SISMEMBER': {
      if (args.length !== 2) throw new Error('ERR wrong number of arguments for SISMEMBER');
      const row = readKey(args[0]);
      if (!row) return { kind: 'integer', lines: ['(integer) 0'] };
      if (row.data_type !== 'SET') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      const arr = JSON.parse(row.value_json) as string[];
      return { kind: 'integer', lines: [`(integer) ${arr.includes(args[1]) ? 1 : 0}`] };
    }

    case 'SCARD': {
      if (args.length !== 1) throw new Error('ERR wrong number of arguments for SCARD');
      const row = readKey(args[0]);
      if (!row) return { kind: 'integer', lines: ['(integer) 0'] };
      const arr = JSON.parse(row.value_json) as string[];
      return { kind: 'integer', lines: [`(integer) ${arr.length}`] };
    }

    case 'ZADD': {
      if (args.length < 3 || (args.length - 1) % 2 !== 0) {
        throw new Error('ERR wrong number of arguments for ZADD');
      }
      const row = readKey(args[0]);
      let items: Array<{ member: string; score: number }> = [];
      if (row) {
        if (row.data_type !== 'ZSET') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
        items = JSON.parse(row.value_json) as Array<{ member: string; score: number }>;
      }
      let added = 0;
      for (let i = 1; i < args.length; i += 2) {
        const score = Number(args[i]);
        const member = args[i + 1];
        if (!Number.isFinite(score)) throw new Error('ERR value is not a valid float');
        const existing = items.find((it) => it.member === member);
        if (existing) {
          existing.score = score;
        } else {
          items.push({ member, score });
          added++;
        }
      }
      items.sort((a, b) => b.score - a.score || a.member.localeCompare(b.member));
      writeKey(args[0], 'ZSET', items, row?.ttl_expires_at ?? null);
      return { kind: 'integer', lines: [`(integer) ${added}`] };
    }

    case 'ZINCRBY': {
      if (args.length !== 3) throw new Error('ERR wrong number of arguments for ZINCRBY');
      const delta = Number(args[1]);
      if (!Number.isFinite(delta)) throw new Error('ERR value is not a valid float');
      const member = args[2];
      const row = readKey(args[0]);
      let items: Array<{ member: string; score: number }> = row
        ? (JSON.parse(row.value_json) as Array<{ member: string; score: number }>)
        : [];
      const existing = items.find((it) => it.member === member);
      let nextScore = delta;
      if (existing) {
        existing.score += delta;
        nextScore = existing.score;
      } else {
        items.push({ member, score: nextScore });
      }
      items.sort((a, b) => b.score - a.score || a.member.localeCompare(b.member));
      writeKey(args[0], 'ZSET', items, row?.ttl_expires_at ?? null);
      return { kind: 'bulk', lines: [`"${nextScore}"`] };
    }

    case 'ZRANGE':
    case 'ZREVRANGE': {
      if (args.length < 3) throw new Error(`ERR wrong number of arguments for ${cmd}`);
      const row = readKey(args[0]);
      if (!row) return { kind: 'array', lines: ['(empty array)'] };
      if (row.data_type !== 'ZSET') throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
      let items = JSON.parse(row.value_json) as Array<{ member: string; score: number }>;
      items = [...items].sort((a, b) => (cmd === 'ZREVRANGE' ? b.score - a.score : a.score - b.score));
      const start = Math.max(0, Number(args[1]));
      const rawStop = Number(args[2]);
      const stop = rawStop < 0 ? items.length + rawStop : rawStop;
      const withScores = args[3]?.toUpperCase() === 'WITHSCORES';
      const slice = items.slice(start, stop + 1);
      const lines: string[] = [];
      let idx = 1;
      for (const item of slice) {
        lines.push(`${idx++}) "${item.member}"`);
        if (withScores) lines.push(`${idx++}) "${item.score}"`);
      }
      return { kind: 'array', lines: lines.length ? lines : ['(empty array)'] };
    }

    case 'ZSCORE': {
      if (args.length !== 2) throw new Error('ERR wrong number of arguments for ZSCORE');
      const row = readKey(args[0]);
      if (!row) return { kind: 'nil', lines: ['(nil)'] };
      const items = JSON.parse(row.value_json) as Array<{ member: string; score: number }>;
      const found = items.find((it) => it.member === args[1]);
      return found ? { kind: 'bulk', lines: [`"${found.score}"`] } : { kind: 'nil', lines: ['(nil)'] };
    }

    case 'CLUSTER': {
      const sub = (args[0] ?? '').toUpperCase();
      if (sub === 'KEYSLOT') {
        if (!args[1]) throw new Error('ERR wrong number of arguments for CLUSTER KEYSLOT');
        const computed = crc16Slot(args[1]);
        return { kind: 'integer', lines: [`(integer) ${computed}`] };
      }
      if (sub === 'SLOTS') {
        const masters = nodes.filter((n) => n.role === 'MASTER');
        const lines = masters.map((m, i) => {
          const rep = nodes.find((r) => r.role === 'REPLICA' && r.shardId === m.shardId);
          return `${i + 1}) [${m.slotStart}-${m.slotEnd}] -> ${m.host}:${m.port} (${m.id}) ${
            rep ? `| replica ${rep.host}:${rep.port}` : ''
          }`;
        });
        return { kind: 'array', lines };
      }
      if (sub === 'NODES') {
        const lines = nodes
          .filter((n) => n.role !== 'SENTINEL')
          .map(
            (n) =>
              `${n.id} ${n.host}:${n.port} ${n.role.toLowerCase()} ${n.status} ${
                n.role === 'MASTER' ? `${n.slotStart}-${n.slotEnd}` : n.masterId ?? '-'
              } offset=${n.replOffset}`,
          );
        return { kind: 'array', lines };
      }
      throw new Error('ERR Unknown CLUSTER subcommand. Try KEYSLOT, SLOTS, or NODES.');
    }

    case 'INFO': {
      const master = nodes.find((n) => n.id === targetMasterId) ?? nodes[0];
      const replicas = nodes.filter((n) => n.role === 'REPLICA' && n.shardId === master.shardId);
      const lines = [
        '# Replication',
        `role:${master.role.toLowerCase()}`,
        `node_id:${master.id}`,
        `connected_slaves:${replicas.length}`,
        `master_repl_offset:${master.replOffset}`,
        ...replicas.map(
          (r, idx) =>
            `slave${idx}:ip=${r.host},port=${r.port},state=${r.status.toLowerCase()},offset=${r.replOffset},lag=${r.lagMs}ms`,
        ),
      ];
      return { kind: 'bulk', lines };
    }

    case 'ROLE': {
      const master = nodes.find((n) => n.id === targetMasterId) ?? nodes[0];
      return {
        kind: 'array',
        lines: [`1) "${master.role.toLowerCase()}"`, `2) (integer) ${master.replOffset}`],
      };
    }

    case 'SENTINEL': {
      const sub = (args[0] ?? '').toUpperCase();
      const master = nodes.find((n) => n.role === 'MASTER' && n.shardId === 'shard-1') ?? nodes[0];
      const sentinels = nodes.filter((n) => n.role === 'SENTINEL');
      if (sub === 'MASTERS') {
        return {
          kind: 'array',
          lines: [
            `1) name: "mymaster" (${master.id})`,
            `2) ip: "${master.host}" port: ${master.port} status: ${master.status}`,
            `3) quorum: 2 of ${sentinels.length} sentinels`,
          ],
        };
      }
      if (sub === 'CKQUORUM') {
        const onlineCount = sentinels.filter((s) => s.status === 'ONLINE').length;
        return {
          kind: 'simple',
          lines: [`OK ${onlineCount} usable Sentinels. Quorum and failover authorization satisfied.`],
        };
      }
      if (sub === 'REPLICAS' || sub === 'SLAVES') {
        const reps = nodes.filter((n) => n.role === 'REPLICA' && n.shardId === master.shardId);
        return {
          kind: 'array',
          lines: reps.map((r, i) => `${i + 1}) ${r.name} ${r.host}:${r.port} status=${r.status} offset=${r.replOffset}`),
        };
      }
      if (sub === 'GET-MASTER-ADDR-BY-NAME') {
        return { kind: 'array', lines: [`1) "${master.host}"`, `2) "${master.port}"`] };
      }
      throw new Error('ERR Try SENTINEL MASTERS, SENTINEL CKQUORUM mymaster, or SENTINEL REPLICAS mymaster');
    }

    default:
      throw new Error(`ERR Unsupported command '${cmd}' in educational console`);
  }
}

function buildStages(
  cmd: string,
  keyName: string | null,
  slot: number | null,
  targetNode: ClusterNodeDto,
  replicaNode: ClusterNodeDto | null,
  latencyUs: number,
  lagMs: number,
): PipelineStage[] {
  const stages: PipelineStage[] = [
    {
      step: 1,
      label: 'RESP Parse',
      detail: `Tokenized ${cmd}${keyName ? ` (${keyName})` : ''}`,
      durationUs: Math.max(8, Math.round(latencyUs * 0.14)),
    },
    {
      step: 2,
      label: slot !== null ? 'CRC16 Slot' : 'Command Route',
      detail: slot !== null ? `CRC16(key) % 16384 = ${slot} -> ${targetNode.shardId}` : `Direct -> ${targetNode.name}`,
      durationUs: Math.max(12, Math.round(latencyUs * 0.18)),
    },
    {
      step: 3,
      label: 'Primary Commit',
      detail: `Committed on ${targetNode.name} (${targetNode.host}:${targetNode.port})`,
      durationUs: Math.max(20, Math.round(latencyUs * 0.48)),
    },
  ];

  if (replicaNode) {
    stages.push({
      step: 4,
      label: 'Replica Stream',
      detail: `Async offset synced to ${replicaNode.name} (+${lagMs}ms lag)`,
      durationUs: Math.max(10, Math.round(latencyUs * 0.2)),
    });
  }

  return stages;
}

function recordFailure(
  input: ExecuteCommandInput,
  cmd: string,
  keyName: string | null,
  slot: number | null,
  targetNodeId: string,
  replicaNodeId: string | null,
  message: string,
  startNs: bigint,
): ExecuteCommandOutcome {
  const endNs = process.hrtime.bigint();
  const latencyUs = Math.max(25, Number((endNs - startNs) / 1000n));
  const now = new Date().toISOString();
  const execution: CommandExecutionDto = {
    id: crypto.randomUUID(),
    actorType: input.actorType,
    actorName: input.actorName,
    topologyMode: input.mode,
    rawCommand: input.rawCommand.trim(),
    commandName: cmd,
    keyName,
    crc16Slot: slot,
    targetNodeId,
    replicaNodeId,
    status: 'ERR',
    resultText: message,
    replyKind: 'error',
    replyLines: [message],
    latencyUs,
    stages: [
      { step: 1, label: 'RESP Parse', detail: `Parsed ${cmd}`, durationUs: 10 },
      { step: 2, label: 'Rejected', detail: message, durationUs: Math.max(15, latencyUs - 10) },
    ],
    createdAt: now,
  };
  insertExecutionRow(execution);
  return { execution, completedLessonId: null };
}

function insertExecutionRow(exec: CommandExecutionDto): void {
  db.prepare(`
    INSERT INTO command_executions (
      id, actor_type, actor_name, topology_mode, raw_command, command_name, key_name,
      crc16_slot, target_node_id, replica_node_id, status, result_text, reply_kind,
      reply_lines_json, latency_us, stages_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    exec.id,
    exec.actorType,
    exec.actorName,
    exec.topologyMode,
    exec.rawCommand,
    exec.commandName,
    exec.keyName,
    exec.crc16Slot,
    exec.targetNodeId,
    exec.replicaNodeId,
    exec.status,
    exec.resultText,
    exec.replyKind,
    JSON.stringify(exec.replyLines),
    exec.latencyUs,
    JSON.stringify(exec.stages),
    exec.createdAt,
  );

  // Keep audit log bounded to latest 500 rows for snappy DB queries
  db.prepare(`
    DELETE FROM command_executions
    WHERE id IN (
      SELECT id FROM command_executions ORDER BY created_at DESC LIMIT -1 OFFSET 500
    )
  `).run();
}

export function triggerSentinelFailover(nodeId: string): FailoverEventDto {
  const nodes = getNodes();
  const target = nodes.find((n) => n.id === nodeId);
  if (!target) throw new Error('Node not found');
  if (target.role !== 'MASTER') throw new Error('Only a Master node can undergo Sentinel failover');

  const replica = nodes.find((n) => n.role === 'REPLICA' && n.shardId === target.shardId && n.status === 'ONLINE');
  const now = new Date().toISOString();

  if (!replica) {
    db.prepare("UPDATE cluster_nodes SET status = 'OFFLINE', updated_at = ? WHERE id = ?").run(now, target.id);
    const event: FailoverEventDto = {
      id: crypto.randomUUID(),
      shardId: target.shardId,
      oldMasterId: target.id,
      newMasterId: null,
      sentinelQuorum: '2/3 quorum reached (no healthy replica)',
      phase: 'CONFIRMED_ODOWN',
      summary: `${target.name} marked ODOWN; no online replica available to promote.`,
      createdAt: now,
    };
    saveFailoverEvent(event);
    return event;
  }

  // Promote replica -> MASTER and demote old master -> OFFLINE replica cleanly
  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE cluster_nodes
       SET role = 'MASTER', status = 'ONLINE', master_id = NULL, lag_ms = 0, updated_at = ?
       WHERE id = ?`,
    ).run(now, replica.id);

    db.prepare(
      `UPDATE cluster_nodes
       SET role = 'REPLICA', status = 'OFFLINE', master_id = ?, updated_at = ?
       WHERE id = ?`,
    ).run(replica.id, now, target.id);

    db.prepare(
      `UPDATE cluster_nodes SET master_id = ?, votes = votes + 1, updated_at = ? WHERE role = 'SENTINEL'`,
    ).run(replica.id, now);
  });
  tx();

  const event: FailoverEventDto = {
    id: crypto.randomUUID(),
    shardId: target.shardId,
    oldMasterId: target.id,
    newMasterId: replica.id,
    sentinelQuorum: '3/3 Sentinels voted ODOWN',
    phase: 'PROMOTED',
    summary: `Sentinel quorum promoted ${replica.name} to MASTER for ${target.shardId}; ${target.name} fenced OFFLINE.`,
    createdAt: now,
  };
  saveFailoverEvent(event);
  return event;
}

export function recoverNode(nodeId: string): FailoverEventDto {
  const nodes = getNodes();
  const target = nodes.find((n) => n.id === nodeId);
  if (!target) throw new Error('Node not found');

  const activeMaster = nodes.find((n) => n.role === 'MASTER' && n.shardId === target.shardId && n.id !== target.id);
  const now = new Date().toISOString();

  db.transaction(() => {
    if (activeMaster) {
      db.prepare(
        `UPDATE cluster_nodes
         SET role = 'REPLICA', status = 'ONLINE', master_id = ?, repl_offset = ?, lag_ms = 12, updated_at = ?
         WHERE id = ?`,
      ).run(activeMaster.id, activeMaster.replOffset, now, target.id);
    } else {
      db.prepare(
        `UPDATE cluster_nodes SET role = 'MASTER', status = 'ONLINE', master_id = NULL, lag_ms = 0, updated_at = ? WHERE id = ?`,
      ).run(now, target.id);
    }
  })();

  const event: FailoverEventDto = {
    id: crypto.randomUUID(),
    shardId: target.shardId,
    oldMasterId: activeMaster ? activeMaster.id : target.id,
    newMasterId: target.id,
    sentinelQuorum: 'Node rejoined topology',
    phase: 'RECOVERED',
    summary: `${target.name} recovered and resynced replication offset with ${activeMaster ? activeMaster.name : 'cluster'}.`,
    createdAt: now,
  };
  saveFailoverEvent(event);
  return event;
}

function saveFailoverEvent(ev: FailoverEventDto): void {
  db.prepare(`
    INSERT INTO failover_events (
      id, shard_id, old_master_id, new_master_id, sentinel_quorum, phase, summary, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(ev.id, ev.shardId, ev.oldMasterId, ev.newMasterId, ev.sentinelQuorum, ev.phase, ev.summary, ev.createdAt);
}
