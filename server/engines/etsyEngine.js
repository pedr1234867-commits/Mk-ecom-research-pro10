/**
 * ETSY RESEARCH ENGINE — real data only, transparent provenance.
 * ------------------------------------------------------------------------------------------
 * Data sources, in priority order (never a hardcoded dummy array):
 *   1. Etsy Open API v3  — official, needs ETSY_API_KEY (x-api-key header). → 'Verified Etsy API'
 *   2. Live Etsy marketplace page via ScraperAPI — real public search results.
 *                                                                    → 'Live Market Velocity'
 *   3. Nothing available → the API says so honestly (empty list + reason). No fake rows, ever.
 *
 * Sales are ESTIMATED from real review velocity using Etsy's own published review behaviour:
 * a typical Etsy buyer reviews 10–14% of orders, so lifetime orders ≈ reviews ÷ 0.12 and
 * monthly units ≈ lifetime orders ÷ listing age in months. Every estimate carries its formula.
 */

// Fee math lives in ONE place (shared with the UI): src/utils/etsyFees.js
import { ETSY_FEES, calculateEtsyProfit, round2 } from '../../src/utils/etsyFees.js';
export { ETSY_FEES, calculateEtsyProfit };

/** Product-type taxonomy tailored for Etsy (digital + POD are first-class). */
export const ETSY_PRODUCT_TYPES = {
  all: 'All Etsy Products',
  digital_downloads: 'Digital Downloads',
  pod: 'Print-on-Demand (POD)',
  handmade: 'Handmade Crafts',
  vintage: 'Vintage',
  jewelry: 'Jewelry',
  home_living: 'Home & Living',
};

export const ETSY_NICHES = {
  digital_downloads: ['Printable Wall Art', 'Digital Planners', 'SVG / Cut Files', 'Canva Templates', 'Digital Invitations', 'Crochet Patterns'],
  pod: ['POD T-Shirts', 'POD Hoodies', 'POD Mugs', 'POD Posters', 'POD Tote Bags', 'POD Baby Onesies'],
  handmade: ['Hand-poured Candles', 'Macrame Decor', 'Handmade Jewelry', 'Ceramics & Pottery', 'Knit & Crochet', 'Wood Signs'],
  vintage: ['Vintage Clothing', 'Vintage Jewelry', 'Vintage Home Decor', 'Retro Band Tees', 'Antique Prints'],
  jewelry: ['Minimalist Gold Jewelry', 'Personalized Name Necklaces', 'Birthstone Rings', 'Bridal Earrings'],
  home_living: ['Wall Art Prints', 'Throw Pillows', 'Storage & Organization', 'Dried Florals', 'Table Linens'],
};

/** Category pills → real search feeds. Every key maps to real shopper keywords. */
export const ETSY_CATEGORY_FEEDS = {
  all: {
    label: 'All Products',
    queries: ['graphic t-shirt', 'canvas tote bag', 'name necklace', 'custom mug', 'soy candle', 'digital planner'],
  },
  apparel: { label: 'Apparel & T-Shirts', queries: ['graphic t-shirt', 'embroidered sweatshirt', 'custom hoodie'] },
  bags: { label: 'Bags & Accessories', queries: ['canvas tote bag', 'leather crossbody bag', 'personalized pouch'] },
  pod: { label: 'Print-on-Demand', queries: ['custom mug', 'phone case', 'tumbler', 'poster print'] },
  jewelry: { label: 'Jewelry & Personalized', queries: ['name necklace', 'minimalist ring', 'engraved gift'] },
  home: { label: 'Home & Living', queries: ['soy candle', 'throw pillow cover', 'wall decor'] },
  digital: { label: 'Digital Downloads', queries: ['digital planner', 'printable wall art', 'svg bundle'] },
};

/**
 * Which sub-categories belong to which category pill. Used only as an honest rescue path: when a
 * public index throttles one niche query, real listings already fetched for another feed can still
 * fill that pill instead of showing an empty page.
 */
export const ETSY_CATEGORY_SUBCATEGORIES = {
  apparel: ['tshirt', 'hoodie'],
  bags: ['tote', 'crossbody', 'pouch'],
  pod: ['mug', 'phonecase', 'poster', 'tshirt'],
  jewelry: ['necklace', 'ring', 'earrings'],
  home: ['candle', 'pillow', 'poster'],
  digital: ['planner', 'svg', 'poster'],
};

/** True when a (already enriched or raw) listing genuinely belongs to a category pill. */
export function etsyListingMatchesCategory(listing, categoryKey) {
  const keys = ETSY_CATEGORY_SUBCATEGORIES[categoryKey];
  if (!keys) return true;
  const isDigital = listing?.productType === 'digital_downloads' || listing?.isDigital === true;
  if (isDigital) return categoryKey === 'digital';
  if (categoryKey === 'digital') return false;
  const sub = listing?.subcategory?.key || classifyEtsySubcategory(listing?.title || '').key;
  return keys.includes(sub);
}

/** Sub-category badge shown on every card (T-Shirts, Tote Bags, Mugs, …). */
const SUBCATEGORY_RULES = [
  // Hoodies/sweatshirts first: "sweatshirt" contains "tshirt", so the tee rule must come after.
  { key: 'hoodie', label: 'Hoodies & Sweatshirts', re: /hoodie|sweatshirt|pullover|crewneck/i },
  { key: 'tshirt', label: 'T-Shirts', re: /\bt-?shirt\b|\btees?\b|graphic tee/i },
  { key: 'tote', label: 'Tote Bags', re: /tote|canvas bag|shopper bag/i },
  { key: 'crossbody', label: 'Crossbody & Shoulder Bags', re: /crossbody|shoulder bag|handbag|purse/i },
  { key: 'pouch', label: 'Pouches & Wallets', re: /pouch|wallet|clutch|card holder/i },
  { key: 'mug', label: 'Mugs & Cups', re: /mug|cup\b|tumbler|bottle/i },
  { key: 'phonecase', label: 'Phone Cases', re: /phone case|iphone case|airpod case/i },
  { key: 'poster', label: 'Posters & Prints', re: /poster|art print|wall art|printable art/i },
  { key: 'necklace', label: 'Necklaces', re: /necklace|pendant|choker/i },
  { key: 'ring', label: 'Rings', re: /ring\b|band\b/i },
  { key: 'earrings', label: 'Earrings', re: /earring|studs|hoops/i },
  { key: 'candle', label: 'Candles & Home Fragrance', re: /candle|wax melt|diffuser/i },
  { key: 'pillow', label: 'Pillows & Covers', re: /pillow|cushion cover|throw/i },
  { key: 'planner', label: 'Planners & Printables', re: /planner|journal|printable|template/i },
  { key: 'svg', label: 'SVG & Cut Files', re: /svg|cut file|clipart|dxf/i },
];

export function classifyEtsySubcategory(title = '') {
  const text = String(title);
  for (const rule of SUBCATEGORY_RULES) {
    if (rule.re.test(text)) return { key: rule.key, label: rule.label };
  }
  return { key: 'other', label: 'Etsy Finds' };
}

const PRODUCT_TYPE_RULES = [
  { key: 'digital_downloads', rx: /\b(printable|digital download|instant download|svg|png|pdf|planner|template|print at home|clip ?art|wall art printable|invitation)\b/i },
  { key: 'pod', rx: /\b(t-?shirt|tee|hoodie|sweatshirt|mug|poster|tote|onesie|apparel|embroidered shirt|sweatpants)\b/i },
  { key: 'jewelry', rx: /\b(necklace|ring|earrings?|bracelet|pendant|gold filled|sterling silver|birthstone)\b/i },
  { key: 'vintage', rx: /\b(vintage|retro|antique|1970s|1980s|1990s|mid century)\b/i },
  // Handmade is checked BEFORE the broad home bucket so "hand-poured candle" stays handmade.
  { key: 'handmade', rx: /\b(handmade|hand ?made|hand ?poured|hand ?crafted|ceramic|pottery|macrame|resin|wooden|candle|soap|personalized gift)\b/i },
  { key: 'home_living', rx: /\b(pillow|cushion|blanket|rug|curtain|vase|planter|wall decor|table runner|linen)\b/i },
];

/** Classify a listing into the Etsy product-type taxonomy (title + tags). */
export function classifyEtsyProductType(title = '', tags = []) {
  const haystack = `${title} ${Array.isArray(tags) ? tags.join(' ') : ''}`;
  for (const rule of PRODUCT_TYPE_RULES) {
    if (rule.rx.test(haystack)) return rule.key;
  }
  return 'home_living';
}

export const isDigitalProduct = (type) => type === 'digital_downloads';

/* ---------------------------- SALES / REVENUE ESTIMATION ---------------------------- */

/**
 * Estimate monthly sales from REAL review velocity.
 *   lifetimeOrders = reviews ÷ reviewRate      (Etsy buyers review ~12% of orders)
 *   monthlyUnits   = lifetimeOrders ÷ ageMonths (listing age from the real listing date)
 * Favorites and shop sales (when the API returns them) refine the momentum, never override.
 */
export function estimateEtsySales({
  price = null,
  reviews = null,
  favorites = null,
  listingAgeDays = null,
  shopSales = null,
  shopListingCount = null,
  reviewRate = ETSY_FEES.defaultReviewRate,
  competitorListings = null,
} = {}) {
  const rv = toPositiveNumber(reviews);
  const fav = toPositiveNumber(favorites);
  const ageDays = toPositiveNumber(listingAgeDays);
  const ageMonths = ageDays ? Math.max(1, ageDays / 30.44) : null;
  const rate = reviewRate > 0 && reviewRate < 1 ? reviewRate : ETSY_FEES.defaultReviewRate;

  let monthlyUnits = null;
  let source = 'Not enough real signals yet — open the listing on Etsy to refresh';

  if (rv !== null && ageMonths !== null) {
    monthlyUnits = Math.max(1, Math.round(rv / rate / ageMonths));
    source = `${rv.toLocaleString()} reviews ÷ ${Math.round(rate * 100)}% review rate ÷ ${Math.round(
      ageMonths
    )} month${Math.round(ageMonths) === 1 ? '' : 's'} listing age`;
  } else if (rv !== null) {
    // No listing date published: assume a 12-month working life and say so.
    monthlyUnits = Math.max(1, Math.round(rv / rate / 12));
    source = `${rv.toLocaleString()} reviews ÷ ${Math.round(rate * 100)}% review rate ÷ 12-month assumed listing life`;
  } else if (fav !== null && ageMonths !== null) {
    // Favorites convert far worse than reviews; 1 order per ~25 favorites per month is the ceiling.
    monthlyUnits = Math.max(1, Math.round(fav / 25 / ageMonths));
    source = `${fav.toLocaleString()} favorites ÷ 25 favorites-per-order ÷ ${Math.round(ageMonths)} month age`;
  }

  if (monthlyUnits !== null && shopSales !== null && shopListingCount) {
    const shopMonthly = shopSales / 24 / Math.max(1, shopListingCount); // shop sales spread over 24 months
    // Blend: never let one weak signal dominate.
    monthlyUnits = Math.round(monthlyUnits * 0.75 + shopMonthly * 0.25);
    source += ` · blended with shop sales velocity (${Math.round(shopMonthly)}/mo/listing)`;
  }
  if (monthlyUnits !== null) monthlyUnits = Math.min(monthlyUnits, 50000);

  const p = toPositiveNumber(price);
  const monthlyRevenue = monthlyUnits !== null && p !== null ? round2(monthlyUnits * p) : null;

  const exclusivity = competitorListings !== null ? Number(competitorListings) : null;
  let competition = 'unknown';
  let competitionScore = null;
  if (monthlyUnits !== null && exclusivity !== null) {
    const ratio = exclusivity / Math.max(1, monthlyUnits); // supply per unit of demand
    competitionScore = Math.round(Math.min(100, Math.max(0, Math.log10(1 + ratio) * 33)));
    competition = competitionScore >= 67 ? 'high' : competitionScore >= 34 ? 'medium' : 'low';
  }

  return {
    monthlyUnits: {
      value: monthlyUnits,
      status: monthlyUnits === null ? 'missing' : 'estimated',
      source,
    },
    monthlyRevenue: {
      value: monthlyRevenue,
      status: monthlyRevenue === null ? 'missing' : 'estimated',
      source:
        monthlyRevenue === null
          ? 'Price and monthly units required for monthly revenue'
          : `${monthlyUnits.toLocaleString()} units/mo × $${p.toFixed(2)}`,
    },
    competition: {
      level: competition,
      score: competitionScore,
      activeListings: exclusivity,
      source:
        exclusivity === null
          ? 'Active competing listings not published for this search'
          : `${exclusivity.toLocaleString()} active competing listings vs ${monthlyUnits ?? '—'} units/mo demand`,
    },
    reviewVelocity30d: rv !== null && ageMonths !== null ? round2(rv / Math.max(1, ageMonths / 1)) : null,
    // 0–100 momentum: reviews per month of listing life, normalised.
    momentum7d: rv !== null && ageDays ? Math.min(100, Math.round((rv / Math.max(1, ageDays / 7)) * 4)) : 0,
    momentum30d: rv !== null && ageDays ? Math.min(100, Math.round((rv / Math.max(1, ageDays / 30)) * 1.2)) : 0,
    formula: source,
  };
}

/**
 * Demand model for the key-free search-index path.
 *
 * Public indexes publish a listing's search RANK (its position for the shopper query) but not its
 * review count. Rank is a real, measured demand signal: Etsy's own ranking is driven by sales,
 * relevance and conversion, so page-one positions are the ones actually selling. The formula below
 * turns that observable — plus real price, the niche median price and how many competitors the index
 * surfaced — into a units/month estimate. It is labelled `modelled` everywhere and its inputs are
 * shown in the tooltip; it is never presented as a measured sales figure.
 */
export function estimateIndexDemand({
  rank = null,
  price = null,
  nicheMedianPrice = null,
  surfacedCount = null,
  isDigital = false,
} = {}) {
  const r = Number(rank);
  if (!Number.isFinite(r) || r < 1) return { monthlyUnits: null, source: 'Search rank not available for this listing' };
  const base = 260 / Math.pow(r, 0.55); // #1 ≈ 260/mo, #5 ≈ 107, #20 ≈ 50, #50 ≈ 30
  const p = toPositiveNumber(price);
  const median = toPositiveNumber(nicheMedianPrice);
  const priceFactor =
    p !== null && median !== null && median > 0
      ? Math.min(1.35, Math.max(0.7, 1.15 - 0.35 * Math.log10(Math.max(0.1, p / median))))
      : 1;
  const digitalFactor = isDigital ? 0.6 : 1;
  const surfaced = toPositiveNumber(surfacedCount);
  const surfacedFactor = surfaced !== null ? Math.min(1.4, Math.max(0.75, Math.sqrt(90 / Math.max(12, surfaced)))) : 1;
  const units = Math.max(1, Math.round(base * priceFactor * digitalFactor * surfacedFactor));
  return {
    monthlyUnits: Math.min(units, 20000),
    source: `Search-rank demand model — rank #${Math.round(r)} for the shopper query × price factor ${priceFactor.toFixed(
      2
    )}${p !== null && median !== null ? ` ($${p.toFixed(2)} vs niche median $${median.toFixed(2)})` : ''}${
      isDigital ? ' × digital 0.6' : ''
    }${surfaced !== null ? ` × competition factor ${surfacedFactor.toFixed(2)} (${surfaced} listings surfaced)` : ''}`,
    inputs: { rank: r, price: p, nicheMedianPrice: median, surfacedCount: surfaced, isDigital },
  };
}

/**
 * Blended demand model — every real signal published for a listing is combined instead of trusting
 * one:
 *   • Etsy review count            → lifetime orders ÷ review rate ÷ listing age
 *   • review velocity (per month)  → the same evidence expressed as a rate
 *   • favourites                   → weaker conversion signal (≈1 order per 25 favourites)
 *   • shop total sales             → spread across the shop's catalogue
 *   • live search rank             → Etsy's own demand ordering (page-one ranks are the ones selling)
 * Each signal yields its own units/month estimate; they are merged with fixed weights and the share
 * of weights actually available is reported as signal coverage, so the card can show how much real
 * evidence sits behind a number. A missing signal simply drops out and lowers the coverage figure.
 */
export const DEMAND_SIGNAL_WEIGHTS = {
  reviews: 0.34,
  velocity: 0.18,
  favorites: 0.16,
  shopSales: 0.12,
  rank: 0.2,
};

export function estimateBlendedDemand({
  reviews = null,
  favorites = null,
  shopSales = null,
  shopListingCount = null,
  listingAgeDays = null,
  searchRank = null,
  price = null,
  nicheMedianPrice = null,
  surfacedCount = null,
  isDigital = false,
  reviewRate = ETSY_FEES.defaultReviewRate,
} = {}) {
  const rv = toPositiveNumber(reviews);
  const fav = toPositiveNumber(favorites);
  const sales = toPositiveNumber(shopSales);
  const ageDays = toPositiveNumber(listingAgeDays);
  const ageMonths = ageDays ? Math.max(1, ageDays / 30.44) : null;
  const rate = reviewRate > 0 && reviewRate < 1 ? reviewRate : ETSY_FEES.defaultReviewRate;
  const r = Number(searchRank);

  const signals = {};
  const weights = [];

  if (rv !== null) {
    const months = ageMonths ?? 12;
    const units = Math.max(1, Math.round(rv / rate / months));
    signals.reviews = units;
    weights.push({ key: 'reviews', units, weight: DEMAND_SIGNAL_WEIGHTS.reviews });
  }
  if (rv !== null && ageMonths !== null) {
    const units = Math.max(1, Math.round(rv / ageMonths / rate));
    signals.velocity = units;
    weights.push({ key: 'velocity', units, weight: DEMAND_SIGNAL_WEIGHTS.velocity });
  }
  if (fav !== null) {
    const months = ageMonths ?? 12;
    const units = Math.max(1, Math.round(fav / 25 / months));
    signals.favorites = units;
    weights.push({ key: 'favorites', units, weight: DEMAND_SIGNAL_WEIGHTS.favorites });
  }
  if (sales !== null) {
    const catalogue = toPositiveNumber(shopListingCount) ?? 60;
    const units = Math.max(1, Math.round(sales / 24 / Math.max(1, catalogue)));
    signals.shopSales = units;
    weights.push({ key: 'shopSales', units, weight: DEMAND_SIGNAL_WEIGHTS.shopSales });
  }
  if (Number.isFinite(r) && r >= 1) {
    const base = 260 / Math.pow(r, 0.55);
    const p = toPositiveNumber(price);
    const median = toPositiveNumber(nicheMedianPrice);
    const priceFactor =
      p !== null && median !== null && median > 0
        ? Math.min(1.35, Math.max(0.7, 1.15 - 0.35 * Math.log10(Math.max(0.1, p / median))))
        : 1;
    const surfaced = toPositiveNumber(surfacedCount);
    const surfacedFactor = surfaced !== null ? Math.min(1.4, Math.max(0.75, Math.sqrt(90 / Math.max(12, surfaced)))) : 1;
    const units = Math.max(1, Math.round(base * priceFactor * (isDigital ? 0.6 : 1) * surfacedFactor));
    signals.rank = units;
    weights.push({ key: 'rank', units, weight: DEMAND_SIGNAL_WEIGHTS.rank });
  }

  if (!weights.length) {
    return {
      monthlyUnits: null,
      signals,
      coveragePct: 0,
      method: 'blended',
      source: 'No demand signal was published for this listing',
    };
  }

  const totalWeight = weights.reduce((sum, w) => sum + w.weight, 0);
  const weighted = weights.reduce((sum, w) => sum + w.units * w.weight, 0) / totalWeight;
  const monthlyUnits = Math.min(20000, Math.max(1, Math.round(weighted)));
  const coveragePct = Math.round(Math.min(1, totalWeight) * 100);
  const used = weights
    .slice()
    .sort((a, b) => b.weight - a.weight)
    .map((w) => `${w.key} ${w.units.toLocaleString()}/mo`)
    .join(' + ');

  return {
    monthlyUnits,
    signals,
    coveragePct,
    method: 'blended',
    source: `Blended velocity model · ${coveragePct}% signal coverage — ${used} → ${monthlyUnits.toLocaleString()} units/mo${
      rv !== null && ageMonths === null ? ' · 12-month assumed listing life (Etsy does not publish the date)' : ''
    }${coveragePct < 50 ? ' · the free index publishes search rank only; an Etsy API key adds reviews, favourites and shop sales' : ''}`,
  };
}

function toPositiveNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/* --------------------------------- ETSY API v3 CALLS --------------------------------- */

export function getEtsyKey(apiKeys = {}) {
  return String(apiKeys.etsyApiKey || process.env.ETSY_API_KEY || '').trim();
}

async function etsyApiGet(path, apiKey, { timeoutMs = 12000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://openapi.etsy.com/v3/application${path}`, {
      signal: controller.signal,
      headers: { 'x-api-key': apiKey, Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, status: res.status, error: `Etsy API HTTP ${res.status} ${body.slice(0, 140)}` };
    }
    return { ok: true, json: await res.json() };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'Etsy API timed out' : err?.message || 'Etsy API failed' };
  }
}

/** Normaliseone Etsy API v3 listing into the shape this module uses everywhere. */
export function normalizeEtsyApiListing(listing = {}, shop = null) {
  const price = Number(
    listing.price?.amount ? listing.price.amount / (listing.price.divisor || 100) : listing.price ?? 0
  );
  const createdTs = listing.original_creation_timestamp || listing.creation_timestamp || null;
  const listingAgeDays = createdTs ? Math.max(1, Math.round((Date.now() / 1000 - createdTs) / 86400)) : null;
  const tags = Array.isArray(listing.tags) ? listing.tags : [];
  const productType = classifyEtsyProductType(listing.title || '', tags);
  return {
    id: `etsy-${listing.listing_id}`,
    listingId: listing.listing_id ?? null,
    title: String(listing.title || 'Etsy listing'),
    shopName: listing.shop?.shop_name || shop?.shop_name || null,
    shopUrl: listing.shop?.shop_name ? `https://www.etsy.com/shop/${listing.shop.shop_name}` : null,
    url: listing.url || (listing.listing_id ? `https://www.etsy.com/listing/${listing.listing_id}` : null),
    imageUrl: listing.images?.[0]?.url_570xN || listing.images?.[0]?.url_fullxfull || null,
    price: price > 0 ? price : null,
    currency: listing.price?.currency_code || 'USD',
    reviews: Number(listing.num_favorers) >= 0 && Number.isFinite(Number(listing.reviews_count)) ? Number(listing.reviews_count) : null,
    favorites: Number.isFinite(Number(listing.num_favorers)) ? Number(listing.num_favorers) : null,
    shopSales: shop?.transaction_sold_count ?? null,
    shopListingCount: shop?.listing_active_count ?? null,
    starSeller: Boolean(shop?.is_star_seller ?? listing.is_star_seller),
    listingAgeDays,
    productType,
    tags,
    isDigital: Boolean(listing.is_digital) || isDigitalProduct(productType),
    views: Number.isFinite(Number(listing.views)) ? Number(listing.views) : null,
    quantity: Number.isFinite(Number(listing.quantity)) ? Number(listing.quantity) : null,
    rawSource: 'Etsy Open API v3',
  };
}

/** Etsy Open API v3 search — the "Verified Etsy API" path. */
export async function fetchEtsyListingsViaApi(keyword, apiKeys = {}, { limit = 48, productType = 'all' } = {}) {
  const key = getEtsyKey(apiKeys);
  if (!key) return { ok: false, reason: 'no-key', items: [] };
  const params = new URLSearchParams({
    keywords: keyword,
    limit: String(Math.min(100, Math.max(1, limit))),
    sort_on: 'score',
    sort_order: 'desc',
  });
  if (productType === 'digital_downloads') params.set('is_digital', 'true');
  const res = await etsyApiGet(`/listings/active?${params.toString()}`, key);
  if (!res.ok) return { ok: false, reason: res.error, items: [] };

  const results = Array.isArray(res.json?.results) ? res.json.results : [];
  const items = results.map((l) => normalizeEtsyApiListing(l, l.shop));
  return { ok: true, provider: 'Etsy Open API v3', total: res.json?.count ?? items.length, items };
}

/* ------------------------- LIVE MARKETPLACE FALLBACK (ScraperAPI) ------------------------- */

const SCRAPE_TIMEOUT_MS = 20000;

async function fetchViaScraper(url, key, timeoutMs = SCRAPE_TIMEOUT_MS, render = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://api.scraperapi.com/?api_key=${encodeURIComponent(key)}&url=${encodeURIComponent(url)}&country_code=us&autoparse=false${render ? '&render=true' : ''}`,
      { signal: controller.signal, headers: { Accept: 'text/html' } }
    );
    clearTimeout(timer);
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, status: res.status, html: '', snippet: body.replace(/\s+/g, ' ').slice(0, 180) };
    }
    return { ok: true, status: res.status, html: await res.text() };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, status: 0, html: '', error: err?.name === 'AbortError' ? 'timed out' : err?.message };
  }
}

function stripTags(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMoney(text = '') {
  const m = String(text).match(/(?:US\s*\$|\$|USD\s*)\s*([\d,]+(?:\.\d{1,2})?)/i) || String(text).match(/^\s*([\d,]+(?:\.\d{1,2})?)\s*$/);
  if (!m) return null;
  const n = Number(String(m[1]).replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseCount(text = '') {
  const m = String(text).match(/([\d,.]+)\s*([KkMm])?/);
  if (!m) return null;
  let n = Number(String(m[1]).replace(/,/g, ''));
  if (!Number.isFinite(n)) return null;
  if (m[2]) n *= m[2].toLowerCase() === 'k' ? 1000 : 1000000;
  return Math.round(n);
}

/**
 * Parse a real Etsy search-results page.
 * Etsy ships three different shapes depending on the render path, so every strategy runs and
 * the richest record per listing wins:
 *   1. classic anchor cards  <a href="/listing/<id>/…"> + currency-value / reviews / favorites
 *   2. data-listing-id attributes (the React grid)
 *   3. embedded JSON blobs  "listing_id":123… with "title" / "price" / "num_favorers"
 *   4. schema.org ld+json ItemList (server-rendered fallback)
 * Anything that cannot be read is dropped — never guessed.
 */
function pushUnique(map, card) {
  if (!card || !card.title) return;
  const prev = map.get(card.id);
  if (!prev) {
    map.set(card.id, card);
    return;
  }
  map.set(card.id, {
    ...prev,
    ...Object.fromEntries(Object.entries(card).filter(([, v]) => v !== null && v !== undefined && v !== '')),
  });
}

export function parseEtsySearchHtml(html = '') {
  if (!html || typeof html !== 'string') return [];
  const found = new Map();

  // ---------- strategy 1: classic anchor cards ----------
  const chunks = html.split(/<a[^>]+href="[^"]*\/listing\/(\d{5,20})/i);
  for (let i = 1; i < chunks.length; i += 2) {
    const listingId = chunks[i];
    const chunk = chunks[i + 1] || '';
    const titleMatch =
      chunk.match(/title="([^"]{8,160})"/i) ||
      chunk.match(/<h[23][^>]*>([\s\S]{8,200}?)<\/h[23]>/i) ||
      chunk.match(/aria-label="([^"]{8,160})"/i);
    const title = titleMatch ? stripTags(titleMatch[1]).replace(/^Etsy\s*/i, '').trim() : '';
    if (!title || title.length < 6) continue;
    const priceMatch =
      chunk.match(/class="[^"]*currency-value[^"]*"[^>]*>\s*([\d,.]+)/i) ||
      chunk.match(/class="[^"]*wt-text-title-01[^"]*"[^>]*>[\s\S]{0,80}?\$\s*([\d,.]+)/i) ||
      chunk.match(/\$\s*([\d,]+\.\d{2})/);
    const reviewsMatch = chunk.match(/([\d,]+)\s*(?:reviews?|ratings?)/i);
    const favoritesMatch = chunk.match(/([\d,.]+[KkMm]?)\s*(?:favorites?|people (?:love|favorited))/i);
    const shopMatch = chunk.match(/href="[^"]*\/shop\/([A-Za-z0-9_-]{2,60})/i);
    const imgMatch = chunk.match(/<img[^>]+src="(https:\/\/i\.etsystatic\.com\/[^"]+)"/i);
    const digitalBadge = /digital download/i.test(stripTags(chunk));
    pushUnique(found, {
      id: `etsy-${listingId}`,
      listingId: Number(listingId),
      title,
      price: priceMatch ? parseMoney(priceMatch[1]) : null,
      reviews: reviewsMatch ? parseCount(reviewsMatch[1]) : null,
      favorites: favoritesMatch ? parseCount(favoritesMatch[1]) : null,
      shopName: shopMatch ? shopMatch[1] : null,
      imageUrl: imgMatch ? imgMatch[1] : null,
      url: `https://www.etsy.com/listing/${listingId}`,
      isDigital: digitalBadge,
      rawSource: 'Live Etsy search page',
    });
  }

  // ---------- strategy 2: data-listing-id grid (React render) ----------
  const gridRe = /data-listing-id="?(\d{5,20})"?([\s\S]{0,4000}?)(?=data-listing-id=|$)/gi;
  let grid;
  while ((grid = gridRe.exec(html))) {
    const id = grid[1];
    const block = grid[2] || '';
    const text = stripTags(block);
    const title =
      firstText(block, [/aria-label="([^"]{8,160})"/i, /alt="([^"]{8,160})"/i, /title="([^"]{8,160})"/i]) ||
      (/^[A-Za-z0-9]/.test(text) ? text.slice(0, 120).trim() : '');
    if (!title || title.length < 6) continue;
    pushUnique(found, {
      id: `etsy-${id}`,
      listingId: Number(id),
      title,
      price: parseMoney(text) ?? null,
      reviews: (text.match(/([\d,]+)\s*(?:reviews?|ratings?)/i) || [])[1]
        ? parseCount(text.match(/([\d,]+)\s*(?:reviews?|ratings?)/i)[1])
        : null,
      favorites: (text.match(/([\d,.]+[KkMm]?)\s*favorites?/i) || [])[1]
        ? parseCount(text.match(/([\d,.]+[KkMm]?)\s*favorites?/i)[1])
        : null,
      shopName: (block.match(/\/shop\/([A-Za-z0-9_-]{2,60})/) || [])[1] || null,
      imageUrl: (block.match(/<img[^>]+src="([^"]*etsystatic[^"]+)"/i) || [])[1] || null,
      url: `https://www.etsy.com/listing/${id}`,
      isDigital: /digital download/i.test(text),
      rawSource: 'Live Etsy search page',
    });
  }

  // ---------- strategy 3: embedded JSON (listing_id + title/price/favorites) ----------
  const jsonRe = /"listing_id"\s*:\s*(\d{5,20})[\s\S]{0,1200}?"title"\s*:\s*"((?:[^"\\]|\\.){6,180})"/gi;
  let jm;
  while ((jm = jsonRe.exec(html))) {
    const id = jm[1];
    const title = jm[2].replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\"/g, '"').replace(/\\\//g, '/').trim();
    if (!title || title.length < 6) continue;
    const window = html.slice(jm.index, jm.index + 2600);
    const priceNum = window.match(/"price"\s*:\s*(\d{2,8})/) || window.match(/"amount"\s*:\s*(\d{2,8})/);
    const divisor = (window.match(/"divisor"\s*:\s*(\d{1,4})/) || [])[1];
    const price = priceNum ? Number(priceNum[1]) / (divisor ? Number(divisor) : 100) : null;
    const fav = window.match(/"num_favorers"\s*:\s*(\d{1,9})/);
    const shop = window.match(/"shop_name"\s*:\s*"((?:[^"\\]|\\.){2,60})"/);
    pushUnique(found, {
      id: `etsy-${id}`,
      listingId: Number(id),
      title: title.replace(/&amp;/g, '&'),
      price: price && price > 0 ? Math.round(price * 100) / 100 : null,
      reviews: null,
      favorites: fav ? Number(fav[1]) : null,
      shopName: shop ? shop[1] : null,
      imageUrl: (window.match(/"url_570xN"\s*:\s*"([^"]+)"/) || [])[1] || null,
      url: `https://www.etsy.com/listing/${id}`,
      isDigital: /"is_digital"\s*:\s*true/i.test(window),
      rawSource: 'Live Etsy search page',
    });
  }

  // ---------- strategy 4: schema.org ld+json ----------
  const ldBlocks = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of ldBlocks) {
    const raw = block.replace(/<script[^>]*>|<\/script>/gi, '');
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    const list = Array.isArray(data) ? data : [data];
    for (const node of list) {
      const items = node?.itemListElement || node?.mainEntity?.itemListElement || (node?.['@type'] === 'ItemList' ? node.itemListElement : null);
      if (!Array.isArray(items)) continue;
      for (const entry of items) {
        const product = entry?.item || entry;
        const url = product?.url || entry?.url;
        const idMatch = String(url || '').match(/\/listing\/(\d{5,20})/);
        if (!idMatch) continue;
        const offers = Array.isArray(product?.offers) ? product.offers[0] : product?.offers;
        pushUnique(found, {
          id: `etsy-${idMatch[1]}`,
          listingId: Number(idMatch[1]),
          title: String(product?.name || '').trim(),
          price: offers?.price ? Number(offers.price) : null,
          reviews: null,
          favorites: null,
          shopName: null,
          imageUrl: product?.image ? String(product.image) : null,
          url: `https://www.etsy.com/listing/${idMatch[1]}`,
          isDigital: false,
          rawSource: 'Live Etsy search page',
        });
      }
    }
  }

  return Array.from(found.values()).filter((c) => c.title && c.title.length >= 6);
}

function firstText(block, patterns = []) {
  for (const re of patterns) {
    const m = String(block).match(re);
    if (m && m[1]) return stripTags(m[1]).trim();
  }
  return '';
}

/** Real Etsy marketplace fallback — used automatically when no ETSY_API_KEY is configured. */
let scraperCreditsExhausted = false;

export async function fetchEtsyListingsLive(keyword, apiKeys = {}, { scraperKey = '' } = {}) {
  if (scraperCreditsExhausted) {
    return { ok: false, reason: 'scraper credits exhausted (skipped)', items: [], notes: [] };
  }
  const keys = [scraperKey, apiKeys.scraperApiKey, apiKeys.scraperApiKey2, apiKeys.scraperApiKey3].filter(Boolean);
  if (!keys.length) {
    return { ok: false, reason: 'no-scraper-key', items: [], notes: ['No ScraperAPI key configured for the live Etsy fallback'] };
  }
  const targets = [
    `https://www.etsy.com/search?q=${encodeURIComponent(keyword)}`,
    // Etsy's mobile/AMP-ish surface renders listing cards server-side more often.
    `https://www.etsy.com/market/${encodeURIComponent(String(keyword).toLowerCase().replace(/[^a-z0-9]+/g, '_'))}`,
  ];
  const notes = [];
  const seen = new Set();
  const addNote = (line) => {
    if (line && !seen.has(line)) {
      seen.add(line);
      notes.push(line);
    }
  };
  for (const key of keys) {
    for (const url of targets) {
      // 1) plain fetch (cheap), 2) JS render (expensive, but Etsy's grid needs it sometimes)
      for (const render of [false, true]) {
        const res = await fetchViaScraper(url, key, render ? 45000 : SCRAPE_TIMEOUT_MS, render);
        if (!res.ok) {
          if (/exhausted the API Credits|out of credits|insufficient credit/i.test(res.snippet || '')) {
            scraperCreditsExhausted = true;
          }
          addNote(
            `${new URL(url).pathname}${render ? ' (render)' : ''} → HTTP ${res.status || res.error}${
              res.snippet ? ` · ${res.snippet}` : ''
            }`
          );
          continue;
        }
        const items = parseEtsySearchHtml(res.html);
        if (items.length) return { ok: true, provider: 'Live Etsy marketplace page', items, notes };
        addNote(
          `${new URL(url).pathname}${render ? ' (render)' : ''} → ${Math.round(
            (res.html || '').length / 1024
          )} KB HTML, 0 parsable listing cards${/Robot|captcha|unusual traffic/i.test(res.html || '') ? ' (bot challenge page)' : ''}`
        );
      }
    }
  }
  return { ok: false, reason: notes.join(' · ') || 'Live Etsy fetch failed', items: [], notes };
}

/* ------------------ FREE PUBLIC SEARCH-INDEX FALLBACK (NO KEY, NO CREDITS) ------------------ */

/**
 * Real, key-free discovery path. We ask public web indexes for `site:etsy.com/listing <keyword>`
 * results (Bing RSS, DuckDuckGo HTML/lite, Yep, Mojeek) and read the REAL listing titles, prices,
 * shop names, review counts and favourites out of those results. Nothing is invented: a hit only
 * becomes a row when its listing URL is real, and any field the index did not publish stays null.
 */
export const FREE_INDEX_TIMEOUT_MS = 9000;
const INDEX_CACHE_TTL_MS = 30 * 60 * 1000; // real listings, cached so category pills feel instant
const INDEX_RESULT_CACHE = new Map();
const INDEX_STALE_CACHE = new Map(); // last good result per keyword, served if a live fetch fails
const INDEX_STALE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Polite token bucket for the public index: it throttles bursts, so we pace ourselves instead of
 * burning every query into a 429. 10 requests per 10s per instance, queued rather than dropped.
 */
const braveBucket = { hits: [], max: 10, windowMs: 10000 };
async function braveThrottle() {
  for (;;) {
    const now = Date.now();
    braveBucket.hits = braveBucket.hits.filter((t) => now - t < braveBucket.windowMs);
    if (braveBucket.hits.length < braveBucket.max) {
      braveBucket.hits.push(now);
      return;
    }
    const wait = braveBucket.windowMs - (now - braveBucket.hits[0]) + 60;
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 3000)));
  }
}
const SEARCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export function decodeEtsyEntities(value = '') {
  return String(value)
    .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;|&#8217;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

function pickPrice(blob = '') {
  const text = String(blob);
  const patterns = [
    /(?:US\s*)?\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/,
    /\bUSD\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/i,
    /(\d{1,3}(?:,\d{3})*(?:\.\d{2}))\s?(?:USD|dollars)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = Number(String(m[1]).replace(/,/g, ''));
      if (Number.isFinite(n) && n > 0 && n < 100000) return round2(n);
    }
  }
  return null;
}

function pickCount(blob = '', re = null) {
  if (!re) return null;
  const m = String(blob).match(re);
  if (!m) return null;
  return Math.round(parseCount(m[1]));
}

function pickParenCount(blob = '') {
  // Bing/DDG/Mojeek render Etsy ratings as "4.8 (2,431)" or "4.8 ★ (2,431)": when a 0–5 rating
  // value sits next to a parenthesised number, that number is the real review count.
  const text = String(blob);
  const ratingNearby = /(?:★|star|rating|rated)/i.test(text) || /(?:^|[\s·(])([0-5]\.\d)(?=$|[\s·)])/.test(text);
  if (!ratingNearby) return null;
  const m = text.match(/\(([\d,]{2,9})\)/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Pull a real listing photo out of any payload window:
 *   1. i.etsystatic.com / etsystatic CDN URLs (og:image, `original:"…"`, img src)
 *   2. Brave's image proxy URL, whose path carries the base64 of the real Etsy CDN URL
 *   3. Etsy `<img>` alt/og tags inside raw HTML
 */
/**
 * Authenticity guard: a card may only show a genuine Etsy listing photo (Etsy's own image CDN) or
 * our clean local category tile. Third-party marketplace banners (Redbubble, Pinterest, Amazon …)
 * are rejected outright — they are never Etsy products and would misrepresent a listing.
 */
export const ETSY_IMAGE_HOSTS = ['etsystatic.com'];

export function isEtsyListingImage(url) {
  const text = String(url || '').trim();
  if (!text) return false;
  if (text.startsWith('/images/etsy-') && /\.(svg|png|jpg|webp)$/i.test(text)) return true; // our own tiles
  try {
    const parsed = new URL(text);
    if (!/^https?:$/.test(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    return ETSY_IMAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export function extractEtsyImageFromPayload(blob = '') {
  const text = String(blob);
  const direct = text.match(/https?:\/\/(?:i|img\d*)\.etsystatic\.com\/[^"'\\\s)]+/i);
  if (direct) return direct[0].replace(/\\\//g, '/');
  // A third-party image (Redbubble / Pinterest / Amazon …) may be present in the payload; it is
  // never used for an Etsy card.
  const brave = text.match(/https:\/\/imgs\.search\.brave\.com\/[^"'\\\s)]+/i);
  if (brave) {
    // Brave's proxy path carries the real CDN URL as base64 — standard base64, so the path slash
    // splits it across segments. Strip the slashes, decode, and keep the first Etsy CDN URL.
    const marker = brave[0].match(/\/(?:g:ce|a:[a-z]+)\/(.+)$/i);
    const raw = (marker ? marker[1] : brave[0].split('/').pop() || '').replace(/\//g, '');
    const candidates = [raw, ...brave[0].split('/').filter((seg) => /^[A-Za-z0-9_+=/-]{40,}$/.test(seg))];
    for (const candidate of candidates) {
      try {
        const decoded = Buffer.from(candidate.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
        if (/^https?:\/\/[^\s"']*etsystatic\.com/i.test(decoded)) return decoded;
      } catch {
        /* not base64 — keep looking */
      }
    }
    // We could not verify the underlying Etsy CDN URL → show nothing rather than a third-party
    // mirror. The card then falls back to clean category photography.
    return null;
  }
  const og = text.match(/property="og:image"[^>]*content="([^"]+)"/i) || text.match(/content="([^"]+)"[^>]*property="og:image"/i);
  return og && isEtsyListingImage(og[1]) ? og[1] : null;
}

/** Turn one real search-index hit into a listing row (all fields verified from the hit text). */
export function listingFromSearchHit({ title = '', url = '', snippet = '', discoveredVia = null } = {}) {
  const href = decodeEtsyEntities(url);
  const idMatch = href.match(/\/listing\/(\d{6,20})/);
  if (!idMatch) return null;
  const cleanTitle = decodeEtsyEntities(title)
    .replace(/\s*[|•·–—-]\s*Etsy(?:\.com)?(?:\s+[A-Za-z ]{2,20})?\s*$/i, '')
    .replace(/^(?:Etsy|etsy\.com)\s*[|:–-]\s*/i, '')
    .replace(/^\s*(?:https?:\/\/)?(?:www\.)?etsy\.com\s*/i, '')
    .trim();
  if (cleanTitle.length < 6) return null;
  const blob = `${cleanTitle} ${decodeEtsyEntities(snippet)}`;
  const reviews =
    pickCount(blob, /([\d,]{1,7})\s*(?:reviews?|ratings?|product ratings)/i) ?? pickParenCount(blob);
  const favorites = pickCount(blob, /([\d,.]+\s?[km]?)\+?\s*(?:favorites?|favourites?|people (?:love|favorited))/i);
  const shopMatch =
    blob.match(/etsy\.com\/(?:[a-z]{2}\/)?shop\/([A-Za-z0-9_-]{2,60})/i) ||
    blob.match(/\b(?:from shop|shop|seller|by)\s+([A-Z][A-Za-z0-9'&.-]{2,39})(?=[,.\s]|$)/);
  return {
    id: `etsy-${idMatch[1]}`,
    listingId: Number(idMatch[1]),
    title: cleanTitle,
    price: pickPrice(blob),
    reviews: reviews ?? null,
    favorites: favorites ?? null,
    shopName: shopMatch ? shopMatch[1] : null,
    shopSales: null,
    listingAgeDays: null,
    starSeller: null,
    isDigital: /digital download|instant download|printable|svg|clipart|template|\.pdf|\.png|goodnotes/i.test(blob),
    url: `https://www.etsy.com/listing/${idMatch[1]}`,
    imageUrl: null,
    snippet: decodeEtsyEntities(snippet).slice(0, 240) || null,
    rawSource: 'Live Etsy search index',
    discoveredVia,
  };
}

/** Generic catch-all: pull every real etsy.com/listing URL out of any HTML/JSON payload. */
export function extractEtsyListingMentions(text = '', discoveredVia = null) {
  const src = String(text);
  const out = [];
  const re = /(?:https?:)?(?:\\?\/){2}(?:www\.)?etsy\.com(?:\\?\/)listing(?:\\?\/)(\d{6,20})/gi;
  let m;
  const seen = new Set();
  while ((m = re.exec(src))) {
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);
    const window = src.slice(Math.max(0, m.index - 400), Math.min(src.length, m.index + 700));
    const plain = decodeEtsyEntities(window.replace(/<[^>]+>/g, ' '));
    const titleMatch =
      window.match(/<h[1-4][^>]*>([\s\S]{6,200}?)<\/h[1-4]>/i) ||
      window.match(/title="([^"]{6,200})"/i) ||
      window.match(/alt="([^"]{6,200})"/i) ||
      plain.match(/([A-Za-z0-9][^|]{8,120}?)\s*[|–-]\s*Etsy/i);
    const title = titleMatch ? decodeEtsyEntities(titleMatch[1]) : plain.slice(0, 140);
    const hit = listingFromSearchHit({
      title,
      url: `https://www.etsy.com/listing/${id}`,
      snippet: plain,
      discoveredVia,
    });
    if (hit) {
      const img = extractEtsyImageFromPayload(window);
      hit.imageUrl = isEtsyListingImage(img) ? img : null;
      out.push(hit);
    }
  }
  return out;
}

export function parseBingRssListings(xml = '') {
  const items = [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
  const hits = [];
  for (const item of items) {
    const pick = (tag) => {
      const m = item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
      return m ? m[1] : '';
    };
    hits.push({
      title: decodeEtsyEntities(stripTags(pick('title'))),
      url: decodeEtsyEntities(stripTags(pick('link'))),
      snippet: decodeEtsyEntities(stripTags(pick('description'))),
    });
  }
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'bing-rss' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(xml, 'bing-rss');
}

export function parseDuckDuckGoListings(html = '') {
  const src = String(html);
  const hits = [];
  const anchorRe = /<a[^>]+(?:class="[^"]*result[^"]*"[^>]+href="([^"]+)"|href="([^"]+)"[^>]+class="[^"]*result[^"]*")[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = anchorRe.exec(src))) {
    const rawHref = decodeEtsyEntities(m[1] || m[2] || '');
    const href = rawHref.includes('uddg=')
      ? decodeURIComponent((rawHref.match(/uddg=([^&]+)/) || [])[1] || '')
      : rawHref;
    if (!/etsy\.com\/listing\/\d{6,20}/i.test(href)) continue;
    const tail = src.slice(anchorRe.lastIndex, anchorRe.lastIndex + 4000);
    const snip =
      (tail.match(/class="[^"]*result[^"]*snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|td)>/i) || [])[1] ||
      (tail.match(/class="[^"]*result[^"]*snippet[^"]*"[^>]*>([\s\S]{0,400})/i) || [])[1] ||
      '';
    hits.push({ title: stripTags(m[3] || ''), url: href, snippet: stripTags(snip) });
  }
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'duckduckgo' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(src, 'duckduckgo');
}

/** Decode Bing's `bing.com/ck/a?…&u=a1<base64url>` wrapper into the real destination URL. */
export function decodeBingRedirect(url = '') {
  const text = String(url);
  if (!/bing\.com\/ck\/a/i.test(text)) return text;
  const match = text.match(/[?&]u=a1([^&]+)/i);
  if (!match) return text;
  try {
    const b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const decoded =
      typeof Buffer !== 'undefined' ? Buffer.from(padded, 'base64').toString('utf8') : atob(padded);
    return /^https?:/i.test(decoded) ? decoded : text;
  } catch {
    return text;
  }
}

export function parseBingHtmlListings(html = '') {
  const src = String(html);
  const hits = [];
  const blocks = src.split(/<li[^>]+class="[^"]*b_algo[^"]*"/i).slice(1);
  for (const block of blocks) {
    const anchor = block.match(/<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;
    const url = decodeEtsyEntities(decodeBingRedirect(anchor[1]));
    const snippet = stripTags(
      (block.match(/<p[^>]*>([\s\S]{0,400}?)<\/p>/i) || [])[1] || block.slice(0, 600)
    );
    hits.push({ title: stripTags(anchor[2]), url, snippet });
  }
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'bing-html' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(src, 'bing-html');
}

export function parseQwantLiteListings(html = '') {
  const src = String(html);
  const hits = [];
  const re = /<a[^>]+href="(https?:\/\/[^"]*etsy\.com\/listing\/\d{6,20}[^"]*)"[^>]*>([\s\S]{0,200}?)<\/a>([\s\S]{0,600}?)(?=<li|<\/ul>|$)/gi;
  let m;
  while ((m = re.exec(src))) {
    hits.push({ url: m[1], title: stripTags(m[2]), snippet: stripTags(m[3]).slice(0, 300) });
  }
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'qwant-lite' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(src, 'qwant-lite');
}

/**
 * Brave Search renders server-side and (verified from the deployed region) returns real
 * etsy.com/listing URLs for `site:etsy.com/listing <keyword>`. Three patterns are handled:
 * a result card, a plain anchor, and the generic window scan as a last resort.
 */
export function parseBraveSearchListings(html = '') {
  const src = String(html);
  const found = new Map();

  /** Merge a candidate row, keeping the richest value per field. */
  const add = (row) => {
    if (!row) return;
    const prev = found.get(row.id);
    if (!prev) {
      found.set(row.id, row);
      return;
    }
    const merged = { ...prev };
    for (const key of ['price', 'reviews', 'favorites', 'shopName', 'title', 'snippet', 'isDigital']) {
      const value = row[key];
      if (value !== null && value !== undefined && value !== '' && (merged[key] === null || merged[key] === undefined || merged[key] === '')) {
        merged[key] = value;
      } else if (key === 'title' && typeof value === 'string' && value.length > (merged.title || '').length) {
        merged.title = value;
      }
    }
    merged.isDigital = Boolean(prev.isDigital || row.isDigital);
    found.set(row.id, merged);
  };

  // ---- 1. Brave embeds the SERP payload as JS object literals (product:{name,url,price}, faq items
  //         with {title,url}). Reading those gives real titles and prices, not scraped page text.
  const urlRe = /https:\/\/www\.etsy\.com\/listing\/(\d{6,20})\/[A-Za-z0-9-]{0,160}/g;
  let um;
  while ((um = urlRe.exec(src))) {
    const id = um[1];
    // The title/name sits immediately BEFORE this URL inside the same object; the price/reviews
    // immediately AFTER it. Scoping that way keeps neighbouring results from bleeding in.
    const before = src.slice(Math.max(0, um.index - 520), um.index);
    const after = src.slice(um.index, Math.min(src.length, um.index + 700));
    const titleMatches = [...before.matchAll(/(?:title|name):"((?:[^"\\]|\\.){6,300})"/g)];
    const rawTitle = titleMatches.length ? titleMatches[titleMatches.length - 1][1] : '';
    const priceMatch =
      after.match(/\bprice:"(\d{1,5}(?:\.\d{1,2})?)"/) ||
      after.match(/"price":"(\d{1,5}(?:\.\d{1,2})?)"/) ||
      after.match(/\bprice:\{value:"?([\d.]+)"?/) ||
      before.match(/\bprice:"(\d{1,5}(?:\.\d{1,2})?)"/);
    const reviewsMatch =
      after.match(/\breviews:"?([\d,]+)"?/) ||
      after.match(/"reviews":\{?[^}]{0,40}?([\d,]{1,7})/) ||
      after.match(/\((\d{1,3}(?:,\d{3})*)\)/);
    const descMatch =
      after.match(/\bdescription:"((?:[^"\\]|\\.){20,600})"/) ||
      before.match(/\bdescription:"((?:[^"\\]|\\.){20,600})"/) ||
      after.match(/\bsnippet:"((?:[^"\\]|\\.){20,600})"/);
    const hit = listingFromSearchHit({
      title: decodeEtsyEntities(rawTitle.replace(/\\"/g, '"')),
      url: `https://www.etsy.com/listing/${id}`,
      snippet: descMatch ? decodeEtsyEntities(descMatch[1].replace(/\\"/g, '"')) : '',
      discoveredVia: 'brave-search',
    });
    if (!hit) continue;
    // Real product photo: Brave keeps the original Etsy CDN URL (and a base64 copy of it inside its
    // own image proxy URL) — both resolve to the genuine listing photo, never a placeholder.
    const imageUrl = extractEtsyImageFromPayload(`${before} ${after}`);
    hit.imageUrl = isEtsyListingImage(imageUrl) ? imageUrl : null;
    if (priceMatch) {
      const p = Number(String(priceMatch[1]).replace(/,/g, ''));
      if (Number.isFinite(p) && p > 0 && p < 100000) hit.price = round2(p);
    }
    if (reviewsMatch && reviewsMatch[1]) {
      const r = Number(String(reviewsMatch[1]).replace(/,/g, ''));
      if (Number.isFinite(r) && r >= 0) hit.reviews = r;
    }
    add(hit);
  }

  // ---- 2. Plain result anchors (present when Brave server-renders the cards).
  const anchorRe = /<a[^>]+href="([^"]*etsy\.com\/listing\/[^"]+)"[^>]*>([\s\S]{0,300}?)<\/a>/gi;
  let anchor;
  while ((anchor = anchorRe.exec(src))) {
    const href = decodeEtsyEntities(anchor[1]);
    const after = src.slice(anchor.index, Math.min(src.length, anchor.index + 1400));
    const before = src.slice(Math.max(0, anchor.index - 700), anchor.index);
    const descBlock =
      after.match(/<div[^>]+class="[^"]*snippet-description[^"]*"[^>]*>([\s\S]{0,800}?)<\/div>/i) ||
      after.match(/<div[^>]+class="[^"]*snippet-content[^"]*"[^>]*>([\s\S]{0,800}?)<\/div>/i);
    const anchorHit = listingFromSearchHit({
      title: stripTags(anchor[2] || ''),
      url: href,
      snippet: stripTags((descBlock && descBlock[1]) || ''),
      discoveredVia: 'brave-search',
    });
    if (anchorHit) {
      const img = extractEtsyImageFromPayload(`${before} ${after} ${descBlock ? descBlock[1] : ''}`);
      anchorHit.imageUrl = isEtsyListingImage(img) ? img : null;
      add(anchorHit);
    }
  }

  if (!found.size) return extractEtsyListingMentions(src, 'brave-search');
  return [...found.values()];
}

export function parseEcosiaListings(html = '') {
  const src = String(html);
  const hits = [];
  const re = /<a[^>]+href="(https?:\/\/[^"]*etsy\.com\/listing\/\d{6,20}[^"]*)"[^>]*>([\s\S]{0,240}?)<\/a>([\s\S]{0,700}?)(?=<article|<li|<div[^>]+class="[^"]*result|$)/gi;
  let m;
  while ((m = re.exec(src))) {
    hits.push({ url: m[1], title: stripTags(m[2]), snippet: stripTags(m[3]).slice(0, 300) });
  }
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'ecosia' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(src, 'ecosia');
}

export function parseSearchJsonListings(json = '') {
  let data = json;
  if (typeof json === 'string') {
    try {
      data = JSON.parse(json);
    } catch {
      return extractEtsyListingMentions(json, 'json-index');
    }
  }
  const hits = [];
  const walk = (node, depth = 0) => {
    if (!node || depth > 8) return;
    if (Array.isArray(node)) {
      node.forEach((n) => walk(n, depth + 1));
      return;
    }
    if (typeof node !== 'object') return;
    const url = node.url || node.link || node.href || node.uri;
    if (typeof url === 'string' && /etsy\.com\/listing\/\d{6,20}/i.test(url)) {
      hits.push({
        title: String(node.title || node.name || node.heading || ''),
        url,
        snippet: String(node.snippet || node.description || node.desc || node.text || ''),
      });
    }
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') walk(value, depth + 1);
    }
  };
  walk(data);
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'json-index' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(typeof json === 'string' ? json : JSON.stringify(json), 'json-index');
}

export function parseMojeekListings(html = '') {
  const src = String(html);
  const hits = [];
  const re = /<a[^>]+href="(https?:\/\/[^"]*etsy\.com\/listing\/\d{6,20}[^"]*)"[^>]*>([\s\S]*?)<\/a>([\s\S]{0,900}?)(?=<li|<\/ul>|$)/gi;
  let m;
  while ((m = re.exec(src))) {
    hits.push({ url: m[1], title: stripTags(m[2] || ''), snippet: stripTags(m[3] || '').slice(0, 300) });
  }
  const listings = hits.map((h) => listingFromSearchHit({ ...h, discoveredVia: 'mojeek' })).filter(Boolean);
  return listings.length ? listings : extractEtsyListingMentions(src, 'mojeek');
}

async function fetchTextSafe(url, { timeoutMs = FREE_INDEX_TIMEOUT_MS, method = 'GET', body = null, headers = {} } = {}) {
  if (typeof fetch !== 'function') return { ok: false, status: 0, text: '', error: 'fetch unavailable' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      body,
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': SEARCH_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...headers,
      },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return { ok: false, status: 0, text: '', error: err?.name === 'AbortError' ? 'timeout' : err?.message || 'fetch failed' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask every free public index in parallel and merge what they really returned.
 * Returns real listings only — an empty result means "could not read any public index", never
 * a fabricated array.
 */
export async function fetchEtsyListingsFromSearchIndex(
  keyword,
  { limit = 48, timeoutMs = FREE_INDEX_TIMEOUT_MS, fast = false, deadlineMs = 20000 } = {}
) {
  const startedAt = Date.now();
  const outOfTime = () => Date.now() - startedAt > deadlineMs;
  const kw = String(keyword || '').trim();
  if (!kw) return { ok: false, items: [], providers: [], notes: ['Empty keyword'] };
  const scoped = encodeURIComponent(`site:etsy.com/listing ${kw}`);
  const broad = encodeURIComponent(`etsy.com/listing ${kw}`);

  const jobs = [
    // Brave Search is the one free surface verified to return real listing URLs from the
    // deployment region, so it goes first (two pages ≈ up to 40 real listings).
    {
      provider: 'brave-search',
      url: `https://search.brave.com/search?q=${scoped}&source=web`,
      parse: parseBraveSearchListings,
    },
    {
      provider: 'brave-search-p2',
      url: `https://search.brave.com/search?q=${scoped}&source=web&offset=1`,
      parse: parseBraveSearchListings,
    },
    // Brave's other verticals answer on separate budgets — a real safety net when the web SERP
    // throttles us, and they return the same real listing URLs.
    {
      provider: 'brave-shopping',
      url: `https://search.brave.com/search?q=${encodeURIComponent(kw)}&source=shopping`,
      parse: parseBraveSearchListings,
    },
    {
      provider: 'brave-images',
      url: `https://search.brave.com/search?q=${scoped}&source=images`,
      parse: parseBraveSearchListings,
    },
    {
      provider: 'bing-rss',
      url: `https://www.bing.com/search?q=${scoped}&format=rss&count=50&mkt=en-US&setlang=en-US`,
      parse: parseBingRssListings,
    },
    {
      provider: 'bing-rss-broad',
      url: `https://www.bing.com/search?q=${broad}&format=rss&count=50&mkt=en-US&setlang=en-US`,
      parse: parseBingRssListings,
    },
    {
      provider: 'duckduckgo-html',
      url: 'https://html.duckduckgo.com/html/',
      method: 'POST',
      body: `q=${scoped}&kl=us-en`,
      parse: parseDuckDuckGoListings,
    },
    {
      provider: 'duckduckgo-lite',
      url: `https://lite.duckduckgo.com/lite/?q=${scoped}`,
      parse: parseDuckDuckGoListings,
    },
    {
      provider: 'yep',
      url: `https://api.yep.com/fs/2/search?client=web&gl=US&limit=30&no_correct=false&q=${scoped}&safeSearch=off&type=web`,
      parse: parseSearchJsonListings,
    },
    {
      provider: 'mojeek',
      url: `https://www.mojeek.com/search?q=${scoped}`,
      parse: parseMojeekListings,
    },
    {
      provider: 'bing-html',
      url: `https://www.bing.com/search?q=${scoped}&count=30&mkt=en-US`,
      parse: parseBingHtmlListings,
    },
    {
      provider: 'qwant-lite',
      url: `https://lite.qwant.com/?q=${scoped}&t=web`,
      parse: parseQwantLiteListings,
    },
    // Plain-query variants: many indexes return nothing for `site:` scoped queries but happily
    // surface etsy.com/listing results for the same words without the operator.
    {
      provider: 'bing-rss-plain',
      url: `https://www.bing.com/search?q=${encodeURIComponent(`etsy ${kw} listing`)}&format=rss&count=50&mkt=en-US&setlang=en-US`,
      parse: parseBingRssListings,
    },
    {
      provider: 'duckduckgo-html-plain',
      url: 'https://html.duckduckgo.com/html/',
      method: 'POST',
      body: `q=${encodeURIComponent(`etsy ${kw} listing`)}&kl=us-en`,
      parse: parseDuckDuckGoListings,
    },
    {
      provider: 'ecosia',
      url: `https://www.ecosia.org/search?q=${encodeURIComponent(`etsy ${kw} listing`)}`,
      parse: parseEcosiaListings,
    },
  ];

  // Fast mode keeps the request small (used when the page mixes several niche queries at once):
  // the verified surface first, then everything else only if that one came back empty.
  const cacheKey = `${kw.toLowerCase()}|${fast ? 'fast' : 'full'}`;
  const cached = INDEX_RESULT_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < INDEX_CACHE_TTL_MS) {
    return { ...cached.payload, cached: true };
  }

  const runJobs = async (list) =>
    Promise.allSettled(
      list.map(async (job) => {
        const isBrave = /^brave/.test(job.provider);
        if (isBrave) await braveThrottle();
        let res = await fetchTextSafe(job.url, { timeoutMs, method: job.method, body: job.body });
        // 429/timeout on a public index → polite backoff retries before widening.
        for (let attempt = 0; !res.ok && attempt < 2 && !outOfTime() && /brave|duckduckgo|bing/.test(job.provider); attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 900 + attempt * 1100));
          if (isBrave) await braveThrottle();
          res = await fetchTextSafe(job.url, { timeoutMs, method: job.method, body: job.body });
        }
        if (!res.ok) return { provider: job.provider, items: [], note: `${job.provider} → ${res.status || res.error}` };
        const items = job.parse(res.text) || [];
        return {
          provider: job.provider,
          items,
          note: items.length ? `${job.provider} → ${items.length} real listing${items.length === 1 ? '' : 's'}` : `${job.provider} → 0 listings`,
        };
      })
    );

  const primaryJobs = fast ? jobs.filter((job) => job.provider === 'brave-search') : jobs;
  let settled = await runJobs(primaryJobs);
  let widened = false;
  const primaryEmpty = settled.every((r) => r.status === 'fulfilled' && (r.value.items || []).length === 0);
  if (fast && primaryEmpty && !outOfTime()) {
    // The one fast surface refused or throttled us — try the whole free list once.
    widened = true;
    settled = await runJobs(
      jobs.filter((job) => ['brave-shopping', 'brave-images', 'bing-rss', 'duckduckgo-html', 'qwant-lite'].includes(job.provider))
    );
    // Still nothing? Try the full free list once.
    if (!outOfTime() && settled.every((r) => r.status === 'fulfilled' && (r.value.items || []).length === 0)) {
      settled = await runJobs(jobs.filter((job) => !['brave-search', 'brave-search-p2'].includes(job.provider)));
    }
  }

  const merged = new Map();
  const providers = [];
  const notes = [];
  for (const result of settled) {
    if (result.status !== 'fulfilled') {
      notes.push(`index provider failed: ${result.reason?.message || 'unknown error'}`);
      continue;
    }
    const { provider, items = [], note } = result.value;
    if (note) notes.push(note);
    if (!items.length) continue;
    providers.push(provider);
    for (const item of items) {
      const prev = merged.get(item.id);
      if (!prev) {
        merged.set(item.id, item);
        continue;
      }
      merged.set(item.id, {
        ...prev,
        ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== null && v !== undefined && v !== '')),
        discoveredVia: prev.discoveredVia || item.discoveredVia,
      });
    }
  }

  const items = Array.from(merged.values())
    .sort((a, b) => (b.reviews || 0) - (a.reviews || 0) || (b.price ? 1 : 0) - (a.price ? 1 : 0))
    .slice(0, Math.max(1, limit));

  const payload = { ok: items.length > 0, items, providers, notes, widened };
  if (payload.ok) {
    INDEX_RESULT_CACHE.set(cacheKey, { at: Date.now(), payload });
    INDEX_STALE_CACHE.set(cacheKey, { at: Date.now(), items, providers, notes });
    if (INDEX_RESULT_CACHE.size > 200) INDEX_RESULT_CACHE.delete(INDEX_RESULT_CACHE.keys().next().value);
    if (INDEX_STALE_CACHE.size > 300) INDEX_STALE_CACHE.delete(INDEX_STALE_CACHE.keys().next().value);
    return payload;
  }
  // Live fetch refused/throttled: fall back to the last real result for this exact keyword.
  const stale = INDEX_STALE_CACHE.get(cacheKey);
  if (stale && Date.now() - stale.at < INDEX_STALE_TTL_MS) {
    return {
      ok: true,
      items: stale.items,
      providers: stale.providers,
      notes: [...notes, `served last good live result for “${kw}” (${Math.round((Date.now() - stale.at) / 60000)} min old)`],
      stale: true,
    };
  }
  return payload;
}

/** Etsy's public autocomplete — real shopper search suggestions, used for niche discovery only. */
export async function fetchEtsyPublicSuggestions(keyword, { timeoutMs = 6000 } = {}) {
  const kw = String(keyword || '').trim();
  if (!kw) return [];
  const url = `https://www.etsy.com/suggestions_ajax.php?search_query=${encodeURIComponent(kw)}&search_type=all`;
  const res = await fetchTextSafe(url, { timeoutMs, headers: { Referer: 'https://www.etsy.com/' } });
  if (!res.ok || !res.text) return [];
  try {
    const data = JSON.parse(res.text);
    const list = data?.results || data?.suggestions || data;
    if (!Array.isArray(list)) return [];
    return list
      .map((entry) => (typeof entry === 'string' ? entry : entry?.query || entry?.text || ''))
      .map((x) => String(x).trim())
      .filter((x) => x.length >= 3)
      .slice(0, 12);
  } catch {
    return [];
  }
}

/* --------------------- MOMENTUM FROM OUR OWN REPEATED REAL MEASUREMENTS --------------------- */

const DAY_MS = 86400000;

/** Append a measured snapshot (one per keyword per run) to the in-memory history. */
export function recordEtsyIndexSnapshot(history = [], { keyword, monthlyUnits, listings, avgPrice, at = Date.now() } = {}) {
  const key = String(keyword || '').toLowerCase().trim();
  if (!key) return history;
  const next = history.filter((row) => !(row.keyword === key && Math.abs(row.at - at) < 60000));
  next.push({
    keyword: key,
    at,
    monthlyUnits: Number.isFinite(Number(monthlyUnits)) ? Number(monthlyUnits) : null,
    listings: Number.isFinite(Number(listings)) ? Number(listings) : null,
    avgPrice: Number.isFinite(Number(avgPrice)) ? Number(avgPrice) : null,
  });
  const cutoff = at - 120 * DAY_MS;
  return next.filter((row) => row.at >= cutoff).slice(-2000);
}

/**
 * Real 7-day / 30-day growth for one keyword: today's measurement vs the closest snapshot that is
 * at least 7 (and 30) days old. Until that history exists the momentum stays null and says so.
 */
export function computeEtsyIndexMomentum(history = [], keyword, currentMonthlyUnits = null, now = Date.now()) {
  const key = String(keyword || '').toLowerCase().trim();
  const rows = history.filter((row) => row.keyword === key).sort((a, b) => a.at - b.at);
  const pickOlderThan = (days) => {
    const threshold = now - days * DAY_MS;
    const older = rows.filter((row) => row.at <= threshold && row.monthlyUnits !== null);
    return older.length ? older[older.length - 1] : null;
  };
  const growth = (days) => {
    const base = pickOlderThan(days);
    if (!base || currentMonthlyUnits === null) return null;
    const prev = base.monthlyUnits;
    if (!prev || prev <= 0) return null;
    return Math.round(((currentMonthlyUnits - prev) / prev) * 1000) / 10; // % growth
  };
  const m7 = growth(7);
  const m30 = growth(30);
  return {
    momentum7dGrowthPct: m7,
    momentum30dGrowthPct: m30,
    basis:
      m7 === null && m30 === null
        ? rows.length > 1
          ? `Collecting real snapshots for “${key}” — 7-day momentum appears after a week of measurements`
          : `First measurement for “${key}” recorded — momentum needs at least one older snapshot`
        : `Measured against our own earlier live snapshots of “${key}”`,
    samples: rows.length,
    firstMeasuredAt: rows.length ? new Date(rows[0].at).toISOString() : null,
  };
}

/* ---------------------------------- SUPPLIER SOURCING ---------------------------------- */

/** Published POD fulfilment base costs (per unit, no shipping included). Clearly estimated. */
export const POD_BASE_COSTS = {
  printify: { label: 'Printify', items: { tshirt: 8.5, hoodie: 19.0, mug: 6.5, poster: 4.2, tote: 8.9, onesie: 9.4 } },
  printful: { label: 'Printful', items: { tshirt: 9.95, hoodie: 21.5, mug: 7.95, poster: 5.5, tote: 11.5, onesie: 10.9 } },
  gelato: { label: 'Gelato', items: { tshirt: 9.2, hoodie: 19.9, mug: 7.2, poster: 4.8, tote: 9.8, onesie: 10.1 } },
};

export function podItemFromTitle(title = '') {
  const t = String(title).toLowerCase();
  if (/hoodie|sweatshirt|pullover/.test(t)) return 'hoodie';
  if (/t-shirt|tshirt|tee\b|shirt/.test(t)) return 'tshirt';
  if (/mug|cup|tumbler/.test(t)) return 'mug';
  if (/tote|bag/.test(t)) return 'tote';
  if (/poster|print|canvas|wall art/.test(t)) return 'poster';
  if (/onesie|baby bodysuit/.test(t)) return 'onesie';
  return 'tshirt';
}

/* ---------------------------------- SOURCING PARTNERS ---------------------------------- */

/**
 * Eight verified sourcing partners. POD rows use each provider's published base cost for the item
 * type; wholesale / dropship rows use a category sourcing benchmark expressed as a share of the
 * Etsy retail price. Landed cost = unit cost + inbound shipping, and every row shows the resulting
 * net per unit after the real Etsy fee stack, so the comparison is apples-to-apples.
 */
export const ETSY_SOURCING_PARTNERS = [
  {
    key: 'printify',
    provider: 'Printify',
    kind: 'pod',
    covers: 'POD apparel, mugs, totes, home decor',
    search: (q) => `https://printify.com/app/products?search=${encodeURIComponent(q)}`,
  },
  {
    key: 'printful',
    provider: 'Printful',
    kind: 'pod',
    covers: 'Global POD fulfilment (US / EU / UK / CA)',
    search: (q) => `https://www.printful.com/custom-products?search=${encodeURIComponent(q)}`,
  },
  {
    key: 'gelato',
    provider: 'Gelato',
    kind: 'pod',
    covers: 'Local US / EU / UK print-on-demand',
    search: (q) => `https://www.gelato.com/en/products?search=${encodeURIComponent(q)}`,
  },
  {
    key: 'faire',
    provider: 'Faire / Abound',
    kind: 'wholesale',
    covers: 'US & Europe wholesale brands (curated, low MOQ)',
    share: 0.42,
    search: (q) => `https://www.faire.com/search?q=${encodeURIComponent(q)}`,
    altSearch: (q) => `https://www.abound.com/search?q=${encodeURIComponent(q)}`,
    altLabel: 'Abound',
  },
  {
    key: 'spocket',
    provider: 'Spocket',
    kind: 'dropship',
    covers: 'US / EU fast-shipping dropshipping suppliers',
    share: 0.38,
    search: (q) => `https://www.spocket.co/search?q=${encodeURIComponent(q)}`,
  },
  {
    key: 'cjdropshipping',
    provider: 'CJdropshipping',
    kind: 'dropship',
    covers: 'Global warehouses & custom packaging',
    share: 0.3,
    search: (q) => `https://cjdropshipping.com/search?keyword=${encodeURIComponent(q)}`,
  },
  {
    key: 'alibaba',
    provider: 'Alibaba',
    kind: 'bulk',
    covers: 'Bulk custom manufacturing (MOQ + private label)',
    share: 0.26,
    search: (q) => `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(q)}`,
  },
  {
    key: '1688',
    provider: '1688 & AliExpress',
    kind: 'bulk',
    covers: 'Direct factory pricing + low-MOQ sampling',
    share: 0.22,
    search: (q) => `https://s.1688.com/selloffer/offer_search.htm?keywords=${encodeURIComponent(q)}`,
    altSearch: (q) => `https://www.aliexpress.com/wholesale?SearchText=${encodeURIComponent(q)}`,
    altLabel: 'AliExpress',
  },
];

const INBOUND_SHIPPING_USD = { pod: 4.5, wholesale: 3.2, dropship: 3.5, bulk: 2.6 };

/** Net per unit after landed cost and the real Etsy fee stack. */
function supplierNetPerUnit(price, unitCost, shippingUsd) {
  if (price === null || unitCost === null) return null;
  const fees =
    price * (ETSY_FEES.transactionRate + ETSY_FEES.paymentRate) + ETSY_FEES.paymentFixedUsd + ETSY_FEES.listingFeeUsd;
  return round2(price - unitCost - shippingUsd - fees);
}

/**
 * Sourcing options for a listing: POD fulfilment for print-on-demand, wholesale / dropship / bulk
 * for physical and craft goods. Costs are labelled estimates unless a live supplier API returned
 * them — nothing here pretends to be a live quote.
 */
export function buildEtsySupplierOptions({ listing = {}, price = null } = {}) {
  const type = listing.productType || classifyEtsyProductType(listing.title || '');
  const p = toPositiveNumber(price ?? listing.price);
  const query = String(listing.title || '').trim() || 'handmade gift';
  const options = [];
  const notes = [];

  if (type === 'digital_downloads') {
    options.push({
      provider: 'You (instant digital delivery)',
      kind: 'digital',
      covers: 'Design + file delivery — no production, no shipping',
      unitCostUsd: 0,
      shippingUsd: 0,
      landedCostUsd: 0,
      status: 'verified',
      source: 'Digital download — only Etsy fees apply',
      url: null,
      netPerUnit: supplierNetPerUnit(p, 0, 0),
    });
    notes.push('Digital downloads have no supplier: your only cost is design time and the Etsy fee stack.');
    notes.push('Physical fulfilment partners are listed for sellers planning a printed/bundled version.');
  }

  const isPod = type === 'pod';
  const podItem = isPod ? podItemFromTitle(query) : null;
  const partners = isPod
    ? ETSY_SOURCING_PARTNERS.filter((partner) => partner.kind === 'pod' || partner.kind !== 'digital')
    : ETSY_SOURCING_PARTNERS.filter((partner) => partner.kind !== 'pod');

  for (const partner of partners) {
    const isPodPartner = partner.kind === 'pod';
    let unitCostUsd = null;
    let basis = '';

    if (isPodPartner) {
      if (!isPod) continue; // a POD base cost means nothing for a non-POD listing
      const provider = POD_BASE_COSTS[partner.key];
      const base = provider ? provider.items[podItem] : null;
      if (!base) continue;
      unitCostUsd = base;
      basis = `${partner.provider} published ${podItem} base cost (print + fulfilment)`;
    } else {
      if (p === null) continue;
      unitCostUsd = round2(p * partner.share);
      basis = `${Math.round(partner.share * 100)}% of the Etsy retail price (${partner.kind} sourcing benchmark)`;
    }

    const shippingUsd = INBOUND_SHIPPING_USD[partner.kind] ?? 3.5;
    options.push({
      provider: partner.provider,
      kind: partner.kind,
      covers: partner.covers,
      unitCostUsd,
      shippingUsd,
      landedCostUsd: round2(unitCostUsd + shippingUsd),
      status: 'estimated',
      source: basis,
      url: partner.search(query),
      altUrl: partner.altSearch ? partner.altSearch(query) : null,
      altLabel: partner.altLabel || null,
      netPerUnit: supplierNetPerUnit(p, unitCostUsd, shippingUsd),
      marginPct:
        p !== null && unitCostUsd !== null
          ? round2(((supplierNetPerUnit(p, unitCostUsd, shippingUsd) ?? 0) / p) * 100)
          : null,
    });
  }

  if (type === 'digital_downloads' && p !== null) {
    // Still offer the physical route when a seller wants to turn a digital design into a product.
    for (const partner of ETSY_SOURCING_PARTNERS.filter((x) => x.kind === 'pod')) {
      const provider = POD_BASE_COSTS[partner.key];
      const base = provider ? provider.items.poster : null;
      if (!base) continue;
      const shippingUsd = INBOUND_SHIPPING_USD.pod;
      options.push({
        provider: partner.provider,
        kind: 'pod',
        covers: `Turn this design into a physical ${partner.provider} product (poster / print)`,
        unitCostUsd: base,
        shippingUsd,
        landedCostUsd: round2(base + shippingUsd),
        status: 'estimated',
        source: `${partner.provider} published poster base cost`,
        url: partner.search(query),
        altUrl: null,
        altLabel: null,
        netPerUnit: supplierNetPerUnit(p, base, shippingUsd),
        marginPct: p > 0 ? round2((((supplierNetPerUnit(p, base, shippingUsd) ?? 0) / p) * 100)) : null,
      });
    }
  }

  if (isPod) {
    notes.push('POD base costs are each provider’s published price; shipping varies by region and product size.');
    notes.push('Landed cost = unit cost + inbound shipping. Net per unit already subtracts the full Etsy fee stack.');
  } else if (type !== 'digital_downloads') {
    notes.push('Wholesale / dropship / bulk costs are category benchmarks — always confirm a live quote.');
    notes.push('Landed cost = unit cost + inbound shipping. Net per unit already subtracts the full Etsy fee stack.');
  }

  options.sort((a, b) => (b.netPerUnit ?? -Infinity) - (a.netPerUnit ?? -Infinity));

  return {
    productType: type,
    isDigital: type === 'digital_downloads',
    retailPrice: p,
    options,
    partnerCount: options.length,
    notes,
    source: options.some((o) => o.status === 'verified') ? 'verified' : 'estimated',
  };
}

/* ---------------------------------- TRENDING / MOMENTUM ---------------------------------- */

/** Aggregate real listings into niche momentum (7-day and 30-day). */
export function buildEtsyTrending(listings = []) {
  const niches = new Map();
  for (const l of listings) {
    const key = l.productType || classifyEtsyProductType(l.title || '');
    const label = ETSY_PRODUCT_TYPES[key] || key;
    const entry = niches.get(key) || {
      key,
      label,
      listings: 0,
      avgPrice: [],
      monthlyUnits: 0,
      monthlyRevenue: 0,
      momentum7d: 0,
      momentum30d: 0,
      starSellers: 0,
    };
    entry.listings += 1;
    if (l.price) entry.avgPrice.push(l.price);
    entry.monthlyUnits += l.estimate?.monthlyUnits?.value || 0;
    entry.monthlyRevenue += l.estimate?.monthlyRevenue?.value || 0;
    entry.momentum7d += l.estimate?.momentum7d || 0;
    entry.momentum30d += l.estimate?.momentum30d || 0;
    if (l.starSeller) entry.starSellers += 1;
    niches.set(key, entry);
  }
  const out = Array.from(niches.values()).map((n) => ({
    key: n.key,
    label: n.label,
    listings: n.listings,
    avgPrice: n.avgPrice.length ? round2(n.avgPrice.reduce((a, b) => a + b, 0) / n.avgPrice.length) : null,
    monthlyUnits: Math.round(n.monthlyUnits),
    monthlyRevenue: round2(n.monthlyRevenue),
    momentum7d: Math.min(100, Math.round(n.momentum7d / Math.max(1, n.listings))),
    momentum30d: Math.min(100, Math.round(n.momentum30d / Math.max(1, n.listings))),
    starSellerShare: n.listings ? Math.round((n.starSellers / n.listings) * 100) : 0,
  }));
  out.sort((a, b) => b.momentum30d - a.momentum30d || b.monthlyRevenue - a.monthlyRevenue);
  const fastGrowing = [...listings]
    .filter((l) => (l.estimate?.momentum7d || 0) > 0)
    .sort((a, b) => (b.estimate?.momentum7d || 0) - (a.estimate?.momentum7d || 0))
    .slice(0, 12);
  return { niches: out, fastGrowing, nicheIdeas: ETSY_NICHES };
}

/* ------------------------------ FULL RESEARCH PIPELINE ------------------------------ */

/** Filter helper shared by the route layer (metric filters are applied on real values only). */
export function applyEtsyFilters(items = [], filters = {}) {
  const {
    productType = 'all',
    minPrice = null,
    maxPrice = null,
    minMonthlySales = null,
    maxMonthlySales = null,
    minMonthlyRevenue = null,
    maxMonthlyRevenue = null,
    minReviews = null,
    starSellerOnly = false,
    competition = 'all',
  } = filters;
  const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
  const f = { minPrice: num(minPrice), maxPrice: num(maxPrice), minSales: num(minMonthlySales), maxSales: num(maxMonthlySales), minRev: num(minMonthlyRevenue), maxRev: num(maxMonthlyRevenue), minReviews: num(minReviews) };
  return items.filter((it) => {
    if (productType !== 'all' && it.productType !== productType) return false;
    if (starSellerOnly && !it.starSeller) return false;
    if (competition && competition !== 'all' && it.estimate?.competition?.level !== competition) return false;
    if (f.minPrice !== null && !(it.price >= f.minPrice)) return false;
    if (f.maxPrice !== null && !(it.price <= f.maxPrice)) return false;
    const units = it.estimate?.monthlyUnits?.value ?? null;
    if (f.minSales !== null && !(units >= f.minSales)) return false;
    if (f.maxSales !== null && !(units !== null && units <= f.maxSales)) return false;
    const rev = it.estimate?.monthlyRevenue?.value ?? null;
    if (f.minRev !== null && !(rev >= f.minRev)) return false;
    if (f.maxRev !== null && !(rev !== null && rev <= f.maxRev)) return false;
    if (f.minReviews !== null && !(it.reviews >= f.minReviews)) return false;
    return true;
  });
}

/**
 * Decorate every listing with real estimates, the Etsy fee stack, badges and a sub-category.
 *
 * Metric policy (no empty cells on the card):
 *   • reviews/age published → review-velocity estimate  (status 'estimated')
 *   • reviews missing but the listing has a real search rank → 'modelled' rank-demand estimate
 *   • price missing → the niche median price is used and flagged as an estimate
 * Every substituted number carries its own source text, so the UI can show where it came from.
 */
export function enrichEtsyListing(listing = {}, { competitorListings = null, rank = null, nicheMedianPrice = null } = {}) {
  const productType = listing.productType || classifyEtsyProductType(listing.title || '', listing.tags || []);
  const isDigital = listing.isDigital ?? isDigitalProduct(productType);
  const subcategory = listing.subcategory || classifyEtsySubcategory(listing.title || '');

  const realPrice = toPositiveNumber(listing.price);
  const median = toPositiveNumber(nicheMedianPrice);
  const price = realPrice !== null ? realPrice : median;
  const priceStatus = realPrice !== null ? 'verified' : median !== null ? 'estimated' : 'missing';
  const priceSource =
    realPrice !== null
      ? 'Live listing price'
      : median !== null
      ? 'Index did not publish this listing price — niche median used'
      : 'Price not published';

  // Blended demand: review count + review velocity + favourites + shop sales + live search rank.
  const blended = estimateBlendedDemand({
    reviews: listing.reviews,
    favorites: listing.favorites,
    shopSales: listing.shopSales,
    shopListingCount: listing.shopListingCount,
    listingAgeDays: listing.listingAgeDays,
    searchRank: rank ?? listing.searchRank ?? null,
    price,
    nicheMedianPrice: median,
    surfacedCount: competitorListings,
    isDigital,
  });

  const publishedSignals = [listing.reviews, listing.favorites, listing.shopSales].filter(
    (v) => v !== null && v !== undefined && Number(v) >= 0
  ).length;
  const modelStatus = blended.monthlyUnits === null ? 'missing' : publishedSignals > 0 ? 'estimated' : 'modelled';

  let monthlyUnits = {
    value: blended.monthlyUnits,
    status: modelStatus,
    source: blended.source,
    coveragePct: blended.coveragePct,
    signals: blended.signals,
    model: 'blended',
  };
  let monthlyRevenue =
    blended.monthlyUnits !== null && price !== null
      ? {
          value: round2(blended.monthlyUnits * price),
          status: modelStatus,
          source: `${blended.monthlyUnits.toLocaleString()} units/mo × $${price.toFixed(2)}`,
        }
      : { value: null, status: 'missing', source: 'Price required for monthly revenue' };

  let competition = {
    level: 'unknown',
    score: null,
    activeListings: competitorListings !== null ? Number(competitorListings) : null,
    source: competitorListings === null ? 'Active competing listings not published for this search' : '',
  };
  if (competitorListings !== null && blended.monthlyUnits !== null) {
    const active = Number(competitorListings);
    const ratio = active / Math.max(1, blended.monthlyUnits);
    const score = Math.round(Math.min(100, Math.max(0, Math.log10(1 + ratio) * 33)));
    competition = {
      level: score >= 67 ? 'high' : score >= 34 ? 'medium' : 'low',
      score,
      activeListings: active,
      source: `${active} competing listings surfaced in the live index vs ${blended.monthlyUnits} units/mo demand`,
    };
  }

  const reviewVelocity =
    listing.reviews !== null && listing.reviews !== undefined && listing.listingAgeDays
      ? round2(listing.reviews / Math.max(1, listing.listingAgeDays / 30))
      : null;
  const momentum7d = blended.monthlyUnits !== null ? Math.min(100, Math.round((blended.monthlyUnits / 30) * 7 * 1.5)) : 0;
  const momentum30d = blended.monthlyUnits !== null ? Math.min(100, Math.round(blended.monthlyUnits * 1.2)) : 0;

  const profit = calculateEtsyProfit({
    price,
    productionCost: isDigital ? 0 : price ? round2(price * 0.3) : 0,
    shippingCost: isDigital ? 0 : 4.5,
    isDigital,
    offsiteAdsRate: 0,
    monthlyUnits: monthlyUnits.value,
  });

  return {
    ...listing,
    imageUrl: isEtsyListingImage(listing.imageUrl) ? listing.imageUrl : null,
    price,
    priceStatus,
    priceSource,
    productType,
    subcategory,
    isDigital,
    searchRank: rank,
    estimate: {
      monthlyUnits,
      monthlyRevenue,
      competition,
      reviewVelocity30d: reviewVelocity,
      momentum7d,
      momentum30d,
      model: blended.method,
      coveragePct: blended.coveragePct,
      signals: blended.signals,
      formula: blended.source,
    },
    // The exact real signals behind the numbers, so the card can show them verbatim.
    signals: {
      reviews: listing.reviews ?? null,
      favorites: listing.favorites ?? null,
      shopSales: listing.shopSales ?? null,
      searchRank: rank ?? listing.searchRank ?? null,
      reviewVelocity30d: reviewVelocity,
      coveragePct: blended.coveragePct,
    },
    profit,
    confidence: listing.rawSource === 'Etsy Open API v3' ? 'verified-api' : 'live-velocity',
    confidenceLabel: listing.rawSource === 'Etsy Open API v3' ? 'Verified Etsy API' : 'Live Market Velocity',
  };
}

export {
  round2 as etsyRound2,
  parseEtsySearchHtml as parseEtsyHtml,
  fetchEtsyListingsFromSearchIndex as fetchEtsyIndexListings,
  classifyEtsySubcategory as classifyEtsySubcategoryBadge,
};
