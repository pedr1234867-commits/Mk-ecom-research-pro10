import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

// Isolated persistence dir so the live-search cache never leaks between runs.
process.env.ECOM_DATA_DIR = process.env.ECOM_DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'mk-live-test-'));

/** What ScraperAPI's structured Amazon search really looks like — including the messy parts. */
const PAGE = {
  results: [
    { asin: 'B0TEST00001', name: 'Apple iPhone 17 Pro 256GB', price: '$1,099.00', rating: '4.7', reviews_count: 1284, image: 'https://m.media-amazon.com/images/I/a.jpg' },
    { asin: 'B0TEST00002', name: 'iPhone 17 Pro Silicone Case', price: '$49.00', rating: '4.5', reviews_count: 310 },
    { asin: 'B0TEST00003', name: 'iPhone 17 Pro Screen Protector', price: '$14.99', rating: '4.4', reviews_count: 2760 },
    { asin: 'B0TEST00004', name: 'iPhone 17 Pro Camera Lens Protector', price: '$19.99' },
    // ---- no price: Amazon hides it constantly (this used to be silently dropped) ----
    { asin: 'B0TEST00005', name: 'iPhone 17 Pro Titanium Bumper', rating: '4.6', reviews_count: 154 },
    { asin: 'B0TEST00006', name: 'iPhone 17 Pro Crossbody Case', rating: '4.0' },
    { asin: 'B0TEST00007', name: 'iPhone 17 Pro Desk Stand' },
    { asin: 'B0TEST00008', name: 'iPhone 17 Pro Screen Magnifier', reviews_count: 12 },
    // ---- legacy / alternative field names the API has shipped before ----
    { asin: 'B0TEST00009', title: 'iPhone 17 Pro Cable (legacy title key)', price_string: '$24.99', stars: '4.2', total_reviews: 190, thumbnail: 'https://m.media-amazon.com/images/I/b.jpg' },
    { asin: 'B0TEST00010', name: 'iPhone 17 Pro Grip Ring', price: '$12.99', rating: 4.5, reviews_count: 208 },
    // ---- junk rows that are not products at all ----
    { name: 'Sponsored ad slot', price: '$0.00' },
    { asin: '', name: 'Missing ASIN row' },
  ],
};

const realFetch = globalThis.fetch;

test('live Amazon search keeps every real card — missing price / rating / reviews never drop a product', async () => {
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('api.scraperapi.com/structured/amazon/search')) {
      return { ok: true, status: 200, json: async () => PAGE, text: async () => JSON.stringify(PAGE) };
    }
    return { ok: false, status: 404, json: async () => ({}), text: async () => 'offline' };
  };
  try {
    const { searchLiveAmazonProducts } = await import('../server/engines/supplierEngine.js');
    const out = await searchLiveAmazonProducts('iPhone 17 Pro test batch A', { scraperApiKey: 'k1' }, 1);

    assert.equal(out.rawCount, PAGE.results.length, 'the raw scraped card count is reported');
    assert.equal(out.items.length, 10, 'all 10 real products survive (only the 2 junk rows are dropped)');
    assert.equal(out.droppedCount, 2, 'only rows without an ASIN+title are dropped');
    assert.ok(out.items.length >= 8, 'a live pull returns a full page, not a handful');

    const legacy = out.items.find((p) => p.asin === 'B0TEST00009');
    assert.ok(legacy, 'legacy field names (title/price_string/stars/total_reviews/thumbnail) still parse');
    assert.equal(legacy.sellingPrice.value, 24.99);
    assert.equal(legacy.rating, 4.2);
    assert.equal(legacy.ratingsTotal, 190);
    assert.ok(legacy.imageUrl.includes('b.jpg'));

    // every product carries a price entry — either real or an honest, clearly-labelled estimate
    for (const p of out.items) {
      assert.ok(p.sellingPrice && typeof p.sellingPrice === 'object', `${p.asin} has a sellingPrice object`);
      assert.ok(['verified', 'estimated', 'missing'].includes(p.sellingPrice.status));
      assert.ok(p.title && p.asin && p.id, 'title, asin and id are always present');
      assert.ok(typeof p.url === 'string' && p.url.includes(p.asin), 'a clickable amazonUrl is always present');
    }

    const priceLess = out.items.filter((p) => p.sellingPrice.status !== 'verified');
    assert.equal(priceLess.length, 4, 'the 4 price-less cards stay in the result set');
    assert.ok(priceLess.every((p) => p.sellingPrice.value > 0), 'each gets a smart median baseline');
    assert.ok(priceLess.every((p) => /Est\. baseline/.test(p.sellingPrice.source)), 'and says it is an estimate');
    assert.equal(out.missingPriceCount, 4);
    // honest labels only — a modelled price is never written back as verified
    assert.ok(priceLess.every((p) => p.sellingPrice.status === 'estimated'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a failing ScraperAPI reports the exact reason instead of returning a silent empty list', async () => {
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('api.scraperapi.com/structured/amazon/search')) {
      return { ok: false, status: 429, json: async () => ({}), text: async () => 'rate limited' };
    }
    return { ok: false, status: 404, json: async () => ({}), text: async () => 'offline' };
  };
  try {
    const { searchLiveAmazonProducts } = await import('../server/engines/supplierEngine.js');
    const out = await searchLiveAmazonProducts('iPhone 17 Pro test batch B', { scraperApiKey: 'k1' }, 1);
    assert.ok(Array.isArray(out.errors) && out.errors.length > 0, 'the failure reasons are returned');
    assert.match(out.errors.join(' '), /HTTP 429/, 'the HTTP status from ScraperAPI is surfaced verbatim');
    assert.match(String(out.failoverNote || ''), /429/, 'the user-facing note carries the same reason');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('search UI: typing never scrolls, submit shows a skeleton, results and an error banner', () => {
  const app = read('src/App.tsx');
  // 1. no programmatic scrolling on keystrokes
  assert.ok(!/useEffect\(\(\) => \{\s*if \(!isSearching\) return;[\s\S]{0,400}scrollIntoView/.test(app), 'typing must not call scrollIntoView');
  assert.match(app, /Typing NEVER scrolls the page/, 'the intent is documented next to the effect');
  const scrollCalls = app.match(/scrollIntoView\(/g) || [];
  assert.ok(scrollCalls.length <= 1, 'only the explicit submit path may move the page');
  // 2. skeleton + message on submit
  assert.match(app, /Searching live Amazon &amp; Shopify for/, 'a clear loading skeleton message exists');
  assert.match(app, /animate-pulse/, 'skeleton cards render while the live pull runs');
  // 3. errors are visible, not swallowed
  assert.match(app, /Live search could not return products/, 'a visible error banner exists');
  assert.match(app, /Retry live search/, 'the banner offers a retry');
  assert.match(app, /setLiveSearchError\(/, 'the server message is stored');
  assert.match(app, /liveSearchWarning/, 'a degraded-provider warning is surfaced too');
});

test('an explicit search forces the live pull instead of settling for a few cached matches', () => {
  const server = read('server/index.js');
  assert.match(server, /const forceLive = Boolean\(req\.body\?\.forceLive\)/, 'the route reads forceLive');
  assert.match(server, /if \(!forceLive && cached\.length >= MIN_MATCHES\)/, 'cached matches only short-circuit when the user is not submitting');
  const app = read('src/App.tsx');
  assert.match(
    app,
    /JSON\.stringify\(\{ query: keyword, forceLive: true, platform: scope \}\)/,
    'the client always asks for a live page on submit, scoped to the chosen marketplace',
  );
});

test('server route: diagnostics, liveError/liveWarning pass-through and a 60s maxDuration', () => {
  const server = read('server/index.js');
  assert.match(server, /liveError,/, 'the route returns liveError');
  assert.match(server, /liveWarning,/, 'the route returns liveWarning');
  assert.match(server, /diagnostics: liveDiagnostics,/, 'the route returns parse diagnostics');
  assert.match(server, /const liveError = persisted\.length === 0 && liveItems\.length === 0/, 'liveError is only set for a genuinely empty pull');
  const api = read('api/index.js');
  assert.match(api, /export const maxDuration = 60;/, 'the serverless function allows a full 60s live pull');
  const vercel = JSON.parse(read('vercel.json'));
  assert.equal(vercel.functions['api/index.js'].maxDuration, 60, 'vercel.json keeps the same budget');
});
