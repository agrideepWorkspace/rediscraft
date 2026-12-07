# TicketFlow Redis Lab Guide

## Isolation & Safety Guarantees
- Dedicated `redis-lab` container separated from `redis-app` holds/cache.
- Every command is validated against a strict server-side enum allowlist: `SET`, `GET`, `INCR`, `DECR`, `EXPIRE`, `TTL`, `PTTL`, `EXISTS`, `DEL`, `HSET`, `HGETALL`, `LPUSH`, `LRANGE`, `SADD`, `SMEMBERS`, `INFO`, `SCAN`.
- Dangerous commands (`FLUSHALL`, `FLUSHDB`, `SHUTDOWN`, `DEBUG`, `MODULE`, `EVAL`, `CONFIG`, `KEYS`) are blocked server-side and recorded in `admin_audit_logs`.
- All keys are scoped to `lab:{sessionId}:*` with enforced max key/value byte limits and session TTLs.

## Eviction Experiments
1. Create an isolated session with a small memory cap (e.g., `4096` bytes).
2. Select an eviction policy (`allkeys-lru`, `allkeys-lfu`, `volatile-ttl`, or `noeviction`).
3. Run the **Fill Memory** recipe and inspect surviving keys, `evicted_keys`, and write errors under `noeviction`.
4. Note: Redis LRU/LFU eviction is approximate (sampled), not an exact deterministic queue.
