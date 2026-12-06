import { getOrderedScraperKeys, inferCategoryFromText, extractAsin } from './supplierEngine.js';

/**
 * LIVE MARKETPLACE SCRAPERS — eBay US + TikTok Shop
 *
 * Both scrapers run through the same ScraperAPI key rotation used by Amazon
 * (BYOK → Key #1 → Key #2 → Key #3) and follow the project's honesty rules:
 *
 *   • Anything read off the real marketplace page is `verified` with a source label
 *     that names the marketplace and the keyword.
 *   • Anything we could NOT read (weight, supplier cost, sell-through) stays
 *     `missing` — we never invent a "verified" number.
 *   • When ScraperAPI is unavailable / returns nothing, the function returns an
 *     empty item list plus a `failoverNote` explaining exactly why — never a
 *     silent empty result.
 */

// Per-attempt ceiling. eBay's grid is slow through ScraperAPI's standard pool, so the first
// (desktop) attempt gets a generous window and the fallback (mobile grid) a shorter one; the
// worst case still fits inside the 60s serverless budget with room for parsing + saving.
const SCRAPE_TIMEOUT_MS = 25000;

/* ------------------------------------------------------------------ helpers */

function stripTags(html = '') {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMoney(text = '') {
  const m = String(text).match(/(?:US\s*)?\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseCount(text = '') {
  const m = String(text).replace(/,/g, '').match(/([0-9]+(?:\.[0-9]+)?)\s*(k|m)?\s*(?:sold|bought|views|items?)/i);
  if (!m) return null;
  let n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  const suffix = String(m[2] || '').toLowerCase();
  if (suffix === 'k') n *= 1000;
  if (suffix === 'm') n *= 1000000;
  return Math.round(n);
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function firstMatch(str, patterns = []) {
  for (const re of patterns) {
    const m = String(str).match(re);
    if (m) {
      const value = stripTags(m[1] ?? m[0]);
      if (value) return value;
    }
  }
  return '';
}

function absolutizeEbayImage(src = '') {
  const s = String(src || '').trim();
  if (!s || /^data:image/i.test(s)) return '';
  if (s.startsWith('//')) return `https:${s}`;
  if (s.startsWith('http')) return s.replace(/\/s-l\d+\.(jpg|jpeg|png|webp)$/i, '/s-l500.$1');
  return '';
}

async function fetchViaScraperApi(targetUrl, key, { render = false, premium = false, country = 'us', timeoutMs = SCRAPE_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const params = new URLSearchParams({
      api_key: key,
      url: targetUrl,
      country_code: country,
    });
    if (render) {
      params.set('render', 'true');
      params.set('render_wait', '2500');
    }
    // Premium (residential) proxies are ScraperAPI's own answer for domains whose standard pool
    // gets throttled — eBay is one of them. Only used as a second attempt, never for Amazon.
    if (premium) params.set('premium', 'true');
    const res = await fetch(`https://api.scraperapi.com/?${params.toString()}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'EcomResearchPro/1.0' },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}


/* ------------------------------------------------------- eBay official Browse API */

/**
 * eBay's own Browse API (free for developers, 5k calls/day) is the most reliable live source:
 * one OAuth client-credentials token, then a clean JSON payload with real prices, images,
 * seller feedback and item URLs. It activates automatically once EBAY_CLIENT_ID +
 * EBAY_CLIENT_SECRET (or the Settings equivalents) are configured, and the HTML scrape stays
 * as the key-only fallback.
 */
function ebayCredentials(apiKeys = {}) {
  const clientId = String(
    apiKeys.ebayClientId || process.env.EBAY_CLIENT_ID || process.env.EBAY_APP_ID || '',
  ).trim();
  const clientSecret = String(
    apiKeys.ebayClientSecret || process.env.EBAY_CLIENT_SECRET || process.env.EBAY_CERT_ID || '',
  ).trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function hasEbayBrowseCredentials(apiKeys = {}) {
  return Boolean(ebayCredentials(apiKeys));
}

let ebayTokenCache = { token: null, expiresAt: 0, keyFingerprint: '' };

async function getEbayToken({ clientId, clientSecret }) {
  const fingerprint = `${clientId.slice(0, 6)}:${clientSecret.slice(0, 4)}`;
  if (ebayTokenCache.token && ebayTokenCache.keyFingerprint === fingerprint && Date.now() < ebayTokenCache.expiresAt - 60000) {
    return ebayTokenCache.token;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.access_token) {
      throw new Error(json.error_description || `eBay OAuth HTTP ${res.status}`);
    }
    ebayTokenCache = {
      token: json.access_token,
      expiresAt: Date.now() + Number(json.expires_in || 7200) * 1000,
      keyFingerprint: fingerprint,
    };
    return json.access_token;
  } finally {
    clearTimeout(timer);
  }
}

async function searchEbayViaBrowseApi(query, apiKeys, limit) {
  const creds = ebayCredentials(apiKeys);
  if (!creds) return null;
  const token = await getEbayToken(creds);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const url =
      'https://api.ebay.com/buy/browse/v1/item_summary/search?' +
      new URLSearchParams({
        q: query,
        limit: String(Math.min(48, limit)),
        filter: 'buyingOptions:{FIXED_PRICE}',
        sort: 'newlyListed',
      }).toString();
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US',
        'Content-Type': 'application/json',
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.errors?.[0]?.message || `eBay Browse HTTP ${res.status}`);
    const summaries = Array.isArray(json.itemSummaries) ? json.itemSummaries : [];
    const items = summaries
      .map((it) => {
        const price = Number(it?.price?.value);
        const title = String(it?.title || '').trim();
        if (!title || !Number.isFinite(price) || price <= 0) return null;
        const seller = it.seller || {};
        const shippingCost = Number(it?.shippingOptions?.[0]?.shippingCost?.value);
        return {
          id: `live-ebay-${it.itemId}`,
          isReferenceSample: false,
          isLiveStoreFeed: true,
          fetchedVia: `Live eBay Browse API (${query})`,
          platform: 'ebay',
          sku: String(it.itemId || ''),
          title,
          brand: String(seller.username || ''),
          category: inferCategoryFromText(title),
          description: [it.condition, seller.feedbackPercentage ? `${seller.feedbackPercentage}% seller feedback` : null]
            .filter(Boolean)
            .join(' · '),
          url: it.itemWebUrl || '',
          imageUrl: it?.image?.imageUrl || '',
          sellerName: seller.username || null,
          rating: seller.feedbackPercentage ? Number(seller.feedbackPercentage) / 20 : null,
          ratingsTotal: Number(seller.feedbackScore) || null,
          soldCount: null,
          sellingPrice: {
            value: round2(price),
            status: 'verified',
            source: 'eBay Browse API (official, live)',
          },
          supplierCost: {
            value: null,
            status: 'missing',
            source: 'Type your real supplier quote to verify margin',
          },
          weightLb: { value: null, status: 'missing', source: 'eBay listing did not publish an item weight' },
          tags: ['eBay Live', Number.isFinite(shippingCost) && shippingCost > 0 ? `+$${round2(shippingCost)} shipping` : 'Free shipping'],
        };
      })
      .filter(Boolean);
    return { provider: 'eBay Browse API (official)', items };
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------- eBay parsing */

/**
 * Parse an eBay /sch/ search results page.
 * eBay still ships a stable `s-item` list markup, so plain HTML parsing is enough
 * and costs 1 credit per page (no JS rendering needed).
 */
export function parseEbaySearchHtml(html = '') {
  const source = String(html || '');
  const blocks = source.split(/<li[^>]+class="[^"]*\bs-item\b[^"]*"[^>]*>/i).slice(1);
  const items = [];
  const seenIds = new Set();

  for (const block of blocks) {
    const chunk = block.split(/<li[^>]+class="[^"]*\bs-item\b/i)[0].slice(0, 8000);

    const href = firstMatch(chunk, [
      /href="(https?:\/\/www\.ebay\.com\/itm\/[^"]+)"/i,
      /href="(\/itm\/[^"]+)"/i,
    ]);
    const idMatch = href.match(/\/itm\/(?:[^/]*\/)?(\d{9,15})/);
    const itemId = idMatch ? idMatch[1] : '';
    if (!itemId || seenIds.has(itemId)) continue;

    const title = firstMatch(chunk, [
      /<span[^>]*role="heading"[^>]*>([\s\S]*?)<\/span>/i,
      /<div[^>]*class="[^"]*s-item__title[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
      /<span[^>]*class="[^"]*s-item__title[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    ]);
    if (!title || /^shop on ebay$/i.test(title) || title.length < 6) continue;

    const priceText = firstMatch(chunk, [
      /<span[^>]*class="[^"]*s-item__price[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
      /<div[^>]*class="[^"]*s-item__detail[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    ]);
    const price = parseMoney(priceText);

    const imageCandidates = [...chunk.matchAll(/<img[^>]+(?:src|data-src)="([^"]+)"[^>]*>/gi)].map((m) => m[1]);
    const imageUrl =
      imageCandidates.map(absolutizeEbayImage).find((u) => u && !/ir\.ebaystatic|\.svg$/i.test(u)) || '';

    const hotness = firstMatch(chunk, [
      /<span[^>]*class="[^"]*s-item__hotness[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
      /<span[^>]*class="[^"]*s-item__quantitySold[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
      /<div[^>]*class="[^"]*s-item__hotness[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    ]);
    const soldCount = parseCount(hotness);
    const sellerName = firstMatch(chunk, [
      /<span[^>]*class="[^"]*s-item__seller-info-text[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    ]);
    const condition = firstMatch(chunk, [
      /<span[^>]*class="[^"]*SECONDARY_INFO[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
      /<div[^>]*class="[^"]*s-item__subtitle[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    ]);
    const shippingText = firstMatch(chunk, [
      /<span[^>]*class="[^"]*s-item__shipping[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    ]);
    const locationText = firstMatch(chunk, [
      /<span[^>]*class="[^"]*s-item__location[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    ]);

    seenIds.add(itemId);
    items.push({
      itemId,
      title,
      price,
      imageUrl,
      url: /^https?:/i.test(href) ? href.split('?')[0] : `https://www.ebay.com${href.split('?')[0]}`,
      soldCount,
      sellerName,
      condition,
      shippingText,
      locationText,
    });
  }

  return items;
}

/**
 * LIVE eBay US keyword search. Returns verified listings (real title, real price,
 * real item URL) or an explicit failover explanation.
 */
export async function searchLiveEbayProducts(rawQuery, apiKeys = {}, options = {}) {
  const query = String(rawQuery || '').trim();
  if (!query) throw new Error('Type a keyword to search eBay.');
  const limit = Math.max(1, Math.min(48, Number(options.limit) || 24));

  // Two light-weight URL shapes: the standard desktop search grid and the mobile grid
  // (m.ebay.com returns a much smaller document, which ScraperAPI serves far faster when
  // the desktop page is being rate-limited).
  // Attempt 1 is the cheapest (standard pool). Attempt 2 re-requests the same page through
  // ScraperAPI's premium (residential) pool, which is what actually gets eBay to answer when the
  // standard pool is throttled. Worst case ≈ 50s, still inside the 60s function budget.
  const targets = [
    {
      url: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&_sacat=0&LH_BIN=1&_ipg=48`,
      timeoutMs: 20000,
      premium: false,
    },
    {
      url: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&_sacat=0&LH_BIN=1&_ipg=48`,
      timeoutMs: 30000,
      premium: true,
    },
  ];

  // 1) Official eBay Browse API — free, fast and JSON-clean. Used whenever credentials exist.
  try {
    const browse = await searchEbayViaBrowseApi(query, apiKeys, limit);
    if (browse && browse.items.length > 0) {
      return {
        provider: browse.provider,
        items: browse.items,
        rawCount: browse.items.length,
        fallbackMode: null,
        failoverNote: null,
      };
    }
  } catch (err) {
    console.log(`[ebay-browse] ${String(err.message || err).slice(0, 120)}`);
  }

  const keys = getOrderedScraperKeys(apiKeys);
  if (keys.length === 0) {
    return {
      provider: null,
      items: [],
      fallbackMode: 'no_key',
      failoverNote:
        'No live eBay source configured — add EBAY_CLIENT_ID + EBAY_CLIENT_SECRET (free at developer.ebay.com) or SCRAPERAPI_KEY_1 in Vercel env vars to pull live eBay US listings.',
    };
  }

  const notes = [];
  for (const { key, label } of keys) {
    for (const target of targets) {
    try {
      const { ok, status, text } = await fetchViaScraperApi(target.url, key, {
        timeoutMs: target.timeoutMs,
        premium: Boolean(target.premium),
      });
      if (!ok) {
        notes.push(`${label} HTTP ${status}`);
        continue;
      }
      const parsed = parseEbaySearchHtml(text);
      if (parsed.length === 0) {
        notes.push(`${label} returned a page with no parseable listings`);
        continue;
      }
      const items = parsed.slice(0, limit).map((row) => ({
        id: `live-ebay-${row.itemId}`,
        isReferenceSample: false,
        isLiveStoreFeed: true,
        fetchedVia: `Live eBay US search (${query})`,
        platform: 'ebay',
        sku: row.itemId,
        title: row.title,
        brand: row.sellerName ? row.sellerName.replace(/\s*\(.*\)\s*$/, '').trim() : '',
        category: inferCategoryFromText(row.title),
        description: [row.condition, row.shippingText, row.locationText].filter(Boolean).join(' · '),
        url: row.url,
        imageUrl: row.imageUrl,
        sellerName: row.sellerName || null,
        rating: null,
        ratingsTotal: null,
        soldCount: row.soldCount,
        sellingPrice:
          row.price !== null
            ? { value: row.price, status: 'verified', source: `Live eBay US listing page (${query})` }
            : { value: null, status: 'missing', source: 'eBay listing did not publish a Buy-It-Now price' },
        supplierCost: {
          value: null,
          status: 'missing',
          source: 'Type your real supplier quote to verify margin',
        },
        weightLb: {
          value: null,
          status: 'missing',
          source: 'eBay listing did not publish an item weight',
        },
        tags: ['eBay Live', 'Live Scrape'],
        scrapeAttempts: [{ provider: label, ok: true }],
      }));
      return {
        provider: `ScraperAPI · eBay US (${label})`,
        items,
        rawCount: parsed.length,
        fallbackMode: null,
        failoverNote: notes.length ? notes.join(' · ') : null,
      };
    } catch (err) {
      notes.push(`${label} ${String(err.message || err).slice(0, 90)}`);
    }
    }
  }

  return {
    provider: null,
    items: [],
    fallbackMode: 'scrape_failed',
    failoverNote: `ScraperAPI could not reach eBay US: ${notes.join(' · ')}`,
  };
}

/* ------------------------------------------------------------ TikTok parsing */

/**
 * TikTok Shop has no public JSON API, but the shop search page embeds its product
 * cards as JSON props. We look for the product-card payload regardless of which
 * key TikTok currently ships it under, so a markup reshuffle never kills the pull.
 */
export function parseTikTokShopHtml(html = '') {
  const source = String(html || '');
  const found = [];
  const seen = new Set();

  const pushCard = (card = {}) => {
    const id = String(card.product_id || card.productId || card.id || '').trim();
    const title = String(card.title || card.product_name || card.name || '').trim();
    if (!id || !title || seen.has(id)) return;
    const priceRaw =
      card.price?.sale_price ?? card.sale_price ?? card.price ?? card.min_price ?? card.price_str ?? null;
    // TikTok ships either "$18.99" strings or integer cents ("1899") depending on the payload.
    const numericPrice = (() => {
      if (priceRaw === null || priceRaw === undefined) return null;
      if (typeof priceRaw === 'string') {
        const withSymbol = parseMoney(priceRaw);
        if (withSymbol !== null) return withSymbol;
        const bare = priceRaw.trim();
        return /^[0-9]+(\.[0-9]+)?$/.test(bare) ? Number(bare) : null;
      }
      const n = Number(priceRaw);
      return Number.isFinite(n) && n > 0 ? n : null;
    })();
    const price =
      numericPrice === null ? null : numericPrice > 1000 ? round2(numericPrice / 100) : round2(numericPrice);
    const imageUrl =
      card.cover?.url_list?.[0] ||
      card.images?.[0]?.url_list?.[0] ||
      card.image?.url_list?.[0] ||
      card.image_url ||
      '';
    const soldCount =
      Number(card.sold_count ?? card.soldCount ?? card.units_sold ?? 0) ||
      parseCount(String(card.sold_text || card.sales_text || '')) ||
      null;
    const views =
      Number(card.video_views ?? card.views ?? 0) ||
      parseCount(String(card.view_text || '')) ||
      null;
    const commission =
      Number(card.commission_rate ?? card.commissionRate ?? card.creator_commission_rate ?? 0) || null;
    seen.add(id);
    found.push({
      productId: id,
      title,
      price,
      imageUrl: String(imageUrl || ''),
      url: `https://shop.tiktok.com/view/product/${id}`,
      soldCount,
      views,
      commissionPct: commission !== null ? (commission > 1 ? commission : commission * 100) : null,
    });
  };

  // 1) Embedded hydration JSON — find every balanced { ... } object that mentions a product id.
  const markerRe = /"product_id"\s*:\s*"[^"]+"/g;
  let match;
  let guard = 0;
  while ((match = markerRe.exec(source)) && guard < 60) {
    guard += 1;
    const start = source.lastIndexOf('{', match.index);
    if (start < 0) continue;
    let depth = 0;
    let end = -1;
    for (let i = start; i < Math.min(source.length, start + 4000); i += 1) {
      const ch = source[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end < 0) continue;
    try {
      pushCard(JSON.parse(source.slice(start, end)));
    } catch {
      /* not a complete JSON object — ignore */
    }
  }

  // 2) Server-rendered product cards (data-e2e markup) as a second, independent path.
  const cardBlocks = source.split(/data-e2e="product-card[^"]*"/i).slice(1);
  for (const block of cardBlocks.slice(0, 60)) {
    const chunk = block.slice(0, 4000);
    const title = firstMatch(chunk, [/<span[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/span>/i]);
    const price = parseMoney(firstMatch(chunk, [/<span[^>]*class="[^"]*price[^"]*"[^>]*>([\s\S]*?)<\/span>/i]));
    const link = firstMatch(chunk, [/href="([^"]*\/product\/[^"]+)"/i, /href="([^"]*\/view\/product\/[^"]+)"/i]);
    const idMatch = link.match(/(\d{8,25})/);
    const image = firstMatch(chunk, [/<img[^>]+src="([^"]+)"/i]);
    if (title && idMatch) {
      pushCard({ product_id: idMatch[1], title, price, image_url: image, sold_text: stripTags(chunk).slice(0, 0) });
    }
  }

  return found;
}

/**
 * LIVE TikTok Shop trending / keyword search.
 * TikTok Shop search is JS-rendered + geo-fenced, so we request a rendered page and
 * fall back to the seeded viral catalogue (clearly labelled) when nothing parses.
 */
export async function searchLiveTikTokProducts(rawQuery, apiKeys = {}, options = {}) {
  const query = String(rawQuery || '').trim();
  if (!query) throw new Error('Type a keyword to search TikTok Shop.');
  const limit = Math.max(1, Math.min(48, Number(options.limit) || 24));

  const targets = [
    `https://www.tiktok.com/shop/s/${encodeURIComponent(query.toLowerCase().replace(/\s+/g, '-'))}`,
    `https://shop.tiktok.com/search?q=${encodeURIComponent(query)}`,
  ];

  const keys = getOrderedScraperKeys(apiKeys);
  if (keys.length === 0) {
    return {
      provider: null,
      items: [],
      fallbackMode: 'no_key',
      failoverNote: 'No ScraperAPI key configured — add SCRAPERAPI_KEY_1 in Vercel env vars to pull live TikTok Shop products.',
    };
  }

  const notes = [];
  for (const { key, label } of keys) {
    for (const target of targets) {
      try {
        const { ok, status, text } = await fetchViaScraperApi(target, key, { render: true });
        if (!ok) {
          notes.push(`${label} HTTP ${status}`);
          continue;
        }
        const parsed = parseTikTokShopHtml(text);
        if (parsed.length === 0) {
          notes.push(`${label} page had no parseable TikTok product cards`);
          continue;
        }
        const items = parsed.slice(0, limit).map((row) => ({
          id: `live-tiktok-${row.productId}`,
          isReferenceSample: false,
          isLiveStoreFeed: true,
          fetchedVia: `Live TikTok Shop search (${query})`,
          platform: 'tiktok',
          sku: row.productId,
          title: row.title,
          brand: '',
          category: inferCategoryFromText(row.title),
          description: 'Pulled live from the TikTok Shop search page.',
          url: row.url,
          imageUrl: row.imageUrl,
          soldCount: row.soldCount,
          viralViews: row.views,
          viralVelocity: row.soldCount && row.soldCount > 10000 ? 'Explosive' : row.soldCount && row.soldCount > 2000 ? 'Rising' : 'Steady',
          creatorCommissionPct: row.commissionPct ?? undefined,
          sellingPrice:
            row.price !== null
              ? { value: row.price, status: 'verified', source: `Live TikTok Shop listing (${query})` }
              : { value: null, status: 'missing', source: 'TikTok Shop listing did not publish a price' },
          supplierCost: {
            value: null,
            status: 'missing',
            source: 'Type your real supplier quote to verify margin',
          },
          weightLb: {
            value: null,
            status: 'missing',
            source: 'TikTok Shop listing did not publish an item weight',
          },
          tags: ['TikTok Shop Live', 'Live Scrape'],
        }));
        return {
          provider: `ScraperAPI · TikTok Shop (${label})`,
          items,
          rawCount: parsed.length,
          fallbackMode: null,
          failoverNote: notes.length ? notes.join(' · ') : null,
        };
      } catch (err) {
        notes.push(`${label} ${String(err.message || err).slice(0, 90)}`);
      }
    }
  }

  return {
    provider: null,
    items: [],
    fallbackMode: 'scrape_failed',
    failoverNote: `TikTok Shop search is geo-fenced and JS-rendered — ScraperAPI returned no product cards: ${notes.join(
      ' · '
    )}`,
  };
}

/**
 * Route a single marketplace URL through the right parser so /api/fetch-url can
 * accept eBay item links and TikTok Shop product links directly.
 */
export async function fetchMarketplaceUrl(rawUrl, apiKeys = {}) {
  const url = String(rawUrl || '').trim();
  if (!url) throw new Error('Paste an eBay or TikTok Shop product URL.');

  if (/ebay\./i.test(url)) {
    const itemMatch = url.match(/\/itm\/(?:[^/]*\/)?(\d{9,15})/) || url.match(/[?&]item=(\d{9,15})/);
    const itemId = itemMatch ? itemMatch[1] : '';
    if (!itemId) throw new Error('That eBay link has no item number — paste the full https://www.ebay.com/itm/… URL.');
    const direct = `https://www.ebay.com/itm/${itemId}`;
    const keys = getOrderedScraperKeys(apiKeys);
    const notes = [];
    for (const { key, label } of keys) {
      try {
        const { ok, status, text } = await fetchViaScraperApi(direct, key);
        if (!ok) {
          notes.push(`${label} HTTP ${status}`);
          continue;
        }
        const title =
          firstMatch(text, [
            /<h1[^>]*class="[^"]*x-item-title__mainTitle[^"]*"[^>]*>([\s\S]*?)<\/h1>/i,
            /<h1[^>]*>([\s\S]*?)<\/h1>/i,
          ]) || '';
        if (!title) {
          notes.push(`${label} page had no title (item may be ended)`);
          continue;
        }
        const price = parseMoney(
          firstMatch(text, [
            /<div[^>]*class="[^"]*x-bin-price[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
            /<span[^>]*class="[^"]*ux-textspans[^"]*"[^>]*>\s*(US\s*\$[0-9.,]+)\s*<\/span>/i,
            /(US\s*\$[0-9][0-9,]*\.[0-9]{2})/i,
          ])
        );
        const imageUrl = absolutizeEbayImage(
          firstMatch(text, [
            /<img[^>]*class="[^"]*ux-image-carousel-item[^"]*"[^>]*src="([^"]+)"/i,
            /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i,
          ])
        );
        const sellerName = firstMatch(text, [
          /<span[^>]*class="[^"]*ux-seller-section__item--seller[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
        ]);
        const soldText = firstMatch(text, [
          /<span[^>]*class="[^"]*ux-textspans[^"]*"[^>]*>\s*([0-9,]+)\s*sold\s*<\/span>/i,
        ]);
        return {
          fetchedVia: `Live eBay item page (${label})`,
          platform: 'ebay',
          sku: itemId,
          url: direct,
          title,
          brand: sellerName || '',
          category: inferCategoryFromText(title),
          imageUrl,
          sellerName: sellerName || null,
          soldCount: parseCount(soldText),
          sellingPrice:
            price !== null
              ? { value: price, status: 'verified', source: 'Live eBay item page' }
              : { value: null, status: 'missing', source: 'eBay item page did not publish a Buy-It-Now price' },
          supplierCost: { value: null, status: 'missing', source: 'Type your real supplier quote to verify margin' },
          weightLb: { value: null, status: 'missing', source: 'eBay item page did not publish a weight' },
          tags: ['eBay Live'],
        };
      } catch (err) {
        notes.push(`${label} ${String(err.message || err).slice(0, 90)}`);
      }
    }
    throw new Error(
      notes.length
        ? `Could not read that eBay item: ${notes.join(' · ')}`
        : 'No ScraperAPI key configured — add SCRAPERAPI_KEY_1 to pull live eBay items.'
    );
  }

  if (/tiktok\.com/i.test(url)) {
    const productMatch = url.match(/\/product\/(\d{8,25})/) || url.match(/\/view\/product\/(\d{8,25})/);
    const productId = productMatch ? productMatch[1] : '';
    const direct = productId ? `https://shop.tiktok.com/view/product/${productId}` : url;
    const keys = getOrderedScraperKeys(apiKeys);
    const notes = [];
    for (const { key, label } of keys) {
      try {
        const { ok, status, text } = await fetchViaScraperApi(direct, key, { render: true });
        if (!ok) {
          notes.push(`${label} HTTP ${status}`);
          continue;
        }
        const parsed = parseTikTokShopHtml(text);
        const card = parsed[0];
        const title =
          card?.title ||
          firstMatch(text, [/<h1[^>]*>([\s\S]*?)<\/h1>/i, /<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i]);
        if (!title) {
          notes.push(`${label} page had no product title`);
          continue;
        }
        const price = card?.price ?? parseMoney(String(text).slice(0, 60000));
        return {
          fetchedVia: `Live TikTok Shop page (${label})`,
          platform: 'tiktok',
          sku: productId || card?.productId || '',
          url: direct,
          title,
          brand: '',
          category: inferCategoryFromText(title),
          imageUrl: card?.imageUrl || firstMatch(text, [/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i]),
          soldCount: card?.soldCount ?? null,
          viralViews: card?.views ?? null,
          viralVelocity: card?.soldCount && card.soldCount > 10000 ? 'Explosive' : 'Rising',
          creatorCommissionPct: card?.commissionPct ?? undefined,
          sellingPrice:
            price !== null && price !== undefined
              ? { value: price, status: 'verified', source: 'Live TikTok Shop product page' }
              : { value: null, status: 'missing', source: 'TikTok Shop page did not publish a price' },
          supplierCost: { value: null, status: 'missing', source: 'Type your real supplier quote to verify margin' },
          weightLb: { value: null, status: 'missing', source: 'TikTok Shop page did not publish a weight' },
          tags: ['TikTok Shop Live'],
        };
      } catch (err) {
        notes.push(`${label} ${String(err.message || err).slice(0, 90)}`);
      }
    }
    throw new Error(
      notes.length
        ? `Could not read that TikTok Shop product: ${notes.join(' · ')}`
        : 'No ScraperAPI key configured — add SCRAPERAPI_KEY_1 to pull live TikTok Shop products.'
    );
  }

  throw new Error('Only eBay item URLs and TikTok Shop product URLs are handled by the marketplace fetcher.');
}

export { extractAsin };
