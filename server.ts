import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { WebSocketServer, type WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  db,
  getBots,
  getFullSnapshot,
  getKeys,
  getNodes,
  getSettings,
  getStats,
  initDatabase,
  purgeExpiredKeys,
  resolveShardForSlot,
  updateSetting,
} from './src/server/db';
import { executeRedisCommand, recoverNode, triggerSentinelFailover } from './src/server/redisEngine';
import { runSingleBotStep, startBotSwarmScheduler } from './src/server/botEngine';
import type { StreamMessage, TopologyMode } from './src/types/redis';

const ExecuteBodySchema = z.object({
  rawCommand: z.string().min(1).max(1024),
  mode: z.enum(['CLUSTER', 'SENTINEL', 'REPLICA']).default('CLUSTER'),
  forcedTargetNodeId: z.string().max(64).nullable().optional(),
});

const NodeActionSchema = z.object({
  nodeId: z.string().min(1).max(64),
});

const ReshardSchema = z.object({
  fromShard: z.enum(['shard-1', 'shard-2', 'shard-3']),
  toShard: z.enum(['shard-1', 'shard-2', 'shard-3']),
  slotCount: z.number().int().min(100).max(2500).default(500),
});

const SettingsPatchSchema = z.object({
  replicationLagMs: z.number().int().min(0).max(800).optional(),
  globalBotSpeed: z.number().min(0.25).max(4).optional(),
  readFromReplica: z.boolean().optional(),
  botsPaused: z.boolean().optional(),
});

const BotPatchSchema = z.object({
  enabled: z.boolean().optional(),
  intervalMs: z.number().int().min(900).max(15000).optional(),
});

async function start() {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '128kb' }));

  const clients = new Set<WebSocket>();
  const broadcast = (message: StreamMessage) => {
    const serialized = JSON.stringify(message);
    for (const ws of clients) {
      if (ws.readyState === ws.OPEN) {
        ws.send(serialized);
      }
    }
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', database: 'sqlite', stats: getStats() });
  });

  app.get('/api/studio/snapshot', (_req: Request, res: Response) => {
    res.json(getFullSnapshot());
  });

  app.post('/api/studio/execute', (req: Request, res: Response) => {
    const parsed = ExecuteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid command payload', details: parsed.error.flatten() });
      return;
    }

    const { rawCommand, mode, forcedTargetNodeId } = parsed.data;
    const outcome = executeRedisCommand({
      rawCommand,
      mode: mode as TopologyMode,
      actorType: 'USER',
      actorName: 'You (Studio)',
      forcedTargetNodeId: forcedTargetNodeId ?? null,
    });

    const nodes = getNodes();
    const stats = getStats();
    const keys = getKeys();

    broadcast({
      type: 'command:executed',
      payload: {
        execution: outcome.execution,
        nodes,
        stats,
        completedLessonId: outcome.completedLessonId,
      },
    });

    broadcast({
      type: 'keys:changed',
      payload: { keys, stats },
    });

    res.json({
      execution: outcome.execution,
      completedLessonId: outcome.completedLessonId,
      snapshot: getFullSnapshot(),
    });
  });

  app.post('/api/studio/topology/crash', (req: Request, res: Response) => {
    const parsed = NodeActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid nodeId' });
      return;
    }

    try {
      const failover = triggerSentinelFailover(parsed.data.nodeId);
      const nodes = getNodes();
      const stats = getStats();
      broadcast({
        type: 'topology:changed',
        payload: { nodes, failover, stats },
      });
      res.json({ failover, snapshot: getFullSnapshot() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failover failed' });
    }
  });

  app.post('/api/studio/topology/recover', (req: Request, res: Response) => {
    const parsed = NodeActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid nodeId' });
      return;
    }

    try {
      const failover = recoverNode(parsed.data.nodeId);
      const nodes = getNodes();
      const stats = getStats();
      broadcast({
        type: 'topology:changed',
        payload: { nodes, failover, stats },
      });
      res.json({ failover, snapshot: getFullSnapshot() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Recover failed' });
    }
  });

  app.post('/api/studio/topology/reshard', (req: Request, res: Response) => {
    const parsed = ReshardSchema.safeParse(req.body);
    if (!parsed.success || parsed.data.fromShard === parsed.data.toShard) {
      res.status(400).json({ error: 'Select two distinct shards for slot migration' });
      return;
    }

    const { fromShard, toShard, slotCount } = parsed.data;
    const nodes = getNodes();
    const fromMaster = nodes.find((n) => n.role === 'MASTER' && n.shardId === fromShard);
    const toMaster = nodes.find((n) => n.role === 'MASTER' && n.shardId === toShard);

    if (
      !fromMaster ||
      !toMaster ||
      fromMaster.slotStart === null ||
      fromMaster.slotEnd === null ||
      toMaster.slotStart === null ||
      toMaster.slotEnd === null
    ) {
      res.status(400).json({ error: 'Shards missing slot boundaries' });
      return;
    }

    const currentSpan = fromMaster.slotEnd - fromMaster.slotStart;
    if (currentSpan < slotCount + 400) {
      res.status(400).json({ error: 'Source shard cannot shed more slots cleanly' });
      return;
    }

    const now = new Date().toISOString();
    const newFromEnd = fromMaster.slotEnd - slotCount;
    const newToStart = Math.min(toMaster.slotStart, newFromEnd + 1);
    const newToEnd = Math.max(toMaster.slotEnd, newFromEnd + 1);

    db.transaction(() => {
      db.prepare('UPDATE cluster_nodes SET slot_end = ?, updated_at = ? WHERE shard_id = ?').run(
        newFromEnd,
        now,
        fromShard,
      );
      db.prepare('UPDATE cluster_nodes SET slot_start = ?, slot_end = ?, updated_at = ? WHERE shard_id = ?').run(
        newToStart,
        newToEnd,
        now,
        toShard,
      );

      const allKeys = db.prepare('SELECT key_name, slot FROM redis_keys').all() as Array<{
        key_name: string;
        slot: number;
      }>;
      const updateKeyShard = db.prepare('UPDATE redis_keys SET shard_id = ?, updated_at = ? WHERE key_name = ?');
      for (const k of allKeys) {
        updateKeyShard.run(resolveShardForSlot(k.slot), now, k.key_name);
      }
    })();

    const updatedNodes = getNodes();
    const stats = getStats();
    broadcast({ type: 'topology:changed', payload: { nodes: updatedNodes, stats } });
    broadcast({ type: 'keys:changed', payload: { keys: getKeys(), stats } });
    res.json({ snapshot: getFullSnapshot() });
  });

  app.patch('/api/studio/settings', (req: Request, res: Response) => {
    const parsed = SettingsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings update' });
      return;
    }

    const data = parsed.data;
    if (data.replicationLagMs !== undefined) {
      updateSetting('replication_lag_ms', String(data.replicationLagMs));
      db.prepare("UPDATE cluster_nodes SET lag_ms = ? WHERE role = 'REPLICA'").run(data.replicationLagMs);
    }
    if (data.globalBotSpeed !== undefined) {
      updateSetting('global_bot_speed', String(data.globalBotSpeed));
    }
    if (data.readFromReplica !== undefined) {
      updateSetting('read_from_replica', data.readFromReplica ? '1' : '0');
    }
    if (data.botsPaused !== undefined) {
      updateSetting('bots_paused', data.botsPaused ? '1' : '0');
    }

    const stats = getStats();
    broadcast({
      type: 'bots:changed',
      payload: { bots: getBots(), settings: getSettings(), stats },
    });
    broadcast({
      type: 'topology:changed',
      payload: { nodes: getNodes(), stats },
    });
    res.json({ snapshot: getFullSnapshot() });
  });

  app.patch('/api/studio/bots/:botId', (req: Request, res: Response) => {
    const parsed = BotPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bot update' });
      return;
    }

    const botId = String(req.params.botId);
    const existing = getBots().find((b) => b.id === botId);
    if (!existing) {
      res.status(404).json({ error: 'Bot worker not found' });
      return;
    }

    if (parsed.data.enabled !== undefined) {
      db.prepare('UPDATE bot_workers SET enabled = ? WHERE id = ?').run(parsed.data.enabled ? 1 : 0, botId);
    }
    if (parsed.data.intervalMs !== undefined) {
      db.prepare('UPDATE bot_workers SET interval_ms = ? WHERE id = ?').run(parsed.data.intervalMs, botId);
    }

    broadcast({
      type: 'bots:changed',
      payload: { bots: getBots(), settings: getSettings(), stats: getStats() },
    });
    res.json({ snapshot: getFullSnapshot() });
  });

  app.post('/api/studio/bots/burst', (_req: Request, res: Response) => {
    const activeBots = getBots().filter((b) => b.enabled);
    const targetBots = activeBots.length > 0 ? activeBots : getBots();
    let executed = 0;

    for (let i = 0; i < 6; i++) {
      const bot = targetBots[i % targetBots.length];
      if (bot && runSingleBotStep(bot.id, broadcast)) {
        executed++;
      }
    }

    res.json({ executed, snapshot: getFullSnapshot() });
  });

  app.delete('/api/studio/keys/:keyName', (req: Request, res: Response) => {
    const keyName = decodeURIComponent(String(req.params.keyName));
    db.prepare('DELETE FROM redis_keys WHERE key_name = ?').run(keyName);
    const stats = getStats();
    broadcast({ type: 'keys:changed', payload: { keys: getKeys(), stats } });
    res.json({ deleted: true, snapshot: getFullSnapshot() });
  });

  app.post('/api/studio/lessons/:lessonId/complete', (req: Request, res: Response) => {
    const lessonId = String(req.params.lessonId);
    db.prepare('UPDATE curriculum_lessons SET completed = 1 WHERE id = ?').run(lessonId);
    res.json({ snapshot: getFullSnapshot() });
  });

  app.post('/api/studio/lessons/reset', (_req: Request, res: Response) => {
    db.prepare('UPDATE curriculum_lessons SET completed = 0').run();
    res.json({ snapshot: getFullSnapshot() });
  });

  // Start real autonomous bot scheduler & TTL reaper
  const stopBots = startBotSwarmScheduler(broadcast);
  const ttlTimer = setInterval(() => {
    const removed = purgeExpiredKeys();
    if (removed > 0) {
      broadcast({ type: 'keys:changed', payload: { keys: getKeys(), stats: getStats() } });
    }
  }, 3000);

  // HTTP + WebSocket Server on Port 3000
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    if (req.url?.startsWith('/ws/stream')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: 'snapshot', payload: getFullSnapshot() } satisfies StreamMessage));

    ws.on('close', () => {
      clients.delete(ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) res.sendFile(indexFile);
      else res.status(404).send('Build output missing');
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RedisCraft Academy server listening on http://localhost:${PORT}`);
  });

  process.on('SIGTERM', () => {
    stopBots();
    clearInterval(ttlTimer);
    server.close();
  });
}

start();
