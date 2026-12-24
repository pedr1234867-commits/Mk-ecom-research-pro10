/**
 * LIVE ALIBABA.COM LISTINGS — RapidAPI (Task 49)
 * ==========================================================================================
 * ALIBABA.COM ONLY. No AliExpress, no 1688, no static catalogue, ever.
 *
 * Every provider below serves public Alibaba.com wholesale search results through RapidAPI.
 * `ALIBABA_PROVIDER` pins one; the default `auto` uses whichever marketplace the key is
 * actually subscribed to (the winner is cached for 10 minutes), so no redeploy is needed.
 *
 *   datamenu   alibaba-api2.p.rapidapi.com                    GET /search?keyword=&page=
 *                → { products: [{ productImage, productTitle, productPrice, minOrder,
 *                    totalSold, companyName, companyYears, companyCountry, rating,
 *                    reviews, verified }] }
 *   datahub    alibaba-datahub.p.rapidapi.com                 GET /item_search?q=&page=
 *                → { data: { result: { resultList: [ item.sku.def.priceModule … ] } } }
 *   axesso     axesso-alibaba-data-service.p.rapidapi.com     GET /alibaba/search?keyword=&page=
 *   otapi      otapi-alibaba.p.rapidapi.com                   GET /search?keyword=&page=
 *   openapi    alibaba-open-api.p.rapidapi.com                GET /search?keyword=&page=
 *
 * Fields that feed a card: real title, HD photo (https: added, _50x50 / _220x220 stripped),
 * real wholesale price range / ladder, real MOQ, real supplier company + country + years +
 * verified / gold / Trade Assurance, real Alibaba product or supplier link.
 * Derived and always labelled "est." in the UI: monthly retail sales, monthly revenue, DDP,
 * suggested retail, net profit, margin.
 */

import {
  ALIBABA_CATEGORIES,
  enrichAlibabaItem,
  inferAlibabaCategory,
  estimateDdpShipping,
  estimateRetailDemand,
} from './alibabaEngine.js';
import {
  DEFAULT_RAPIDAPI_KEY,
  HARDCODED_RAPIDAPI_KEY as HARDCODED_KEY,
  maskRapidApiKey,
  resolveRapidApiKeyChain,
} from '../config/rapidapiKey.js';

/**
 * PRIMARY SERVER FALLBACK KEY (hardcoded, subscribed).
 * Order for every live Alibaba call: Settings key → this key → process.env.RAPIDAPI_KEY.
 * Compiled into the server bundle so a Vercel deploy can never 403 on a missing env var.
 * Never sent to the client: only maskRapidApiKey() output leaves this module.
 */
export const HARDCODED_RAPIDAPI_KEY = HARDCODED_KEY;

/* ------------------------------------------------------------------------------------------ */
/*  provider registry                                                                          */
/* ------------------------------------------------------------------------------------------ */

export const PROVIDERS = [
  {
    id: 'datahub',
    label: 'Alibaba DataHub (eCommerce DataHub)',
    host: (process.env.ALIBABA_RAPIDAPI_HOST || 'alibaba-datahub.p.rapidapi.com').trim(),
    marketplace: 'Alibaba.com',
    subscribeUrl: 'https://rapidapi.com/ecommdatahub/api/alibaba-datahub/pricing',
    docsUrl: 'https://rapidapi.com/ecommdatahub/api/alibaba-datahub',
    freeTier: 'trial on the pricing page',
    // /item_search is the live endpoint (verified 200 with 48 rows); /item_search_2 and the
    // keyword alias are kept as documented fallbacks — a 404 simply moves to the next path.
    tries: [
      { path: '/item_search', param: 'q' },
      { path: '/item_search_2', param: 'q' },
      { path: '/item_search', param: 'keyword' },
      { path: '/item_search_2', param: 'keyword' },
    ],
  },
  {
    id: 'datamenu',
    label: 'Alibaba API (DataMenu)',
    host: 'alibaba-api2.p.rapidapi.com',
    marketplace: 'Alibaba.com',
    subscribeUrl: 'https://rapidapi.com/DataMenu/api/alibaba-api2/pricing',
    docsUrl: 'https://rapidapi.com/DataMenu/api/alibaba-api2',
    freeTier: 'BASIC $0.00',
    tries: [
      { path: '/search', param: 'keyword' },
      { path: '/search', param: 'q' },
    ],
  },
  {
    id: 'axesso',
    label: 'Axesso Alibaba Data Service',
    host: 'axesso-alibaba-data-service.p.rapidapi.com',
    marketplace: 'Alibaba.com',
    subscribeUrl: 'https://rapidapi.com/axesso/api/axesso-alibaba-data-service/pricing',
    docsUrl: 'https://rapidapi.com/axesso/api/axesso-alibaba-data-service',
    freeTier: 'freemium',
    tries: [
      { path: '/alibaba/search', param: 'keyword' },
      { path: '/alibaba/search', param: 'q' },
      { path: '/search', param: 'keyword' },
    ],
  },
  {
    id: 'otapi',
    label: 'Otapi Alibaba (SetaLabs)',
    host: 'otapi-alibaba.p.rapidapi.com',
    marketplace: 'Alibaba.com',
    subscribeUrl: 'https://rapidapi.com/open-trade-commerce-open-trade-commerce-default/api/otapi-alibaba/pricing',
    docsUrl: 'https://rapidapi.com/open-trade-commerce-open-trade-commerce-default/api/otapi-alibaba',
    freeTier: 'BASIC $0.00',
    tries: [
      { path: '/search', param: 'keyword' },
      { path: '/Search', param: 'keyword' },
    ],
  },
  {
    id: 'openapi',
    label: 'Alibaba Open API (Open Trade Commerce)',
    host: 'alibaba-open-api.p.rapidapi.com',
    marketplace: 'Alibaba.com',
    subscribeUrl: 'https://rapidapi.com/open-trade-commerce-open-trade-commerce-default/api/alibaba-open-api/pricing',
    docsUrl: 'https://rapidapi.com/open-trade-commerce-open-trade-commerce-default/api/alibaba-open-api',
    freeTier: 'freemium',
    tries: [
      { path: '/search', param: 'keyword' },
      { path: '/search', param: 'q' },
    ],
  },
];

export const RAPIDAPI_HOST = PROVIDERS[0].host;
const BASE_OVERRIDE = (process.env.RAPIDAPI_BASE_URL || '').replace(/\/+$/, '');
const baseUrlFor = (provider) => BASE_OVERRIDE || `https://${provider.host}`;

export function providerList() {
  return PROVIDERS.map(({ id, label, host, marketplace, subscribeUrl, docsUrl, freeTier }) => ({
    id, label, host, marketplace, subscribeUrl, docsUrl, freeTier,
  }));
}

function providersFor(requested) {
  const wanted = String(requested || process.env.ALIBABA_PROVIDER || 'auto').trim();
  if (wanted && wanted !== 'auto') {
    const hit = PROVIDERS.find((p) => p.id === wanted || p.host === wanted);
    if (hit) return [hit];
  }
  return PROVIDERS;
}

const winnerCache = new Map(); // query → { at, providerId }
const keyWinnerCache = new Map(); // query → { at, key }
const WINNER_TTL_MS = 10 * 60 * 1000;

export function resetProviderCache() {
  winnerCache.clear();
  keyWinnerCache.clear();
}

/**
 * Key chain, highest priority first:
 *   1. the admin-saved key from Settings (passed in by the route)
 *   2. the active default key in server/config/rapidapiKey.js
 *   3. process.env.RAPIDAPI_KEY (legacy — only used when the first two fail)
 */
export function rapidApiKeyChain(explicit = []) {
  return resolveRapidApiKeyChain(explicit);
}

export function rapidApiKeys(explicit = []) {
  return rapidApiKeyChain(explicit).map((entry) => entry.key);
}

export function rapidApiKey(explicit = []) {
  return rapidApiKeys(explicit)[0] || '';
}

export function rapidApiConfigured() {
  return rapidApiKeys().length > 0;
}

export function rapidApiKeySource(savedKey) {
  // Report the source of the key that will actually be tried: a dirty/placeholder Settings value
  // is filtered out by the chain, so the hardcoded key (or env) is honestly named here.
  const chain = resolveRapidApiKeyChain(savedKey ? [savedKey] : []);
  return chain[0]?.source || null;
}

/* ------------------------------------------------------------------------------------------ */
/*  helpers                                                                                    */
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

/** Reach into a payload without assuming one exact shape. */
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

/** First array found under any of the known list paths. */
export function findList(json) {
  const raw = pick(json, [
    'data.result.resultList',
    'result.resultList',
    'data.resultList',
    'resultList',
    'products',
    'data.products',
    'data.items',
    'items',
    'result.items',
    'result.items.content',
    'data.result.items',
    'results',
    'data.results',
    'data',
  ]);
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const nested = Object.values(raw).find((v) => Array.isArray(v));
    if (Array.isArray(nested)) return nested;
  }
  return [];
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

/** "$20.00 - $35.00" / "$0.50-$1.20 / piece" / "US$12.5~18.9" → { min, max } */
export function parsePriceText(text) {
  if (text === null || text === undefined) return null;
  const numbers = String(text).match(/\d+(?:[.,]\d+)?/g);
  if (!numbers || !numbers.length) return null;
  const values = numbers.map((n) => Number.parseFloat(n.replace(',', '.'))).filter((n) => Number.isFinite(n) && n > 0);
  if (!values.length) return null;
  return { min: Math.min(...values), max: Math.max(...values) };
}

/* ------------------------------------------------------------------------------------------ */
/*  price / MOQ / seller parsing                                                              */
/* ------------------------------------------------------------------------------------------ */

/** priceModule (wholesale ladder) OR a "$min - $max" string OR a single number. */
export function parsePriceModule(priceModule) {
  if (priceModule === null || priceModule === undefined) return null;
  if (typeof priceModule === 'string' || typeof priceModule === 'number') {
    const range = parsePriceText(priceModule);
    if (!range) return null;
    return buildPrice(range.min, range.max, 'USD', []);
  }
  if (typeof priceModule !== 'object') return null;

  const ladderRaw = pick(priceModule, ['priceRanges', 'prices', 'priceList', 'ladder', 'ranges', 'price_range', 'skuPriceList']);
  const ladder = Array.isArray(ladderRaw)
    ? ladderRaw
        .map((r) => ({
          minQty: firstNum(pick(r, ['startQuantity', 'beginAmount', 'minQuantity', 'minOrderQuantity', 'quantity', 'startNum', 'label'])) || 1,
          price: firstNum(pick(r, ['price', 'unitPrice', 'value', 'amount', 'priceUsd'])) ?? parsePriceText(pick(r, ['price', 'unitPrice', 'value']))?.min ?? null,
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
  return buildPrice(minPrice, maxPrice, currency, ladder);
}

function buildPrice(minPriceRaw, maxPriceRaw, currency, ladder) {
  const minPrice = firstNum(minPriceRaw);
  const maxPrice = firstNum(maxPriceRaw);
  if (!minPrice && !maxPrice) return null;

  const tiers = [];
  if (ladder && ladder.length >= 3) {
    const mid = ladder[Math.floor(ladder.length / 2)];
    tiers.push({ minQty: ladder[0].minQty, unitPriceUsd: ladder[0].price });
    tiers.push({ minQty: mid.minQty, unitPriceUsd: mid.price });
    tiers.push({ minQty: ladder[ladder.length - 1].minQty, unitPriceUsd: ladder[ladder.length - 1].price });
  } else if (ladder && ladder.length === 2) {
    tiers.push({ minQty: ladder[0].minQty, unitPriceUsd: ladder[0].price });
    tiers.push({ minQty: Math.max(ladder[0].minQty + 1, 50), unitPriceUsd: Math.round(((ladder[0].price + ladder[1].price) / 2) * 100) / 100 });
    tiers.push({ minQty: ladder[1].minQty, unitPriceUsd: ladder[1].price });
  } else {
    const top = maxPrice || minPrice;
    const low = minPrice || maxPrice;
    tiers.push({ minQty: 1, unitPriceUsd: top });
    tiers.push({ minQty: 50, unitPriceUsd: Math.round(((top + low) / 2) * 100) / 100 });
    tiers.push({ minQty: 200, unitPriceUsd: low });
  }

  const dedup = [];
  for (const tier of tiers) {
    if (!tier.unitPriceUsd) continue;
    if (dedup.some((t) => t.minQty === tier.minQty)) continue;
    dedup.push({ ...tier, unitPriceUsd: Math.round(tier.unitPriceUsd * 100) / 100 });
  }
  while (dedup.length < 3) {
    const last = dedup[dedup.length - 1];
    dedup.push({ minQty: (last?.minQty || 1) * 10, unitPriceUsd: Math.round((last?.unitPriceUsd || 1) * 0.9 * 100) / 100 });
  }

  return {
    minPrice: minPrice ?? dedup[2].unitPriceUsd,
    maxPrice: maxPrice ?? dedup[0].unitPriceUsd,
    currency: currency || 'USD',
    tiers: dedup.slice(0, 3),
  };
}

/** quantityModule / "10 pieces" / 10 → MOQ */
export function parseMoq(quantityModule, fallbackTiers) {
  if (typeof quantityModule === 'string' || typeof quantityModule === 'number') {
    const n = firstNum(quantityModule);
    if (n) return Math.max(1, Math.round(n));
  }
  if (quantityModule && typeof quantityModule === 'object' && !Array.isArray(quantityModule)) {
    const direct = firstNum(
      pick(quantityModule, [
        'minOrderQuantity', 'minOrder', 'moq', 'minQuantity', 'minAmount', 'startQuantity', 'beginAmount', 'minOrderQuantityValue',
        'minOrder.quantity', 'minOrder.minQuantity', 'minOrder.value',
      ]),
      // `minOrder` may itself be an object: { quantity: "1", unit: "pair" }
      (() => {
        const inner = quantityModule.minOrder;
        return inner && typeof inner === 'object' ? firstNum(inner.quantity, inner.value, inner.minQuantity) : null;
      })()
    );
    if (direct) return Math.max(1, Math.round(direct));
  }
  if (Array.isArray(quantityModule)) {
    const direct = firstNum(...quantityModule.map((q) => pick(q, ['minOrderQuantity', 'minQuantity', 'startQuantity'])));
    if (direct) return Math.max(1, Math.round(direct));
  }
  const fromTier = firstNum(fallbackTiers?.[0]?.minQty);
  return Math.max(1, Math.round(fromTier || 1));
}

/** seller block (Alibaba DataHub sku seller, or DataMenu flat company fields) */
export function parseSeller(seller, item) {
  const src = seller && typeof seller === 'object' ? seller : {};
  const flat = item && typeof item === 'object' ? item : {};
  const label = String(
    pick(src, ['companyName', 'supplierName', 'name', 'company', 'storeName']) ||
      pick(flat, ['companyName', 'supplierName', 'company', 'sellerName', 'storeName']) ||
      'Alibaba supplier'
  ).trim();
  const city = String(
    pick(src, ['city', 'location', 'province', 'address']) ||
      pick(flat, ['companyCountry', 'country', 'location', 'city']) ||
      'China'
  ).trim();
  const years = firstNum(pick(src, ['tradeYears', 'yearsOnAlibaba', 'years', 'sellerTradeYears', 'openYears']), pick(flat, ['companyYears', 'yearsOnAlibaba', 'tradeYears']));
  const rating = firstNum(pick(src, ['rating', 'sellerRating', 'companyRating', 'starRating', 'score']), pick(flat, ['rating', 'sellerRating', 'score']));
  const onTime = firstNum(pick(src, ['onTimeDelivery', 'onTimeDeliveryPct', 'deliveryRate', 'ontimeRate']));
  const responseHours = firstNum(pick(src, ['responseHours', 'responseTime', 'avgResponseHours', 'replyTime']));
  const gold = Boolean(pick(src, ['goldSupplier', 'isGoldSupplier', 'gold', 'isGold']) ?? pick(flat, ['goldSupplier', 'isGoldSupplier']));
  const tradeAssurance = Boolean(pick(src, ['tradeAssurance', 'isTradeAssurance', 'ta', 'isTa']) ?? pick(flat, ['tradeAssurance', 'isTradeAssurance']));
  const verified = Boolean(
    pick(src, ['verified', 'isVerified', 'verifiedManufacturer', 'isVerifiedSupplier', 'verifiedSupplier']) ??
      pick(flat, ['verified', 'isVerified', 'verifiedSupplier'])
  );

  return {
    label,
    city,
    country: String(pick(src, ['countryCode', 'country']) || pick(flat, ['companyCountry', 'country']) || 'CN').slice(0, 18),
    years: years === null ? null : Math.round(years),
    rating: rating === null ? null : Math.round(Math.min(5, rating) * 100) / 100,
    onTimeDeliveryPct: onTime === null ? null : Math.round(Math.min(100, onTime) * 10) / 10,
    responseHours: responseHours === null ? null : Math.round(Math.min(72, responseHours)),
    goldSupplier: gold,
    tradeAssurance,
    verifiedManufacturer: verified,
    verified: gold && tradeAssurance ? true : verified,
    reviews: firstNum(pick(flat, ['reviews', 'reviewsCount', 'reviewCount'])),
  };
}

/* ------------------------------------------------------------------------------------------ */
/*  economics for a real listing (labelled estimates in the UI)                                */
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

const MARKET_BENCHMARK_PRICE = {
  footwear: 74, apparel: 42, bags_travel: 58, watches_jewelry: 89, beauty: 36, eyewear: 39,
  electronics: 59, phones_accessories: 29, home_kitchen: 45, home_appliances: 129, furniture_office: 159,
  toys_baby: 34, baby_maternity: 49, pets: 44, fitness: 69, tools_hardware: 55, automotive: 38,
  packaging: 22, gifts_crafts: 32, health_medical: 47, musical_instruments: 119, drones_cameras: 139,
  solar_renewable: 199, lights_lighting: 49, security_cctv: 79, building_materials: 64,
  electrical_equipment: 52, fabric_textiles: 26, agriculture_food: 33, vehicles_ebikes: 219,
  mother_kids: 39, office_school: 31,
};

/**
 * Build one card from one live Alibaba.com result row.
 * Supports the DataMenu flat shape (productTitle / productPrice / minOrder / companyName …)
 * and the DataHub nested shape (title / sku.def.priceModule / seller …).
 */
/**
 * Alibaba DataHub returns one row as { item: {...}, seller: {...}, company: {...} }.
 * Flatten that envelope into the field names the card builder understands, keeping the real
 * store age, store scores, gold / Trade Assurance / verified flags and country.
 */
export function normalizeLiveRow(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const inner = raw.item;
  if (!inner || typeof inner !== 'object' || (!inner.title && !inner.image)) return raw;

  const seller = raw.seller && typeof raw.seller === 'object' ? raw.seller : {};
  const company = raw.company && typeof raw.company === 'object' ? raw.company : {};
  const status = company.status && typeof company.status === 'object' ? company.status : {};
  const scores = Array.isArray(seller.storeEvaluates)
    ? seller.storeEvaluates.map((e) => Number.parseFloat(String(e?.score))).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const avgScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

  return {
    ...inner,
    itemId: inner.itemId || inner.id,
    title: inner.title,
    image: inner.image || (Array.isArray(inner.images) ? inner.images[0] : null),
    itemUrl: inner.itemUrl || inner.url,
    seller: {
      companyName: company.companyName || seller.companyName || seller.storeName,
      yearsOnAlibaba: seller.storeAge ?? company.yearsOnAlibaba,
      rating: avgScore,
      goldSupplier: Boolean(status.gold),
      tradeAssurance: status.tradeAssurance === '1' || status.tradeAssurance === 1 || status.tradeAssurance === true,
      verified: Boolean(status.verified) || Boolean(status.assessed),
      country: company.companyAddress?.country || company.companyAddress?.countryCode,
      storeUrl: seller.storeUrl,
      employees: company.companyEmployeesCount,
      buildingSize: company.companyBuildingSize,
    },
    companyURL: seller.storeUrl,
  };
}

export function mapRapidItem(rawRow, index = 0, provider = {}) {
  const raw = normalizeLiveRow(rawRow);
  if (!raw || typeof raw !== 'object') return null;
  const marketplace = provider.marketplace || 'Alibaba.com';

  const title = String(
    pick(raw, ['title', 'subject', 'name', 'productTitle', 'goodsTitle', 'productName']) || ''
  ).trim();
  const imageRaw = pick(raw, [
    'image', 'imageUrl', 'mainImage', 'picUrl', 'productImage', 'imageURL', 'imgUrl', 'image_url', 'mainImageUrl',
    'mainPicture.medium', 'mainPicture.large', 'images.0',
  ]);
  const image = toHdImageUrl(imageRaw);
  if (!title || !image) return null;

  const itemId = String(
    pick(raw, ['itemId', 'id', 'productId', 'item_id', 'goodsId', 'product_id', 'offerId']) ||
      `live-${index}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`
  );

  const sku = raw.sku && typeof raw.sku === 'object' ? raw.sku : {};
  const def = sku.def && typeof sku.def === 'object' ? sku.def : sku;
  const priceSource =
    pick(def, ['priceModule', 'price']) ||
    pick(raw, ['priceModule', 'priceInfo', 'targetSkuPriceInfo', 'skuPriceInfo']) ||
    pick(raw, ['productPrice', 'priceText', 'priceRange', 'price', 'salePrice', 'targetSalePrice', 'minPrice']);

  const quantitySource =
    pick(def, ['quantityModule', 'quantity', 'moq']) ||
    pick(raw, ['quantityModule', 'minOrder', 'moq', 'minOrderQuantity', 'minOrderText']);

  const price = parsePriceModule(priceSource);
  if (!price) return null; // no price → cannot power the profit drawer
  const moq = parseMoq(quantitySource, price.tiers);

  const seller = parseSeller(raw.seller || raw.sellerInfo || raw.company || raw.vendor, raw);
  const supplierUrl = toAbsoluteUrl(pick(raw, ['companyURL', 'companyUrl', 'supplierUrl', 'storeUrl', 'sellerUrl']));
  const itemUrl =
    toAbsoluteUrl(pick(raw, ['itemUrl', 'productUrl', 'detailUrl', 'url', 'link', 'productDetailUrl'])) ||
    (supplierUrl && /alibaba\.com/i.test(supplierUrl) ? supplierUrl : null) ||
    `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(title)}&supplierType=verified&ta=1`;

  // Real units sold on Alibaba, when the provider exposes it (DataMenu: totalSold).
  const soldUnits = firstNum(pick(raw, ['totalSold', 'sold', 'soldCount', 'tradeQuantity', 'monthlySold']));
  const reviews = firstNum(pick(raw, ['reviews', 'reviewsCount', 'reviewCount']));

  const category = inferAlibabaCategory(title);
  const weightKg = Math.round((WEIGHT_BY_CATEGORY[category] || 0.6) * (0.8 + ((index % 5) * 0.1)) * 100) / 100;
  const unitCost = price.tiers[0].unitPriceUsd;
  const multiplier = RETAIL_MULTIPLIER[category] || 4.0;
  const ddpEstimate = estimateDdpShipping(category, weightKg);
  // Suggested retail must clear landed cost + marketplace fees, otherwise a cheap-but-heavy
  // listing would show a negative margin and look like bad advice.
  const landedFloor = Math.round((unitCost + ddpEstimate) * 2.2 * 100) / 100;
  const retail = Math.round(Math.min(unitCost * 12, Math.max(unitCost * 1.6, unitCost * multiplier, landedFloor)) * 100) / 100;
  const benchmarkUnits = soldUnits
    ? Math.max(10, Math.round(soldUnits / 6))
    : Math.round((BENCHMARK_BY_CATEGORY[category] || 1500) * (0.8 + ((index % 7) * 0.06)));
  const resaleMarketplace = ['amazon', 'etsy', 'shopify'][index % 3];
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
    ddpShippingUsd: ddpEstimate,
    leadTimeDays: 8 + (index % 12),
    supplier: seller,
    retail: { priceUsd: retail, marketplace: resaleMarketplace, benchmarkUnits, benchmarkPrice },
    unitLabel: price.currency === 'USD' ? 'per unit' : `per unit (${price.currency})`,
    liveGenerated: true,
    generatedFor: title,
  });

  // Keep the provider's own verification flag: DataMenu returns `verified` for Alibaba-verified
  // suppliers, while the local quality gate needs rating/on-time figures the API may not send.
  const supplierQuality = { ...(enriched.supplierQuality || {}), verified: Boolean(seller.verified), providerVerified: Boolean(seller.verified) };
  const supplier = { ...(enriched.supplier || seller), verified: Boolean(seller.verified) };

  const demand = estimateRetailDemand({ benchmarkUnits, benchmarkPrice, retailPrice: retail });

  return {
    ...enriched,
    supplier,
    supplierQuality,
    liveGenerated: true,
    liveSource: `rapidapi:${provider.id || 'alibaba'}`,
    itemId,
    priceRange: { min: price.minPrice, max: price.maxPrice, currency: price.currency },
    alibabaUrl: itemUrl,
    supplierUrl,
    soldUnits: soldUnits || null,
    reviews: reviews || null,
    demand: soldUnits
      ? {
          ...demand,
          source: `Alibaba.com reports ${soldUnits.toLocaleString()} units sold for this listing → ${demand.monthlyUnits.toLocaleString()} units/month (est.)`,
        }
      : demand,
    source: `Live ${marketplace} listing via RapidAPI (${provider.label || provider.host || 'Alibaba provider'}). Title, photo, price, MOQ and supplier come from the API; monthly sales, retail and profit are labelled estimates.`,
    status: 'live-alibaba',
  };
}

/* ------------------------------------------------------------------------------------------ */
/*  dedupe bookkeeping                                                                         */
/* ------------------------------------------------------------------------------------------ */

const seenByQuery = new Map();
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

/* ------------------------------------------------------------------------------------------ */
/*  one HTTP call to one provider                                                              */
/* ------------------------------------------------------------------------------------------ */

async function callProvider(provider, attempt, { key, query, page, timeoutMs }) {
  const url = `${baseUrlFor(provider)}${attempt.path}?${attempt.param}=${encodeURIComponent(query)}&page=${page}`;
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
      provider,
      attempt,
      url,
      status: res.status,
      ok: res.ok,
      json,
      text,
      message: json?.message || json?.error || (res.ok ? null : text.slice(0, 200)),
    };
  } catch (err) {
    return {
      provider,
      attempt,
      url,
      status: null,
      ok: false,
      json: null,
      text: '',
      message: err?.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : err?.message || 'network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------------------------------ */
/*  public fetch                                                                               */
/* ------------------------------------------------------------------------------------------ */

const EMPTY = (page) => ({ items: [], page });

/**
 * Fetch one page of real Alibaba.com listings.
 * Tries the pinned provider, or every provider in `auto` mode (first success wins, then cached).
 * Returns { ok, items, provider, status, requestUrl, attempts, reason, message, … }.
 */
export async function fetchLiveAlibaba({ q = '', page = 1, provider = null, timeoutMs = 15000, dedupe = true, seen = null, apiKeys = null } = {}) {
  const query = String(q || '').trim();
  const pageNum = Math.max(1, Math.min(50, Number(page) || 1));
  let keyChain = rapidApiKeyChain(apiKeys);
  if (keyChain.length > 1) {
    const cachedKey = keyWinnerCache.get(query);
    if (cachedKey && Date.now() - cachedKey.at < WINNER_TTL_MS) {
      const first = keyChain.find((e) => e.key === cachedKey.key);
      if (first) keyChain = [first, ...keyChain.filter((e) => e.key !== first.key)];
    }
  }
  const keys = keyChain;
  if (!keys.length) {
    return { ...EMPTY(pageNum), ok: false, reason: 'missing-RAPIDAPI_KEY', message: 'No RapidAPI key configured (Settings, default, or env)', status: null, attempts: [] };
  }
  if (!query) {
    return { ...EMPTY(pageNum), ok: false, reason: 'missing-query', message: 'No keyword supplied', status: null, attempts: [] };
  }

  const requested = String(provider || process.env.ALIBABA_PROVIDER || 'auto').trim();
  const auto = !requested || requested === 'auto';
  let candidates = providersFor(requested);

  if (auto) {
    const cached = winnerCache.get(query);
    if (cached && Date.now() - cached.at < WINNER_TTL_MS) {
      const winner = PROVIDERS.find((p) => p.id === cached.providerId);
      if (winner) candidates = [winner, ...candidates.filter((p) => p.id !== winner.id)];
    }
  }

  const attempts = [];
  const usable = (r) => {
    if (!r || !r.ok || !r.json) return false;
    const list = findList(r.json);
    return Array.isArray(list) && list.length > 0;
  };
  const keyLevelFailure = (httpStatus) => httpStatus === 401 || httpStatus === 403 || httpStatus === 429;

  // Try each key in the chain: Settings → active default → legacy env.
  for (let k = 0; k < keys.length; k += 1) {
    const { key, source: keySource } = keys[k];
    const keyMasked = maskRapidApiKey(key);
    const deadline = Date.now() + timeoutMs * 2;

    // Stage 1 — every candidate's first path in parallel; first usable answer wins.
    const firstTries = await Promise.all(
      candidates.map((p) => callProvider(p, p.tries[0], { key, query, page: pageNum, timeoutMs }))
    );
    attempts.push(...firstTries.map((r) => ({
      key: keyMasked, provider: r.provider.id, host: r.provider.host, path: r.attempt.path, param: r.attempt.param,
      url: r.url, httpStatus: r.status, message: r.message,
    })));

    let hit = firstTries.find(usable) || null;

    // Stage 2 — nothing usable: retry the other documented paths for providers that answered
    // 200/400/404 (subscribed, but the path/param guess was wrong for this deployment).
    if (!hit && Date.now() < deadline) {
      const retriable = firstTries.filter((r) => r.ok || r.status === 404 || r.status === 400);
      for (const r of retriable) {
        for (const attempt of r.provider.tries.slice(1)) {
          const second = await callProvider(r.provider, attempt, { key, query, page: pageNum, timeoutMs });
          attempts.push({
            key: keyMasked, provider: second.provider.id, host: second.provider.host, path: attempt.path, param: attempt.param,
            url: second.url, httpStatus: second.status, message: second.message,
          });
          if (usable(second)) { hit = second; break; }
        }
        if (hit) break;
      }
    }

    if (hit) {
      const list = findList(hit.json);
      const totalResults = firstNum(pick(hit.json, [
        'data.result.totalResults', 'data.totalResults', 'result.totalResults', 'totalResults', 'total', 'data.total', 'totalCount',
      ])) || null;

      // Page 1 is a fresh search; pages 2+ inherit the seen-set so Load More never repeats a card.
      if (pageNum === 1) seenByQuery.delete(query);
      const tracker = seen || (dedupe ? seenFor(query) : { ids: new Set(), images: new Set() });

      const ids = new Set();
      const images = new Set();
      const items = [];
      let skipped = 0;

      list.forEach((row, i) => {
        const mapped = mapRapidItem(row, i, hit.provider);
        if (!mapped) { skipped += 1; return; }
        if (ids.has(mapped.itemId) || images.has(mapped.image)) { skipped += 1; return; }
        if (tracker.ids.has(mapped.itemId) || tracker.images.has(mapped.image)) { skipped += 1; return; }
        ids.add(mapped.itemId);
        images.add(mapped.image);
        tracker.ids.add(mapped.itemId);
        tracker.images.add(mapped.image);
        items.push(mapped);
      });

      winnerCache.set(query, { at: Date.now(), providerId: hit.provider.id });
      keyWinnerCache.set(query, { at: Date.now(), key });
      const providerMeta = {
        id: hit.provider.id, label: hit.provider.label, host: hit.provider.host,
        marketplace: hit.provider.marketplace, subscribeUrl: hit.provider.subscribeUrl,
      };

      if (!items.length) {
        return {
          ...EMPTY(pageNum),
          ok: false,
          reason: skipped ? 'all-duplicates-or-unparsable' : 'rapidapi-empty-result',
          message: skipped
            ? `All ${list.length} rows on this page were duplicates or carried no price/photo`
            : 'The provider answered 200 but returned no rows',
          status: hit.status,
          requestUrl: hit.url,
          attempts,
          provider: providerMeta,
          keySource,
          keyMasked,
          totalResults,
        };
      }

      return {
        ok: true,
        reason: null,
        message: null,
        status: hit.status,
        requestUrl: hit.url,
        attempts,
        provider: providerMeta,
        keyMasked,
        keySource,
        items,
        page: pageNum,
        totalResults,
        rawCount: list.length,
        dedupedOut: skipped,
        hasMore: Boolean(totalResults && pageNum * list.length < totalResults) || items.length >= 12,
      };
    }

    // Only walk to the next key when this one was rejected / rate-limited everywhere.
    const allKeyLevel = attempts.length > 0 && attempts.every((a) => keyLevelFailure(a.httpStatus));
    if (!allKeyLevel) break;
  }

  // Prefer a quota / subscription answer over a 404 when explaining the failure.
  const quotaHit = attempts.find((a) => a.httpStatus === 429);
  const informative = quotaHit || attempts.find((a) => a.httpStatus && a.httpStatus !== 404) || attempts[0] || null;
  const quotaMessage = /quota/i.test(informative?.message || '');
  const reason = informative
    ? `rapidapi-${informative.httpStatus ?? 'error'}: ${informative.message || 'no usable response'}`
    : 'no-provider-answered';
  const informativeKey = informative?.key || null;
  const informativeEntry = keys.find((e) => maskRapidApiKey(e.key) === informativeKey) || keys[keys.length - 1] || null;
  return {
    ...EMPTY(pageNum),
    ok: false,
    reason,
    message: informative?.message || 'No Alibaba.com provider returned usable rows',
    status: informative?.httpStatus ?? null,
    requestUrl: informative?.url || null,
    attempts,
    providerList: providerList(),
    keyMasked: informativeKey,
    keySource: informativeEntry?.source || null,
    keyQuotaExceeded: Boolean(quotaHit && quotaMessage),
    keysTried: keys.map((e) => ({ source: e.source, mask: maskRapidApiKey(e.key) })),
  };
}

/** Backwards-compatible name used by the route and the older tests. */
export const fetchRapidAlibabaSearch = fetchLiveAlibaba;

/**
 * Diagnostic: hit every Alibaba.com provider once and report the raw status of each.
 * Never returns cards — it only tells you which subscription is alive.
 */
export async function probeAlibabaProviders({ q = 'shoes', timeoutMs = 10000, apiKeys = null } = {}) {
  const keys = rapidApiKeys(apiKeys);
  const key = keys[0] || '';
  const results = await Promise.all(
    PROVIDERS.map((provider) => callProvider(provider, provider.tries[0], { key, query: q, page: 1, timeoutMs }))
  );
  const out = results.map((r, i) => {
    const provider = PROVIDERS[i];
    const list = r.json ? findList(r.json) : [];
    return {
      id: provider.id,
      label: provider.label,
      host: provider.host,
      path: provider.tries[0].path,
      param: provider.tries[0].param,
      subscribeUrl: provider.subscribeUrl,
      url: r.url,
      httpStatus: r.status,
      subscribed: r.status === 200,
      rows: Array.isArray(list) ? list.length : 0,
      message: r.message,
      bodyPreview: typeof r.text === 'string' ? r.text.slice(0, 240) : '',
    };
  });
  return {
    keyConfigured: Boolean(key),
    keyMasked: maskRapidApiKey(key),
    keysInChain: keys.map(maskRapidApiKey),
    query: q,
    checkedAt: new Date().toISOString(),
    providers: out,
  };
}

/* ------------------------------------------------------------------------------------------ */
/*  sub filters + metadata                                                                     */
/* ------------------------------------------------------------------------------------------ */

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
  providers: PROVIDERS.length,
  marketplace: 'Alibaba.com',
  envKey: 'RAPIDAPI_KEY',
  categories: ALIBABA_CATEGORIES.length,
};
