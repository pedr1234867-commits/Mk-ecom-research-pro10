/**
 * ZERO-QUOTA SEARCH ENGINE — real Alibaba.com listings with no API key and no quota
 * ------------------------------------------------------------------------------------------
 * Used only when BOTH premium paths are dead:
 *   RapidAPI Alibaba DataHub → 429 (monthly quota) / 403 (not subscribed)
 *   ScraperAPI               → no credits left
 *
 * The trick: Alibaba publishes server-rendered SEO landing pages that carry a
 * `"products":{"items":[…]}` payload (and a schema.org ItemList mirror) with, per product:
 *
 *   id, title, url (product-detail/..._<id>.html), image (s.alicdn.com HD), price ("$8.65" or
 *   "$7.99-16.99"), moq ("1 pair"), supplier {name, years, country, href, tradeAssurance,
 *   orderCount, salesText, displayStarLevel}, review {score, count}
 *
 *   https://www.alibaba.com/countrysearch/CN/<slug>.html            ← 40 real products per page
 *   https://www.alibaba.com/countrysearch/CN/<slug>.html?page=N     ← pagination
 *   https://www.alibaba.com/showroom/<slug>.html                    ← fallback grid
 *
 * Those pages are fetched with a normal browser User-Agent (no headless browser, no proxy), so they
 * cost nothing and cannot exhaust a quota. If Alibaba answers its anti-bot "punish" page the engine
 * says so — it never invents a listing.
 */

export const ZERO_QUOTA_PROVIDER = {
  id: 'zero-quota-alibaba',
  label: 'Alibaba.com direct (zero-quota)',
  host: 'www.alibaba.com (public SEO pages)',
  marketplace: 'Alibaba.com',
  subscribeUrl: null,
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export function alibabaSlug(query) {
  return String(query || '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 70);
}

/**
 * Country-specific SEO grids return DIFFERENT product sets (verified: CN vs US vs IN vs PK share
 * zero itemIds), so they double as the "Load More" pager for the zero-quota engine — Alibaba's
 * `?page=` parameter does not actually paginate these pages.
 */
export const ZERO_QUOTA_COUNTRIES = ['CN', 'US', 'IN', 'PK', 'VN', 'TR'];

export function zeroQuotaCountryForPage(page = 1) {
  const index = Math.max(0, Number(page) - 1) % ZERO_QUOTA_COUNTRIES.length;
  return ZERO_QUOTA_COUNTRIES[index];
}

/** Public Alibaba URLs that need no key. Cheapest/most reliable first. */
export function zeroQuotaAlibabaUrls(query, page = 1) {
  const slug = alibabaSlug(query);
  const country = zeroQuotaCountryForPage(page);
  return [
    `https://www.alibaba.com/countrysearch/${country}/${slug}.html`,
    `https://www.alibaba.com/showroom/${slug}.html`,
  ];
}

const cleanText = (v) =>
  String(v ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&eacute;/g, 'é')
    .replace(/\s+/g, ' ')
    .trim();

export function detectAlibabaBlockedPage(html) {
  const text = String(html || '');
  if (!text) return { blocked: true, marker: 'empty-response' };
  const markers = ['punish-component', '_____tmd_____', 'nocaptcha', 'slidecaptcha', 'x5secdata'];
  const hit = markers.find((m) => text.toLowerCase().includes(m.toLowerCase()));
  return hit ? { blocked: true, marker: hit } : { blocked: false, marker: null };
}

/** Extract a balanced JSON array starting at `[` (string/escape aware). */
export function extractJsonArrayAt(text, startIndex) {
  const src = String(text || '');
  const start = src.indexOf('[', startIndex);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < src.length; i += 1) {
    const ch = src[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

/** The `"products":{"items":[…]}` payload Alibaba's SEO pages embed. */
export function extractAlibabaProductItems(html) {
  const text = String(html || '');
  const anchors = ['"products":{"items":[', '"products": {"items": [', '"items":[{"id":"'];
  for (const anchor of anchors) {
    const at = text.indexOf(anchor);
    if (at < 0) continue;
    const raw = extractJsonArrayAt(text, at);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch { /* try next anchor */ }
  }
  return [];
}

/** schema.org ItemList mirror → products (used when the JSON payload moved). */
export function extractAlibabaJsonLdProducts(html) {
  const blocks = String(html || '').match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi) || [];
  const items = [];
  for (const block of blocks) {
    const body = block.replace(/^[\s\S]*?>/, '').replace(/<\/script>$/i, '');
    let json = null;
    try { json = JSON.parse(body); } catch { continue; }
    const nodes = Array.isArray(json) ? json : [json];
    for (const node of nodes) {
      if (!node || node['@type'] !== 'ItemList' || !Array.isArray(node.itemListElement)) continue;
      for (const entry of node.itemListElement) {
        const item = entry?.item;
        if (!item || !item.name || !item.url) continue;
        items.push({
          id: (String(item.url).match(/_(\d{6,})\.html/) || [])[1] || null,
          title: item.name,
          url: item.url,
          image: item.image,
          price: item.offers?.price ? `$${item.offers.price}` : null,
          moq: null,
          supplier: { name: item.brand?.name || null },
          review: item.aggregateRating ? { score: item.aggregateRating.ratingValue, count: item.aggregateRating.reviewCount } : null,
        });
      }
    }
  }
  return items;
}

const parsePriceText = (raw) => {
  const text = String(raw || '').trim();
  if (!text) return null;
  const nums = text.match(/[\d.,]+/g);
  if (!nums || !nums.length) return null;
  const values = nums.map((n) => Number.parseFloat(String(n).replace(/,/g, ''))).filter((n) => Number.isFinite(n) && n > 0);
  if (!values.length) return null;
  if (values.length === 1) return `US$${values[0].toFixed(2)}`;
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? `US$${min.toFixed(2)}` : `US$${min.toFixed(2)}-${max.toFixed(2)}`;
};

const hdImage = (raw) => {
  let url = String(raw || '').trim().replace(/^\/\//, 'https://');
  if (!url) return null;
  // Alibaba ships ".../HHH.png_300x300.png" (basename already carries its extension) as well as
  // ".../HHH_300x300.jpg" (no extension) — dropping the size suffix must not duplicate the ext.
  url = url.replace(/_\d{2,4}x\d{2,4}[a-z0-9]*\.(jpe?g|png|webp|avif)$/i, (match, ext) => {
    const base = url.slice(0, url.length - match.length);
    return /\.(jpe?g|png|webp|avif)$/i.test(base) ? '' : `.${ext}`;
  });
  url = url.replace(/_\d{2,4}x\d{2,4}[a-z0-9]*$/i, '');
  return /^https?:\/\//i.test(url) ? url : null;
};

/** One Alibaba product payload → the flat row shape `mapRapidItem()` already maps. */
export function zeroQuotaRowFromItem(item) {
  if (!item || typeof item !== 'object') return null;
  const title = cleanText(item.title || item.name);
  const image = hdImage(item.image || (Array.isArray(item.images) ? item.images[0] : null));
  const priceText = parsePriceText(item.promotionPrice || item.price);
  const itemId = String(item.id || (String(item.url || '').match(/_(\d{6,})\.html/) || [])[1] || '');
  if (!title || !image || !priceText || !itemId) return null;

  const supplier = item.supplier && typeof item.supplier === 'object' ? item.supplier : {};
  const review = item.review && typeof item.review === 'object' ? item.review : {};
  const itemUrl = String(item.url || '').startsWith('//') ? `https:${item.url}` : String(item.url || '');

  return {
    itemId,
    title,
    image,
    priceText,
    moq: item.moq ? String(item.moq) : null,
    itemUrl: itemUrl || `https://www.alibaba.com/product-detail/x_${itemId}.html`,
    seller: {
      companyName: cleanText(supplier.name) || null,
      companyUrl: supplier.href ? String(supplier.href).replace(/^\/\//, 'https://') : null,
      years: supplier.years ? Number(supplier.years) : null,
      country: supplier.country || null,
      tradeAssurance: Boolean(supplier.tradeAssurance),
      orderCount: Number.isFinite(Number(supplier.orderCount)) ? Number(supplier.orderCount) : null,
      salesText: supplier.salesText || null,
      rating: review.score ? Number(review.score) : null,
      reviews: review.count ? Number(review.count) : null,
    },
    verified: Boolean(supplier.tradeAssurance),
    tradeAssurance: Boolean(supplier.tradeAssurance),
    soldUnits: Number.isFinite(Number(supplier.orderCount)) ? Number(supplier.orderCount) : null,
    reviews: review.count ? Number(review.count) : null,
  };
}

/**
 * Parse a zero-quota Alibaba SEO page into listing rows.
 * @returns {{ ok:boolean, rows:object[], strategy:string, blocked:boolean, reason:string|null }}
 */
export function parseAlibabaZeroQuotaHtml(html) {
  const blocked = detectAlibabaBlockedPage(html);
  if (blocked.blocked) {
    return { ok: false, rows: [], strategy: 'blocked', blocked: true, reason: `alibaba-anti-bot (${blocked.marker})` };
  }

  const fromItems = extractAlibabaProductItems(html).map(zeroQuotaRowFromItem).filter(Boolean);
  if (fromItems.length) {
    return { ok: true, rows: dedupeRows(fromItems), strategy: 'products-json', blocked: false, reason: null };
  }

  const fromLd = extractAlibabaJsonLdProducts(html).map(zeroQuotaRowFromItem).filter(Boolean);
  if (fromLd.length) {
    return { ok: true, rows: dedupeRows(fromLd), strategy: 'json-ld', blocked: false, reason: null };
  }

  return {
    ok: false,
    rows: [],
    strategy: 'parsed-empty',
    blocked: false,
    reason: `Alibaba returned ${String(html || '').length} bytes with no product payload`,
  };
}

function dedupeRows(rows) {
  const seenId = new Set();
  const seenImage = new Set();
  const out = [];
  for (const row of rows) {
    // Alibaba sellers reuse one stock photo across different listings, so a shared image only
    // counts as a duplicate when the title matches too. Distinct listings are kept.
    const imageKey = `${String(row.image || '').toLowerCase()}|${String(row.title || '').toLowerCase().replace(/\s+/g, ' ').trim()}`;
    if (seenId.has(row.itemId) || seenImage.has(imageKey)) continue;
    seenId.add(row.itemId);
    seenImage.add(imageKey);
    out.push(row);
  }
  return out;
}

/**
 * Fetch real Alibaba listings with zero API cost.
 * @returns {Promise<{ok:boolean, rows:object[], provider:object, attempts:object[], blocked:boolean,
 *                    reason:string|null, strategy:string|null, keyConfigured:true, keysCount:0, ms:number, via:'zero-quota'}>}
 */
export async function fetchAlibabaZeroQuota({ q = '', page = 1, timeoutMs = 15000, maxUrls = 2, fetchImpl = null } = {}) {
  const query = String(q || '').trim();
  const startedAt = Date.now();
  const base = {
    ok: false,
    rows: [],
    provider: ZERO_QUOTA_PROVIDER,
    attempts: [],
    blocked: false,
    reason: null,
    strategy: null,
    keyConfigured: true,
    keysCount: 0,
    via: 'zero-quota',
    quotaCost: 0,
    ms: 0,
  };
  if (!query) return { ...base, reason: 'missing-query' };

  const urls = zeroQuotaAlibabaUrls(query, page).slice(0, Math.max(1, maxUrls));
  const doFetch = fetchImpl || fetch;
  const attempts = [];
  let blocked = false;

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const t0 = Date.now();
    try {
      const res = await doFetch(url, {
        signal: controller.signal,
        headers: {
          'user-agent': BROWSER_UA,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
          'cache-control': 'no-cache',
        },
        redirect: 'follow',
      });
      const html = await res.text();
      const parsed = parseAlibabaZeroQuotaHtml(html);
      attempts.push({
        strategy: url.includes('countrysearch') ? `countrysearch-${zeroQuotaCountryForPage(page)}` : 'showroom',
        url,
        httpStatus: res.status,
        bytes: html.length,
        rows: parsed.rows.length,
        blocked: parsed.blocked,
        message: parsed.reason,
        ms: Date.now() - t0,
        quotaCost: 0,
      });
      if (parsed.ok && parsed.rows.length) {
        return { ...base, ok: true, rows: parsed.rows, attempts, strategy: parsed.strategy, ms: Date.now() - startedAt };
      }
      if (parsed.blocked) blocked = true;
    } catch (err) {
      attempts.push({
        strategy: url.includes('countrysearch') ? `countrysearch-${zeroQuotaCountryForPage(page)}` : 'showroom',
        url,
        httpStatus: null,
        bytes: 0,
        rows: 0,
        blocked: false,
        message: err?.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : err?.message || 'network error',
        ms: Date.now() - t0,
        quotaCost: 0,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ...base,
    attempts,
    blocked,
    reason: blocked
      ? `alibaba-zero-quota-blocked: ${attempts.map((a) => `${a.strategy}:${a.httpStatus ?? 'n/a'}`).join(' · ')}`
      : `alibaba-zero-quota-${attempts.find((a) => a.httpStatus)?.httpStatus ?? 'n/a'}: no product payload (${attempts
          .map((a) => `${a.strategy}:${a.httpStatus ?? 'n/a'}`)
          .join(' · ')})`,
    ms: Date.now() - startedAt,
  };
}
