import {
  getCachedAsin,
  setCachedAsin,
  getCachedAmazonSearch,
  setCachedAmazonSearch,
  searchLocalAmazonDatabase,
} from '../db.js';

/**
 * Build an ordered, deduplicated ScraperAPI key rotation list:
 * 1. User's own BYOK key (if provided via Settings / browser localStorage)
 * 2. Primary ScraperAPI Key (#1)
 * 3. Backup ScraperAPI Key (#2)
 * 4. Backup ScraperAPI Key (#3)
 */
export function getOrderedScraperKeys(apiKeys = {}) {
  const candidates = [
    { key: apiKeys.byokScraperApiKey, label: 'BYOK ScraperAPI' },
    { key: apiKeys.scraperApiKey, label: 'ScraperAPI Key #1' },
    { key: apiKeys.scraperApiKey2, label: 'ScraperAPI Key #2' },
    { key: apiKeys.scraperApiKey3, label: 'ScraperAPI Key #3' },
  ];
  const seen = new Set();
  const ordered = [];
  for (const c of candidates) {
    const k = String(c.key || '').trim();
    if (k && !seen.has(k)) {
      seen.add(k);
      ordered.push({ key: k, label: c.label });
    }
  }
  return ordered;
}

/**
 * Live Product Extractor, Reliable Supplier Cost Engine & FX Rates Service
 *
 * - Shopify Public Store & Product JSON API (<store>/products.json) -> 100% FREE, NO API KEY, VERIFIED live data
 * - Amazon ASIN / URL Extractor -> 24-Hour Persistent DB Cache + Free-Tier API Waterfall:
 *   RapidAPI (Real-Time Amazon Data) -> Amazon ScraperAPI -> Bright Data -> Rainforest API -> Honest fallback
 * - Supplier Cost Engine -> Live CJ Dropshipping API when configured + direct Alibaba/1688/CJ links
 * - Live FX Rates -> open.er-api.com (free, no key) with 6-hour cache.
 */

let fxCache = {
  fetchedAt: 0,
  status: 'estimated',
  source: 'Fallback baseline rates',
  rates: { USD: 1, PKR: 278.5, GBP: 0.79, EUR: 0.92, AED: 3.67, CNY: 7.24, CAD: 1.38 },
};

export async function getLiveExchangeRates() {
  const sixHours = 6 * 60 * 60 * 1000;
  if (Date.now() - fxCache.fetchedAt < sixHours && fxCache.status === 'verified') {
    return fxCache;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
      headers: { 'User-Agent': 'EcomResearchPro/1.0' },
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.rates) {
        fxCache = {
          fetchedAt: Date.now(),
          updatedAt: data.time_last_update_utc || new Date().toISOString(),
          status: 'verified',
          source: 'open.er-api.com (Live FX)',
          rates: {
            USD: 1,
            PKR: Number((data.rates.PKR || 278.5).toFixed(2)),
            GBP: Number((data.rates.GBP || 0.79).toFixed(4)),
            EUR: Number((data.rates.EUR || 0.92).toFixed(4)),
            AED: Number((data.rates.AED || 3.67).toFixed(4)),
            CNY: Number((data.rates.CNY || 7.24).toFixed(4)),
            CAD: Number((data.rates.CAD || 1.38).toFixed(4)),
          },
        };
      }
    }
  } catch {
    // Keep fallback rates transparently marked as 'estimated'
  }
  return fxCache;
}

/**
 * Transparent category-based factory cost benchmark ratios (EXW China/Asia)
 * ONLY used when user explicitly requests an estimate — NEVER presented as verified!
 */
export const SUPPLIER_BENCHMARK_RATIOS = {
  home_kitchen: { lowRatio: 0.18, midRatio: 0.24, highRatio: 0.32, typicalMoq: 200, note: 'Alibaba/1688 Home & Kitchen EXW benchmark (18–32% of retail)' },
  electronics: { lowRatio: 0.26, midRatio: 0.35, highRatio: 0.45, typicalMoq: 100, note: 'Consumer Electronics OEM/ODM benchmark (26–45% of retail)' },
  electronics_accessories: { lowRatio: 0.14, midRatio: 0.21, highRatio: 0.30, typicalMoq: 300, note: 'Electronics Accessories EXW benchmark (14–30% of retail)' },
  beauty_health: { lowRatio: 0.12, midRatio: 0.18, highRatio: 0.26, typicalMoq: 500, note: 'Private-label Beauty/Personal Care benchmark (12–26% of retail)' },
  apparel: { lowRatio: 0.18, midRatio: 0.25, highRatio: 0.35, typicalMoq: 150, note: 'Cut-and-sew Apparel factory benchmark (18–35% of retail)' },
  footwear: { lowRatio: 0.22, midRatio: 0.30, highRatio: 0.40, typicalMoq: 100, note: 'Footwear OEM benchmark (22–40% of retail)' },
  toys_games: { lowRatio: 0.16, midRatio: 0.23, highRatio: 0.31, typicalMoq: 300, note: 'Toys & Games EXW benchmark (16–31% of retail)' },
  sports_outdoors: { lowRatio: 0.20, midRatio: 0.26, highRatio: 0.34, typicalMoq: 200, note: 'Sports & Outdoors EXW benchmark (20–34% of retail)' },
  pet_supplies: { lowRatio: 0.16, midRatio: 0.22, highRatio: 0.30, typicalMoq: 250, note: 'Pet Supplies EXW benchmark (16–30% of retail)' },
  general: { lowRatio: 0.20, midRatio: 0.26, highRatio: 0.34, typicalMoq: 200, note: 'General consumer goods EXW benchmark (20–34% of retail)' },
};

export function inferCategoryFromText(text = '') {
  const t = text.toLowerCase();
  if (/airpod|headphone|earbud|speaker|camera|smartwatch|laptop|tablet|keyboard|mouse|drone|projector/.test(t)) return 'electronics';
  if (/cable|charger|case|magsafe|adapter|screen protector|stand|mount|hub/.test(t)) return 'electronics_accessories';
  if (/shoe|sneaker|boot|sandal|jordan|air force|dunk|crocs|birkenstock|slipper/.test(t)) return 'footwear';
  if (/shirt|hoodie|jacket|legging|dress|pants|apparel|socks|hat|cap/.test(t)) return 'apparel';
  if (/serum|cream|shampoo|cleanser|skincare|beauty|makeup|oil|perfume|brush|massager|hair|dyson|olaplex|cerave/.test(t)) return 'beauty_health';
  if (/kitchen|spatula|tumbler|bottle|mug|blender|organizer|pillow|lamp|vacuum|coffee|pan|knife|stanley|yeti/.test(t)) return 'home_kitchen';
  if (/dog|cat|pet|leash|collar|litter|grooming/.test(t)) return 'pet_supplies';
  if (/yoga|dumbbell|resistance band|camping|hiking|golf|bike|fitness|gym/.test(t)) return 'sports_outdoors';
  if (/toy|lego|puzzle|game|doll|plush|nerf/.test(t)) return 'toys_games';
  return 'general';
}

export function extractAsin(input = '') {
  const trimmed = input.trim();
  if (/^[A-Z0-9]{10}$/.test(trimmed) && /[A-Z]/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/(?:\/dp\/|\/gp\/product\/|\/product\/|asin=)([A-Z0-9]{10})/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Lookup Supplier Cost via configured Supplier APIs (CJ Dropshipping / RapidAPI)
 * Returns verified live quotes when API keys are configured; otherwise returns
 * an explicit status explaining no live supplier API key is set + optional benchmark range.
 */
export async function lookupSupplierCost({ query, category = 'general', sellingPrice = null, apiKeys = {} }) {
  const results = [];

  // 1. Live CJ Dropshipping API if user supplied a token
  if (apiKeys.cjApiKey && query) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(
        `https://developers.cjdropshipping.com/api2.0/v1/product/list?productNameEn=${encodeURIComponent(query)}&pageSize=5`,
        {
          headers: { 'CJ-Access-Token': apiKeys.cjApiKey },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const list = json?.data?.list || [];
        for (const item of list.slice(0, 5)) {
          const price = Number(item.sellPrice);
          if (!Number.isNaN(price) && price > 0) {
            results.push({
              supplierName: 'CJ Dropshipping (Live API)',
              title: item.productNameEn,
              unitCost: price,
              moq: 1,
              weightLb: item.productWeight ? Number((Number(item.productWeight) / 453.592).toFixed(2)) : null,
              status: 'verified',
              source: 'CJ Dropshipping Live API',
              url: `https://cjdropshipping.com/product-p-${item.pid}.html`,
            });
          }
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 2. Build transparent Alibaba / 1688 / CJ search links for instant human verification
  const encoded = encodeURIComponent(query || '');
  const verificationLinks = [
    { name: 'Alibaba Suppliers', url: `https://www.alibaba.com/trade/search?SearchText=${encoded}` },
    { name: 'CJ Dropshipping', url: `https://cjdropshipping.com/search/${encoded}.html` },
    { name: 'AliExpress Wholesale', url: `https://www.aliexpress.com/wholesale?SearchText=${encoded}` },
    { name: '1688 Factory Direct', url: `https://s.1688.com/selloffer/offer_search.htm?keywords=${encoded}` },
  ];

  // 3. Optional Benchmark Range (strictly labeled ESTIMATED — never applied silently without user awareness)
  const bench = SUPPLIER_BENCHMARK_RATIOS[category] || SUPPLIER_BENCHMARK_RATIOS.general;
  const benchmarkEstimate =
    sellingPrice && sellingPrice > 0
      ? {
          lowUsd: Number((sellingPrice * bench.lowRatio).toFixed(2)),
          midUsd: Number((sellingPrice * bench.midRatio).toFixed(2)),
          highUsd: Number((sellingPrice * bench.highRatio).toFixed(2)),
          typicalMoq: bench.typicalMoq,
          status: 'estimated',
          source: bench.note,
        }
      : null;

  return {
    liveQuotes: results,
    hasLiveApiQuotes: results.length > 0,
    benchmarkEstimate,
    verificationLinks,
    notice:
      results.length > 0
        ? `Found ${results.length} live supplier quote(s) via connected API.`
        : 'No live supplier API connected. Use the direct Alibaba/CJ links to verify real factory quotes, or apply the clearly-marked ESTIMATED benchmark range below.',
  };
}

function parseWeightStringToLb(rawWeight) {
  if (!rawWeight) return null;
  const m = String(rawWeight).match(/([\d.]+)\s*(pounds?|lbs?|ounces?|oz|grams?|g|kg)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = m[2].toLowerCase();
  if (u.startsWith('oz') || u.startsWith('ounce')) return Number((n / 16).toFixed(3));
  if (u === 'g' || u.startsWith('gram')) return Number((n / 453.592).toFixed(3));
  if (u === 'kg') return Number((n * 2.20462).toFixed(3));
  return Number(n.toFixed(3));
}

function parsePriceNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : null;
  const cleaned = String(val).replace(/[^0-9.]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * 100% FREE Shopify Full-Store Catalog Importer via public /products.json (NO API key needed!)
 * Accepts any Shopify store domain (e.g. "https://tentree.com" or "fellowproducts.com").
 */
export async function fetchShopifyStoreCatalog(rawStoreInput, limit = 24) {
  let raw = String(rawStoreInput || '').trim();
  if (!raw) throw new Error('Please enter a Shopify store URL (e.g. https://storename.com).');
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Invalid store URL format. Example: https://fellowproducts.com');
  }

  const origin = parsed.origin;
  const domain = parsed.hostname;
  const clampedLimit = Math.min(50, Math.max(5, Number(limit) || 24));
  const bestSellingUrl = `${origin}/collections/all/products.json?sort_by=best-selling&limit=${clampedLimit}`;
  const fallbackJsonUrl = `${origin}/products.json?limit=${clampedLimit}`;

  let jsonUrl = bestSellingUrl;
  let data = null;

  for (const candidateUrl of [bestSellingUrl, fallbackJsonUrl]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(candidateUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'EcomResearchPro/1.0',
          Accept: 'application/json',
        },
      });
      clearTimeout(timer);
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const parsedJson = await res.json();
        if (Array.isArray(parsedJson?.products) && parsedJson.products.length > 0) {
          jsonUrl = candidateUrl;
          data = parsedJson;
          break;
        }
      }
    } catch {
      clearTimeout(timer);
    }
  }

  if (!data) {
    throw new Error(`${domain} did not return valid JSON on /products.json — this site may not be a public Shopify store.`);
  }

  const rawList = Array.isArray(data?.products) ? data.products : [];
  if (rawList.length === 0) {
    throw new Error(`${domain}/products.json returned 0 products.`);
  }

  const valid = rawList.filter((p) => {
    const v = p.variants?.[0];
    const price = v ? Number(v.price) : 0;
    const hasImg = Boolean(p.images?.[0]?.src);
    const isJunk = /gift\s*card|wrapping\s*paper|sample|test|warranty|protection\s*plan|shipping\s*protection/i.test(
      p.title || ''
    );
    return price >= 1 && price <= 2500 && hasImg && !isJunk;
  });

  if (valid.length === 0) {
    throw new Error(`${domain} had no valid priced products with images in /products.json.`);
  }

  const cleanSlug = domain.replace(/^www\./i, '').replace(/[^a-z0-9]/gi, '');
  const storeLabel = valid[0]?.vendor || domain.replace(/^www\./i, '').split('.')[0];

  const items = valid.slice(0, 20).map((p) => {
    const v = p.variants[0];
    const price = Number(v.price);
    const plainDesc = String(p.body_html || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);

    // Check ALL variants for verified Shopify grams, else parse real spec from title/desc
    let weightMetric = {
      value: null,
      status: 'missing',
      source: 'Store did not publish product weight in /products.json',
    };
    for (const variant of p.variants || []) {
      const g = Number(variant?.grams || 0);
      if (g > 0) {
        weightMetric = {
          value: Number((g / 453.592).toFixed(3)),
          status: 'verified',
          source: `Live Shopify /products.json (${g}g)`,
        };
        break;
      }
    }
    if (weightMetric.value === null) {
      const parsedLb = parseWeightStringToLb(`${p.title || ''} ${plainDesc}`);
      if (parsedLb !== null) {
        weightMetric = {
          value: Number((parsedLb * 1.12).toFixed(3)),
          status: 'estimated',
          source: 'Parsed from official store spec (+12% packaging)',
        };
      }
    }

    let imageUrl = p.images[0].src;
    if (imageUrl && imageUrl.includes('cdn.shopify.com') && !imageUrl.includes('width=')) {
      imageUrl += (imageUrl.includes('?') ? '&' : '?') + 'width=540';
    }

    return {
      id: `custom-shop-${cleanSlug}-${p.id}`,
      isReferenceSample: false,
      isLiveStoreFeed: true,
      fetchedVia: `Free Shopify /products.json (${domain})`,
      platform: 'shopify',
      asin: '',
      sku: v.sku || '',
      title: p.title,
      brand: p.vendor || storeLabel,
      category: inferCategoryFromText(`${p.title} ${p.product_type || ''} ${p.tags || ''}`),
      description: plainDesc,
      supplierName: '',
      url: `${origin}/products/${p.handle}`,
      imageUrl,
      variantsCount: p.variants?.length || 1,
      sellingPrice: {
        value: price,
        status: 'verified',
        source: `Free Shopify /products.json (${domain})`,
      },
      supplierCost: {
        value: null,
        status: 'missing',
        source: 'Private wholesale cost — add your real supplier quote on the card',
      },
      weightLb: weightMetric,
      shippingMode: 'sea_ddp',
      customsDutyRate: 0.03,
      shopifyPlan: 'basic',
      shopifyCpa: { value: 0, status: 'estimated', source: 'Set your expected Meta/TikTok ad CPA' },
      tags: ['Imported Store', storeLabel],
    };
  });

  return {
    domain,
    label: storeLabel,
    jsonUrl,
    addedAt: new Date().toISOString(),
    products: items,
  };
}

function cleanAmazonBrand(rawBrand = '') {
  return String(rawBrand || '')
    .replace(/^Visit\s+the\s+/i, '')
    .replace(/\s+Store$/i, '')
    .replace(/^Brand:\s*/i, '')
    .trim();
}

/**
 * Live Amazon US Keyword Search with 4-Step Automatic Failover Chain:
 * 1. 24-Hour Database Cache (0 credits)
 * 2. ScraperAPI Multi-Key Auto-Rotation (BYOK -> Key #1 -> Key #2 -> Key #3)
 * 3. RapidAPI Real-Time Amazon Data (100 free req/mo)
 * 4. Permanent Local Database Fallback Search (0 credits — NEVER crashes!)
 */
export async function searchLiveAmazonProducts(rawQuery, apiKeys = {}, page = 1) {
  const query = String(rawQuery || '').trim();
  const pageNum = Math.max(1, Math.min(10, Number(page) || 1));
  if (!query) throw new Error('Please enter a search keyword (e.g. "kitchen gadgets", "pet toys").');

  // Step 1: Check 24-hour local database search cache FIRST (0 API credits spent!)
  const cached = getCachedAmazonSearch(query, pageNum);
  if (cached) {
    return {
      ...cached,
      fallbackMode: null,
      failoverNote: null,
    };
  }

  const failoverNotes = [];

  // Step 2: Amazon ScraperAPI Multi-Key Auto-Rotation (BYOK -> Key #1 -> Key #2 -> Key #3)
  const scraperKeys = getOrderedScraperKeys(apiKeys);
  for (const { key, label } of scraperKeys) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 22000);
      const res = await fetch(
        `https://api.scraperapi.com/structured/amazon/search?api_key=${encodeURIComponent(
          key
        )}&query=${encodeURIComponent(query)}&country_code=us&tld=com&page=${pageNum}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!res.ok) {
        failoverNotes.push(`${label} HTTP ${res.status} (auto-switched)`);
        continue;
      }
      const json = await res.json();
      // ScraperAPI has shipped this payload under a few keys over time — accept all of them.
      const rawList = Array.isArray(json?.results)
        ? json.results
        : Array.isArray(json?.search_results)
          ? json.search_results
          : Array.isArray(json?.data?.results)
            ? json.data.results
            : [];
      // NEVER drop a scraped card just because a field is missing. A product without a price,
      // rating or review count is still a real product — it goes on the grid with an honest
      // "not published" / estimated label instead of silently disappearing.
      const usable = rawList
        .map((r) => {
          const asin = String(r?.asin || r?.ASIN || '').trim();
          const title = String(r?.name || r?.title || r?.product_title || '').trim();
          if (!asin || !title) return null;
          const priceVal = parsePriceNumber(r.price ?? r.price_string ?? r.product_price ?? null);
          const ratingRaw = r.rating ?? r.stars ?? r.product_star_rating ?? null;
          const reviewsRaw = r.reviews_count ?? r.total_reviews ?? r.reviews ?? r.ratings_total ?? null;
          return { r, asin, title, priceVal, ratingRaw, reviewsRaw };
        })
        .filter(Boolean);
      // Smart price baseline for cards Amazon listed without a price: the median price of the
      // SAME search page (clearly labelled as an estimate, never "verified").
      const pagePrices = usable.map((u) => u.priceVal).filter((v) => v !== null && v > 0).sort((a, b) => a - b);
      const medianPrice = pagePrices.length ? pagePrices[Math.floor(pagePrices.length / 2)] : null;
      const items = usable
        .slice(0, 48)
        .map(({ r, asin, title, priceVal, ratingRaw, reviewsRaw }) => {
          const weightGuess = parseWeightStringToLb(title);
          const hasRealPrice = priceVal !== null;
          const sellingValue = hasRealPrice ? priceVal : medianPrice;
          const ratingVal = parsePriceNumber(ratingRaw);
          const reviewsVal = parsePriceNumber(reviewsRaw);
          return {
            id: `live-amz-${asin}`,
            isReferenceSample: false,
            isLiveStoreFeed: true,
            fetchedVia: `${label} Live ("${query}" p.${pageNum})`,
            platform: 'amazon',
            asin,
            url: r.url || r.product_url || r.link || `https://www.amazon.com/dp/${asin}`,
            title,
            brand: cleanAmazonBrand(r.brand || title.split(/\s+/)[0] || ''),
            category: inferCategoryFromText(`${title} ${query}`),
            imageUrl: r.image || r.image_url || r.thumbnail || r.product_photo || '',
            rating: ratingVal,
            ratingsTotal: reviewsVal !== null ? Math.round(reviewsVal) : null,
            sellingPrice: hasRealPrice
              ? { value: sellingValue, status: 'verified', source: `${label} Live US Search` }
              : {
                  value: sellingValue,
                  status: sellingValue !== null ? 'estimated' : 'missing',
                  source:
                    sellingValue !== null
                      ? `Est. baseline — median price of this “${query}” search page (Amazon listed no price for this card)`
                      : 'Amazon published no price for this listing — open the product page or enter it manually',
                },
            weightLb:
              weightGuess !== null
                ? { value: Number((weightGuess * 1.15).toFixed(3)), status: 'estimated', source: 'Parsed from Amazon title spec (+15% box)' }
                : { value: null, status: 'missing', source: 'Click Calculate Profit to fetch full ASIN specs or enter weight' },
            supplierCost: {
              value: null,
              status: 'missing',
              source: 'Private sourcing cost — add real Alibaba/1688/distributor quote on card',
            },
            shippingMode: 'sea_ddp',
            customsDutyRate: 0.035,
            adTacosRate: 0.12,
            shopifyPlan: 'basic',
            tags: ['Amazon Live Search', query],
          };
        });

      if (items.length > 0) {
        setCachedAmazonSearch(query, items, label, pageNum);
      }
      return {
        cached: false,
        query,
        page: pageNum,
        provider: label,
        // Diagnostics: how many raw cards ScraperAPI sent vs. how many reached the grid.
        rawCount: rawList.length,
        parsedCount: items.length,
        droppedCount: Math.max(0, rawList.length - items.length),
        missingPriceCount: items.filter((p) => p.sellingPrice?.status !== 'verified').length,
        errors: failoverNotes,
        fallbackMode: failoverNotes.length > 0 ? 'key_rotation' : null,
        failoverNote: failoverNotes.length > 0 ? `Auto-switched to ${label} (${failoverNotes.join('; ')})` : null,
        cachedAt: new Date().toISOString(),
        items,
      };
    } catch (err) {
      failoverNotes.push(`${label} failed (${err?.name === 'AbortError' ? 'timeout' : 'network'})`);
    }
  }

  // Step 3: RapidAPI Real-Time Amazon Data Fallback (100 req/mo free, NO credit card)
  if (apiKeys.rapidApiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      const res = await fetch(
        `https://real-time-amazon-data.p.rapidapi.com/search?query=${encodeURIComponent(query)}&page=${pageNum}&country=US`,
        {
          signal: controller.signal,
          headers: {
            'x-rapidapi-key': apiKeys.rapidApiKey,
            'x-rapidapi-host': 'real-time-amazon-data.p.rapidapi.com',
          },
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const rawList = Array.isArray(json?.data?.products) ? json.data.products : [];
        const rapPrices = rawList
          .map((r) => parsePriceNumber(r?.product_price))
          .filter((v) => v !== null && v > 0)
          .sort((a, b) => a - b);
        const rapMedian = rapPrices.length ? rapPrices[Math.floor(rapPrices.length / 2)] : null;
        // Same rule as the ScraperAPI branch: keep every real card, never drop for a missing field.
        const items = rawList
          .filter((r) => r && r.asin && (r.product_title || r.title))
          .slice(0, 48)
          .map((r) => {
            const priceVal = parsePriceNumber(r.product_price);
            const rawTitle = String(r.product_title || r.title || '').trim();
            const hasRealPrice = priceVal !== null;
            const sellingValue = hasRealPrice ? priceVal : rapMedian;
            const weightGuess = parseWeightStringToLb(rawTitle);
            return {
              id: `live-amz-${r.asin}`,
              isReferenceSample: false,
              isLiveStoreFeed: true,
              fetchedVia: `RapidAPI Live Amazon ("${query}" p.${pageNum})`,
              platform: 'amazon',
              asin: r.asin,
              url: r.product_url || `https://www.amazon.com/dp/${r.asin}`,
              title: rawTitle,
              brand: cleanAmazonBrand(rawTitle.split(/\s+/)[0] || ''),
              category: inferCategoryFromText(`${rawTitle} ${query}`),
              imageUrl: r.product_photo || r.product_thumbnail || '',
              rating: parsePriceNumber(r.product_star_rating),
              ratingsTotal: r.product_num_ratings ? Number(r.product_num_ratings) : null,
              sellingPrice: hasRealPrice
                ? { value: sellingValue, status: 'verified', source: 'RapidAPI Real-Time Amazon Data' }
                : {
                    value: sellingValue,
                    status: sellingValue !== null ? 'estimated' : 'missing',
                    source:
                      sellingValue !== null
                        ? `Est. baseline — median price of this “${query}” search page`
                        : 'Amazon published no price for this listing',
                  },
              weightLb:
                weightGuess !== null
                  ? { value: Number((weightGuess * 1.15).toFixed(3)), status: 'estimated', source: 'Parsed from Amazon title spec (+15% box)' }
                  : { value: null, status: 'missing', source: 'Click Calculate Profit to fetch full ASIN specs or enter weight' },
              supplierCost: {
                value: null,
                status: 'missing',
                source: 'Private sourcing cost — add real Alibaba/1688/distributor quote on card',
              },
              shippingMode: 'sea_ddp',
              customsDutyRate: 0.035,
              adTacosRate: 0.12,
              shopifyPlan: 'basic',
              tags: ['Amazon Live Search', query],
            };
          });

        if (items.length > 0) {
          setCachedAmazonSearch(query, items, 'RapidAPI Real-Time Amazon Data', pageNum);
        }
        return {
          cached: false,
          query,
          page: pageNum,
          provider: 'RapidAPI Real-Time Amazon Data',
          fallbackMode: failoverNotes.length > 0 ? 'rapidapi_fallback' : null,
          failoverNote:
            failoverNotes.length > 0
              ? `ScraperAPI unavailable (${failoverNotes.join('; ')}) — automatically switched to RapidAPI!`
              : null,
          cachedAt: new Date().toISOString(),
          items,
        };
      }
      failoverNotes.push(`RapidAPI HTTP ${res.status}`);
    } catch {
      failoverNotes.push('RapidAPI request failed');
    }
  }

  // Step 4: Permanent Local Database Fallback Search (0 credits — NEVER crashes!)
  const localMatches = searchLocalAmazonDatabase(query);
  return {
    cached: true,
    query,
    page: pageNum,
    errors: failoverNotes,
    provider: 'Local Database Fallback (0 credits)',
    fallbackMode: 'local_database',
    failoverNote:
      failoverNotes.length > 0
        ? `Live API credits exhausted or unavailable (${failoverNotes.join('; ')}) — switched to Local Database Search (${localMatches.length} saved products, 0 credits). Add a backup ScraperAPI key or BYOK key in Settings anytime.`
        : `No live Amazon API key configured — searched Local Database (${localMatches.length} saved products, 0 credits). Add a free ScraperAPI / RapidAPI key or BYOK key in Settings for fresh live pulls.`,
    cachedAt: new Date().toISOString(),
    items: localMatches,
  };
}

/**
 * Live Product Fetcher for Shopify URLs & Amazon URLs/ASINs
 * Uses 24-Hour Persistent DB Cache + Free-Tier Amazon API Waterfall (no credit card required!).
 * Strictly separates VERIFIED fetched fields from MISSING fields.
 */

/**
 * Parse an Amazon product page's HTML for REAL fields only.
 * Anything Amazon does not publish stays null — this function never guesses.
 */
export function parseAmazonHtmlFields(rawHtml) {
  const out = {
    title: null,
    price: null,
    bsr: null,
    bsrCategory: null,
    seller: null,
    shipsFrom: null,
    rating: null,
    reviews: null,
    // ---- live-sync extras (all read straight off the /dp page, never guessed) ----
    imageUrl: null,        // main product photo (hi-res when Amazon publishes it)
    soldBadge: null,       // Amazon's own "3K+ bought in past month" text
    soldUnits: null,       // that badge converted to a number (3000)
    sellersCount: null,    // how many sellers hold this ASIN ("12 new offers")
    amazonIsSeller: null,  // true when Amazon itself is the seller (red flag for new sellers)
  };
  if (!rawHtml || typeof rawHtml !== 'string') return out;
  // decode the entities Amazon uses inside rank/seller lines so we never store "Home &amp;"
  const html = rawHtml.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

  const titleMatch =
    html.match(/<span[^>]*id=["']productTitle["'][^>]*>([\s\S]*?)<\/span>/i) || html.match(/<title>([^<]+)<\/title>/i);
  if (titleMatch) {
    const cleaned = titleMatch[1].replace(/<[^>]+>/g, '').replace(/^Amazon\.com\s*:\s*/i, '').trim();
    if (cleaned && cleaned.length > 4 && !/^amazon\.com$/i.test(cleaned)) out.title = cleaned;
  }

  const priceMatch =
    html.match(/"priceAmount"\s*:\s*([\d.]+)/) || html.match(/class="a-offscreen">\$([\d,]+\.\d{2})<\/span>/);
  if (priceMatch) {
    const v = Number(priceMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(v) && v > 0) out.price = v;
  }

  // ---- BEST SELLERS RANK ----------------------------------------------------------------
  // Amazon renders the rank in several layouts (details table, detail bullets, zg_bs links).
  // Strip tags to plain text first, then try each real layout — and never guess a number.
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ');
  const CAT = "[A-Za-z][A-Za-z &,'’\-]{2,60}";
  const rankPatterns = [
    // "Best Sellers Rank: #1,234 in Beauty & Personal Care (See Top 100 ...)"
    new RegExp(`Best Sellers Rank:?\\s*#([\\d,]{1,12})\\s+in\\s+(${CAT})`, 'i'),
    // same, but Amazon sometimes drops the "#" (e.g. rank inside a nested <span>)
    new RegExp(`Best Sellers Rank:?\\s*([\\d,]{1,12})\\s+in\\s+(${CAT})`, 'i'),
    // bullet without the label: "#1,234 in Beauty & Personal Care (See Top 100 in ...)"
    new RegExp(`#([\\d,]{1,12})\\s+in\\s+(${CAT})\\s*\\(See Top 100`, 'i'),
    // last resort — any "#N in Category" that is NOT a "Best Seller" badge
    new RegExp(`#([\\d,]{1,12})\\s+in\\s+(${CAT})`, 'i'),
  ];
  for (const re of rankPatterns) {
    const m = text.match(re) || html.match(re);
    if (!m) continue;
    const before = text.slice(Math.max(0, (m.index || 0) - 24), m.index || 0);
    if (/Best Sellers?$|Best Seller$/i.test(before.trim())) continue; // "#1 Best Seller" badge ≠ BSR
    if (/bought in past|Customers say/i.test(before)) continue;
    const n = Number(String(m[1]).replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0) {
      out.bsr = n;
      out.bsrCategory = String(m[2])
        .replace(/\s+/g, ' ')
        .split(/\s+(?:Ships from|Sold by|See Top|Date First|Customer reviews|Return policy|Best Sellers Rank)\b/i)[0]
        .replace(/[\s,(.-]+$/, '')
        .trim()
        .slice(0, 60);
      break;
    }
  }

  const sellerMatch =
    html.match(/id=["']sellerProfileTriggerId["'][^>]*>([^<]{2,60})</i) ||
    html.match(/id=["']merchant-info["'][^>]*>[\s\S]{0,200}?Sold by\s+(?:<[^>]{0,120}>\s*)?([A-Za-z0-9][^<>.\n]{1,58})/i) ||
    html.match(/Sold by\s+(?:<[^>]{0,120}>\s*)?([A-Za-z0-9][^<>.\n]{1,58})/i) ||
    html.match(/Sold by\s*:?\s*<[^>]*>\s*([A-Za-z0-9][^<>]{1,60})</i) ||
    html.match(/Sold by[\s\S]{0,40}?>\s*([A-Za-z0-9][^<>]{1,60})</i) ||
    html.match(/"merchantName"\s*:\s*"([^"]{2,60})"/i);
  if (sellerMatch) {
    const v = sellerMatch[1].replace(/\s+/g, ' ').trim();
    // A real seller name never looks like "1,235 ratings" / "4.6 out of 5 stars".
    const looksLikeMetric = /\d[\d,.]*\s*(ratings?|reviews?|stars?|out of)/i.test(v) || /^[\d.,]+$/.test(v);
    if (v && !looksLikeMetric && !/^(see|details|amazon)$/i.test(v)) out.seller = v;
  }

  const shipsFromMatch = html.match(/Ships from[\s\S]{0,120}?>\s*([A-Za-z0-9][^<>]{1,40})</i);
  if (shipsFromMatch) out.shipsFrom = shipsFromMatch[1].replace(/\s+/g, ' ').trim();

  const ratingMatch = html.match(/"ratingValue"\s*:\s*"?([\d.]+)/i) || html.match(/([\d.]+)\s+out of\s+5\s+stars/i);
  if (ratingMatch) {
    const r = Number(ratingMatch[1]);
    if (r > 0 && r <= 5) out.rating = r;
  }

  const reviewsMatch = html.match(/id=["']acrCustomerReviewText["'][^>]*>\s*([\d,]+)/i) || html.match(/"reviewCount"\s*:\s*"?([\d,]+)/i);
  if (reviewsMatch) {
    const rv = Number(String(reviewsMatch[1]).replace(/,/g, ''));
    if (Number.isFinite(rv) && rv > 0) out.reviews = rv;
  }

  // ---- MAIN PRODUCT IMAGE ----------------------------------------------------------------
  // hiRes / large come from Amazon's own dynamic-image JSON (highest quality), then the
  // #landingImage tag, then the OpenGraph image. Real URL only — never a placeholder.
  const imageMatch =
    html.match(/"hiRes"\s*:\s*"(https?:\/\/[^"]+?)"/i) ||
    html.match(/"large"\s*:\s*"(https?:\/\/[^"]+?)"/i) ||
    html.match(/id=["']landingImage["'][^>]*?src=["'](https?:\/\/[^"']+?)["']/i) ||
    html.match(/id=["']landingImage["'][^>]*?data-old-hires=["'](https?:\/\/[^"']+?)["']/i) ||
    html.match(/<meta[^>]+property="og:image"[^>]+content="(https?:\/\/[^"]+?)"/i);
  if (imageMatch) out.imageUrl = imageMatch[1].replace(/&amp;/g, '&');

  // ---- "X+ bought in past month" — Amazon's own REAL sales badge ---------------------------
  // This is the single most accurate monthly-velocity signal on the page, so it is captured
  // verbatim (text + numeric) and used ahead of any curve.
  const badgeMatch =
    text.match(/([\d][\d.,]*\s*[KkMm]?\s*\+?)\s*(?:bought|purchased) in (?:the )?past month/i) ||
    html.match(/([\d][\d.,]*\s*[KkMm]?\s*\+?)\s*(?:bought|purchased) in (?:the )?past month/i);
  if (badgeMatch) {
    const raw = `${badgeMatch[1].replace(/\s+/g, '').replace(/\+$/, '')}+ bought in past month`;
    const m = badgeMatch[1].replace(/\s+/g, '').match(/([\d.,]+)([KkMm])?/);
    if (m) {
      const base = Number(String(m[1]).replace(/,/g, ''));
      const mult = m[2] ? (m[2].toLowerCase() === 'k' ? 1000 : 1000000) : 1;
      if (Number.isFinite(base) && base > 0) {
        out.soldBadge = raw;
        out.soldUnits = Math.round(base * mult);
      }
    }
  }

  // ---- NUMBER OF SELLERS on this ASIN -----------------------------------------------------
  // Amazon prints it next to the offer box: "New (12) from $x", "12 new offers", "X offers from".
  const sellerCountMatch =
    html.match(/New\s*\(\s*(\d{1,4})\s*\)\s*from/i) ||
    html.match(/\(\s*(\d{1,4})\s*new offers?\s*\)/i) ||
    html.match(/(\d{1,4})\s+new offers?\s*(?:from|on Amazon)/i) ||
    html.match(/(\d{1,4})\s+offers?\s+from/i) ||
    text.match(/Other Sellers on Amazon[\s\S]{0,200}?(\d{1,4})\s+(?:new )?offers?/i);
  if (sellerCountMatch) {
    const c = Number(String(sellerCountMatch[1]).replace(/,/g, ''));
    if (Number.isFinite(c) && c > 0) out.sellersCount = Math.min(9999, c);
  }

  // ---- IS AMAZON ITSELF THE SELLER? -------------------------------------------------------
  // The merchant-info block states the real seller; only trust it when it names Amazon.
  const amazonSeller =
    /^\s*amazon(\.com)?(\s+services)?(\s+resale)?(\s+llc)?\s*$/i.test(String(out.seller || '').trim()) ||
    /Sold by\s*(?:<[^>]{0,200}>\s*)*Amazon(\.com)?(\s+Services)?\b/i.test(html) ||
    /id=["']sellerProfileTriggerId["'][^>]*>\s*Amazon(\.com)?\s*</i.test(html);
  if (out.seller || amazonSeller) {
    out.amazonIsSeller = Boolean(amazonSeller || /amazon/i.test(String(out.seller || '')));
  }
  if (out.amazonIsSeller) {
    out.seller = out.seller && /amazon/i.test(out.seller) ? out.seller : 'Amazon.com';
  }

  return out;
}

/** A cached ASIN record only counts if it holds REAL data (never serve an empty shell from cache). */
function cachedAsinHasRealData(cached) {
  if (!cached) return false;
  const hasBsr = cached.bsr !== null && cached.bsr !== undefined;
  const hasPrice = cached.sellingPrice?.value != null;
  const hasRatings = cached.ratingsTotal != null;
  const hasSeller = Boolean(cached.sellerName);
  const hasTitle = Boolean(cached.title) && !/^Amazon Product \(/i.test(String(cached.title));
  return hasBsr || hasPrice || hasRatings || hasSeller || hasTitle;
}

/**
 * FAST DIRECT /dp FETCH — the exact request the "Fetch Real BSR" button needs.
 *   GET https://api.scraperapi.com/?api_key=KEY&url=https://www.amazon.com/dp/ASIN&country_code=us&autoparse=false
 * Hard 8-second AbortController so a Vercel serverless function can NEVER hang on it, then the
 * REAL Amazon HTML is parsed for Best Sellers Rank (details table + bullets), price, seller & ratings.
 */
export async function fetchAmazonDpDirect(asin, apiKeys = {}, { timeoutMs = 8000 } = {}) {
  const key = extractAsin(String(asin || ''));
  if (!key) return { ok: false, asin: null, status: 0, ms: 0, bytes: 0, blocked: false, fields: parseAmazonHtmlFields(''), label: null, tier: 'none' };

  const ordered = getOrderedScraperKeys(apiKeys);
  const pick = ordered[0] || null;
  if (!pick) {
    return { ok: false, asin: key, status: 0, ms: 0, bytes: 0, blocked: false, label: null, tier: 'no-key', fields: parseAmazonHtmlFields('') };
  }

  const productUrl = `https://www.amazon.com/dp/${key}?th=1&psc=1`;
  const url = `https://api.scraperapi.com/?api_key=${encodeURIComponent(pick.key)}&url=${encodeURIComponent(
    productUrl
  )}&country_code=us&autoparse=false`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1000, Number(timeoutMs) || 8000));
  const t0 = Date.now();
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'text/html' } });
    clearTimeout(timer);
    const ms = Date.now() - t0;
    if (!res.ok) {
      return { ok: false, asin: key, status: res.status, ms, bytes: 0, blocked: false, label: pick.label, tier: 'http-error', fields: parseAmazonHtmlFields('') };
    }
    const html = await res.text();
    const fields = parseAmazonHtmlFields(html);
    const blocked =
      !fields.title &&
      (/Enter the characters you see below/i.test(html) ||
        /api-services-support@amazon\.com/i.test(html) ||
        /Robot Check/i.test(html));
    return {
      ok: true,
      asin: key,
      status: res.status,
      ms,
      bytes: html.length,
      blocked,
      label: pick.label,
      tier: 'direct',
      fields,
    };
  } catch (err) {
    clearTimeout(timer);
    const ms = Date.now() - t0;
    const aborted = err?.name === 'AbortError';
    return {
      ok: false,
      asin: key,
      status: 0,
      ms,
      bytes: 0,
      blocked: false,
      timedOut: aborted,
      label: pick.label,
      tier: aborted ? 'timeout' : 'error',
      error: aborted ? `Direct /dp request aborted after ${timeoutMs}ms` : err?.message || 'direct fetch failed',
      fields: parseAmazonHtmlFields(''),
    };
  }
}

export async function fetchLiveProductFromUrl(rawInput, apiKeys = {}, options = {}) {
  const { ignoreCache = false } = options;
  const input = String(rawInput || '').trim();
  if (!input) {
    throw new Error('Please enter a Shopify product/store URL, Amazon URL, or ASIN.');
  }

  const asin = extractAsin(input);

  // ==================== CASE A: AMAZON ASIN / URL ====================
  if (asin || /amazon\./i.test(input)) {
    const productUrl = asin ? `https://www.amazon.com/dp/${asin}` : input;

    const scrapeAttempts = [];

    // A0: Check the persistent database cache FIRST (0 free API credits spent!) —
    // but skip it for an explicit "Fetch real data" click, and never serve an empty record.
    if (asin && !ignoreCache) {
      const cached = getCachedAsin(asin);
      if (cachedAsinHasRealData(cached)) {
        return cached;
      }
    }

    // A1: RapidAPI — Real-Time Amazon Data (100 free requests/month, NO credit card!)
    if (apiKeys.rapidApiKey && asin) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const res = await fetch(
          `https://real-time-amazon-data.p.rapidapi.com/product-details?asin=${encodeURIComponent(asin)}&country=US`,
          {
            signal: controller.signal,
            headers: {
              'x-rapidapi-key': apiKeys.rapidApiKey,
              'x-rapidapi-host': 'real-time-amazon-data.p.rapidapi.com',
            },
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const json = await res.json();
          const p = json?.data;
          if (p && p.product_title) {
            const priceVal = parsePriceNumber(p.product_price || p.product_original_price);
            const ratingVal = parsePriceNumber(p.product_star_rating);
            const ratingsTotal = p.product_num_ratings ? Number(p.product_num_ratings) : null;
            const info = p.product_information || {};
            const weightLbVal = parseWeightStringToLb(info['Item Weight'] || info['Package Weight'] || info['Product Dimensions']);
            let bsrVal = null;
            if (info['Best Sellers Rank']) {
              const m = String(info['Best Sellers Rank']).match(/#([\d,]+)/);
              if (m) bsrVal = Number(m[1].replace(/,/g, ''));
            }
            const result = {
              fetchedVia: 'RapidAPI Real-Time Amazon Data (Free Tier · Cached 24h)',
              platform: 'amazon',
              asin,
              bsr: bsrVal,
              url: productUrl,
              title: p.product_title,
              brand: info['Brand'] || info['Manufacturer'] || '',
              category: inferCategoryFromText(`${p.product_title} ${p.category_path?.map((c) => c.name).join(' ') || ''}`),
              imageUrl: p.product_photo || '',
              rating: ratingVal,
              ratingsTotal,
              sellingPrice:
                priceVal !== null
                  ? { value: priceVal, status: 'verified', source: 'RapidAPI Real-Time Amazon Data' }
                  : { value: null, status: 'missing', source: 'Price not returned by RapidAPI' },
              weightLb:
                weightLbVal !== null
                  ? { value: weightLbVal, status: 'verified', source: 'RapidAPI Amazon Specs' }
                  : { value: null, status: 'missing', source: 'Weight not listed on Amazon page' },
              supplierCost: {
                value: null,
                status: 'missing',
                source: 'Enter real Alibaba/1688/distributor quote',
              },
              fetchNotice: 'Live Amazon data fetched via RapidAPI Free Tier and cached locally for 24 hours (0 credits for repeat lookups).',
            };
            setCachedAsin(asin, result, 'RapidAPI Real-Time Amazon Data');
            return result;
          }
        }
      } catch {
        // Fall through cleanly
      }
    }

    // A2: Amazon ScraperAPI Multi-Key Auto-Rotation (BYOK -> Key #1 -> Key #2 -> Key #3)
    const asinScraperKeys = asin ? getOrderedScraperKeys(apiKeys) : [];
    for (const { key, label } of asinScraperKeys) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 22000);
        const t0 = Date.now();
        const res = await fetch(
          `https://api.scraperapi.com/structured/amazon/product?api_key=${encodeURIComponent(
            key
          )}&asin=${encodeURIComponent(asin)}&country_code=us&tld=com`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        scrapeAttempts.push({ label, endpoint: 'structured/amazon/product', status: res.status, ms: Date.now() - t0 });
        if (res.ok) {
          const p = await res.json();
          if (p && p.name) {
            const priceVal = parsePriceNumber(p.pricing || p.list_price);
            const weightLbVal =
              parseWeightStringToLb(
                p.product_information?.item_weight || p.product_information?.package_dimensions
              ) || parseWeightStringToLb(p.name);
            let bsrVal = null;
            if (Array.isArray(p.product_information?.best_sellers_rank)) {
              const firstRank = String(p.product_information.best_sellers_rank[0] || '');
              const m = firstRank.match(/#?([\d,]+)/);
              if (m) bsrVal = Number(m[1].replace(/,/g, ''));
            }
            const cleanedBrand = cleanAmazonBrand(p.brand || p.product_information?.manufacturer || '');
            // ---------- REAL seller / fulfilment / rank-category extraction (no guessing) ----------
            const sellerRaw =
              p.sold_by ||
              p.merchant_info?.name ||
              p.buybox_seller ||
              p.seller_name ||
              p.product_information?.seller ||
              '';
            const sellerName = sellerRaw ? String(sellerRaw).replace(/^sold by\s*/i, '').trim() : null;
            const shipsFromRaw = String(
              p.ships_from || p.fulfillment?.ships_from || p.product_information?.ships_from || ''
            );
            const fbaFlag =
              typeof p.is_fba === 'boolean'
                ? p.is_fba
                : typeof p.fulfillment?.is_fba === 'boolean'
                ? p.fulfillment.is_fba
                : /amazon/i.test(shipsFromRaw) || /fulfilled by amazon|fba/i.test(String(p.availability || ''))
                ? true
                : null;
            const rankTexts = Array.isArray(p.product_information?.best_sellers_rank)
              ? p.product_information.best_sellers_rank.map((r) => String(r))
              : [];
            const bsrCategory =
              (rankTexts[0] || '').replace(/#[\d,]+\s*(?:in\s*)?/i, '').split(/\s*\(/)[0].trim() || null;
            const realFields = [];
            if (bsrVal !== null) realFields.push('bsr');
            if (priceVal !== null) realFields.push('price');
            if (weightLbVal !== null) realFields.push('weight');
            if (sellerName) realFields.push('seller');
            if (fbaFlag !== null) realFields.push('fba');
            if (p.average_rating) realFields.push('rating');
            if (p.total_reviews || p.total_ratings) realFields.push('reviews');
            const bestImage =
              (Array.isArray(p.high_res_images) && p.high_res_images[0]) ||
              (Array.isArray(p.images) && p.images[0]) ||
              '';
            const result = {
              id: `live-amz-${asin}`,
              fetchedVia: `${label} (Live US · Cached 24h)`,
              platform: 'amazon',
              asin,
              bsr: bsrVal,
              url: productUrl,
              title: p.name,
              brand: cleanedBrand,
              description: Array.isArray(p.feature_bullets) ? p.feature_bullets.slice(0, 2).join(' ') : '',
              category: inferCategoryFromText(`${p.name} ${p.product_category || ''}`),
              imageUrl: bestImage,
              rating: p.average_rating ? Number(p.average_rating) : null,
              ratingsTotal: Number(p.total_reviews || p.total_ratings || 0) || null,
              sellerName,
              isFba: fbaFlag,
              bsrCategory,
              bsrSource: bsrVal !== null ? `${label} real /dp page (BSR #${bsrVal.toLocaleString()})` : null,
              verifiedFields: realFields,
              dpVerifiedAt: new Date().toISOString(),
              sellingPrice:
                priceVal !== null
                  ? { value: priceVal, status: 'verified', source: `${label} (Live US)` }
                  : { value: null, status: 'missing', source: 'Amazon buybox price hidden for this ASIN — enter current price' },
              weightLb:
                weightLbVal !== null
                  ? { value: weightLbVal, status: 'verified', source: `${label} (${p.product_information?.item_weight || 'Specs'})` }
                  : { value: null, status: 'missing', source: 'Weight not listed on Amazon page' },
              supplierCost: {
                value: null,
                status: 'missing',
                source: 'Enter real Alibaba/1688/distributor quote',
              },
              fetchNotice: `Live Amazon data fetched via ${label} and cached locally for 24 hours (0 credits for repeat lookups).`,
            };
            setCachedAsin(asin, result, label);
            return result;
          }
        }
      } catch {
        // Automatically rotate to next backup key or fallback provider
      }
    }

    // A3: Bright Data Web Scraper API (5,000 free records/month, NO credit card!)
    if (apiKeys.brightDataApiKey && asin) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        const res = await fetch(
          'https://api.brightdata.com/datasets/v3/scrape?dataset_id=gd_l7q7dkf244hwjntr0&format=json',
          {
            method: 'POST',
            signal: controller.signal,
            headers: {
              Authorization: `Bearer ${apiKeys.brightDataApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify([{ url: productUrl }]),
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const arr = await res.json();
          const p = Array.isArray(arr) ? arr[0] : arr;
          if (p && p.title) {
            const priceVal = parsePriceNumber(p.final_price ?? p.initial_price);
            const weightLbVal = parseWeightStringToLb(p.item_weight);
            const bsrVal = p.root_bs_rank ? Number(p.root_bs_rank) : null;
            const result = {
              fetchedVia: 'Bright Data Amazon API (5,000 Free/mo · Cached 24h)',
              platform: 'amazon',
              asin,
              bsr: bsrVal,
              url: productUrl,
              title: p.title,
              brand: p.brand || '',
              category: inferCategoryFromText(`${p.title} ${(p.categories || []).join(' ')}`),
              imageUrl: p.image_url || '',
              rating: p.rating ? Number(p.rating) : null,
              ratingsTotal: p.reviews_count ? Number(p.reviews_count) : null,
              sellingPrice:
                priceVal !== null
                  ? { value: priceVal, status: 'verified', source: 'Bright Data Live Amazon API' }
                  : { value: null, status: 'missing', source: 'Price not returned by Bright Data' },
              weightLb:
                weightLbVal !== null
                  ? { value: weightLbVal, status: 'verified', source: 'Bright Data Amazon Specs' }
                  : { value: null, status: 'missing', source: 'Weight not listed on Amazon page' },
              supplierCost: {
                value: null,
                status: 'missing',
                source: 'Enter real Alibaba/1688/distributor quote',
              },
              fetchNotice: 'Live Amazon data fetched via Bright Data Free Tier (5,000/mo) and cached for 24 hours.',
            };
            setCachedAsin(asin, result, 'Bright Data');
            return result;
          }
        }
      } catch {
        // Fall through cleanly
      }
    }

    // A4: If Rainforest API Key is configured -> fetch VERIFIED live Amazon data!
    if (apiKeys.rainforestApiKey && asin) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const apiUrl = `https://api.rainforestapi.com/request?api_key=${encodeURIComponent(
          apiKeys.rainforestApiKey
        )}&type=product&amazon_domain=amazon.com&asin=${encodeURIComponent(asin)}`;
        const res = await fetch(apiUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          const p = data?.product;
          if (p) {
            const priceVal = p.buybox_winner?.price?.value ?? p.price?.value ?? null;
            const weightLbVal = parseWeightStringToLb(p.weight);
            const bsrVal = p.bestsellers_rank?.[0]?.rank ? Number(p.bestsellers_rank[0].rank) : null;
            const category = inferCategoryFromText(`${p.title || ''} ${p.categories_flat || ''}`);
            const result = {
              fetchedVia: 'Rainforest Live Amazon API (Cached 24h)',
              platform: 'amazon',
              asin,
              bsr: bsrVal,
              url: productUrl,
              title: p.title || `Amazon Product (${asin})`,
              brand: p.brand || '',
              category,
              imageUrl: p.main_image?.link || '',
              rating: p.rating ?? null,
              ratingsTotal: p.ratings_total ?? null,
              sellingPrice:
                priceVal !== null
                  ? { value: Number(priceVal), status: 'verified', source: 'Rainforest Live Amazon API' }
                  : { value: null, status: 'missing', source: 'Buybox price not returned by Amazon API' },
              weightLb:
                weightLbVal !== null
                  ? { value: weightLbVal, status: 'verified', source: 'Rainforest Live Amazon API' }
                  : { value: null, status: 'missing', source: 'Weight not listed on Amazon page' },
              supplierCost: {
                value: null,
                status: 'missing',
                source: 'Supplier quote not yet fetched — search Alibaba/CJ or enter verified quote',
              },
              fetchNotice: 'Live product data retrieved via Rainforest Amazon API and cached for 24 hours.',
            };
            setCachedAsin(asin, result, 'Rainforest API');
            return result;
          }
        }
      } catch {
        // Fall through cleanly to metadata attempt
      }
    }

    // A1.5: ScraperAPI RAW PAGE fallback (api.scraperapi.com/?url=/dp/ASIN)
    // The structured /structured/amazon/product endpoint can fail or return empty on some plans,
    // so we also pull the real product page HTML through the same key and parse it ourselves.
    for (const { key, label } of asin ? getOrderedScraperKeys(apiKeys) : []) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        const t0 = Date.now();
        const res = await fetch(
          `https://api.scraperapi.com/?api_key=${encodeURIComponent(
            key
          )}&url=${encodeURIComponent(productUrl)}&country_code=us&autoparse=false`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        const htmlLen = res.ok ? (await res.clone().text()).length : 0;
        scrapeAttempts.push({
          label,
          endpoint: 'raw /dp HTML',
          status: res.status,
          ms: Date.now() - t0,
          bytes: htmlLen,
        });
        if (!res.ok) continue;
        const html = await res.text();
        if (!html || html.length < 500) continue;
        if (/Enter the characters you see below|Robot Check|api key/i.test(html)) continue;

        const parsed = parseAmazonHtmlFields(html);
        if (!parsed.title && parsed.bsr === null && parsed.price === null) continue;

        const htmlWeight = parseWeightStringToLb(html.match(/Item Weight[\s\S]{0,120}?([\d.]+\s*(?:pounds|ounces|grams|kg|lb|oz))/i)?.[1] || '');
        const cleanedBrand = cleanAmazonBrand(parsed.title || '');
        const result = {
          id: `live-amz-${asin}`,
          fetchedVia: `${label} real /dp page (HTML)`,
          platform: 'amazon',
          asin,
          bsr: parsed.bsr,
          bsrCategory: parsed.bsrCategory,
          sellerName: parsed.seller,
          isFba: parsed.shipsFrom ? /amazon/i.test(parsed.shipsFrom) : null,
          url: productUrl,
          title: parsed.title || `Amazon Product (${asin})`,
          brand: cleanedBrand,
          category: inferCategoryFromText(`${parsed.title || ''} ${parsed.bsrCategory || ''}`),
          imageUrl: html.match(/(https:\/\/m\.media-amazon\.com\/images\/I\/[A-Za-z0-9._-]+\.(?:jpg|png|webp))/)?.[1] || '',
          rating: parsed.rating,
          ratingsTotal: parsed.reviews,
          sellingPrice:
            parsed.price !== null
              ? { value: parsed.price, status: 'verified', source: `${label} real /dp page` }
              : { value: null, status: 'missing', source: 'Amazon page did not expose a buybox price' },
          weightLb:
            htmlWeight !== null
              ? { value: Number((htmlWeight * 1.15).toFixed(3)), status: 'estimated', source: 'Item Weight from Amazon page (+15% box)' }
              : { value: null, status: 'missing', source: 'Weight not listed on the Amazon page' },
          supplierCost: { value: null, status: 'missing', source: 'Enter real Alibaba/1688/distributor quote' },
          verifiedFields: [
            parsed.bsr !== null ? 'bsr' : null,
            parsed.price !== null ? 'price' : null,
            parsed.seller ? 'seller' : null,
            parsed.rating !== null ? 'rating' : null,
            parsed.reviews !== null ? 'reviews' : null,
          ].filter(Boolean),
          dpVerifiedAt: new Date().toISOString(),
          fetchNotice: `Real Amazon product page fetched through ${label} (HTML parse) and cached permanently.`,
        };
        setCachedAsin(asin, result, `${label} real /dp page (HTML)`, { permanent: true });
        return result;
      } catch {
        // try the next key, then the plain public fetch below
      }
    }

    // A2: Attempt lightweight safe public HTML metadata fetch (Amazon often rate-limits bots -> NEVER invent missing fields!)
    let scrapedTitle = null;
    let scrapedPrice = null;
    let scrapedBsr = null;
    let scrapedBsrCategory = null;
    let scrapedSeller = null;
    let scrapedShipsFrom = null;
    let scrapedRating = null;
    let scrapedReviews = null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(productUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      clearTimeout(timer);
      if (res.ok) {
        const html = await res.text();
        if (!/Enter the characters you see below|Robot Check/i.test(html)) {
          const titleMatch = html.match(/<span[^>]*id="productTitle"[^>]*>([\s\S]*?)<\/span>/i) || html.match(/<title>([^<]+)<\/title>/i);
          if (titleMatch) {
            const cleaned = titleMatch[1].replace(/<[^>]+>/g, '').replace(/^Amazon\.com\s*:\s*/i, '').trim();
            if (cleaned && cleaned.length > 4 && !/amazon\.com/i.test(cleaned)) {
              scrapedTitle = cleaned;
            }
          }
          const priceMatch = html.match(/"priceAmount"\s*:\s*([\d.]+)/) || html.match(/class="a-offscreen">\$([\d,]+\.\d{2})<\/span>/);
          if (priceMatch) {
            const pVal = Number(priceMatch[1].replace(/,/g, ''));
            if (!Number.isNaN(pVal) && pVal > 0) scrapedPrice = pVal;
          }

          // ---- REAL product-page data straight from the HTML (only when actually present) ----
          const rankMatch =
            html.match(/#([\d,]{1,12})\s+in\s+([A-Za-z][A-Za-z &,'’\-]{2,60})/i) ||
            html.match(/Best Sellers Rank[\s\S]{0,400}?#([\d,]{1,12})\s+in\s+([A-Za-z][A-Za-z &,'’\-]{2,60})/i);
          if (rankMatch) {
            const n = Number(String(rankMatch[1]).replace(/,/g, ''));
            if (Number.isFinite(n) && n > 0) {
              scrapedBsr = n;
              scrapedBsrCategory = String(rankMatch[2]).replace(/\s+/g, ' ').trim().slice(0, 60);
            }
          }
          const sellerMatch =
            html.match(/id="sellerProfileTriggerId"[^>]*>([^<]{2,60})</i) ||
            html.match(/Sold by[\s\S]{0,80}?>([A-Za-z0-9][^<>]{1,60})</i) ||
            html.match(/"merchantName"\s*:\s*"([^"]{2,60})"/i);
          if (sellerMatch) {
            const v = sellerMatch[1].replace(/\s+/g, ' ').trim();
            if (v && !/^(see|details|amazon)$/i.test(v)) scrapedSeller = v;
          }
          const shipsFromMatch = html.match(/Ships from[\s\S]{0,120}?>\s*([A-Za-z0-9][^<>]{1,40})</i);
          if (shipsFromMatch) {
            const v = shipsFromMatch[1].replace(/\s+/g, ' ').trim();
            if (v) scrapedShipsFrom = v;
          }
          const ratingMatch = html.match(/"ratingValue"\s*:\s*"?([\d.]+)/i) || html.match(/([\d.]+)\s+out of\s+5\s+stars/i);
          if (ratingMatch) {
            const r = Number(ratingMatch[1]);
            if (r > 0 && r <= 5) scrapedRating = r;
          }
          const reviewsMatch = html.match(/id="acrCustomerReviewText"[^>]*>\s*([\d,]+)/i) || html.match(/"reviewCount"\s*:\s*"?([\d,]+)/i);
          if (reviewsMatch) {
            const rv = Number(String(reviewsMatch[1]).replace(/,/g, ''));
            if (Number.isFinite(rv) && rv > 0) scrapedReviews = rv;
          }
        }
      }
    } catch {
      // Blocked or timeout — handled honestly below
    }

    const title = scrapedTitle || `Amazon Product (${asin || 'URL'})`;
    const category = inferCategoryFromText(title);
    // NOTE: this honest-but-empty result is deliberately NOT cached — a blocked fetch must be
    // retried next time instead of poisoning the database with an empty record.

    return {
      scrapeAttempts,
      fetchedVia: scrapedTitle ? 'Amazon Public Page Parse' : 'Amazon ASIN Detected (Bot Protection Active)',
      platform: 'amazon',
      asin: asin || '',
      url: productUrl,
      title,
      brand: '',
      category,
      imageUrl: '',
      bsr: scrapedBsr,
      sellerName: scrapedSeller,
      isFba: scrapedShipsFrom ? /amazon/i.test(scrapedShipsFrom) : null,
      bsrCategory: scrapedBsrCategory,
      rating: scrapedRating,
      ratingsTotal: scrapedReviews,
      verifiedFields: [
        scrapedPrice !== null ? 'price' : null,
        scrapedBsr !== null ? 'bsr' : null,
        scrapedSeller ? 'seller' : null,
        scrapedRating !== null ? 'rating' : null,
        scrapedReviews !== null ? 'reviews' : null,
      ].filter(Boolean),
      sellingPrice:
        scrapedPrice !== null
          ? { value: scrapedPrice, status: 'verified', source: 'Fetched from live Amazon page' }
          : { value: null, status: 'missing', source: 'Amazon blocked automated price fetch — add Rainforest API key in Settings or enter price manually' },
      weightLb: { value: null, status: 'missing', source: 'Weight not retrieved — enter packaging weight (lb) or connect Rainforest API' },
      supplierCost: { value: null, status: 'missing', source: 'Supplier cost not yet verified — enter quote or run Supplier Lookup' },
      fetchNotice: scrapedTitle
        ? 'Retrieved available live metadata from Amazon. Missing fields are explicitly marked MISSING (never invented).'
        : 'Amazon anti-bot protection blocked automated scraping. No prices were invented — enter the listing details manually or add a Rainforest API key in Settings for 1-click verified Amazon imports.',
    };
  }

  // ==================== CASE B: SHOPIFY PRODUCT URL ====================
  let normalizedUrl = input;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch {
    throw new Error('Invalid URL or ASIN format. Enter a valid Shopify URL, Amazon URL, or 10-character ASIN.');
  }

  // Shopify exposes /products/<handle>.json on virtually every Shopify storefront!
  const cleanPath = parsedUrl.pathname.replace(/\/$/, '').replace(/\.json$/i, '');
  const shopifyJsonUrl = `${parsedUrl.origin}${cleanPath}.json`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(shopifyJsonUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'EcomResearchPro/1.0',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        const p = json?.product;
        if (p && p.title) {
          const firstVariant = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants[0] : null;
          const priceNum = firstVariant?.price ? Number(firstVariant.price) : null;
          const grams = firstVariant?.grams ? Number(firstVariant.grams) : null;
          const weightLbVal = grams && grams > 0 ? Number((grams / 453.592).toFixed(3)) : null;
          const plainDesc = String(p.body_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
          const category = inferCategoryFromText(`${p.title} ${p.product_type || ''} ${p.tags || ''}`);

          return {
            fetchedVia: 'Live Shopify Storefront JSON API',
            platform: 'shopify',
            asin: '',
            url: `${parsedUrl.origin}${cleanPath}`,
            title: p.title,
            brand: p.vendor || '',
            description: plainDesc,
            category,
            imageUrl: p.image?.src || p.images?.[0]?.src || '',
            sku: firstVariant?.sku || '',
            variantsCount: p.variants?.length || 1,
            sellingPrice:
              priceNum !== null && !Number.isNaN(priceNum)
                ? { value: priceNum, status: 'verified', source: `Live Shopify API (${parsedUrl.hostname})` }
                : { value: null, status: 'missing', source: 'Variant price not found in Shopify JSON' },
            weightLb:
              weightLbVal !== null
                ? { value: weightLbVal, status: 'verified', source: `Live Shopify API (${grams}g)` }
                : { value: null, status: 'missing', source: 'Store did not publish product weight in Shopify JSON' },
            supplierCost: {
              value: null,
              status: 'missing',
              source: 'Wholesale supplier cost is private — run Supplier Lookup or enter verified supplier quote',
            },
            fetchNotice: `Verified live product retrieved directly from ${parsedUrl.hostname} Shopify JSON API!`,
          };
        }
      }
    }
  } catch {
    // Fall through to generic OpenGraph metadata check
  }

  // Fallback: Generic OpenGraph / JSON-LD metadata parse for non-Shopify URLs
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(normalizedUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 EcomResearchPro/1.0' },
    });
    clearTimeout(timer);
    if (res.ok) {
      const html = await res.text();
      const ogTitle =
        html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)?.[1] ||
        html.match(/<title>([^<]+)<\/title>/i)?.[1] ||
        parsedUrl.hostname;
      const ogPrice =
        html.match(/<meta[^>]+property="product:price:amount"[^>]+content="([\d.]+)"/i)?.[1] ||
        html.match(/"price"\s*:\s*"?([\d.]+)"?/i)?.[1] ||
        null;
      const ogImage = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] || '';

      return {
        fetchedVia: 'Live Storefront OpenGraph Metadata',
        platform: 'shopify',
        asin: '',
        url: normalizedUrl,
        title: ogTitle.trim(),
        brand: '',
        category: inferCategoryFromText(ogTitle),
        imageUrl: ogImage,
        sellingPrice: ogPrice
          ? { value: Number(ogPrice), status: 'verified', source: `Fetched from ${parsedUrl.hostname} metadata` }
          : { value: null, status: 'missing', source: 'Price metadata not exposed on page' },
        weightLb: { value: null, status: 'missing', source: 'Weight not listed in page metadata' },
        supplierCost: { value: null, status: 'missing', source: 'Enter verified supplier quote or use Supplier Lookup' },
        fetchNotice: 'Parsed public OpenGraph metadata. Unexposed fields are clearly marked MISSING.',
      };
    }
  } catch {
    // Handled cleanly
  }

  throw new Error(`Could not fetch product data from ${parsedUrl.hostname}. Check the URL or enter product details manually.`);
}
