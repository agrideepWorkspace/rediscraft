import { db, getBots, getKeys, getNodes, getSettings, getStats } from './db';
import { executeRedisCommand } from './redisEngine';
import type { StreamMessage, TopologyMode } from '../types/redis';

type BroadcastFn = (msg: StreamMessage) => void;

const SKU_IDS = ['409', '512', '701', '884', '930'];
const PLAYERS = ['ada_lovelace', 'grace_hopper', 'linus_torvalds', 'barbara_liskov', 'margaret_hamilton', 'ken_thompson'];
const JOB_KINDS = ['resize', 'index', 'email', 'webhook', 'snapshot'];

let tickCounter = 0;

function pickCommandForBot(workloadType: string): { command: string; mode: TopologyMode } {
  tickCounter++;
  switch (workloadType) {
    case 'STRING_CACHE': {
      const sku = SKU_IDS[tickCounter % SKU_IDS.length];
      if (tickCounter % 3 === 0) {
        const price = (29 + (tickCounter % 7) * 8.5).toFixed(2);
        return {
          command: `SET cache:sku:${sku} "{\\"sku\\":\\"${sku}\\",\\"stock\\":${10 + (tickCounter % 25)},\\"price\\":${price}}" EX 300`,
          mode: 'CLUSTER',
        };
      }
      return { command: `GET cache:sku:${sku}`, mode: 'CLUSTER' };
    }

    case 'ZSET_RANKING': {
      const player = PLAYERS[tickCounter % PLAYERS.length];
      if (tickCounter % 4 === 0) {
        return { command: 'ZREVRANGE leaderboard:global 0 3 WITHSCORES', mode: 'CLUSTER' };
      }
      const delta = 5 + (tickCounter % 20);
      return { command: `ZINCRBY leaderboard:global ${delta} ${player}`, mode: 'CLUSTER' };
    }

    case 'LIST_QUEUE': {
      const kind = JOB_KINDS[tickCounter % JOB_KINDS.length];
      if (tickCounter % 2 === 0) {
        return { command: `LPUSH queue:jobs:ingest "job:${kind}:${100 + (tickCounter % 900)}"`, mode: 'REPLICA' };
      }
      return { command: 'LPOP queue:jobs:ingest', mode: 'REPLICA' };
    }

    case 'ATOMIC_COUNTER': {
      if (tickCounter % 4 === 0) {
        return { command: 'TTL ratelimit:edge:api', mode: 'CLUSTER' };
      }
      return { command: 'INCR ratelimit:edge:api', mode: 'CLUSTER' };
    }

    case 'HASH_METRICS': {
      if (tickCounter % 3 === 0) {
        return { command: 'HGETALL metrics:realtime', mode: 'SENTINEL' };
      }
      const field = tickCounter % 2 === 0 ? 'requests' : 'cache_hits';
      return { command: `HINCRBY metrics:realtime ${field} 1`, mode: 'SENTINEL' };
    }

    default:
      return { command: 'PING', mode: 'CLUSTER' };
  }
}

export function runSingleBotStep(botId: string, broadcast: BroadcastFn): boolean {
  const bots = getBots();
  const bot = bots.find((b) => b.id === botId);
  if (!bot) return false;

  const { command, mode } = pickCommandForBot(bot.workloadType);
  const outcome = executeRedisCommand({
    rawCommand: command,
    mode,
    actorType: 'BOT',
    actorName: bot.name,
  });

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE bot_workers SET total_ops = total_ops + 1, last_command = ?, last_run_at = ? WHERE id = ?',
  ).run(command, now, bot.id);

  const nodes = getNodes();
  const stats = getStats();
  broadcast({
    type: 'command:executed',
    payload: {
      execution: outcome.execution,
      nodes,
      stats,
      completedLessonId: null,
    },
  });

  broadcast({
    type: 'bots:changed',
    payload: {
      bots: getBots(),
      settings: getSettings(),
      stats,
    },
  });

  broadcast({
    type: 'keys:changed',
    payload: {
      keys: getKeys(),
      stats,
    },
  });

  return true;
}

export function startBotSwarmScheduler(broadcast: BroadcastFn): () => void {
  const lastRunMap = new Map<string, number>();

  const timer = setInterval(() => {
    const settings = getSettings();
    if (settings.botsPaused) return;

    const nowMs = Date.now();
    const bots = getBots();
    const speed = Math.max(0.25, Math.min(4, settings.globalBotSpeed));

    for (const bot of bots) {
      if (!bot.enabled) continue;
      const effectiveInterval = Math.max(900, Math.round(bot.intervalMs / speed));
      const lastMs = lastRunMap.get(bot.id) ?? 0;
      if (nowMs - lastMs >= effectiveInterval) {
        lastRunMap.set(bot.id, nowMs);
        runSingleBotStep(bot.id, broadcast);
        // Process at most 1 bot per scheduler tick so packet beams render distinctly
        break;
      }
    }
  }, 450);

  return () => clearInterval(timer);
}
