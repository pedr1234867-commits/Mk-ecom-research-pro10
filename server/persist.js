/**
 * Remote persistence layer for serverless hosts (Vercel / Netlify).
 *
 * Serverless filesystems are read-only except /tmp, which is wiped on every cold start.
 * This module keeps the whole app store (users, watchlists, VIP sessions, cached products,
 * settings) in a remote database and rehydrates it on cold start — so nothing resets.
 *
 * Supported backends (first one configured wins):
 *   1. Supabase Postgres  → SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *   2. Upstash Redis REST → UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *
 * Zero dependencies — uses plain fetch against the REST APIs.
 */

const STORE_KEY = 'ecom:store';
const SUPABASE_TABLE = process.env.ECOM_STORE_TABLE || 'ecom_store';
const SINGLETON_ID = 'singleton';

export function remoteBackend() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return 'supabase';
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) return 'upstash';
  return null;
}

export function remoteStoreEnabled() {
  return remoteBackend() !== null;
}

function supabaseHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
}

function supabaseTableUrl(query = '') {
  const base = String(process.env.SUPABASE_URL).replace(/\/$/, '');
  return `${base}/rest/v1/${SUPABASE_TABLE}${query}`;
}

function upstashBase() {
  return String(process.env.UPSTASH_REDIS_REST_URL).replace(/\/$/, '');
}

function upstashHeaders() {
  return {
    Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
    'Content-Type': 'application/json',
  };
}

async function fetchWithTimeout(url, options = {}, ms = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Load the persisted snapshot (returns null when the database is still empty). */
export let remoteProblem = null;

export async function loadRemoteStore() {
  const backend = remoteBackend();
  try {
    if (backend === 'supabase') {
      const res = await fetchWithTimeout(
        supabaseTableUrl(`?id=eq.${SINGLETON_ID}&select=data`),
        { headers: supabaseHeaders() }
      );
      if (!res.ok) {
        console.log('[persist] supabase load failed', res.status, (await res.text().catch(() => '')).slice(0, 200));
        return null;
      }
      const text = await res.text();
      if (text.trim().startsWith('<')) {
        remoteProblem =
          'SUPABASE_URL is not a REST endpoint — it returned an HTML page. Set SUPABASE_URL to https://<project-ref>.supabase.co';
        console.log('[persist]', remoteProblem);
        return null;
      }
      const rows = JSON.parse(text);
      if (!Array.isArray(rows) || rows.length === 0) return null;
      return rows[0]?.data || null;
    }

    if (backend === 'upstash') {
      const res = await fetchWithTimeout(`${upstashBase()}/get/${STORE_KEY}`, { headers: upstashHeaders() });
      if (!res.ok) {
        console.log('[persist] upstash load failed', res.status);
        return null;
      }
      const payload = await res.json();
      if (!payload?.result) return null;
      return typeof payload.result === 'string' ? JSON.parse(payload.result) : payload.result;
    }
  } catch (err) {
    console.log('[persist] load error:', err?.message);
  }
  return null;
}

/** Persist the snapshot (fire-and-forget from writeStore). */
export async function saveRemoteStore(store) {
  const backend = remoteBackend();
  try {
    if (backend === 'supabase') {
      const res = await fetchWithTimeout(supabaseTableUrl(`?on_conflict=id`), {
        method: 'POST',
        headers: { ...supabaseHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{ id: SINGLETON_ID, data: store, updated_at: new Date().toISOString() }]),
      });
      const body = await res.text().catch(() => '');
      if (body.trim().startsWith('<')) {
        remoteProblem =
          'SUPABASE_URL is not a REST endpoint — the save returned an HTML page instead of JSON. Fix SUPABASE_URL (https://<project-ref>.supabase.co).';
        console.log('[persist]', remoteProblem);
        return false;
      }
      if (!res.ok) {
        remoteProblem = `Supabase rejected the save (HTTP ${res.status}).`;
        console.log('[persist] supabase save failed', res.status, body.slice(0, 200));
      }
      return res.ok;
    }

    if (backend === 'upstash') {
      const res = await fetchWithTimeout(`${upstashBase()}/set/${STORE_KEY}`, {
        method: 'POST',
        headers: upstashHeaders(),
        body: JSON.stringify(store),
      });
      if (!res.ok) console.log('[persist] upstash save failed', res.status);
      return res.ok;
    }
  } catch (err) {
    console.log('[persist] save error:', err?.message);
  }
  return false;
}

/**
 * Debounced writer — serverless functions often mutate the store several times per request.
 * We coalesce those into one write, and always flush before the request ends.
 */
let pendingStore = null;
let flushTimer = null;
const inFlight = [];

export function queueRemoteSave(store) {
  if (!remoteStoreEnabled()) return;
  pendingStore = store;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushNow();
  }, 400);
  if (flushTimer.unref) flushTimer.unref();
}

export function flushNow() {
  if (!pendingStore) return Promise.resolve();
  const snapshot = pendingStore;
  pendingStore = null;
  const p = saveRemoteStore(snapshot).catch(() => {});
  inFlight.push(p);
  p.finally(() => {
    const i = inFlight.indexOf(p);
    if (i >= 0) inFlight.splice(i, 1);
  });
  return p;
}

export async function waitForPendingWrites() {
  flushNow();
  await Promise.allSettled(inFlight);
}

/** Health info for /api/health (never exposes credentials). */
export function persistStatus() {
  let host = null;
  try {
    host = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).host : null;
  } catch {
    host = null;
  }
  return {
    backend: remoteBackend() || 'local-file',
    permanent: remoteStoreEnabled() && !remoteProblem,
    supabaseHost: host,
    problem: remoteProblem,
  };
}
