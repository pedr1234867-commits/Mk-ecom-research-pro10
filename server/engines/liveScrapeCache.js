/**
 * LIVE SCRAPE CACHE (24 h) — shared by the Alibaba ScraperAPI fallback and the retail price fallback
 * ------------------------------------------------------------------------------------------
 * Purpose: every successful ScraperAPI scrape costs credits, so a keyword+page that already came
 * back live inside the last 24 hours must be served from cache instead of re-scraping.
 *
 * Storage (no schema changes, nothing new to migrate):
 *   1. process memory  — instant, survives warm serverless invocations
 *   2. the app store   — store.liveScrapeCache[scope][key], which is persisted to Supabase/Upstash
 *                        through the existing persist layer exactly like asinCache/amazonSearchCache
 *
 * Entries are pruned to MAX_ENTRIES_PER_SCOPE per scope and hard-expire after TTL_MS.
 */

import { readStore, writeStore } from '../db.js';

export const LIVE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (ScraperAPI scrapes)
export const LIVE_CACHE_TTL_7D_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (zero-quota results)
export const MAX_ENTRIES_PER_SCOPE = 80;

const memory = new Map(); // `${scope}::${key}` → { payload, cachedAt, provider, hits }

const normKey = (key) => String(key || '').trim().toLowerCase();

export function liveCacheKey(parts = []) {
  return parts
    .map((p) => String(p ?? '').trim().toLowerCase())
    .filter(Boolean)
    .join('|');
}

/**
 * @returns {{ hit: false } | { hit: true, payload: any, cachedAt: number, cachedAtIso: string, ageMs: number, provider: string, source: 'memory'|'store' }}
 */
export function getLiveCache(scope, key, { now = Date.now(), ttlMs = LIVE_CACHE_TTL_MS } = {}) {
  const k = normKey(key);
  if (!k) return { hit: false };
  const memKey = `${scope}::${k}`;

  const mem = memory.get(memKey);
  const memTtl = mem?.ttlMs || ttlMs;
  if (mem && now - mem.cachedAt < memTtl) {
    mem.hits = (mem.hits || 0) + 1;
    return { hit: true, payload: mem.payload, cachedAt: mem.cachedAt, cachedAtIso: new Date(mem.cachedAt).toISOString(), ageMs: now - mem.cachedAt, provider: mem.provider, source: 'memory' };
  }

  try {
    const store = readStore();
    const entry = store?.liveScrapeCache?.[scope]?.[k];
    const entryTtl = Number(entry?.ttlMs) || ttlMs;
    if (entry && Number(entry.cachedAt) && now - Number(entry.cachedAt) < entryTtl) {
      memory.set(memKey, { payload: entry.payload, cachedAt: Number(entry.cachedAt), provider: entry.provider, ttlMs: entryTtl, hits: (entry.hits || 0) + 1 });
      return {
        hit: true,
        payload: entry.payload,
        cachedAt: Number(entry.cachedAt),
        cachedAtIso: new Date(Number(entry.cachedAt)).toISOString(),
        ageMs: now - Number(entry.cachedAt),
        provider: entry.provider || 'ScraperAPI',
        source: 'store',
      };
    }
    if (entry) {
      // expired → drop it from the store so it can never be served stale
      delete store.liveScrapeCache[scope][k];
      writeStore(store);
    }
  } catch { /* store unavailable (tests / read-only fs) → memory only */ }

  return { hit: false };
}

export function setLiveCache(
  scope,
  key,
  payload,
  { now = Date.now(), provider = 'ScraperAPI', meta = null, ttlMs = LIVE_CACHE_TTL_MS } = {}
) {
  const k = normKey(key);
  if (!k || !payload) return { stored: false };
  const entry = { payload, cachedAt: now, provider, meta, ttlMs };
  memory.set(`${scope}::${k}`, { payload, cachedAt: now, provider, ttlMs, meta, hits: 0 });

  try {
    const store = readStore();
    store.liveScrapeCache = store.liveScrapeCache || {};
    store.liveScrapeCache[scope] = store.liveScrapeCache[scope] || {};
    store.liveScrapeCache[scope][k] = entry;

    // keep the scope bounded: newest MAX_ENTRIES first
    const keys = Object.keys(store.liveScrapeCache[scope]);
    if (keys.length > MAX_ENTRIES_PER_SCOPE) {
      keys
        .sort((a, b) => Number(store.liveScrapeCache[scope][a]?.cachedAt || 0) - Number(store.liveScrapeCache[scope][b]?.cachedAt || 0))
        .slice(0, keys.length - MAX_ENTRIES_PER_SCOPE)
        .forEach((stale) => delete store.liveScrapeCache[scope][stale]);
    }
    writeStore(store);
    return { stored: true };
  } catch {
    return { stored: false, memoryOnly: true };
  }
}

export function pruneLiveCache({ now = Date.now(), ttlMs = LIVE_CACHE_TTL_MS } = {}) {
  let dropped = 0;
  for (const [memKey, entry] of memory) {
    if (now - entry.cachedAt >= (entry.ttlMs || ttlMs)) {
      memory.delete(memKey);
      dropped += 1;
    }
  }
  try {
    const store = readStore();
    const all = store?.liveScrapeCache || {};
    for (const scope of Object.keys(all)) {
      for (const key of Object.keys(all[scope] || {})) {
        const entryTtl = Number(all[scope][key]?.ttlMs) || ttlMs;
        if (!Number(all[scope][key]?.cachedAt) || now - Number(all[scope][key].cachedAt) >= entryTtl) {
          delete all[scope][key];
          dropped += 1;
        }
      }
    }
    if (dropped) writeStore(store);
  } catch { /* ignore */ }
  return { dropped };
}

export function liveCacheStats({ now = Date.now(), ttlMs = LIVE_CACHE_TTL_MS } = {}) {
  const scopes = {};
  const bump = (scope, fresh) => {
    scopes[scope] = scopes[scope] || { fresh: 0, stale: 0 };
    scopes[scope][fresh ? 'fresh' : 'stale'] += 1;
  };
  for (const [memKey, entry] of memory) {
    bump(memKey.split('::')[0], now - entry.cachedAt < (entry.ttlMs || ttlMs));
  }
  try {
    const store = readStore();
    for (const scope of Object.keys(store?.liveScrapeCache || {})) {
      for (const key of Object.keys(store.liveScrapeCache[scope] || {})) {
        if (!memory.has(`${scope}::${key}`)) {
          const entryTtl = Number(store.liveScrapeCache[scope][key]?.ttlMs) || ttlMs;
          bump(scope, now - Number(store.liveScrapeCache[scope][key]?.cachedAt || 0) < entryTtl);
        }
      }
    }
  } catch { /* ignore */ }
  return { ttlHours: ttlMs / 3_600_000, ttl7dHours: LIVE_CACHE_TTL_7D_MS / 3_600_000, scopes, memoryEntries: memory.size };
}

export function clearLiveCache(scope = null) {
  if (scope) {
    for (const memKey of [...memory.keys()]) {
      if (memKey.startsWith(`${scope}::`)) memory.delete(memKey);
    }
  } else {
    memory.clear();
  }
  try {
    const store = readStore();
    if (!store?.liveScrapeCache) return { cleared: true };
    if (scope) delete store.liveScrapeCache[scope];
    else store.liveScrapeCache = {};
    writeStore(store);
  } catch { /* ignore */ }
  return { cleared: true };
}

/** Reset only the in-process mirror (used by tests so the store stays the source of truth). */
export function resetLiveCacheMemory() {
  memory.clear();
}
