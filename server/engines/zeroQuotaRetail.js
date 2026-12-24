/**
 * ZERO-QUOTA RETAIL PRICES — real marketplace prices with no API key and no credits
 * ------------------------------------------------------------------------------------------
 * Last line of the retail chain, used only when RapidAPI retail feeds answer 403/429 AND the
 * ScraperAPI account has no credits left:
 *
 *   1. eBay US search page          https://www.ebay.com/sch/i.html?_nkw=<q>
 *   2. Amazon US search page        https://www.amazon.com/s?k=<q>
 *   3. Bing Shopping                https://www.bing.com/shop?q=<q>
 *   4. DuckDuckGo HTML snippets     https://html.duckduckgo.com/html/?q=site:amazon.com+<q>
 *                                   https://html.duckduckgo.com/html/?q=site:ebay.com+<q>
 *
 * All of these are plain server-side fetches with a normal browser User-Agent: no key, no quota.
 * Marketplaces aggressively block datacenter IPs, so each source reports its exact HTTP status and
 * a marketplace that cannot be read is simply absent from the result — never invented.
 */

import { parseAmazonHtml, parseEbayHtml, summarizeOffers } from './retailScraperFallback.js';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const clean = (v) =>
  String(v ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const money = (raw) => {
  const n = Number.parseFloat(String(raw || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Bing shopping / web SERP: title nodes followed by a price inside the same result block. */
export function parseBingSnippetOffers(html, { store = 'Bing Shopping' } = {}) {
  const text = String(html || '');
  const offers = [];
  const blocks = text.split(/<li class="b_algo"|<div class="br-item"|<div class="pa_(?:item|prod)/i).slice(1);
  for (const block of blocks) {
    const title = clean((block.match(/<h2[^>]*>[\s\S]{0,300}?>([\s\S]{4,200}?)<\/a>/i) || [])[1] || '');
    const priceRaw = (block.replace(/<[^>]+>/g, ' ').match(/\$\s?([\d,]+\.\d{2})/) || [])[1];
    const price = money(priceRaw);
    if (!title || !price) continue;
    offers.push({ title, price, rating: null, reviews: null, store, url: null });
  }
  return offers;
}

/** DuckDuckGo HTML results: `result__a` title + `result__snippet` text that often carries the price. */
export function parseDdgOffers(html, { store = 'DuckDuckGo snippet' } = {}) {
  const text = String(html || '');
  const offers = [];
  const blocks = text.split(/<div class="result results_links/i).slice(1);
  for (const block of blocks) {
    const title = clean((block.match(/class="result__a"[^>]*>([\s\S]{4,200}?)<\/a>/i) || [])[1] || '');
    const snippet = clean((block.match(/class="result__snippet"[^>]*>([\s\S]{0,600}?)<\/a>/i) || [])[1] || '');
    const price = money((snippet.match(/\$\s?([\d,]+(?:\.\d{2})?)/) || [])[1]);
    const url = (block.match(/class="result__a"[^>]*href="([^"]+)"/i) || [])[1] || null;
    if (!title || !price) continue;
    offers.push({ title, price, rating: null, reviews: null, store, url });
  }
  return offers;
}

export const ZERO_QUOTA_RETAIL_SOURCES = [
  {
    bucket: 'ebay',
    id: 'ebay-direct',
    label: 'eBay US direct (zero-quota)',
    url: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}&_ipg=60&LH_BIN=1`,
    parse: (html) => parseEbayHtml(html),
  },
  {
    bucket: 'amazon',
    id: 'amazon-direct',
    label: 'Amazon US direct (zero-quota)',
    url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}`,
    parse: (html) => parseAmazonHtml(html),
  },
  {
    bucket: 'dtc',
    id: 'bing-shopping',
    label: 'Bing Shopping snippets (zero-quota)',
    url: (q) => `https://www.bing.com/shop?q=${encodeURIComponent(q)}`,
    parse: (html) => parseBingSnippetOffers(html, { store: 'Bing Shopping' }),
  },
  {
    bucket: 'amazon',
    id: 'ddg-amazon',
    label: 'DuckDuckGo snippet · amazon.com (zero-quota)',
    url: (q) => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`site:amazon.com ${q}`)}`,
    parse: (html) => parseDdgOffers(html, { store: 'Amazon snippet' }),
  },
  {
    bucket: 'ebay',
    id: 'ddg-ebay',
    label: 'DuckDuckGo snippet · ebay.com (zero-quota)',
    url: (q) => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`site:ebay.com ${q}`)}`,
    parse: (html) => parseDdgOffers(html, { store: 'eBay snippet' }),
  },
];

async function fetchText(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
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
    return { ok: res.ok, status: res.status, html };
  } catch (err) {
    return { ok: false, status: null, html: '', error: err?.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : err?.message || 'network error' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Zero-quota retail lookup.
 * @returns {Promise<{ok:boolean, benchmarks:object, attempts:object[], reason:string|null, via:'zero-quota', minOffers:number, ms:number}>}
 */
export async function fetchRetailZeroQuota({ query = '', country = 'US', buckets = ['amazon', 'ebay', 'dtc'], timeoutMs = 15000, minOffers = 3 } = {}) {
  const q = String(query || '').trim();
  const startedAt = Date.now();
  const benchmarks = {};
  const attempts = [];
  if (!q) return { ok: false, benchmarks, attempts, reason: 'missing-query', via: 'zero-quota', minOffers, ms: 0 };

  const wanted = ZERO_QUOTA_RETAIL_SOURCES.filter((s) => buckets.includes(s.bucket));
  const raw = await Promise.all(
    wanted.map(async (source) => {
      const res = await fetchText(source.url(q), timeoutMs);
      const offers = res.ok ? source.parse(res.html).filter((o) => o.price > 0) : [];
      return { source, res, offers };
    })
  );

  for (const { source, res, offers } of raw) {
    const summary = offers.length >= minOffers ? summarizeOffers(offers) : null;
    attempts.push({
      bucket: source.bucket,
      provider: source.id,
      via: 'zero-quota',
      url: source.url(q),
      httpStatus: res.status,
      bytes: res.html.length,
      offers: offers.length,
      blocked: res.ok ? /captcha|unusual traffic|robot check/i.test(res.html) : false,
      message: res.ok ? (summary ? null : `only ${offers.length} usable prices parsed`) : res.error || `HTTP ${res.status}`,
      quotaCost: 0,
    });
    // first source that fills a bucket wins
    if (summary && !benchmarks[source.bucket]) {
      benchmarks[source.bucket] = { ...summary, provider: source.label, host: source.id, via: 'zero-quota' };
    }
  }

  const liveBuckets = Object.keys(benchmarks);
  return {
    ok: liveBuckets.length > 0,
    benchmarks,
    attempts,
    liveBuckets,
    reason: liveBuckets.length
      ? null
      : `zero-quota-retail: no marketplace page could be read (${attempts.map((a) => `${a.provider}:${a.httpStatus ?? 'n/a'}`).join(' · ')})`,
    via: 'zero-quota',
    minOffers,
    ms: Date.now() - startedAt,
  };
}
