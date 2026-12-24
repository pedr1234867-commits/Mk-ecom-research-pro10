/**
 * ALIBABA.COM LIVE SEARCH VIA SCRAPERAPI (quota-safe fallback)
 * ------------------------------------------------------------------------------------------
 * RapidAPI's Alibaba DataHub plan allows 100 requests/month. When it answers 429 (quota spent) or
 * 403 (not subscribed), this module fetches the REAL Alibaba search page through the ScraperAPI
 * keys the user already saved, and parses the real listings out of it:
 *
 *   https://www.alibaba.com/trade/search?SearchText=<q>&page=<n>      (desktop)
 *   https://m.alibaba.com/trade/search?SearchText=<q>                 (mobile)
 *   https://www.alibaba.com/showroom/<keywords>.html                  (SEO grid)
 *
 * The parsed rows are flat objects in the exact shape `mapRapidItem()` already understands
 * (title / image / priceText / moq / seller / itemUrl), so the cards, profit math, dedupe and
 * supplier gate are byte-for-byte the same as the RapidAPI path.
 *
 * HONESTY RULES
 *   • Alibaba serves an anti-bot "punish" page to plain HTTP clients. When that page comes back we
 *     report `blocked: true` with the strategy that was tried — we never fabricate listings.
 *   • Every returned row carries the link it was parsed from; if nothing parses, the caller is told
 *     exactly which URLs and HTTP statuses came back.
 */

import { scraperApiFetch, maskScraperKey, scraperApiKeyChain } from './scraperApiClient.js';
import { fetchAlibabaZeroQuota, ZERO_QUOTA_PROVIDER } from './zeroQuotaAlibaba.js';

export const ALIBABA_SEARCH_BASE = 'https://www.alibaba.com/trade/search';

export function alibabaSearchUrl(query, page = 1) {
  const params = new URLSearchParams();
  params.set('SearchText', String(query || '').trim());
  if (Number(page) > 1) params.set('page', String(Number(page)));
  return `${ALIBABA_SEARCH_BASE}?${params.toString()}`;
}

const slugify = (query) =>
  String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);

/** Strategy ladder — cheapest (1 credit) first, JS/premium rendering only when needed. */
export function alibabaStrategyLadder(query, page = 1) {
  const q = String(query || '').trim();
  return [
    { id: 'desktop', url: alibabaSearchUrl(q, page), render: false, premium: false, deviceType: 'desktop' },
    { id: 'mobile', url: `https://m.alibaba.com/trade/search?SearchText=${encodeURIComponent(q)}`, render: false, premium: false, deviceType: 'mobile' },
    { id: 'desktop-render', url: alibabaSearchUrl(q, page), render: true, premium: false, deviceType: 'desktop' },
    { id: 'showroom', url: `https://www.alibaba.com/showroom/${slugify(q)}.html`, render: false, premium: false, deviceType: 'desktop' },
    { id: 'desktop-premium', url: alibabaSearchUrl(q, page), render: true, premium: true, deviceType: 'desktop' },
  ];
}

/** Alibaba's anti-bot interstitial (also used for "verify you are human" pages). */
export function detectBlockedPage(html) {
  const text = String(html || '');
  if (!text) return { blocked: true, marker: 'empty-response' };
  const markers = [
    'punish-component',
    '_____tmd_____',
    'nocaptcha',
    'slidecaptcha',
    'x5secdata',
    'Sorry, we just need to make sure you\'re not a robot',
    'unusual traffic',
  ];
  const hit = markers.find((m) => text.toLowerCase().includes(m.toLowerCase()));
  if (hit) return { blocked: true, marker: hit };
  const hasProducts = /product-detail|organic-list|product-card|search-card/i.test(text);
  if (!hasProducts && text.length < 4000) return { blocked: true, marker: 'no-product-markup' };
  return { blocked: false, marker: null };
}

/* ------------------------------------------------------------------------------------------ */
/*  parsing                                                                                    */
/* ------------------------------------------------------------------------------------------ */

const toNumber = (v) => {
  if (v === null || v === undefined) return null;
  const n = Number.parseFloat(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : null;
};

const cleanText = (v) =>
  String(v ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const decodeJson = (raw) => {
  const text = String(raw || '');
  const candidates = [text];
  // escape-loosening fallbacks for inline blobs
  candidates.push(text.replace(/\\"/g, '"').replace(/\\\//g, '/'));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch { /* next */ }
  }
  return null;
};

/** Pull every inline JSON blob that could hold the product list. */
export function extractInlineJson(html) {
  const out = [];
  const text = String(html || '');
  const patterns = [
    /window\.__INITIAL_DATA__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/,
    /window\.__PRELOADED_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/,
    /window\.pageData\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/,
    /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
  ];
  for (const pattern of patterns) {
    const flags = pattern.flags.includes('g') ? pattern : new RegExp(pattern.source, `${pattern.flags}g`);
    let match;
    while ((match = flags.exec(text))) {
      const parsed = decodeJson(match[1]);
      if (parsed) out.push(parsed);
    }
  }
  return out;
}

/** Deep-walk any JSON payload and collect objects that look like a product offer. */
export function collectOfferObjects(node, out = [], depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8 || out.length > 200) return out;
  if (Array.isArray(node)) {
    for (const item of node) collectOfferObjects(item, out, depth + 1);
    return out;
  }
  const titleish =
    node.title || node.subject || node.productTitle || node.name || node.companyName || node.offerTitle;
  const priceish =
    node.price || node.priceText || node.priceRange || node.priceInfo || node.salePrice || node.minPrice || node.unitPrice;
  const imageish = node.image || node.imageUrl || node.picUrl || node.mainImage || node.productImage;
  if (titleish && (priceish || imageish)) {
    out.push(node);
    return out;
  }
  for (const value of Object.values(node)) collectOfferObjects(value, out, depth + 1);
  return out;
}

function priceTextFromOffer(offer) {
  const direct = offer.priceText || offer.price || offer.salePrice || offer.minPrice || offer.unitPrice;
  if (typeof direct === 'string') return direct;
  if (typeof direct === 'number') return `US$${direct}`;
  const range = offer.priceRange || offer.priceInfo || (typeof offer.price === 'object' ? offer.price : null);
  if (range && typeof range === 'object') {
    const min = toNumber(range.minPrice ?? range.min ?? range.price ?? range.lowPrice);
    const max = toNumber(range.maxPrice ?? range.max ?? range.highPrice);
    if (min && max && max !== min) return `US$${min.toFixed(2)}-${max.toFixed(2)}`;
    if (min) return `US$${min.toFixed(2)}`;
  }
  return null;
}

function moqTextFromOffer(offer) {
  const raw = offer.moq || offer.minOrder || offer.minOrderQuantity || offer.minOrderText || offer.quantityModule;
  if (!raw) return null;
  if (typeof raw === 'object') {
    const qty = toNumber(raw.minOrderQuantity ?? raw.quantity ?? raw.min ?? raw.value);
    return qty ? `${qty} pieces` : null;
  }
  return String(raw);
}

function imageFromOffer(offer) {
  const raw = offer.image || offer.imageUrl || offer.picUrl || offer.mainImage || offer.productImage || offer.imageURL;
  if (!raw) return null;
  if (typeof raw === 'object') return raw.url || raw.imageUrl || null;
  return String(raw).replace(/^\/\//, 'https://');
}

function itemUrlFromOffer(offer) {
  const raw = offer.itemUrl || offer.productUrl || offer.detailUrl || offer.url || offer.offerUrl || offer.href;
  if (!raw) return null;
  let url = String(raw).replace(/^\/\//, 'https://');
  if (url.startsWith('/')) url = `https://www.alibaba.com${url}`;
  return /^https?:\/\//i.test(url) ? url : null;
}

function supplierFromOffer(offer) {
  const company = offer.company || offer.supplier || offer.seller || {};
  const name =
    (typeof company === 'string' ? company : null) ||
    company.name ||
    company.companyName ||
    offer.companyName ||
    offer.supplierName ||
    offer.sellerName ||
    null;
  const url = company.url || company.companyUrl || offer.companyUrl || offer.supplierUrl || null;
  return {
    companyName: name ? cleanText(name) : null,
    companyUrl: url ? String(url).replace(/^\/\//, 'https://') : null,
    verified: Boolean(offer.verified || company.verified || offer.isVerified || offer.goldSupplier),
    tradeAssurance: Boolean(offer.tradeAssurance || company.tradeAssurance || offer.ta),
    years: toNumber(company.years ?? offer.years ?? offer.storeAge),
    rating: toNumber(offer.rating ?? offer.sellerRating ?? company.rating),
  };
}

/** DOM strategy: product-detail anchors + their surrounding card markup. */
export function parseAlibabaAnchors(html) {
  const text = String(html || '');
  const rows = [];
  const seen = new Set();
  const anchor = /href="((?:https?:)?\/\/(?:[a-z0-9-]+\.)*alibaba\.com\/product-detail\/[^"]+?)(?:_(\d{6,}))?\.html[^"]*"/gi;
  let match;
  while ((match = anchor.exec(text))) {
    const href = match[1].replace(/^\/\//, 'https://');
    const id = match[2] || (href.match(/_(\d{6,})/) || [])[1] || null;
    // the anchor id often sits in the part of the href the regex excluded — rebuild the real URL
    const fullHref = match[2] && !href.includes(match[2]) ? `${href}_${match[2]}.html` : href;
    if (!id || seen.has(id)) continue;
    const window = text.slice(match.index, match.index + 3500);
    const img = window.match(/<img[^>]+(?:src|data-src)="([^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
    const titleAttr = window.match(/alt="([^"]{8,160})"/i) || window.match(/title="([^"]{8,160})"/i);
    const price = window.match(/US\$\s?([\d.,]+)(?:\s?[-–~]\s?([\d.,]+))?/i);
    const moq = window.match(/Min\.?\s*order[^0-9]{0,12}([\d,]+)/i) || window.match(/([\d,]+)\s*(?:pieces|pcs|units?)\s*(?:\(Min|\bmin)/i);
    const supplier = window.match(/href="((?:https?:)?\/\/[a-z0-9-]+\.en\.alibaba\.com[^"]*)"/i);
    const supplierName = window.match(/class="[^"]*company[^"]*"[^>]*>([^<]{4,80})</i);
    if (!img || !price) continue;
    seen.add(id);
    const min = toNumber(price[1]);
    const max = toNumber(price[2]);
    rows.push({
      itemId: id,
      title: cleanText(titleAttr ? titleAttr[1] : '') || null,
      image: img[1].replace(/^\/\//, 'https://'),
      priceText: max && max !== min ? `US$${min.toFixed(2)}-${max.toFixed(2)}` : `US$${min.toFixed(2)}`,
      moq: moq ? `${moq[1].replace(/,/g, '')} pieces` : null,
      itemUrl: /\.html$/i.test(fullHref) ? fullHref : `${fullHref}.html`,
      seller: {
        companyName: supplierName ? cleanText(supplierName[1]) : null,
        companyUrl: supplier ? supplier[1].replace(/^\/\//, 'https://') : null,
      },
      verified: false,
      tradeAssurance: /trade assurance/i.test(window),
    });
  }
  return rows;
}

/**
 * Parse an Alibaba search page into flat rows (JSON blobs first, then DOM anchors).
 * @returns {{ ok:boolean, rows:object[], strategy:string, blocked:boolean, reason:string|null }}
 */
export function parseAlibabaSearchHtml(html, { query = '', page = 1 } = {}) {
  const blocked = detectBlockedPage(html);
  if (blocked.blocked) {
    return { ok: false, rows: [], strategy: 'blocked', blocked: true, reason: `alibaba-anti-bot (${blocked.marker})` };
  }

  const fromJson = [];
  for (const blob of extractInlineJson(html)) {
    for (const offer of collectOfferObjects(blob)) {
      const title = cleanText(offer.title || offer.subject || offer.productTitle || offer.name || offer.offerTitle);
      const image = imageFromOffer(offer);
      const priceText = priceTextFromOffer(offer);
      if (!title || !image || !priceText) continue;
      const itemUrl = itemUrlFromOffer(offer);
      const itemId =
        String(offer.itemId || offer.productId || offer.id || offer.offerId || '') ||
        (itemUrl && (itemUrl.match(/_(\d{6,})\.html/) || [])[1]) ||
        null;
      if (!itemId) continue;
      fromJson.push({
        itemId,
        title,
        image,
        priceText,
        moq: moqTextFromOffer(offer),
        itemUrl,
        seller: supplierFromOffer(offer),
        verified: Boolean(offer.verified || offer.isVerified),
        tradeAssurance: Boolean(offer.tradeAssurance),
      });
    }
  }

  const rows = [];
  const seen = new Set();
  for (const row of [...fromJson, ...parseAlibabaAnchors(html)]) {
    if (!row.title || !row.image || !row.priceText) continue;
    if (seen.has(row.itemId)) continue;
    seen.add(row.itemId);
    rows.push(row);
  }

  if (!rows.length) {
    return {
      ok: false,
      rows: [],
      strategy: 'parsed-empty',
      blocked: false,
      reason: `Alibaba returned ${String(html || '').length} bytes but no product cards could be parsed`,
    };
  }
  return { ok: true, rows, strategy: fromJson.length ? 'inline-json' : 'dom-anchors', blocked: false, reason: null };
}

/* ------------------------------------------------------------------------------------------ */
/*  fetch                                                                                      */
/* ------------------------------------------------------------------------------------------ */

/**
 * Fetch live Alibaba listings through ScraperAPI, walking the strategy ladder until rows parse.
 * @returns {{ ok:boolean, rows:object[], provider:object|null, attempts:object[], reason:string|null,
 *             blocked:boolean, keyMasked:string|null, keySource:string|null, strategy:string|null,
 *             keyConfigured:boolean, keysCount:number, ms:number }}
 */
export async function fetchAlibabaViaScraperApi({
  q = '',
  page = 1,
  apiKeys = {},
  timeoutMs = 30000,
  maxStrategies = 3,
  budgetMs = 48000,
} = {}) {
  const query = String(q || '').trim();
  const startedAt = Date.now();
  const chain = scraperApiKeyChain(apiKeys);
  const base = {
    ok: false,
    rows: [],
    provider: null,
    attempts: [],
    reason: null,
    blocked: false,
    keyMasked: null,
    keySource: null,
    strategy: null,
    keyConfigured: chain.length > 0,
    keysCount: chain.length,
    ms: 0,
  };
  if (!query) return { ...base, reason: 'missing-query' };
  if (!chain.length) {
    // No ScraperAPI key at all → go straight to the zero-quota engine (still real data).
    const zero = await fetchAlibabaZeroQuota({ q: query, page, timeoutMs: Math.min(timeoutMs, 15000) });
    return {
      ...base,
      ok: zero.ok,
      rows: zero.rows,
      provider: zero.ok ? zero.provider : null,
      attempts: zero.attempts,
      strategy: zero.strategy ? `zero-quota:${zero.strategy}` : null,
      blocked: zero.blocked,
      keyConfigured: false,
      keysCount: 0,
      via: zero.ok ? 'zero-quota' : null,
      quotaCost: 0,
      reason: zero.ok ? null : 'no-scraperapi-key',
      message: zero.ok
        ? null
        : 'No ScraperAPI key configured — add ScraperAPI Key #1 in Admin → Settings or SCRAPERAPI_KEY_1 in env',
      zeroQuota: { used: zero.ok, rows: zero.rows.length, reason: zero.reason, attempts: zero.attempts },
      ms: Date.now() - startedAt,
    };
  }

  const ladder = alibabaStrategyLadder(query, page).slice(0, Math.max(1, maxStrategies));
  const attempts = [];
  let blocked = false;

  for (const step of ladder) {
    if (Date.now() - startedAt > budgetMs) {
      attempts.push({ strategy: step.id, url: step.url, status: null, message: `budget exhausted after ${budgetMs}ms` });
      break;
    }
    const res = await scraperApiFetch({
      url: step.url,
      apiKeys,
      render: step.render,
      premium: step.premium,
      countryCode: 'us',
      timeoutMs,
    });
    const parsed = res.ok ? parseAlibabaSearchHtml(res.body, { query, page }) : null;
    attempts.push({
      strategy: step.id,
      url: step.url,
      render: step.render,
      premium: step.premium,
      httpStatus: res.status,
      bytes: res.ok ? String(res.body || '').length : 0,
      rows: parsed?.rows?.length || 0,
      blocked: Boolean(parsed?.blocked),
      keyMasked: res.keyMasked,
      keySource: res.keySource,
      creditsExhausted: Boolean(res.error === 'scraperapi-no-credits' || (res.attempts || []).some((a) => a.creditsExhausted)),
      message: res.ok ? parsed?.reason || null : res.reason || res.error || null,
      ms: res.ms,
    });

    if (res.ok && parsed?.ok && parsed.rows.length) {
      return {
        ...base,
        ok: true,
        rows: parsed.rows,
        attempts,
        strategy: `${step.id}:${parsed.strategy}`,
        blocked: false,
        keyMasked: res.keyMasked,
        keySource: res.keySource,
        provider: {
          id: 'scraperapi-alibaba',
          label: 'Alibaba.com via ScraperAPI',
          host: 'api.scraperapi.com → www.alibaba.com',
          marketplace: 'Alibaba.com',
          subscribeUrl: 'https://www.scraperapi.com/pricing/',
          endpoint: step.url,
        },
        ms: Date.now() - startedAt,
      };
    }
    if (parsed?.blocked) blocked = true;
    if (!res.ok && res.error === 'no-scraperapi-key') break;
  }

  // ---------------------------------------------------------------------------------
  //  ZERO-QUOTA ENGINE — RapidAPI quota spent *and* ScraperAPI out of credits:
  //  read Alibaba's own public SEO grids (no key, no quota) so real cards still render.
  // ---------------------------------------------------------------------------------
  const zero = await fetchAlibabaZeroQuota({ q: query, page, timeoutMs: Math.min(timeoutMs, 15000) });
  if (zero.ok && zero.rows.length) {
    return {
      ...base,
      ok: true,
      rows: zero.rows,
      provider: ZERO_QUOTA_PROVIDER,
      attempts: [...attempts, ...zero.attempts],
      strategy: `zero-quota:${zero.strategy}`,
      blocked: false,
      keyConfigured: chain.length > 0,
      keysCount: chain.length,
      keyMasked: attempts.find((a) => a.keyMasked)?.keyMasked || null,
      keySource: attempts.find((a) => a.keySource)?.keySource || null,
      via: 'zero-quota',
      quotaCost: 0,
      zeroQuota: { used: true, rows: zero.rows.length, strategy: zero.strategy, attempts: zero.attempts },
      ms: Date.now() - startedAt,
    };
  }

  const lastStatus = [...attempts].reverse().find((a) => a.httpStatus)?.httpStatus ?? null;
  return {
    ...base,
    attempts,
    zeroQuota: { used: false, rows: 0, reason: zero.reason, blocked: zero.blocked, attempts: zero.attempts },
    blocked,
    keyMasked: attempts.find((a) => a.keyMasked)?.keyMasked || maskScraperKey(chain[0]?.key) || null,
    keySource: attempts.find((a) => a.keySource)?.keySource || chain[0]?.source || null,
    reason: attempts.some((a) => a.creditsExhausted)
      ? 'scraperapi-no-credits: ScraperAPI credits are exhausted this month — upgrade the ScraperAPI plan or add a backup key in Admin → Settings'
      : blocked
      ? `alibaba-anti-bot: ScraperAPI returned Alibaba's verification page (${attempts.map((a) => `${a.strategy}:${a.httpStatus ?? 'n/a'}`).join(' · ')})`
      : lastStatus
      ? `scraperapi-alibaba-${lastStatus}: no product cards parsed (${attempts.map((a) => `${a.strategy}:${a.httpStatus ?? 'n/a'}`).join(' · ')})`
      : attempts.find((a) => a.message)?.message || 'ScraperAPI could not fetch Alibaba search',
    ms: Date.now() - startedAt,
  };
}
