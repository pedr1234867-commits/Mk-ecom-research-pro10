/**
 * REAL RETAIL PRICES VIA SCRAPERAPI — fallback for exhausted/absent RapidAPI retail subscriptions
 * ------------------------------------------------------------------------------------------
 * When `real-time-amazon-data` / `real-time-product-search` / the eBay feeds answer 403 or 429, this
 * module pulls the same marketplaces directly through the user's ScraperAPI key:
 *
 *   Amazon US            https://www.amazon.com/s?k=<q>            (autoparse JSON first, then HTML)
 *   eBay US              https://www.ebay.com/sch/i.html?_nkw=<q>   (HTML)
 *   Google Shopping (DTC) https://www.google.com/search?tbm=shop&q=<q> (HTML, best effort)
 *
 * Every offer keeps the listing URL it was parsed from, and a marketplace that cannot be parsed is
 * reported as unavailable — never as an invented price.
 */

import { scraperApiFetch, scraperApiKeyChain, maskScraperKey } from './scraperApiClient.js';

const num = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const cleaned = String(v).replace(/[^0-9.]/g, '');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
};

const cleanText = (v) =>
  String(v ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const round2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);

const median = (list) => {
  const arr = list.filter(Number.isFinite).sort((a, b) => a - b);
  if (!arr.length) return null;
  const mid = Math.floor(arr.length / 2);
  return round2(arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2);
};
const average = (list) => {
  const arr = list.filter(Number.isFinite);
  return arr.length ? round2(arr.reduce((a, b) => a + b, 0) / arr.length) : null;
};

export function summarizeOffers(offers) {
  const prices = offers.map((o) => num(o.price)).filter((p) => p && p > 0);
  if (!prices.length) return null;
  const ratings = offers.map((o) => num(o.rating)).filter((r) => r && r > 0 && r <= 5);
  const reviews = offers.map((o) => num(o.reviews)).filter((r) => r && r > 0);
  return {
    ok: true,
    count: prices.length,
    avg: average(prices),
    low: round2(Math.min(...prices)),
    high: round2(Math.max(...prices)),
    median: median(prices),
    rating: ratings.length ? round2(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null,
    reviews: reviews.length ? Math.round(reviews.reduce((a, b) => a + b, 0)) : null,
    samples: offers.slice(0, 4).map((o) => ({ title: o.title, price: num(o.price), rating: num(o.rating), reviews: num(o.reviews), store: o.store, url: o.url })),
  };
}

export function isBlockedRetailPage(html) {
  const text = String(html || '');
  if (!text) return true;
  const markers = ['Enter the characters you see below', 'api-services-support@amazon.com', 'Sorry, we just need to make sure', 'unusual traffic', 'enable JavaScript and cookies to continue', 'captcha'];
  return markers.some((m) => text.toLowerCase().includes(m.toLowerCase())) && text.length < 400000;
}

/* --------------------------------------- Amazon ------------------------------------------- */

/** ScraperAPI `autoparse=true` for Amazon returns { results: [ { name, price, rating, reviews_count, url, image } ] } */
export function parseAmazonAutoparse(json) {
  const list = Array.isArray(json?.results) ? json.results : Array.isArray(json?.products) ? json.products : [];
  return list
    .map((row) => ({
      title: cleanText(row.name || row.title || ''),
      price: num(row.price ?? row.pricing ?? row.price_string),
      rating: num(row.rating ?? row.stars),
      reviews: num(row.reviews_count ?? row.reviews ?? row.ratings_total),
      store: 'Amazon.com',
      url: row.url || row.link || null,
    }))
    .filter((o) => o.title && o.price);
}

/** Amazon search HTML → offers (handles the classic s-search-result grid). */
export function parseAmazonHtml(html) {
  const text = String(html || '');
  const offers = [];
  const blocks = text.split(/data-component-type="s-search-result"/i).slice(1);
  for (const block of blocks) {
    const title =
      (block.match(/<h2[^>]*>[\s\S]{0,400}?<span[^>]*>([^<]{6,200})<\/span>/i) || [])[1] ||
      (block.match(/<img[^>]+alt="([^"]{6,200})"/i) || [])[1] ||
      null;
    const priceRaw =
      (block.match(/class="a-offscreen">\s*\$([\d,.]+)/i) || [])[1] ||
      (block.match(/a-price-whole">([\d,]+)<[\s\S]{0,80}?a-price-fraction">(\d{2})</i) || []).slice(1, 3).join('.') ||
      null;
    const rating = (block.match(/([\d.]+)\s+out of 5 stars/i) || [])[1];
    const reviews = (block.match(/([\d,]+)\s*(?:ratings|reviews|global ratings)/i) || [])[1];
    const url = (block.match(/href="([^"]*\/dp\/[^"]+)"/i) || [])[1];
    const price = num(priceRaw);
    if (!title || !price) continue;
    offers.push({
      title: cleanText(title),
      price,
      rating: num(rating),
      reviews: num(reviews),
      store: 'Amazon.com',
      url: url ? (/^https?:/i.test(url) ? url : `https://www.amazon.com${url.startsWith('/') ? '' : '/'}${url}`) : null,
    });
  }
  return offers;
}

/* ----------------------------------------- eBay ------------------------------------------- */

export function parseEbayHtml(html) {
  const text = String(html || '');
  const offers = [];
  const blocks = text.split(/class="s-item__info clearfix"|class="s-item[ "]/i).slice(1);
  for (const block of blocks) {
    const title = (block.match(/class="s-item__title[^"]*"[^>]*>([\s\S]{0,400}?)<\/span>/i) || [])[1] ||
      (block.match(/role="heading"[^>]*>([\s\S]{0,200}?)</i) || [])[1];
    const priceRaw = (block.match(/class="s-item__price"[^>]*>\s*(?:US\s*)?\$([\d,.]+)/i) || [])[1];
    const url = (block.match(/href="(https:\/\/www\.ebay\.com\/itm\/[^"]+)"/i) || [])[1];
    const price = num(priceRaw);
    if (!title || !price) continue;
    const clean = cleanText(title);
    if (!clean || /shop on ebay/i.test(clean)) continue;
    offers.push({ title: clean, price, rating: null, reviews: null, store: 'eBay', url: url || null });
  }
  return offers;
}

/* ------------------------------------- Google Shopping ------------------------------------ */

export function parseGoogleShoppingHtml(html) {
  const text = String(html || '');
  const offers = [];
  // Google Shopping tiles carry the price in a "$x.xx" node and the merchant in a sibling label.
  const blockRe = /<h3[^>]*>([\s\S]{4,200}?)<\/h3>[\s\S]{0,1200}?\$([\d,]+(?:\.\d{1,2})?)/gi;
  let match;
  while ((match = blockRe.exec(text))) {
    const title = cleanText(match[1]);
    const price = num(match[2]);
    if (!title || !price) continue;
    offers.push({ title, price, rating: null, reviews: null, store: 'Google Shopping', url: null });
  }
  if (offers.length < 3) {
    // Fallback: aria-label="… $19.99 …" tiles
    const altRe = /aria-label="([^"]{6,160}?\$[\d,]+(?:\.\d{1,2})?[^"]*)"/gi;
    while ((match = altRe.exec(text))) {
      const label = cleanText(match[1]);
      const price = num((label.match(/\$([\d,]+(?:\.\d{1,2})?)/) || [])[1]);
      const title = label.replace(/\$[\d,.]+.*$/, '').trim();
      if (!title || !price) continue;
      offers.push({ title, price, rating: null, reviews: null, store: 'Google Shopping', url: null });
    }
  }
  return offers;
}

/* ----------------------------------------- fetch ------------------------------------------ */

export const RETAIL_SCRAPE_SOURCES = [
  {
    bucket: 'amazon',
    id: 'amazon',
    label: 'ScraperAPI · Amazon US',
    url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}`,
    autoparse: true,
    parse: (body, json) => {
      const fromJson = parseAmazonAutoparse(json);
      if (fromJson.length >= 3) return fromJson;
      return parseAmazonHtml(body);
    },
  },
  {
    bucket: 'ebay',
    id: 'ebay',
    label: 'ScraperAPI · eBay US',
    url: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}&_ipg=48&LH_BIN=1`,
    autoparse: false,
    parse: (body) => parseEbayHtml(body),
  },
  {
    bucket: 'dtc',
    id: 'google-shopping',
    label: 'ScraperAPI · Google Shopping',
    url: (q) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}&hl=en&gl=us`,
    autoparse: false,
    parse: (body) => parseGoogleShoppingHtml(body),
  },
];

/**
 * Scrape real retail prices for the product keywords, per requested bucket.
 * @returns {{ ok:boolean, benchmarks:object, attempts:object[], keyMasked:string|null, keySource:string|null,
 *             keyConfigured:boolean, reason:string|null, ms:number }}
 */
export async function fetchRetailViaScraperApi({
  query = '',
  country = 'US',
  apiKeys = {},
  buckets = ['amazon', 'ebay', 'dtc'],
  timeoutMs = 30000,
  minOffers = 3,
} = {}) {
  const q = String(query || '').trim();
  const startedAt = Date.now();
  const chain = scraperApiKeyChain(apiKeys);
  const benchmarks = {};
  const attempts = [];

  if (!q) return { ok: false, benchmarks, attempts, keyMasked: null, keySource: null, keyConfigured: chain.length > 0, reason: 'missing-query', ms: 0 };
  if (!chain.length) {
    return {
      ok: false,
      benchmarks,
      attempts,
      keyMasked: null,
      keySource: null,
      keyConfigured: false,
      reason: 'no-scraperapi-key',
      message: 'No ScraperAPI key configured — add ScraperAPI Key #1 in Admin → Settings or SCRAPERAPI_KEY_1 in env',
      ms: 0,
    };
  }

  const wanted = RETAIL_SCRAPE_SOURCES.filter((s) => buckets.includes(s.bucket));
  const results = await Promise.all(
    wanted.map(async (source) => {
      const res = await scraperApiFetch({
        url: source.url(q),
        apiKeys,
        countryCode: country.toLowerCase(),
        autoparse: source.autoparse,
        timeoutMs,
        requireJson: source.autoparse,
      });
      const offers = res.ok ? source.parse(res.body, res.json).filter((o) => o.price > 0) : [];
      const summary = offers.length >= minOffers ? summarizeOffers(offers) : null;
      return {
        source,
        res,
        offers,
        summary,
        attempt: {
          bucket: source.bucket,
          provider: source.id,
          via: 'scraperapi',
          url: source.url(q),
          httpStatus: res.status,
          bytes: res.ok ? String(res.body || '').length : 0,
          offers: offers.length,
          blocked: res.ok ? isBlockedRetailPage(res.body) : false,
          keyMasked: res.keyMasked,
          keySource: res.keySource,
          creditsExhausted: res.error === 'scraperapi-no-credits',
          message: res.ok ? (summary ? null : `only ${offers.length} usable prices parsed`) : res.reason || res.error,
          ms: res.ms,
        },
      };
    })
  );

  for (const r of results) {
    attempts.push(r.attempt);
    if (r.summary) {
      benchmarks[r.source.bucket] = {
        ...r.summary,
        provider: r.source.label,
        host: 'api.scraperapi.com',
        httpStatus: r.res.status,
        via: 'scraperapi',
        keySource: r.res.keySource,
      };
    }
  }

  const liveBuckets = Object.keys(benchmarks);
  const keyMasked = results.find((r) => r.res.keyMasked)?.res.keyMasked || maskScraperKey(chain[0]?.key) || null;
  return {
    ok: liveBuckets.length > 0,
    benchmarks,
    attempts,
    keyMasked,
    keySource: results.find((r) => r.res.keySource)?.res.keySource || chain[0]?.source || null,
    keyConfigured: true,
    reason: liveBuckets.length
      ? null
      : attempts.some((a) => a.creditsExhausted)
      ? 'scraperapi-no-credits: ScraperAPI credits are exhausted this month — upgrade the plan or add a backup key'
      : attempts.every((a) => !a.httpStatus)
      ? 'scraperapi-unreachable'
      : `scraperapi-retail-${attempts.find((a) => a.httpStatus)?.httpStatus ?? 'n/a'}: no marketplace prices parsed`,
    liveBuckets,
    ms: Date.now() - startedAt,
  };
}
