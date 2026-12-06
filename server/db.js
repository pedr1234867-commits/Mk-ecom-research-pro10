import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { REFERENCE_CATALOG } from '../api/_data/catalog.js';
import { SEED_PRODUCTS } from '../api/_data/seedCatalog.js';
import { loadRemoteStore, queueRemoteSave, remoteStoreEnabled, persistStatus, waitForPendingWrites } from './persist.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// On hosts with ephemeral filesystems (Render/Railway/Fly) point this at a mounted disk:
//   ECOM_DATA_DIR=/var/data
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY);
const DATA_DIR = process.env.ECOM_DATA_DIR
  ? path.resolve(process.env.ECOM_DATA_DIR)
  : IS_SERVERLESS
  ? '/tmp/ecom-data' // serverless filesystems are read-only except /tmp (ephemeral)
  : path.resolve(__dirname, '../data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export const ASIN_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const DEFAULT_STORE = {
  savedProducts: [],
  compareIds: [],
  asinCache: {},
  amazonSearchCache: {},
  // Permanently saved product changes with REAL user-entered inputs (supplier cost → real margin).
  productOverrides: {},
  cacheStats: {
    hits: 0,
    savedCredits: 0,
  },
  dailyUsage: {},
  users: [],
  userSavedProducts: {},
  customShopifyStores: [],
  ownerSessions: {},
  // Rich per-device Owner Mode sessions (session_id, device label, unlocked_at, last_seen).
  // The flat `ownerSessions` map above stays the fast lookup used on every request.
  ownerSessionRegistry: {},
  inviteCodes: [],
  vipPasses: {},
  settings: {
    defaultPlatform: 'amazon',
    defaultShippingMode: 'sea_ddp',
    defaultShopifyPlan: 'basic',
    defaultCurrency: 'USD',
    isQ4Peak: false,
    adminPin: 'Muhammd 3610',
    dailyLiveLimitPerUser: 3,
    saas: {
      lemonSqueezyCheckoutUrl: process.env.LEMON_SQUEEZY_CHECKOUT_URL || '',
      lemonSqueezyWebhookSecret: process.env.LEMON_SQUEEZY_WEBHOOK_SECRET || '',
      supabaseUrl: process.env.SUPABASE_URL || '',
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
    },
    apiKeys: {
      rapidApiKey: '',
      scraperApiKey: '',
      scraperApiKey2: '',
      scraperApiKey3: '',
      brightDataApiKey: '',
      rainforestApiKey: '',
      cjApiKey: '',
      keepaApiKey: '',
    },
  },
};

function seedStore() {
  const chom = REFERENCE_CATALOG.find((p) => p.id === 'amz-chomchom-B00BAGTNAQ') || REFERENCE_CATALOG[0];
  const bands = REFERENCE_CATALOG.find((p) => p.id === 'amz-fitsimplify-B01AVDVHTI') || REFERENCE_CATALOG[1];
  const apple = REFERENCE_CATALOG.find((p) => p.id === 'ref-apple-airpods-risk') || REFERENCE_CATALOG[2];
  const now = new Date().toISOString();

  // Auto-seed the database with the built-in curated catalog on first launch so that
  // an empty Supabase / cold serverless start still serves real products instantly
  // (zero API credits, no waiting on live scrapes).
  // Every first-class marketplace is seeded, not just Amazon: the store's search cache needs
  // TikTok Shop + eBay rows too, otherwise those tabs start empty on a cold start.
  const buildSeedCacheEntry = (platform) => {
    const rows = SEED_PRODUCTS.filter((p) => p.platform === platform);
    return rows.length
      ? {
          query: '__curated_seed__',
          platform,
          page: 1,
          items: rows,
          provider: 'Built-in curated seed',
          fetchedAt: now,
          cachedAt: now,
        }
      : null;
  };
  const amazonSearchCache = {};
  for (const platform of ['amazon', 'shopify', 'tiktok', 'ebay']) {
    const entry = buildSeedCacheEntry(platform);
    if (entry) amazonSearchCache[`seed_catalog_v1_${platform}`] = entry;
  }

  return {
    ...structuredClone(DEFAULT_STORE),
    amazonSearchCache,
    // Saved & Compare intentionally start EMPTY — nothing is pre-populated for a new user.
    savedProducts: [],
  };
}

const LEGACY_SEED_COMPARE = ['amz-chomchom-B00BAGTNAQ', 'amz-fitsimplify-B01AVDVHTI', 'ref-apple-airpods-risk'];
const LEGACY_SEED_SAVED = new Set(['amz-chomchom-B00BAGTNAQ', 'amz-fitsimplify-B01AVDVHTI', 'ref-apple-airpods-risk']);

/** Old builds pre-filled 3 dummy saved/compare items; clear them once so both counters start at 0. */
function migrateRemoveSeedDummies(parsed) {
  if (!parsed.settings || parsed.settings.removedSeedDummies) return;
  const compare = Array.isArray(parsed.compareIds) ? parsed.compareIds : [];
  if (compare.length && compare.every((id) => LEGACY_SEED_COMPARE.includes(id))) {
    parsed.compareIds = [];
  }
  const saved = Array.isArray(parsed.savedProducts) ? parsed.savedProducts : [];
  if (saved.length && saved.length <= 3 && saved.every((it) => LEGACY_SEED_SAVED.has(it?.id))) {
    parsed.savedProducts = [];
  }
  parsed.settings = { ...(parsed.settings || {}), removedSeedDummies: true };
}

function normalizeStore(parsed) {
  migrateRemoveSeedDummies(parsed);
  const refMap = new Map(REFERENCE_CATALOG.map((r) => [r.id, r]));
  const hydratedSaved = Array.isArray(parsed.savedProducts)
    ? parsed.savedProducts.map((item) => {
        const ref = refMap.get(item.id);
        if (!ref) return item;
        return {
          ...item,
          imageUrl: item.imageUrl || ref.imageUrl,
          bsr: item.bsr ?? ref.bsr,
          asin: item.asin || ref.asin,
        };
      })
    : [];
  return {
    savedProducts: hydratedSaved,
    compareIds: Array.isArray(parsed.compareIds) ? parsed.compareIds : [],
    asinCache: parsed.asinCache && typeof parsed.asinCache === 'object' ? parsed.asinCache : {},
    productOverrides:
      parsed.productOverrides && typeof parsed.productOverrides === 'object' ? parsed.productOverrides : {},
    amazonSearchCache:
      parsed.amazonSearchCache && typeof parsed.amazonSearchCache === 'object' ? parsed.amazonSearchCache : {},
    cacheStats: {
      hits: Number(parsed.cacheStats?.hits || 0),
      savedCredits: Number(parsed.cacheStats?.savedCredits || 0),
    },
    dailyUsage: parsed.dailyUsage && typeof parsed.dailyUsage === 'object' ? parsed.dailyUsage : {},
    users: Array.isArray(parsed.users) ? parsed.users : [],
    userSavedProducts:
      parsed.userSavedProducts && typeof parsed.userSavedProducts === 'object' ? parsed.userSavedProducts : {},
    customShopifyStores: Array.isArray(parsed.customShopifyStores) ? parsed.customShopifyStores : [],
    ownerSessions: parsed.ownerSessions && typeof parsed.ownerSessions === 'object' ? parsed.ownerSessions : {},
    ownerSessionRegistry:
      parsed.ownerSessionRegistry && typeof parsed.ownerSessionRegistry === 'object'
        ? parsed.ownerSessionRegistry
        : {},
    inviteCodes: Array.isArray(parsed.inviteCodes) ? parsed.inviteCodes : [],
    vipPasses: parsed.vipPasses && typeof parsed.vipPasses === 'object' ? parsed.vipPasses : {},
    settings: {
      ...DEFAULT_STORE.settings,
      ...(parsed.settings || {}),
      saas: {
        ...DEFAULT_STORE.settings.saas,
        ...(parsed.settings?.saas || {}),
      },
      apiKeys: {
        ...DEFAULT_STORE.settings.apiKeys,
        ...(parsed.settings?.apiKeys || {}),
      },
    },
  };
}

// ==================== REMOTE SNAPSHOT (Supabase / Upstash) ====================
// On a serverless cold start we rehydrate the whole store from the remote database
// BEFORE the first request is served, so users, watchlists, VIP sessions and the
// product cache are always present. Locally (no remote configured) we use the JSON file.
let remoteSnapshot = null;
let remoteHydrated = false;

/**
 * Rehydrate the store from Supabase/Upstash. Called once per app instance by an async
 * middleware (NOT via top-level await, which some serverless runtimes compile away).
 */
export async function hydrateRemoteStore() {
  if (!remoteStoreEnabled() || remoteHydrated) return;
  remoteHydrated = true;
  try {
    const loaded = await loadRemoteStore();
    if (loaded) {
      remoteSnapshot = loaded;
      console.log('[persist] store rehydrated from', persistStatus().backend);
    } else {
      console.log('[persist] remote store empty — will seed on first write');
    }
  } catch (err) {
    console.log('[persist] rehydrate failed:', err?.message);
  }
}

function ensureStore() {
  if (remoteStoreEnabled()) {
    if (!remoteSnapshot) {
      remoteSnapshot = seedStore();
      queueRemoteSave(remoteSnapshot);
    }
    return remoteSnapshot;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const seeded = seedStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seeded, null, 2), 'utf-8');
    return seeded;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    return normalizeStore(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function getPersistStatus() {
  return persistStatus();
}

/** Flush any queued remote writes (used by tests + graceful shutdown). */
export async function flushStoreWrites() {
  await waitForPendingWrites();
}

export function readStore() {
  return ensureStore();
}

export function writeStore(store) {
  if (remoteStoreEnabled()) {
    remoteSnapshot = store;
    queueRemoteSave(store);
    return store;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
  return store;
}

/**
 * 24-Hour Persistent ASIN Cache — saves free API quota!
 */
export function getCachedAsin(asin) {
  if (!asin) return null;
  const key = String(asin).toUpperCase().trim();
  const store = readStore();
  const entry = store.asinCache?.[key];
  if (!entry || !entry.cachedAt || !entry.data) return null;

  const ageMs = Date.now() - Number(entry.cachedAt);
  if (!entry.permanent && ageMs > ASIN_CACHE_TTL_MS) {
    // Expired (>24h) — only non-permanent entries expire. Real /dp verified data
    // (BSR, category, seller, ratings) is kept forever in the database.
    delete store.asinCache[key];
    writeStore(store);
    return null;
  }

  store.cacheStats.hits = (store.cacheStats.hits || 0) + 1;
  store.cacheStats.savedCredits = (store.cacheStats.savedCredits || 0) + 1;
  writeStore(store);

  const ageMinutes = Math.max(1, Math.round(ageMs / 60000));
  return {
    ...entry.data,
    cached: true,
    cacheAgeMinutes: ageMinutes,
    fetchedVia: `${entry.provider || 'Amazon API'} · 24h DB Cache (0 credits used)`,
    fetchNotice: `Served instantly from 24-hour local database cache (${ageMinutes} min ago) — 0 free API credits spent!`,
  };
}

export function setCachedAsin(asin, data, provider = 'Amazon API', options = {}) {
  if (!asin || !data) return;
  const key = String(asin).toUpperCase().trim();
  const store = readStore();
  store.asinCache = store.asinCache || {};
  const previous = store.asinCache[key];
  store.asinCache[key] = {
    cachedAt: Date.now(),
    provider,
    // permanent = real /dp page verified data — kept forever (never TTL-expired)
    permanent: Boolean(options.permanent) || Boolean(previous?.permanent),
    verifiedAt: options.permanent ? new Date().toISOString() : previous?.verifiedAt || null,
    data,
  };
  writeStore(store);
}

export function getAsinCacheSummary() {
  const store = readStore();
  const now = Date.now();
  const entries = Object.entries(store.asinCache || {}).filter(
    ([, v]) => v?.cachedAt && now - Number(v.cachedAt) <= ASIN_CACHE_TTL_MS
  );
  return {
    cachedAsinsCount: entries.length,
    cachedAsins: entries.map(([asin, v]) => ({
      asin,
      provider: v.provider || 'Amazon API',
      cachedAt: new Date(v.cachedAt).toISOString(),
      permanent: Boolean(v.permanent),
      verifiedAt: v.verifiedAt || null,
    })),
    hits: store.cacheStats?.hits || 0,
    savedCredits: store.cacheStats?.savedCredits || 0,
    ttlHours: 24,
  };
}

export function clearAsinCache() {
  const store = readStore();
  store.asinCache = {};
  store.amazonSearchCache = {};
  writeStore(store);
  return getAsinCacheSummary();
}

export function getCachedAmazonSearch(query, page = 1) {
  const key = `${String(query || '').trim().toLowerCase()}::p${page}`;
  if (!String(query || '').trim()) return null;
  const store = readStore();
  const entry = store.amazonSearchCache?.[key];
  if (!entry || !entry.cachedAt || !Array.isArray(entry.items)) return null;
  if (Date.now() - Number(entry.cachedAt) > ASIN_CACHE_TTL_MS) {
    delete store.amazonSearchCache[key];
    writeStore(store);
    return null;
  }
  store.cacheStats.hits = (store.cacheStats.hits || 0) + 1;
  store.cacheStats.savedCredits = (store.cacheStats.savedCredits || 0) + 1;
  writeStore(store);
  return {
    cached: true,
    query: entry.query,
    page: entry.page || page,
    provider: entry.provider,
    cachedAt: new Date(entry.cachedAt).toISOString(),
    items: entry.items,
  };
}

export function setCachedAmazonSearch(query, items, provider = 'Amazon ScraperAPI', page = 1) {
  const key = `${String(query || '').trim().toLowerCase()}::p${page}`;
  if (!String(query || '').trim() || !Array.isArray(items)) return;
  const store = readStore();
  store.amazonSearchCache = store.amazonSearchCache || {};
  store.amazonSearchCache[key] = {
    query: String(query).trim(),
    page,
    provider,
    cachedAt: Date.now(),
    items,
  };
  writeStore(store);
}

/**
 * Persist a product's REAL inputs permanently (supplier cost entered by the user → real margin,
 * or a verified /dp fetch). Nothing is invented; we store exactly what was provided.
 */
export function saveProductOverride(product) {
  if (!product || !product.id) return null;
  const store = readStore();
  store.productOverrides = store.productOverrides || {};
  const entries = store.productOverrides;
  entries[product.id] = {
    savedAt: new Date().toISOString(),
    data: product,
  };
  // keep the map bounded and predictable
  const keys = Object.keys(entries);
  if (keys.length > 600) {
    keys
      .sort((a, b) => String(entries[a].savedAt).localeCompare(String(entries[b].savedAt)))
      .slice(0, keys.length - 600)
      .forEach((k) => delete entries[k]);
  }
  writeStore(store);
  return { id: product.id, savedAt: entries[product.id].savedAt };
}

export function getAllProductOverrides() {
  const store = readStore();
  return Object.values(store.productOverrides || {})
    .map((entry) => entry?.data)
    .filter(Boolean);
}

/** Every permanently-verified /dp record, keyed by ASIN — used to override stale seed rows. */
export function getAllCachedAsinRecords() {
  const store = readStore();
  return Object.entries(store.asinCache || {})
    .filter(([, v]) => v?.data)
    .map(([asin, v]) => ({ asin, data: v.data, provider: v.provider || null, verifiedAt: v.verifiedAt || null, permanent: Boolean(v.permanent) }));
}

export function getAllCachedAmazonProducts() {
  const store = readStore();
  const map = new Map();
  // Keep all previously fetched Amazon products permanently available in the local database
  // (24h TTL only controls when a fresh API pull is allowed; old products are NEVER lost when credits hit 0!)
  for (const entry of Object.values(store.amazonSearchCache || {})) {
    if (!entry || !Array.isArray(entry.items)) continue;
    for (const item of entry.items) {
      if (item?.id) map.set(item.id, item);
    }
  }
  for (const entry of Object.values(store.asinCache || {})) {
    if (entry?.data?.asin) {
      const id = entry.data.id || `live-amz-${entry.data.asin}`;
      map.set(id, { ...entry.data, id });
    }
  }
  return Array.from(map.values());
}

/**
 * Local Database Fallback Search (0 API credits — NEVER fails even when all API keys are exhausted!)
 * Searches all permanently stored Amazon products + reference Amazon catalog.
 */
export function searchLocalAmazonDatabase(rawQuery = '') {
  const q = String(rawQuery || '').trim().toLowerCase();
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const map = new Map();

  for (const item of REFERENCE_CATALOG) {
    if (item.platform === 'amazon') map.set(item.id, item);
  }
  for (const item of getAllCachedAmazonProducts()) {
    if (item.platform === 'amazon') map.set(item.id, item);
  }

  const allLocal = Array.from(map.values());
  if (tokens.length === 0) return allLocal.slice(0, 24);

  const scored = allLocal
    .map((item) => {
      const hay = `${item.title || ''} ${item.brand || ''} ${item.asin || ''} ${item.category || ''} ${(item.tags || []).join(' ')}`.toLowerCase();
      let hits = 0;
      if (hay.includes(q)) hits += 5;
      for (const tok of tokens) {
        if (hay.includes(tok)) hits += 2;
      }
      return { item, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((x) => x.item);

  return scored.slice(0, 24);
}

export function verifyAdminPin(pin) {
  if (!pin) return false;
  const store = readStore();
  const configured = String(store.settings?.adminPin || 'Muhammd 3610').trim();
  const normalize = (s) => String(s).trim().toLowerCase().replace(/\s+/g, '');
  const inputNorm = normalize(pin);
  const configNorm = normalize(configured);
  if (inputNorm === configNorm) return true;
  // Also tolerate phone autocorrect spelling ("muhammad3610" for "muhammd3610")
  if (configNorm === 'muhammd3610' && inputNorm === 'muhammad3610') return true;
  return false;
}

export function getDailyQuotaStatus(clientKey = 'anon') {
  const store = readStore();
  const today = new Date().toISOString().slice(0, 10);
  const limit = Math.max(1, Number(store.settings?.dailyLiveLimitPerUser ?? 3));
  const usageKey = `${today}::${String(clientKey || 'anon').slice(0, 80)}`;
  const used = Number(store.dailyUsage?.[usageKey] || 0);
  return {
    date: today,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    exhausted: used >= limit,
  };
}

export function incrementDailyQuotaUsage(clientKey = 'anon') {
  const store = readStore();
  const today = new Date().toISOString().slice(0, 10);
  const usageKey = `${today}::${String(clientKey || 'anon').slice(0, 80)}`;
  store.dailyUsage = store.dailyUsage || {};

  // Prune old days so store.json stays compact
  for (const k of Object.keys(store.dailyUsage)) {
    if (!k.startsWith(`${today}::`)) delete store.dailyUsage[k];
  }

  store.dailyUsage[usageKey] = Number(store.dailyUsage[usageKey] || 0) + 1;
  writeStore(store);
  return getDailyQuotaStatus(clientKey);
}

// ==================== SAAS USER ACCOUNTS & PER-USER WATCHLIST ====================

export function findUserByEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return null;
  const store = readStore();
  return (store.users || []).find((u) => u.email.toLowerCase() === clean) || null;
}

export function findUserById(id) {
  if (!id) return null;
  const store = readStore();
  return (store.users || []).find((u) => u.id === id) || null;
}

/** Plans the app actually sells — anything else falls back to the public free tier. */
export const VALID_PLANS = ['free', 'pro', 'pro_plus', 'elite', 'friend'];
export function normalizePlan(plan) {
  const clean = String(plan || 'free').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const alias = clean === 'proplus' || clean === 'pro+' ? 'pro_plus' : clean;
  return VALID_PLANS.includes(alias) ? alias : 'free';
}

export function createUserAccount({ id, email, name, passwordHash, provider = 'email', plan = 'free' }) {
  const store = readStore();
  store.users = store.users || [];
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email already exists. Please log in instead.');
  }
  const user = {
    id,
    email: cleanEmail,
    name: String(name || cleanEmail.split('@')[0]).trim(),
    passwordHash: passwordHash || '',
    provider,
    plan: normalizePlan(plan),
    suspended: false,
    suspendedAt: null,
    searchesUsed: 0,
    createdAt: new Date().toISOString(),
    upgradedAt: normalizePlan(plan) === 'free' ? null : new Date().toISOString(),
  };
  store.users.push(user);
  store.userSavedProducts = store.userSavedProducts || {};
  store.userSavedProducts[user.id] = [];
  writeStore(store);
  return user;
}

export function setUserPlanByEmailOrId(identifier, plan) {
  const store = readStore();
  const clean = String(identifier || '').trim().toLowerCase();
  const target = (store.users || []).find(
    (u) => u.id === identifier || u.email.toLowerCase() === clean
  );
  if (!target) return null;
  // Paid tiers (pro_plus / elite / friend) are preserved instead of being coerced down to 'pro'.
  target.plan = normalizePlan(plan);
  target.upgradedAt = target.plan === 'free' ? null : new Date().toISOString();
  writeStore(store);
  return target;
}

export function getSavedProductsForUser(userId) {
  const store = readStore();
  if (userId) {
    return Array.isArray(store.userSavedProducts?.[userId]) ? store.userSavedProducts[userId] : [];
  }
  return Array.isArray(store.savedProducts) ? store.savedProducts : [];
}

export function setSavedProductsForUser(userId, list) {
  const store = readStore();
  if (userId) {
    store.userSavedProducts = store.userSavedProducts || {};
    store.userSavedProducts[userId] = list;
  } else {
    store.savedProducts = list;
  }
  writeStore(store);
  return list;
}



/* ==================== OWNER SESSION REGISTRY (per-device) ==================== */
/**
 * One entry per device that unlocked Owner Mode. `key` mirrors the legacy ownerSessions map
 * (cid:<clientId> / ip:<ip>) so both stay in sync, while the record itself carries everything the
 * owner needs to see and revoke: device label, IP, unlocked_at and last_seen.
 */
export function upsertOwnerSession(record) {
  const store = readStore();
  store.ownerSessionRegistry = store.ownerSessionRegistry || {};
  const now = Date.now();
  const existing = record.session_id ? store.ownerSessionRegistry[record.session_id] : null;
  const entry = {
    session_id: record.session_id,
    key: record.key || '',
    kind: record.kind || 'client',
    device_label: record.device_label || 'Unknown device',
    user_agent: String(record.user_agent || '').slice(0, 300),
    ip: record.ip || '',
    unlocked_at: existing?.unlocked_at || now,
    last_seen: now,
    expires_at: Number(record.expires_at) || now + 30 * 24 * 60 * 60 * 1000,
    revoked: false,
    revoked_at: null,
  };
  store.ownerSessionRegistry[entry.session_id] = entry;
  // keep the fast map in sync so existing request checks keep working
  store.ownerSessions = store.ownerSessions || {};
  if (entry.key) store.ownerSessions[entry.key] = entry.expires_at;
  // housekeeping — a year of sessions is plenty for one owner
  const ids = Object.keys(store.ownerSessionRegistry);
  if (ids.length > 200) {
    for (const id of ids.slice(0, ids.length - 200)) delete store.ownerSessionRegistry[id];
  }
  writeStore(store);
  return entry;
}

export function listOwnerSessions() {
  const store = readStore();
  return Object.values(store.ownerSessionRegistry || {}).sort((a, b) => Number(b.last_seen) - Number(a.last_seen));
}

export function touchOwnerSession(sessionId, { force = false } = {}) {
  if (!sessionId) return null;
  const store = readStore();
  const entry = store.ownerSessionRegistry?.[sessionId];
  if (!entry || entry.revoked) return null;
  const now = Date.now();
  if (!force && now - Number(entry.last_seen || 0) < 5 * 60 * 1000) return entry;
  entry.last_seen = now;
  store.ownerSessionRegistry[sessionId] = entry;
  writeStore(store);
  return entry;
}

/** Revoke one device. Returns the revoked record (or null when it never existed). */
export function revokeOwnerSession(sessionId) {
  const store = readStore();
  const entry = store.ownerSessionRegistry?.[sessionId];
  if (!entry) return null;
  entry.revoked = true;
  entry.revoked_at = Date.now();
  store.ownerSessionRegistry[sessionId] = entry;
  // killing the legacy key is what actually locks the device out on its next request
  if (entry.key && store.ownerSessions) delete store.ownerSessions[entry.key];
  writeStore(store);
  return entry;
}

/** Revoke every owner device except `keepSessionId` (or absolutely all when omitted). */
export function revokeAllOwnerSessions(keepSessionId = null) {
  const store = readStore();
  const registry = store.ownerSessionRegistry || {};
  const revoked = [];
  for (const [id, entry] of Object.entries(registry)) {
    if (keepSessionId && id === keepSessionId) continue;
    if (entry.revoked) continue;
    entry.revoked = true;
    entry.revoked_at = Date.now();
    registry[id] = entry;
    if (entry.key && store.ownerSessions) delete store.ownerSessions[entry.key];
    revoked.push(id);
  }
  store.ownerSessionRegistry = registry;
  if (!keepSessionId) store.ownerSessions = {};
  writeStore(store);
  return revoked;
}

/* ==================== USER SUSPENSION & SEARCH COUNTERS ==================== */
export function setUserSuspended(identifier, suspended) {
  const store = readStore();
  const clean = String(identifier || '').trim().toLowerCase();
  const target = (store.users || []).find((u) => u.id === identifier || u.email.toLowerCase() === clean);
  if (!target) return null;
  target.suspended = Boolean(suspended);
  target.suspendedAt = suspended ? new Date().toISOString() : null;
  writeStore(store);
  return target;
}

export function bumpUserSearchCount(userId) {
  if (!userId) return null;
  const store = readStore();
  const target = (store.users || []).find((u) => u.id === userId);
  if (!target) return null;
  target.searchesUsed = Number(target.searchesUsed || 0) + 1;
  target.lastSearchAt = new Date().toISOString();
  writeStore(store);
  return target;
}
