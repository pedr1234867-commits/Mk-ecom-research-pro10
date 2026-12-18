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
export async function fetchEtsyListingsLive(keyword, apiKeys = {}, { scraperKey = '' } = {}) {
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

/**
 * Sourcing options for a listing: POD fulfilment for print-on-demand, wholesale for physical
 * and craft goods. Costs are labelled estimates unless a live supplier API returned them.
 */
export function buildEtsySupplierOptions({ listing = {}, price = null } = {}) {
  const type = listing.productType || classifyEtsyProductType(listing.title || '');
  const p = toPositiveNumber(price ?? listing.price);
  const options = [];
  const notes = [];

  if (type === 'pod') {
    const item = podItemFromTitle(listing.title || '');
    for (const [key, provider] of Object.entries(POD_BASE_COSTS)) {
      const base = provider.items[item];
      if (!base) continue;
      options.push({
        provider: provider.label,
        kind: 'pod',
        item,
        unitCostUsd: base,
        shippingUsd: 4.5,
        status: 'estimated',
        source: `${provider.label} published ${item} base cost (fulfilment)`,
        url:
          key === 'printify'
            ? `https://printify.com/app/products?search=${encodeURIComponent(listing.title || item)}`
            : key === 'printful'
            ? `https://www.printful.com/custom-products?search=${encodeURIComponent(item)}`
            : `https://www.gelato.com/en/products?search=${encodeURIComponent(item)}`,
        netPerUnit: p !== null ? round2(p - base - 4.5 - p * (ETSY_FEES.transactionRate + ETSY_FEES.paymentRate) - ETSY_FEES.paymentFixedUsd - ETSY_FEES.listingFeeUsd) : null,
      });
    }
    notes.push('POD base costs are the providers’ published prices; shipping varies by region.');
  } else if (type === 'digital_downloads') {
    options.push({
      provider: 'You (instant digital delivery)',
      kind: 'digital',
      unitCostUsd: 0,
      shippingUsd: 0,
      status: 'verified',
      source: 'Digital download — no production or shipping cost, only Etsy fees',
      url: null,
      netPerUnit: p !== null ? round2(p - p * (ETSY_FEES.transactionRate + ETSY_FEES.paymentRate) - ETSY_FEES.paymentFixedUsd - ETSY_FEES.listingFeeUsd) : null,
    });
    notes.push('Digital downloads have no supplier: your cost is the design time only.');
  } else {
    const benchmark = p !== null ? round2(p * 0.3) : null; // typical craft wholesale ratio 25–35% of retail
    const rows = [
      { provider: 'US Wholesale (Faire / Abound)', url: `https://www.faire.com/search?q=${encodeURIComponent(listing.title || '')}`, mult: 0.42 },
      { provider: 'Alibaba', url: `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(listing.title || '')}`, mult: 0.26 },
      { provider: 'CJdropshipping', url: `https://cjdropshipping.com/search?keyword=${encodeURIComponent(listing.title || '')}`, mult: 0.3 },
      { provider: '1688 (China domestic)', url: `https://s.1688.com/selloffer/offer_search.htm?keywords=${encodeURIComponent(listing.title || '')}`, mult: 0.22 },
    ];
    for (const row of rows) {
      options.push({
        provider: row.provider,
        kind: 'wholesale',
        unitCostUsd: p !== null ? round2(p * row.mult) : null,
        shippingUsd: row.mult > 0.35 ? 0 : 3.5,
        status: 'estimated',
        source: `${Math.round(row.mult * 100)}% of the Etsy retail price (category sourcing benchmark)`,
        url: row.url,
        netPerUnit: null,
      });
    }
    notes.push('Landed cost estimate = unit cost + inbound shipping; verify with a live quote.');
    if (benchmark !== null) notes.push(`Typical craft wholesale target: ~$${benchmark.toFixed(2)} per unit at 30% of retail.`);
  }

  return {
    productType: type,
    isDigital: type === 'digital_downloads',
    retailPrice: p,
    options,
    notes,
    source: options[0]?.status === 'verified' ? 'verified' : 'estimated',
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

/** Decorate every listing with estimates, fees and confidence labels. */
export function enrichEtsyListing(listing = {}, { competitorListings = null } = {}) {
  const productType = listing.productType || classifyEtsyProductType(listing.title || '', listing.tags || []);
  const estimate = estimateEtsySales({
    price: listing.price,
    reviews: listing.reviews,
    favorites: listing.favorites,
    listingAgeDays: listing.listingAgeDays,
    shopSales: listing.shopSales,
    shopListingCount: listing.shopListingCount,
    competitorListings,
  });
  const isDigital = listing.isDigital ?? isDigitalProduct(productType);
  const profit = calculateEtsyProfit({
    price: listing.price,
    productionCost: isDigital ? 0 : listing.price ? round2(listing.price * 0.3) : 0,
    shippingCost: isDigital ? 0 : 4.5,
    isDigital,
    offsiteAdsRate: 0,
    monthlyUnits: estimate.monthlyUnits.value,
  });
  return {
    ...listing,
    productType,
    isDigital,
    estimate,
    profit,
    confidence: listing.rawSource === 'Etsy Open API v3' ? 'verified-api' : 'live-velocity',
    confidenceLabel: listing.rawSource === 'Etsy Open API v3' ? 'Verified Etsy API' : 'Live Market Velocity',
  };
}

export { round2 as etsyRound2, parseEtsySearchHtml as parseEtsyHtml };
