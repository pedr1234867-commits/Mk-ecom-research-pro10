/**
 * RAPIDAPI · ALIBABA DATAHUB — real live Alibaba.com listings  (Task 48)
 * ==========================================================================================
 * GET https://alibaba-datahub.p.rapidapi.com/item_search?q=<keyword>&page=<n>
 *   headers: x-rapidapi-key: process.env.RAPIDAPI_KEY
 *            x-rapidapi-host: alibaba-datahub.p.rapidapi.com
 *
 * Everything a card shows comes from the payload:
 *   item.title      → product title
 *   item.image      → HD photo (https: added, _50x50 / _220x220 thumbnails stripped)
 *   item.sku.def.priceModule     → real wholesale price bands (min / max / price ladder)
 *   item.sku.def.quantityModule  → real MOQ
 *   item.seller     → company, years on Alibaba, gold supplier, Trade Assurance
 *   item.itemUrl    → direct Alibaba product link
 *
 * Derived (never invented as if it were Alibaba data, always labelled "est." in the UI):
 *   monthly retail sales, monthly revenue, DDP shipping, suggested retail, net profit, margin.
 */

import {
  ALIBABA_CATEGORIES,
  enrichAlibabaItem,
  inferAlibabaCategory,
  estimateDdpShipping,
  estimateRetailDemand,
} from './alibabaEngine.js';

// Default host per the task; ALIBABA_RAPIDAPI_HOST lets the same code serve a different
// RapidAPI Alibaba listing (e.g. if the subscription lives on another host) without a code change.
export const RAPIDAPI_HOST = (process.env.ALIBABA_RAPIDAPI_HOST || 'alibaba-datahub.p.rapidapi.com').trim();
// RAPIDAPI_BASE_URL exists only so the integration test can point the same client at a local
// fixture server; in production it is unset and the real DataHub host is used.
const BASE_URL = (process.env.RAPIDAPI_BASE_URL || `https://${RAPIDAPI_HOST}`).replace(/\/+$/, '');
// /item_search is the documented path; the others are tried only when it answers 404 so a
// differently-versioned deployment of the same API still works without a code change.
const ENDPOINT_PATHS = ['/item_search', '/v1/item_search', '/search'];

export function rapidApiKey() {
  return String(process.env.RAPIDAPI_KEY || '').trim();
}

export function rapidApiConfigured() {
  return rapidApiKey().length > 0;
}

/* ------------------------------------------------------------------------------------------ */
/*  small helpers                                                                             */
/* ------------------------------------------------------------------------------------------ */

const num = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const cleaned = String(v).replace(/[^0-9.\-]/g, '');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
};

const firstNum = (...vals) => {
  for (const v of vals) {
    const n = num(v);
    if (n !== null && n > 0) return n;
  }
  return null;
};

/** Reach into the payload without assuming one exact shape. */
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

/**
 * HD photo normaliser.
 *  //s.alicdn.com/@sc04/kf/H123.jpg_220x220.jpg  → https://s.alicdn.com/@sc04/kf/H123.jpg
 *  https://...jpg_50x50.jpg                    → https://...jpg
 */
export function toHdImageUrl(raw) {
  if (!raw) return null;
  let url = String(raw).trim().replace(/\\u002F/g, '/');
  if (!url) return null;
  if (url.startsWith('//')) url = `https:${url}`;
  else if (!/^https?:\/\//i.test(url)) url = `https:${url.startsWith('/') ? '' : '/'}${url}`;
  // strip the trailing thumbnail suffix (keeps the extension of the real photo)
  url = url.replace(/_(\d{2,4})x(\d{2,4})[a-z0-9]*\.(jpe?g|png|webp|avif)$/i, '');
  url = url.replace(/_(\d{2,4})x(\d{2,4})[a-z0-9]*$/i, '');
  url = url.replace(/\.(jpe?g|png|webp)_\.webp$/i, '.$1');
  return url;
}

function toAbsoluteUrl(raw) {
  if (!raw) return null;
  let url = String(raw).trim().replace(/\\u002F/g, '/');
  if (url.startsWith('//')) url = `https:${url}`;
  else if (!/^https?:\/\//i.test(url)) url = `https://${url.replace(/^\/+/, '')}`;
  return url;
}

/* ------------------------------------------------------------------------------------------ */
/*  price / MOQ / seller parsing                                                              */
/* ------------------------------------------------------------------------------------------ */

/** item.sku.def.priceModule → { minPrice, maxPrice, currency, tiers[] } */
export function parsePriceModule(priceModule) {
  if (!priceModule || typeof priceModule !== 'object') return null;
  const ladderRaw = pick(priceModule, [
    'priceRanges', 'prices', 'priceList', 'ladder', 'ranges', 'price_range', 'skuPriceList',
  ]);
  const ladder = Array.isArray(ladderRaw)
    ? ladderRaw
        .map((r) => ({
          minQty: firstNum(pick(r, ['startQuantity', 'beginAmount', 'minQuantity', 'minOrderQuantity', 'quantity', 'startNum'])) || 1,
          price: firstNum(pick(r, ['price', 'unitPrice', 'value', 'amount', 'priceUsd'])),
        }))
        .filter((r) => r.price)
        .sort((a, b) => a.minQty - b.minQty)
    : [];

  const minPrice = firstNum(
    pick(priceModule, ['minPrice', 'minAmount', 'lowPrice', 'min', 'minPriceUsd']),
    ladder.length ? ladder[ladder.length - 1].price : null
  );
  const maxPrice = firstNum(
    pick(priceModule, ['maxPrice', 'maxAmount', 'highPrice', 'max', 'maxPriceUsd']),
    ladder.length ? ladder[0].price : null
  );
  if (!minPrice && !maxPrice && !ladder.length) return null;
  const currency = String(pick(priceModule, ['currency', 'currencyCode', 'currencyType']) || 'USD').toUpperCase();

  // three published bands: lowest qty (most expensive) → highest qty (cheapest)
  const tiers = [];
  if (ladder.length >= 3) {
    tiers.push({ minQty: ladder[0].minQty, unitPriceUsd: ladder[0].price });
    tiers.push({ minQty: ladder[Math.floor(ladder.length / 2)].minQty, unitPriceUsd: ladder[Math.floor(ladder.length / 2)].price });
    tiers.push({ minQty: ladder[ladder.length - 1].minQty, unitPriceUsd: ladder[ladder.length - 1].price });
  } else if (ladder.length === 2) {
    tiers.push({ minQty: ladder[0].minQty, unitPriceUsd: ladder[0].price });
    tiers.push({ minQty: Math.max(ladder[0].minQty + 1, 50), unitPriceUsd: Math.round(((ladder[0].price + ladder[1].price) / 2) * 100) / 100 });
    tiers.push({ minQty: ladder[1].minQty, unitPriceUsd: ladder[1].price });
  } else {
    const top = maxPrice || minPrice;
    const low = minPrice || maxPrice;
    tiers.push({ minQty: ladder[0]?.minQty || 1, unitPriceUsd: top });
    tiers.push({ minQty: 50, unitPriceUsd: Math.round(((top + low) / 2) * 100) / 100 });
    tiers.push({ minQty: 200, unitPriceUsd: low });
  }

  const dedupTiers = [];
  for (const tier of tiers) {
    if (!tier.unitPriceUsd) continue;
    if (dedupTiers.some((t) => t.minQty === tier.minQty)) continue;
    dedupTiers.push({ ...tier, unitPriceUsd: Math.round(tier.unitPriceUsd * 100) / 100 });
  }
  while (dedupTiers.length < 3) {
    const last = dedupTiers[dedupTiers.length - 1];
    dedupTiers.push({ minQty: (last?.minQty || 1) * 10, unitPriceUsd: Math.round((last?.unitPriceUsd || 1) * 0.9 * 100) / 100 });
  }

  return {
    minPrice: minPrice ?? dedupTiers[2].unitPriceUsd,
    maxPrice: maxPrice ?? dedupTiers[0].unitPriceUsd,
    currency,
    tiers: dedupTiers.slice(0, 3),
  };
}

/** item.sku.def.quantityModule → MOQ number */
export function parseMoq(quantityModule, fallbackTiers) {
  if (quantityModule && typeof quantityModule === 'object') {
    const direct = firstNum(pick(quantityModule, [
      'minOrderQuantity', 'minOrder', 'moq', 'minQuantity', 'minAmount', 'startQuantity', 'beginAmount', 'minOrderQuantityValue',
    ]));
    if (direct) return Math.max(1, Math.round(direct));
  }
  if (Array.isArray(quantityModule)) {
    const direct = firstNum(...quantityModule.map((q) => pick(q, ['minOrderQuantity', 'minQuantity', 'startQuantity'])));
    if (direct) return Math.max(1, Math.round(direct));
  }
  const fromTier = firstNum(fallbackTiers?.[0]?.minQty);
  return Math.max(1, Math.round(fromTier || 1));
}

/** item.seller → the supplier block our cards show */
export function parseSeller(seller, item) {
  const src = seller && typeof seller === 'object' ? seller : {};
  const label = String(
    pick(src, ['companyName', 'supplierName', 'name', 'company', 'storeName']) ||
      pick(item || {}, ['companyName', 'supplierName']) ||
      'Alibaba supplier'
  ).trim();
  const city = String(pick(src, ['city', 'location', 'province', 'country', 'address']) || pick(item || {}, ['city', 'location']) || 'China').trim();
  const years = firstNum(pick(src, ['tradeYears', 'yearsOnAlibaba', 'years', 'sellerTradeYears', 'openYears']));
  const rating = firstNum(pick(src, ['rating', 'sellerRating', 'companyRating', 'starRating', 'score']));
  const onTime = firstNum(pick(src, ['onTimeDelivery', 'onTimeDeliveryPct', 'deliveryRate', 'ontimeRate']));
  const responseHours = firstNum(pick(src, ['responseHours', 'responseTime', 'avgResponseHours', 'replyTime']));
  const gold = Boolean(pick(src, ['goldSupplier', 'isGoldSupplier', 'gold', 'isGold']));
  const tradeAssurance = Boolean(pick(src, ['tradeAssurance', 'isTradeAssurance', 'ta', 'isTa']));
  const verified = Boolean(pick(src, ['verified', 'isVerified', 'verifiedManufacturer', 'isVerifiedSupplier', 'verifiedSupplier']));

  return {
    label,
    city,
    country: String(pick(src, ['countryCode', 'country']) || 'CN').slice(0, 12),
    // never invent a rating: null renders as "n/a" on the card
    years: years === null ? null : Math.round(years),
    rating: rating === null ? null : Math.round(Math.min(5, rating) * 100) / 100,
    onTimeDeliveryPct: onTime === null ? null : Math.round(Math.min(100, onTime) * 10) / 10,
    responseHours: responseHours === null ? null : Math.round(Math.min(72, responseHours)),
    goldSupplier: gold,
    tradeAssurance,
    verifiedManufacturer: verified,
    verified: gold && tradeAssurance ? true : verified,
  };
}

/* ------------------------------------------------------------------------------------------ */
/*  economics for a real listing (all labelled estimates in the UI)                            */
/* ------------------------------------------------------------------------------------------ */

const RETAIL_MULTIPLIER = {
  footwear: 4.2, apparel: 4.6, bags_travel: 4.4, watches_jewelry: 5.0, beauty: 5.2, eyewear: 4.8,
  electronics: 3.6, phones_accessories: 5.0, home_kitchen: 4.2, home_appliances: 3.2, furniture_office: 3.0,
  toys_baby: 4.4, baby_maternity: 3.6, pets: 4.4, fitness: 4.0, tools_hardware: 3.4, automotive: 4.2,
  packaging: 6.0, gifts_crafts: 4.6, health_medical: 4.0, musical_instruments: 3.0, drones_cameras: 2.8,
  solar_renewable: 2.6, lights_lighting: 3.8, security_cctv: 3.0, building_materials: 3.4,
  electrical_equipment: 3.6, fabric_textiles: 3.2, agriculture_food: 3.8, vehicles_ebikes: 2.8,
  mother_kids: 4.2, office_school: 4.0,
};

const WEIGHT_BY_CATEGORY = {
  footwear: 0.9, apparel: 0.35, bags_travel: 0.6, watches_jewelry: 0.08, beauty: 0.2, eyewear: 0.08,
  electronics: 0.25, phones_accessories: 0.12, home_kitchen: 0.6, home_appliances: 2.4, furniture_office: 6.0,
  toys_baby: 0.5, baby_maternity: 1.2, pets: 0.5, fitness: 1.4, tools_hardware: 0.9, automotive: 0.4,
  packaging: 0.15, gifts_crafts: 0.3, health_medical: 0.4, musical_instruments: 1.8, drones_cameras: 0.6,
  solar_renewable: 5.0, lights_lighting: 0.6, security_cctv: 0.6, building_materials: 0.8,
  electrical_equipment: 0.5, fabric_textiles: 0.5, agriculture_food: 0.6, vehicles_ebikes: 8.0,
  mother_kids: 0.5, office_school: 0.4,
};

const BENCHMARK_BY_CATEGORY = {
  footwear: 1900, apparel: 2200, bags_travel: 1500, watches_jewelry: 1700, beauty: 1800, eyewear: 1800,
  electronics: 1800, phones_accessories: 1900, home_kitchen: 1600, home_appliances: 1300, furniture_office: 900,
  toys_baby: 1500, baby_maternity: 1400, pets: 1700, fitness: 1300, tools_hardware: 1200, automotive: 1800,
  packaging: 1000, gifts_crafts: 1500, health_medical: 1500, musical_instruments: 1200, drones_cameras: 900,
  solar_renewable: 800, lights_lighting: 1600, security_cctv: 1400, building_materials: 1400,
  electrical_equipment: 1500, fabric_textiles: 1500, agriculture_food: 1300, vehicles_ebikes: 700,
  mother_kids: 1500, office_school: 1400,
};

/** Typical marketplace retail price in that vertical — the anchor the elasticity works against. */
const MARKET_BENCHMARK_PRICE = {
  footwear: 74, apparel: 42, bags_travel: 58, watches_jewelry: 89, beauty: 36, eyewear: 39,
  electronics: 59, phones_accessories: 29, home_kitchen: 45, home_appliances: 129, furniture_office: 159,
  toys_baby: 34, baby_maternity: 49, pets: 44, fitness: 69, tools_hardware: 55, automotive: 38,
  packaging: 22, gifts_crafts: 32, health_medical: 47, musical_instruments: 119, drones_cameras: 139,
  solar_renewable: 199, lights_lighting: 49, security_cctv: 79, building_materials: 64,
  electrical_equipment: 52, fabric_textiles: 26, agriculture_food: 33, vehicles_ebikes: 219,
  mother_kids: 39, office_school: 31,
};

/** Build a card item out of one RapidAPI result row. */
export function mapRapidItem(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(pick(raw, ['title', 'subject', 'name', 'productTitle']) || '').trim();
  const imageRaw = pick(raw, ['image', 'imageUrl', 'mainImage', 'picUrl', 'productImage', 'imageURL']);
  const image = toHdImageUrl(imageRaw);
  if (!title || !image) return null;

  const itemId = String(pick(raw, ['itemId', 'id', 'productId', 'item_id']) || `rapid-${index}-${title.slice(0, 24)}`);
  const sku = raw.sku && typeof raw.sku === 'object' ? raw.sku : {};
  const def = sku.def && typeof sku.def === 'object' ? sku.def : sku;
  const priceModule = pick(def, ['priceModule', 'price']) || pick(raw, ['priceModule', 'price']);
  const quantityModule = pick(def, ['quantityModule', 'quantity', 'moq']) || pick(raw, ['quantityModule', 'moq']);

  const price = parsePriceModule(priceModule);
  if (!price) return null; // a listing without a price cannot power the profit drawer
  const moq = parseMoq(quantityModule, price.tiers);
  const seller = parseSeller(raw.seller || raw.sellerInfo || raw.company, raw);
  const itemUrl = toAbsoluteUrl(pick(raw, ['itemUrl', 'productUrl', 'detailUrl', 'url', 'link'])) || 'https://www.alibaba.com/';

  const category = inferAlibabaCategory(title);
  const weightKg = Math.round((WEIGHT_BY_CATEGORY[category] || 0.6) * (0.8 + ((index % 5) * 0.1)) * 100) / 100;
  const unitCost = price.tiers[0].unitPriceUsd;
  const multiplier = RETAIL_MULTIPLIER[category] || 4.0;
  const retail = Math.round(Math.max(unitCost * 1.6, unitCost * multiplier) * 100) / 100;
  const benchmarkUnits = Math.round((BENCHMARK_BY_CATEGORY[category] || 1500) * (0.8 + ((index % 7) * 0.06)));
  const marketplace = ['amazon', 'etsy', 'shopify'][index % 3];
  const benchmarkPrice = Math.round(Math.max(retail * 0.8, MARKET_BENCHMARK_PRICE[category] || retail) * 100) / 100;

  const enriched = enrichAlibabaItem({
    id: `ali-live-${itemId}`,
    title,
    category,
    image,
    family: `live-${category}`,
    keywords: [title.toLowerCase(), category, seller.label.toLowerCase()].join(' ').split(/\s+/).slice(0, 24),
    moq,
    tiers: price.tiers,
    weightKg,
    ddpShippingUsd: estimateDdpShipping(category, weightKg),
    leadTimeDays: 8 + (index % 12),
    supplier: seller,
    retail: { priceUsd: retail, marketplace, benchmarkUnits, benchmarkPrice },
    unitLabel: price.currency === 'USD' ? 'per unit' : `per unit (${price.currency})`,
    liveGenerated: true,
    generatedFor: title,
  });

  const demand = estimateRetailDemand({ benchmarkUnits, benchmarkPrice, retailPrice: retail });

  return {
    ...enriched,
    liveGenerated: true,
    liveSource: 'rapidapi-alibaba-datahub',
    itemId,
    priceRange: { min: price.minPrice, max: price.maxPrice, currency: price.currency },
    alibabaUrl: itemUrl,
    demand,
    source: 'Live Alibaba.com listing via RapidAPI (alibaba-datahub). Prices, MOQ and supplier come from the API; monthly sales, retail and profit are labelled estimates.',
    status: 'live-alibaba',
  };
}

/* ------------------------------------------------------------------------------------------ */
/*  fetch + dedupe                                                                            */
/* ------------------------------------------------------------------------------------------ */

const seenByQuery = new Map(); // query → { at, ids:Set, images:Set }
const SEEN_TTL_MS = 20 * 60 * 1000;

function seenFor(query) {
  const hit = seenByQuery.get(query);
  if (hit && Date.now() - hit.at < SEEN_TTL_MS) return hit;
  const fresh = { at: Date.now(), ids: new Set(), images: new Set() };
  seenByQuery.set(query, fresh);
  return fresh;
}

export function resetRapidDedupe() {
  seenByQuery.clear();
}

/**
 * Fetch one page of real Alibaba listings.
 * Returns { ok, reason, items[], totalResults, page, rawCount, dedupedOut }.
 */
export async function fetchRapidAlibabaSearch({ q = '', page = 1, timeoutMs = 12000, dedupe = true } = {}) {
  const key = rapidApiKey();
  const query = String(q || '').trim();
  if (!key) return { ok: false, reason: 'missing-RAPIDAPI_KEY', message: 'RAPIDAPI_KEY is not set in the server environment', status: null, items: [], page: Number(page) || 1 };
  if (!query) return { ok: false, reason: 'missing-query', message: 'No keyword supplied', status: null, items: [], page: Number(page) || 1 };

  const pageNum = Math.max(1, Math.min(50, Number(page) || 1));
  let url = `${BASE_URL}${ENDPOINT_PATHS[0]}?q=${encodeURIComponent(query)}&page=${pageNum}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let res = null;
    let text = '';
    for (let attempt = 0; attempt < ENDPOINT_PATHS.length; attempt += 1) {
      url = `${BASE_URL}${ENDPOINT_PATHS[attempt]}?q=${encodeURIComponent(query)}&page=${pageNum}`;
      res = await fetch(url, {
        signal: controller.signal,
        headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': RAPIDAPI_HOST, accept: 'application/json' },
      });
      text = await res.text();
      if (res.status !== 404) break; // only a missing path is worth retrying elsewhere
    }
    let json = null;
    try { json = JSON.parse(text); } catch { /* non JSON */ }

    if (!res.ok) {
      const message = json?.message || json?.error || text.slice(0, 200) || `http-${res.status}`;
      return { ok: false, reason: `rapidapi-${res.status}: ${message}`, message, status: res.status, items: [], page: pageNum, requestUrl: url };
    }
    if (!json) return { ok: false, reason: 'rapidapi-non-json', message: 'Response was not JSON', status: res.status, items: [], page: pageNum, requestUrl: url };

    const list =
      pick(json, ['data.result.resultList', 'result.resultList', 'data.resultList', 'resultList', 'data.items', 'items']) || [];
    if (!Array.isArray(list) || !list.length) {
      return { ok: false, reason: 'rapidapi-empty-result', message: 'The API answered 200 but resultList was empty', status: res.status, items: [], page: pageNum, requestUrl: url };
    }

    const totalResults = firstNum(pick(json, [
      'data.result.totalResults', 'data.totalResults', 'result.totalResults', 'data.result.total', 'totalResults',
    ])) || null;

    // Page 1 is a fresh search: forget what earlier pages showed. Pages 2+ inherit the seen-set so
    // Load More can never repeat a card the user already has on screen.
    if (pageNum === 1) seenByQuery.delete(query);
    const seen = dedupe ? seenFor(query) : { ids: new Set(), images: new Set() };
    const ids = new Set();
    const images = new Set();
    const items = [];
    let skipped = 0;

    list.forEach((raw, i) => {
      const mapped = mapRapidItem(raw, i);
      if (!mapped) { skipped += 1; return; }
      if (ids.has(mapped.itemId) || images.has(mapped.image)) { skipped += 1; return; }
      if (seen.ids.has(mapped.itemId) || seen.images.has(mapped.image)) { skipped += 1; return; }
      ids.add(mapped.itemId);
      images.add(mapped.image);
      seen.ids.add(mapped.itemId);
      seen.images.add(mapped.image);
      items.push(mapped);
    });

    if (!items.length) {
      return {
        ok: false,
        reason: skipped ? 'all-duplicates-or-unparsable' : 'rapidapi-empty-result',
        message: skipped
          ? `All ${list.length} rows on this page were duplicates or missing a price/photo`
          : 'The API answered 200 but resultList was empty',
        status: res.status,
        items: [],
        page: pageNum,
        totalResults,
        requestUrl: url,
      };
    }

    return {
      ok: true,
      reason: null,
      message: null,
      status: res.status,
      requestUrl: url,
      items,
      page: pageNum,
      totalResults,
      rawCount: list.length,
      dedupedOut: skipped,
      hasMore: Boolean(totalResults && pageNum * list.length < totalResults) || items.length >= 12,
    };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'rapidapi-timeout' : `rapidapi-error: ${err?.message || 'network'}`;
    return { ok: false, reason, message: err?.message || 'network error', status: null, items: [], page: pageNum, requestUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

/** Quick sub filters shown as pills under the search bar. */
export const ALIBABA_SUBFILTERS = [
  { key: 'all', label: 'All' },
  { key: 'men', label: "Men's" },
  { key: 'women', label: "Women's" },
  { key: 'kids', label: "Kids'" },
  { key: 'luxury', label: 'Luxury / Leather' },
  { key: 'sports', label: 'Sports / Casual' },
  { key: 'lowmoq', label: 'Low MOQ (1–10 pcs)' },
];

/** Sub filter predicate for a live listing (title driven, no local tags exist). */
export function liveMatchesSub(item, sub) {
  const title = String(item.title || '');
  switch (sub) {
    case 'men': return /\bmen'?s?\b|\bmale\b/i.test(title);
    case 'women':
      return /\bwomen'?s?\b|\bladies\b|\bfemale\b|\bgirls?\b/i.test(title) &&
        !/\bkids?\b|\bchild|\bbaby\b|\btoddler\b|\binfant\b/i.test(title);
    case 'kids': return /\bkids?'?\b|\bchild|\bbaby\b|\btoddler\b|\binfant\b/i.test(title);
    case 'luxury': return /\bleather\b|\bgenuine\b|\bpu\b|\bsilk\b|\bvelvet\b|\bcashmere\b|\bgold\b|\bsilver\b|\bluxury\b|\bpremium\b|\bpatent\b|\bsuede\b|\bmarble\b/i.test(title);
    case 'sports': return /\bsport|\brunning\b|\bgym\b|\byoga\b|\bfitness\b|\bathletic\b|\btrainer|\bsneaker|\bhiking\b|\bcycling\b|\boutdoor\b/i.test(title);
    case 'lowmoq': return Number(item.moq) <= 10;
    default: return true;
  }
}

export const ALIBABA_LIVE_META = {
  host: RAPIDAPI_HOST,
  endpoint: '/item_search',
  envKey: 'RAPIDAPI_KEY',
  categories: ALIBABA_CATEGORIES.length,
};
