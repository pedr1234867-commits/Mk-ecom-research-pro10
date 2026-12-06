/**
 * Instant-startup catalogue cache (stale-while-revalidate).
 *
 * The first screenful of the catalogue, the counts and the daily pick are persisted to
 * localStorage on every successful load, so a returning visitor (or an installed PWA
 * opened from the home screen) paints real content immediately instead of waiting for
 * the network. `refreshAll()` then silently replaces it with fresh data.
 *
 * Only a small slice is cached (first 48 items) — enough for the first paint, the
 * dashboard cards and the free previews — so the payload stays well under a few hundred KB.
 */
import type { DailyWinningPick, EnrichedProduct } from '../types';

const CATALOG_KEY = 'ecom_catalog_cache_v2';
const META_KEY = 'ecom_meta_cache_v2';
const MAX_ITEMS = 48;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedCatalog {
  ts: number;
  items: EnrichedProduct[];
  totals: { total: number; amazon: number; shopify: number; tiktok?: number; ebay?: number };
  lockedCount: number;
  curatedCount: number;
  lockedPreviews: Array<Record<string, any>>;
  dailyPick: DailyWinningPick | null;
  liveFeedMeta: { storesSucceeded: number; storesTotal: number; updatedAt: string; liveCount: number } | null;
  vipActive: boolean;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readCachedCatalog(): CachedCatalog | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = safeParse<CachedCatalog>(localStorage.getItem(CATALOG_KEY));
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    if (!parsed.ts || Date.now() - parsed.ts > MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedCatalog(data: Omit<CachedCatalog, 'ts'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CachedCatalog = {
      ...data,
      items: (data.items || []).slice(0, MAX_ITEMS),
      ts: Date.now(),
    };
    localStorage.setItem(CATALOG_KEY, JSON.stringify(payload));
  } catch {
    // Quota exceeded / private mode — caching is a nicety, never a requirement.
  }
}

export function readCachedMeta<T>(): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = safeParse<{ ts: number; meta: T }>(localStorage.getItem(META_KEY));
    if (!parsed || !parsed.meta) return null;
    if (!parsed.ts || Date.now() - parsed.ts > MAX_AGE_MS) return null;
    return parsed.meta;
  } catch {
    return null;
  }
}

export function writeCachedMeta<T>(meta: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(META_KEY, JSON.stringify({ ts: Date.now(), meta }));
  } catch {
    /* ignore */
  }
}
