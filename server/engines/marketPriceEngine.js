/**
 * LIVE RETAIL MARKET PRICES — RapidAPI (Task 52)
 * ==========================================================================================
 * The Alibaba cards and the Calculate Profit modal need to know what the product actually sells
 * for on Amazon / eBay / Shopify-class DTC stores, not a static multiplier.
 *
 * Every provider below is a public RapidAPI marketplace feed queried with the same key that
 * powers the Alibaba sourcing module:
 *
 *   amazon   real-time-amazon-data.p.rapidapi.com        GET /search?query=&country=US&page=1
 *   dtc      real-time-product-search.p.rapidapi.com     GET /search?q=&country=us&language=en   (Google Shopping → Amazon/Walmart/eBay/Shopify stores)
 *   ebay     ebay-average-selling-price.p.rapidapi.com   GET /prod/search?keywords=
 *            ebay-data.p.rapidapi.com                    GET /search?query=
 *            real-time-ebay-data.p.rapidapi.com          GET /search?query=
 *
 * Nothing is invented: if no provider answers, the caller is told which HTTP status came back
 * (403 = not subscribed, 429 = quota, 404 = wrong path) and the UI keeps its EST label.
 */

import {
  HARDCODED_RAPIDAPI_KEY as HARDCODED_KEY,
  resolveRapidApiKeyChain,
  maskRapidApiKey,
} from '../config/rapidapiKey.js';
import { fetchRetailViaScraperApi } from './retailScraperFallback.js';
import { fetchRetailZeroQuota } from './zeroQuotaRetail.js';
import { getLiveCache, setLiveCache, liveCacheKey } from './liveScrapeCache.js';

/**
 * PRIMARY SERVER FALLBACK KEY (hardcoded, subscribed) — same credential and same order as the
 * Alibaba engine: Settings key → this key → process.env.RAPIDAPI_KEY. Only the masked form is
 * ever returned in API payloads.
 */
export const HARDCODED_RAPIDAPI_KEY = HARDCODED_KEY;

export const RETAIL_PROVIDERS = [
  {
    id: 'amazon',
    bucket: 'amazon',
    label: 'Real-Time Amazon Data',
    host: 'real-time-amazon-data.p.rapidapi.com',
    subscribeUrl: 'https://rapidapi.com/letscrape-6bRBa3QguO5/api/real-time-amazon-data/pricing',
    tries: [{ path: '/search', param: 'query' }],
  },
  {
    id: 'google-shopping',
    bucket: 'dtc',
    label: 'Real-Time Product Search (Google Shopping)',
    host: 'real-time-product-search.p.rapidapi.com',
    subscribeUrl: 'https://rapidapi.com/letscrape-6bRBa3QguO5/api/real-time-product-search/pricing',
    tries: [{ path: '/search', param: 'q' }],
  },
  {
    id: 'ebay-asp',
    bucket: 'ebay',
    label: 'eBay Average Selling Price',
    host: 'ebay-average-selling-price.p.rapidapi.com',
    subscribeUrl: 'https://rapidapi.com/trawl/api/ebay-average-selling-price/pricing',
    tries: [
      { path: '/prod/search', param: 'keywords' },
      { path: '/search', param: 'keywords' },
    ],
  },
  {
    id: 'ebay-data',
    bucket: 'ebay',
    label: 'eBay Data',
    host: 'ebay-data.p.rapidapi.com',
    subscribeUrl: 'https://rapidapi.com/PrinesX/api/ebay-data/pricing',
    tries: [{ path: '/search', param: 'query' }],
  },
  {
    id: 'real-time-ebay',
    bucket: 'ebay',
    label: 'Real-Time eBay Data',
    host: 'real-time-ebay-data.p.rapidapi.com',
    subscribeUrl: 'https://rapidapi.com/letscrape-6bRBa3QguO5/api/real-time-ebay-data/pricing',
    tries: [{ path: '/search', param: 'query' }],
  },
];

const MARKETPLACE_STORES = /amazon|walmart|ebay|target|best ?buy|etsy|aliexpress|alibaba|temu|wish|wayfair|home ?depot|costco/i;

/* ------------------------------------------------------------------------------------------ */
/*  query building                                                                             */
/* ------------------------------------------------------------------------------------------ */

const NOISE = new Set([
  'hot', 'sale', 'new', 'arrival', 'arrivals', 'best', 'selling', 'seller', 'wholesale', 'oem', 'odm',
  'custom', 'customized', 'factory', 'direct', 'high', 'quality', 'premium', 'brand', 'brands', 'top',
  'trending', 'fashion', 'cheap', 'promotional', 'promotion', 'free', 'shipping', 'sample', 'support',
  'logo', 'moq', 'pcs', 'piece', 'pieces', 'set', 'sets', 'the', 'and', 'for', 'with', 'from', 'your',
  'drop', 'dropshipping', 'stock', 'instock', 'ready', 'ship', 'shipping', 'worldwide', 'supplier',
  'manufacturer', 'china', 'chinese', '2024', '2025', '2026', 'hot-sale', 'b2b', 'bulk', 'cheapest',
]);

const UNIT_NOISE = /\b\d+\s*(ml|mm|cm|m|kg|g|lb|lbs|oz|w|v|mah|inch|in|pcs|pc|pair|pairs|pack|packs|lot|lots|set|sets)\b/gi;

/** "Hot Sale Fast Charge Magnetic Powerbank 5000mAh OEM" → "fast charge magnetic powerbank" */
export function coreKeywords(title, maxWords = 6) {
  const base = String(title || '')
    .toLowerCase()
    .replace(/[|/•·]+/g, ' ')
    .replace(UNIT_NOISE, ' ')
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = base.split(' ').filter((w) => w.length > 2 && !NOISE.has(w) && !/^\d+$/.test(w));
  const picked = words.slice(0, maxWords);
  return (picked.length ? picked : base.split(' ').slice(0, maxWords)).join(' ').trim();
}

export function retailerQueryFor(title) {
  return coreKeywords(title, 6);
}

/* ------------------------------------------------------------------------------------------ */
/*  parsing helpers (provider payloads differ, the numbers do not)                            */
/* ------------------------------------------------------------------------------------------ */

const num = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const cleaned = String(v).replace(/[^0-9.,-]/g, '').replace(/,(?=\d{3}\b)/g, '');
  const n = Number.parseFloat(cleaned.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

function pick(obj, paths) {
  for (const path of paths) {
    const parts = String(path).split('.');
    let cur = obj;
    let ok = true;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) cur = cur[part];
      else { ok = false; break; }
    }
    if (ok && cur !== null && cur !== undefined && cur !== '') return cur;
  }
  return null;
}

function findArray(json, depth = 0) {
  if (!json || depth > 4) return [];
  if (Array.isArray(json)) return json.filter((x) => x && typeof x === 'object');
  if (typeof json !== 'object') return [];
  const preferred = ['data.products', 'data.results', 'products', 'results', 'items', 'data'];
  const direct = pick(json, preferred);
  if (Array.isArray(direct) && direct.some((x) => x && typeof x === 'object')) {
    return direct.filter((x) => x && typeof x === 'object');
  }
  for (const value of Object.values(json)) {
    const found = findArray(value, depth + 1);
    if (found.length) return found;
  }
  return [];
}

/** One raw row → { title, price, rating, reviews, store, url } */
function normalizeOffer(row) {
  const price = num(
    pick(row, [
      'product_price', 'price', 'offer.price', 'sale_price', 'salePrice', 'current_price', 'price.value',
      'priceAmount', 'min_price', 'avg_price', 'average_price', 'averagePrice', 'average_sold_price',
      'product_minimum_offer_price', 'typical_price_range.0',
    ])
  );
  if (!price || price <= 0) return null;
  return {
    title: String(pick(row, ['product_title', 'title', 'name', 'product_name', 'item_title']) || '').slice(0, 160),
    price: Math.round(price * 100) / 100,
    rating: num(pick(row, ['product_star_rating', 'product_rating', 'rating', 'stars', 'review_score', 'seller_feedback_percentage'])),
    reviews: num(pick(row, ['product_num_ratings', 'product_num_reviews', 'reviews', 'review_count', 'ratings_total', 'num_ratings'])),
    store: String(pick(row, ['store_name', 'store', 'source', 'seller', 'merchant', 'vendor', 'product_store']) || '').trim(),
    url: pick(row, ['product_url', 'product_page_url', 'url', 'link', 'offer.link', 'itemUrl']) || null,
  };
}

const median = (list) => {
  const arr = list.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!arr.length) return null;
  const mid = Math.floor(arr.length / 2);
  return Math.round((arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2) * 100) / 100;
};
const average = (list) => {
  const arr = list.filter((n) => Number.isFinite(n));
  if (!arr.length) return null;
  return Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100;
};

function summarize(offers) {
  const prices = offers.map((o) => o.price).filter((p) => p > 0);
  if (!prices.length) return null;
  const ratings = offers.map((o) => o.rating).filter((r) => Number.isFinite(r) && r > 0 && r <= 5);
  const reviews = offers.map((o) => o.reviews).filter((r) => Number.isFinite(r) && r > 0);
  return {
    ok: true,
    count: prices.length,
    avg: average(prices),
    low: Math.round(Math.min(...prices) * 100) / 100,
    high: Math.round(Math.max(...prices) * 100) / 100,
    median: median(prices),
    rating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 100) / 100 : null,
    reviews: reviews.length ? Math.round(reviews.reduce((a, b) => a + b, 0)) : null,
    samples: offers.slice(0, 4),
  };
}

/* ------------------------------------------------------------------------------------------ */
/*  provider calls                                                                             */
/* ------------------------------------------------------------------------------------------ */

async function callRetailProvider(provider, attempt, { key, query, country, timeoutMs }) {
  const url = `https://${provider.host}${attempt.path}?${attempt.param}=${encodeURIComponent(query)}&country=${country.toLowerCase()}&page=1`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': provider.host, accept: 'application/json' },
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return {
      provider, attempt, url, status: res.status, ok: res.ok, json, text,
      message: json?.message || json?.error || (res.ok ? null : String(text).slice(0, 160) || null),
    };
  } catch (err) {
    return {
      provider, attempt, url, status: null, ok: false, json: null, text: '',
      message: err?.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : err?.message || 'network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------------------------------ */
/*  cache                                                                                      */
/* ------------------------------------------------------------------------------------------ */

const cache = new Map(); // `${query}|${country}` → { at, payload }
const CACHE_TTL_MS = 15 * 60 * 1000;

export function resetMarketPriceCache() {
  cache.clear();
  rapidRetailCooldownUntil = 0;
}

// After a full 401/403/429 sweep there is no point re-asking RapidAPI for 15 minutes: the
// ScraperAPI fallback takes over, which also protects the (tiny) retail quota.
let rapidRetailCooldownUntil = 0;
export const RAPID_RETAIL_COOLDOWN_MS = 15 * 60 * 1000;

/* ------------------------------------------------------------------------------------------ */
/*  public API                                                                                 */
/* ------------------------------------------------------------------------------------------ */

/**
 * Real retail prices for one product.
 * Returns { ok, query, benchmarks: { amazon, ebay, dtc }, marketMedianUsd, attempts, … }.
 */
export async function fetchMarketBenchmarks({
  title = '',
  query = '',
  country = 'US',
  timeoutMs = 12000,
  apiKeys = null,
  scraperApiKeys = null,
  buckets = ['amazon', 'ebay', 'dtc'],
} = {}) {
  const q = String(query || retailerQueryFor(title) || '').trim();
  const cc = String(country || 'US').toUpperCase().slice(0, 2);
  if (!q) {
    return { ok: false, reason: 'missing-query', message: 'No product keywords to look up', query: '', benchmarks: {}, attempts: [] };
  }

  const cacheKey = `${q}|${cc}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ...hit.payload, cached: true, cachedAt: new Date(hit.at).toISOString() };
  }

  const chain = resolveRapidApiKeyChain(apiKeys);
  const attempts = [];
  const benchmarks = {};
  const offersByBucket = { amazon: [], ebay: [], dtc: [] };
  const rapidCoolingDown = Date.now() < rapidRetailCooldownUntil;
  if (rapidCoolingDown) {
    attempts.push({
      key: maskRapidApiKey(chain[0]?.key || ''),
      keySource: chain[0]?.source || null,
      bucket: 'all',
      provider: 'rapidapi',
      host: 'rapidapi',
      path: '-',
      param: '-',
      url: '-',
      httpStatus: null,
      message: 'RapidAPI retail feeds are cooling down after a 401/403/429 sweep — using the ScraperAPI fallback',
    });
  }

  for (const { key: apiKey, source } of rapidCoolingDown ? [] : chain) {
    const keyMasked = maskRapidApiKey(apiKey);
    for (const provider of RETAIL_PROVIDERS) {
      if (!buckets.includes(provider.bucket)) continue;
      if (benchmarks[provider.bucket]?.ok) continue; // bucket already satisfied
      let succeeded = false;
      for (const attempt of provider.tries) {
        const r = await callRetailProvider(provider, attempt, { key: apiKey, query: q, country: cc, timeoutMs });
        attempts.push({
          key: keyMasked, keySource: source, bucket: provider.bucket, provider: provider.id,
          host: provider.host, path: attempt.path, param: attempt.param, url: r.url,
          httpStatus: r.status, message: r.message,
        });
        if (!r.ok || !r.json) continue;
        const offers = findArray(r.json).map(normalizeOffer).filter(Boolean);
        const summary = summarize(offers);
        if (!summary) continue;
        benchmarks[provider.bucket] = { ...summary, provider: provider.label, host: provider.host, httpStatus: r.status, keySource: source };
        offersByBucket[provider.bucket] = offers;
        succeeded = true;
        break;
      }
      // first working provider per bucket is enough; keep going for the other buckets
      void succeeded;
    }
    const allDone = buckets.every((b) => benchmarks[b]?.ok);
    if (allDone) break;
    // move to the next key only when this one was rejected everywhere
    const keyLevel = attempts
      .filter((a) => a.key === keyMasked)
      .every((a) => a.httpStatus === 401 || a.httpStatus === 403 || a.httpStatus === 429);
    if (!keyLevel) break;
  }

  const rapidKeyRejected = attempts.length > 0 && attempts.every((a) => a.httpStatus === 401 || a.httpStatus === 403 || a.httpStatus === 429);
  if (!rapidCoolingDown && rapidKeyRejected && Object.keys(benchmarks).length === 0) {
    rapidRetailCooldownUntil = Date.now() + RAPID_RETAIL_COOLDOWN_MS;
  }

  // ---------------------------------------------------------------------------------
  //  SCRAPERAPI FALLBACK — RapidAPI quota/ subscription failures (403 / 429) or missing
  //  buckets are filled with REAL marketplace pages scraped through the user's key,
  //  cached for 24 h so repeat lookups never burn credits.
  // ---------------------------------------------------------------------------------
  const missingBuckets = buckets.filter((b) => !benchmarks[b]?.ok);
  let scrapeFallback = { attempted: false, used: false, cacheHit: false, buckets: [], reason: null, attempts: [], keyMasked: null };
  let zeroQuotaRetail = null;
  if (missingBuckets.length) {
    const cacheKey = liveCacheKey([q, cc, missingBuckets.slice().sort().join('+')]);
    const cached = getLiveCache('retail', cacheKey);
    if (cached.hit && cached.payload?.benchmarks) {
      for (const [bucket, summary] of Object.entries(cached.payload.benchmarks)) {
        if (!benchmarks[bucket]?.ok && summary?.ok) benchmarks[bucket] = { ...summary, cached: true, cachedAt: cached.cachedAtIso };
      }
      scrapeFallback = {
        attempted: true,
        used: true,
        cacheHit: true,
        cachedAt: cached.cachedAtIso,
        buckets: Object.keys(cached.payload.benchmarks || {}),
        reason: null,
        attempts: [],
        keyMasked: cached.payload.keyMasked || null,
        cacheAgeMs: cached.ageMs,
      };
    } else {
      const scrape = await fetchRetailViaScraperApi({
        query: q,
        country: cc,
        // ScraperAPI credentials are a different key family than RapidAPI's — passed separately.
        apiKeys: scraperApiKeys || {},
        buckets: missingBuckets,
      });
      for (const [bucket, summary] of Object.entries(scrape.benchmarks || {})) {
        if (!benchmarks[bucket]?.ok && summary?.ok) benchmarks[bucket] = summary;
      }
      if (scrape.ok) {
        setLiveCache('retail', cacheKey, { benchmarks: scrape.benchmarks, keyMasked: scrape.keyMasked }, { provider: 'ScraperAPI · retail' });
      } else {
        // Last resort: real marketplace pages fetched with no key and no quota at all.
        const zero = await fetchRetailZeroQuota({ query: q, country: cc, buckets: missingBuckets });
        for (const [bucket, summary] of Object.entries(zero.benchmarks || {})) {
          if (!benchmarks[bucket]?.ok && summary?.ok) benchmarks[bucket] = summary;
        }
        if (zero.ok) {
          setLiveCache('retail', cacheKey, { benchmarks: zero.benchmarks, via: 'zero-quota' }, { provider: 'Zero-quota · retail' });
        }
        zeroQuotaRetail = {
          used: Boolean(zero.ok),
          buckets: Object.keys(zero.benchmarks || {}),
          reason: zero.reason,
          attempts: zero.attempts,
          quotaCost: 0,
        };
      }
      scrapeFallback = {
        attempted: true,
        used: Boolean(scrape.ok),
        cacheHit: false,
        buckets: Object.keys(scrape.benchmarks || {}),
        reason: scrape.reason,
        message: scrape.message || null,
        keyConfigured: scrape.keyConfigured,
        keyMasked: scrape.keyMasked,
        keySource: scrape.keySource,
        attempts: scrape.attempts,
        ms: scrape.ms,
        zeroQuota: zeroQuotaRetail,
      };
    }
  }

  const pool = [];
  for (const bucket of Object.keys(offersByBucket)) pool.push(...offersByBucket[bucket].map((o) => o.price));

  const liveBuckets = Object.entries(benchmarks).filter(([, v]) => v?.ok).map(([k]) => k);
  // Prefer the median of every scraped listing; when only summaries exist (ScraperAPI path) use the
  // median of the platform medians, which is the same cross-platform measure on fewer data points.
  const bucketMedians = liveBuckets.map((b) => benchmarks[b]?.median).filter((n) => Number.isFinite(n));
  const marketMedianUsd =
    median(pool) ?? (bucketMedians.length ? median(bucketMedians) : null) ?? benchmarks.amazon?.median ?? benchmarks.dtc?.median ?? benchmarks.ebay?.median ?? null;
  const marketLowUsd = pool.length
    ? Math.round(Math.min(...pool) * 100) / 100
    : liveBuckets.reduce((min, b) => (Number.isFinite(benchmarks[b]?.low) ? Math.min(min, benchmarks[b].low) : min), Number.POSITIVE_INFINITY);
  const marketHighUsd = pool.length
    ? Math.round(Math.max(...pool) * 100) / 100
    : liveBuckets.reduce((max, b) => (Number.isFinite(benchmarks[b]?.high) ? Math.max(max, benchmarks[b].high) : max), 0);
  const liveSources = liveBuckets;

  const payload = {
    ok: liveSources.length > 0,
    query: q,
    country: cc,
    benchmarks,
    marketMedianUsd,
    marketAvgUsd: average(pool) ?? average(liveBuckets.map((b) => benchmarks[b]?.avg)),
    marketLowUsd: Number.isFinite(marketLowUsd) ? marketLowUsd : null,
    marketHighUsd: marketHighUsd || null,
    offersSampled: pool.length || liveBuckets.reduce((n, b) => n + (benchmarks[b]?.count || 0), 0),
    liveSources,
    scrapeFallback,
    attempts,
    keysTried: chain.map((c) => maskRapidApiKey(c.key)),
    reason: liveSources.length
      ? null
      : scrapeFallback.reason && scrapeFallback.reason !== 'no-scraperapi-key'
      ? scrapeFallback.reason
      : scrapeFallback.reason === 'no-scraperapi-key' && attempts.some((a) => a.httpStatus === 403)
      ? 'rapidapi-403: not subscribed to a retail price provider · no-scraperapi-key configured'
      : attempts.some((a) => a.httpStatus === 403)
      ? 'rapidapi-403: not subscribed to a retail price provider'
      : attempts.some((a) => a.httpStatus === 429)
      ? 'rapidapi-429: rate limited — retry in a minute'
      : attempts.find((a) => a.message)?.message || 'no retail provider answered',
    providers: RETAIL_PROVIDERS.map(({ id, bucket, label, host, subscribeUrl }) => ({ id, bucket, label, host, subscribeUrl })),
    fetchedAt: new Date().toISOString(),
  };

  cache.set(cacheKey, { at: Date.now(), payload });
  return payload;
}

/** Which retail feeds are alive for this key (diagnostic, no product query needed). */
export async function probeRetailProviders({ title = 'work boots', country = 'US', timeoutMs = 12000, apiKeys = null } = {}) {
  const chain = resolveRapidApiKeyChain(apiKeys);
  const query = retailerQueryFor(title);
  // Walk the key chain until a provider stops answering 401/403/429 (a stored placeholder key
  // must never hide the working subscription behind it).
  async function probeOne(provider) {
    let last = null;
    for (const { key } of chain) {
      const r = await callRetailProvider(provider, provider.tries[0], { key, query, country, timeoutMs });
      last = { ...r, keyUsed: key };
      if (![401, 403, 429].includes(r.status)) break;
    }
    return last;
  }
  const results = await Promise.all(RETAIL_PROVIDERS.map(probeOne));
  const key = results.find((r) => r?.keyUsed)?.keyUsed || chain[0]?.key || '';
  return {
    keyConfigured: Boolean(key),
    keyMasked: maskRapidApiKey(key),
    query,
    checkedAt: new Date().toISOString(),
    providers: results.map((r, i) => {
      const provider = RETAIL_PROVIDERS[i];
      const offers = r.ok && r.json ? findArray(r.json).map(normalizeOffer).filter(Boolean) : [];
      return {
        id: provider.id,
        bucket: provider.bucket,
        label: provider.label,
        host: provider.host,
        subscribeUrl: provider.subscribeUrl,
        url: r.url,
        httpStatus: r.status,
        subscribed: r.status === 200,
        offers: offers.length,
        samplePrice: offers[0]?.price ?? null,
        message: r.message,
      };
    }),
  };
}
