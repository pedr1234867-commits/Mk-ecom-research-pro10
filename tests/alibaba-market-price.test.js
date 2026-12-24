/**
 * TASK 52 — REAL RETAIL MARKET PRICES (Amazon / eBay / Google-Shopping DTC)
 * ------------------------------------------------------------------------------------------
 * Proves that the benchmark engine is live-only and honest:
 *   (a) keywords are extracted from the Alibaba title (noise + unit tokens removed)
 *   (b) a real Amazon payload → avg / low / median / rating / review count
 *   (c) a Google-Shopping payload → DTC store prices (marketplace stores excluded from the pool)
 *   (d) 403 "not subscribed" is surfaced as a status, never as a fake price
 *   (e) the cross-platform median blends whichever platforms answered
 *   (f) DDP freight responds to destination, method, weight and quantity
 *   (g) Trade Assurance (2.95%) and ad cost/CPA land in the profit math
 *   (h) the server exposes /api/alibaba/market-price and the UI renders both the bar and the drawer
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  RETAIL_PROVIDERS,
  coreKeywords,
  retailerQueryFor,
  fetchMarketBenchmarks,
  probeRetailProviders,
  resetMarketPriceCache,
} from '../server/engines/marketPriceEngine.js';
import { DESTINATIONS, SHIPPING_METHODS, estimateDdpPerUnit, quantityDiscount } from '../src/utils/alibabaFreight.js';
import { calculateAlibabaProfit } from '../src/utils/alibabaProfit.js';
import { DEFAULT_RAPIDAPI_KEY } from '../server/config/rapidapiKey.js';

const readServer = () => readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
const readView = () => readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');

const AMAZON_PAYLOAD = {
  status: 'OK',
  data: {
    total_products: 4,
    products: [
      { product_title: 'Steel Toe Work Boots Men', product_price: '$84.99', product_star_rating: '4.6', product_num_ratings: 4211, product_url: 'https://amazon.com/dp/1' },
      { product_title: 'Waterproof Leather Safety Boot', product_price: '$59.99', product_star_rating: '4.4', product_num_ratings: 812, product_url: 'https://amazon.com/dp/2' },
      { product_title: 'Anti Slip Work Boot', product_price: '$72.50', product_star_rating: '4.8', product_num_ratings: 190, product_url: 'https://amazon.com/dp/3' },
    ],
  },
};

const SHOPPING_PAYLOAD = {
  status: 'OK',
  data: [
    { product_title: 'Work Boots', offer: { price: '$79.00' }, product_rating: 4.5, product_num_reviews: 620, store_name: 'BootBarn', product_page_url: 'https://bootbarn.example/x' },
    { product_title: 'Work Boots', offer: { price: '$61.00' }, product_rating: 4.2, product_num_reviews: 90, store_name: 'Amazon.com', product_page_url: 'https://amazon.com/y' },
    { product_title: 'Work Boots', offer: { price: '$95.00' }, store_name: 'MyShopifyStore', product_page_url: 'https://shop.example/z' },
  ],
};

const EBAY_PAYLOAD = {
  products: [
    { title: 'Work Boots size 10', price: '$55.00' },
    { title: 'Work Boots size 11', price: '$65.00' },
  ],
};

function stubFetch(handler) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => handler(String(url), init);
  return () => {
    globalThis.fetch = original;
  };
}

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
});

/* ------------------------------------ keywords ------------------------------------ */

test('coreKeywords strips marketing noise, numbers and unit tokens', () => {
  assert.equal(
    coreKeywords('Hot Sale Fast Charge Magnetic Powerbank With LED Display 5,000 mAh OEM Custom Logo'),
    'fast charge magnetic powerbank led display'
  );
  assert.equal(coreKeywords('Wholesale 2025 New Arrival Wireless Earbuds TWS 40h'), 'wireless earbuds tws 40h');
  assert.match(coreKeywords('Multi-Purpose Silicone Kitchen Utensil Set 12 pcs'), /silicone kitchen utensil/);
  assert.match(retailerQueryFor('GUYISA Steel Toe Safety Shoes Anti Slip Work Boot'), /^guyisa steel toe safety shoes/);
});

test('retail provider table covers the three requested platforms', () => {
  const buckets = new Set(RETAIL_PROVIDERS.map((p) => p.bucket));
  assert.deepEqual([...buckets].sort(), ['amazon', 'dtc', 'ebay']);
  assert.ok(RETAIL_PROVIDERS.every((p) => p.subscribeUrl.startsWith('https://rapidapi.com/')));
  assert.ok(RETAIL_PROVIDERS.every((p) => p.tries.length && p.tries[0].param));
});

/* --------------------------------- live parsing ----------------------------------- */

test('amazon payload becomes live avg / low / median + real rating & review count', async () => {
  resetMarketPriceCache();
  const restore = stubFetch((url) => {
    if (url.includes('real-time-amazon-data')) return jsonResponse(AMAZON_PAYLOAD);
    return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: 'Steel Toe Work Boots', buckets: ['amazon'] });
    assert.equal(bench.ok, true);
    const amz = bench.benchmarks.amazon;
    assert.equal(amz.count, 3);
    assert.equal(amz.low, 59.99);
    assert.equal(amz.high, 84.99);
    assert.equal(amz.avg, 72.49);
    assert.equal(amz.median, 72.5);
    assert.equal(amz.rating, 4.6);
    assert.equal(amz.reviews, 5213);
    assert.equal(amz.provider, 'Real-Time Amazon Data');
    assert.ok(amz.samples[0].url.startsWith('https://amazon.com/'));
    assert.equal(bench.marketMedianUsd, 72.5);
    assert.deepEqual(bench.liveSources, ['amazon']);
    const called = bench.attempts[0];
    assert.match(called.url, /real-time-amazon-data\.p\.rapidapi\.com\/search\?query=steel(%20|\+)toe(%20|\+)work(%20|\+)boots&country=us&page=1/);
  } finally {
    restore();
  }
});

test('google shopping payload fills the DTC bucket with store names', async () => {
  resetMarketPriceCache();
  const restore = stubFetch((url) => {
    if (url.includes('real-time-product-search')) return jsonResponse(SHOPPING_PAYLOAD);
    return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: 'Work Boots', buckets: ['dtc'] });
    assert.equal(bench.ok, true);
    const dtc = bench.benchmarks.dtc;
    assert.equal(dtc.count, 3);
    assert.equal(dtc.low, 61);
    assert.equal(dtc.median, 79);
    assert.ok(dtc.samples.some((s) => s.store === 'MyShopifyStore'));
    assert.equal(bench.benchmarks.amazon, undefined);
  } finally {
    restore();
  }
});

test('cross-platform median blends amazon + ebay + dtc listings', async () => {
  resetMarketPriceCache();
  const restore = stubFetch((url) => {
    if (url.includes('real-time-amazon-data')) return jsonResponse(AMAZON_PAYLOAD);
    if (url.includes('ebay-average-selling-price')) return jsonResponse(EBAY_PAYLOAD);
    if (url.includes('real-time-product-search')) return jsonResponse(SHOPPING_PAYLOAD);
    return jsonResponse({ message: 'nope' }, 403);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: 'Work Boots' });
    assert.deepEqual([...bench.liveSources].sort(), ['amazon', 'dtc', 'ebay']);
    assert.equal(bench.offersSampled, 8);
    assert.equal(bench.marketLowUsd, 55);
    assert.equal(bench.marketHighUsd, 95);
    // 55,59.99,61,65,72.5,79,84.99,95 → median of 8 = (65+72.5)/2
    assert.equal(bench.marketMedianUsd, 68.75);
    assert.equal(bench.benchmarks.ebay.median, 60);
  } finally {
    restore();
  }
});

test('eBay feed falls through its host list and a 403 is reported, never faked', async () => {
  resetMarketPriceCache();
  const seen = [];
  const restore = stubFetch((url) => {
    seen.push(url);
    if (url.includes('ebay-data.p.rapidapi.com')) return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
    if (url.includes('real-time-ebay-data')) return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
    return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: 'Work Boots', buckets: ['ebay'] });
    assert.equal(bench.ok, false);
    assert.equal(bench.marketMedianUsd, null);
    assert.match(bench.reason, /not subscribed/);
    assert.ok(seen.some((u) => u.includes('ebay-average-selling-price')));
    assert.ok(seen.some((u) => u.includes('ebay-data')));
    assert.ok(seen.some((u) => u.includes('real-time-ebay-data')));
    assert.ok(bench.attempts.every((a) => a.httpStatus === 403));
    assert.ok(bench.providers.length === 5 && bench.providers.every((p) => p.subscribeUrl));
  } finally {
    restore();
  }
});

test('probe reports per-provider subscription state for the diagnostic route', async () => {
  resetMarketPriceCache();
  const restore = stubFetch((url) => {
    if (url.includes('real-time-amazon-data')) return jsonResponse(AMAZON_PAYLOAD);
    return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
  });
  try {
    const probe = await probeRetailProviders({ title: 'Work Boots' });
    assert.equal(probe.keyConfigured, true);
    assert.match(probe.keyMasked, /…/);
    const amazon = probe.providers.find((p) => p.id === 'amazon');
    assert.equal(amazon.subscribed, true);
    assert.equal(amazon.offers, 3);
    assert.equal(amazon.samplePrice, 84.99);
    const ebay = probe.providers.find((p) => p.id === 'ebay-asp');
    assert.equal(ebay.subscribed, false);
    assert.equal(ebay.httpStatus, 403);
  } finally {
    restore();
  }
});

test('a blank product title short-circuits without any request', async () => {
  let calls = 0;
  const restore = stubFetch(() => {
    calls += 1;
    return jsonResponse({}, 200);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: '', query: '' });
    assert.equal(bench.ok, false);
    assert.equal(bench.reason, 'missing-query');
    assert.equal(calls, 0);
  } finally {
    restore();
  }
});

test('a stored placeholder key never hides the hardcoded working key', async () => {
  resetMarketPriceCache();
  const keysSeen = [];
  const restore = stubFetch((url, init) => {
    keysSeen.push(init?.headers?.['x-rapidapi-key']);
    if (url.includes('real-time-amazon-data')) return jsonResponse(AMAZON_PAYLOAD);
    return jsonResponse({ message: 'Too many requests' }, 429);
  });
  try {
    const bench = await fetchMarketBenchmarks({
      title: 'Work Boots',
      buckets: ['amazon'],
      apiKeys: ['PASTE_FULL_1F3D_KEY_HERE', 'mock-key'],
    });
    assert.equal(bench.ok, true);
    assert.equal(bench.benchmarks.amazon.avg, 72.49);
    assert.equal(keysSeen.includes('PASTE_FULL_1F3D_KEY_HERE'), false, 'placeholder is never sent');
    assert.equal(keysSeen.includes('mock-key'), false, 'placeholder is never sent');
    assert.equal(keysSeen[0], DEFAULT_RAPIDAPI_KEY, 'hardcoded key is used first');
    assert.equal(bench.benchmarks.amazon.keySource, 'default');
  } finally {
    restore();
  }
});

test('a dirty Settings value (trailing quote) is cleaned and still wins as the settings key', async () => {
  resetMarketPriceCache();
  const quoted = `${DEFAULT_RAPIDAPI_KEY}'`;
  const keysSeen = [];
  const restore = stubFetch((url, init) => {
    keysSeen.push(init?.headers?.['x-rapidapi-key']);
    if (url.includes('real-time-amazon-data')) return jsonResponse(AMAZON_PAYLOAD);
    return jsonResponse({ message: 'nope' }, 403);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: 'Work Boots', buckets: ['amazon'], apiKeys: [quoted] });
    assert.equal(bench.ok, true);
    assert.deepEqual(keysSeen, [DEFAULT_RAPIDAPI_KEY], 'the stray quote is stripped, not sent');
    assert.equal(bench.benchmarks.amazon.keySource, 'settings');
  } finally {
    restore();
  }
});

test('both live engines pin the hardcoded active key ahead of process.env.RAPIDAPI_KEY', async () => {
  const { rapidApiKeys } = await import('../server/engines/rapidAlibaba.js');
  const { HARDCODED_RAPIDAPI_KEY: alibabaKey } = await import('../server/engines/alibabaEngine.js');
  const { HARDCODED_RAPIDAPI_KEY: rapidKey } = await import('../server/engines/rapidAlibaba.js');
  const { HARDCODED_RAPIDAPI_KEY: marketKey } = await import('../server/engines/marketPriceEngine.js');
  assert.equal(alibabaKey, DEFAULT_RAPIDAPI_KEY);
  assert.equal(rapidKey, DEFAULT_RAPIDAPI_KEY);
  assert.equal(marketKey, DEFAULT_RAPIDAPI_KEY);
  assert.match(alibabaKey, /^1f3d0206[a-z0-9]+19bf$/i);

  const had = process.env.RAPIDAPI_KEY;
  process.env.RAPIDAPI_KEY = 'envonly0123456789abcdefgh';
  try {
    const chain = rapidApiKeys([]);
    assert.equal(chain[0], DEFAULT_RAPIDAPI_KEY, 'hardcoded key is the primary server fallback');
    assert.equal(chain[1], 'envonly0123456789abcdefgh', 'env key stays as the last resort');
  } finally {
    if (had === undefined) delete process.env.RAPIDAPI_KEY;
    else process.env.RAPIDAPI_KEY = had;
  }

  // the literal must live in server code only — never in the client bundle
  const view = readView();
  assert.equal(view.includes('1f3d0206'), false, 'client code must not contain the key');
  const cfg = readFileSync(new URL('../server/config/rapidapiKey.js', import.meta.url), 'utf8');
  assert.match(cfg, /export const HARDCODED_RAPIDAPI_KEY = DEFAULT_RAPIDAPI_KEY;/);
  assert.match(cfg, /if \(key\.length < 20\) return '';/);
});

/* ----------------------------------- freight model -------------------------------- */

test('freight model covers all four destinations and both methods', () => {
  assert.deepEqual(DESTINATIONS.map((d) => d.key), ['USA', 'UK', 'UAE', 'Pakistan']);
  assert.deepEqual(SHIPPING_METHODS.map((m) => m.key), ['air', 'sea']);
  const usaAir = estimateDdpPerUnit({ weightKg: 1, qty: 100, destination: 'USA', method: 'air' });
  const pkSea = estimateDdpPerUnit({ weightKg: 1, qty: 100, destination: 'Pakistan', method: 'sea' });
  const usaSea = estimateDdpPerUnit({ weightKg: 1, qty: 100, destination: 'USA', method: 'sea' });
  assert.ok(usaAir.perUnitUsd > usaSea.perUnitUsd, 'air must cost more than sea');
  assert.ok(usaAir.perUnitUsd > pkSea.perUnitUsd, 'USA air must cost more than Pakistan sea');
  assert.equal(usaAir.transit, '7-10d');
  assert.equal(usaSea.transit, '25-35d');
  assert.equal(pkSea.destinationLabel, 'Pakistan');
  assert.match(usaAir.note, /Air DDP to USA/);
});

test('freight scales with weight and drops with quantity', () => {
  const light = estimateDdpPerUnit({ weightKg: 0.2, qty: 100 });
  const heavy = estimateDdpPerUnit({ weightKg: 5, qty: 100 });
  assert.ok(heavy.perUnitUsd > light.perUnitUsd);
  const small = estimateDdpPerUnit({ weightKg: 1, qty: 10 });
  const bulk = estimateDdpPerUnit({ weightKg: 1, qty: 1000 });
  assert.ok(bulk.perUnitUsd < small.perUnitUsd);
  assert.ok(quantityDiscount(1000) < quantityDiscount(100));
  assert.equal(bulk.discount, 0.78);
  assert.equal(estimateDdpPerUnit({ qty: 10 }).totalUsd, Math.round(estimateDdpPerUnit({ qty: 10 }).perUnitUsd * 10 * 100) / 100);
});

/* -------------------------------- profit with TA + CPA ---------------------------- */

test('Trade Assurance (2.95%) is added to landed cost and reduces net profit', () => {
  const base = calculateAlibabaProfit({ unitCostUsd: 10, shippingPerUnitUsd: 3, retailPriceUsd: 40, marketplace: 'amazon', orderQty: 100 });
  const withTa = calculateAlibabaProfit({ unitCostUsd: 10, shippingPerUnitUsd: 3, retailPriceUsd: 40, marketplace: 'amazon', orderQty: 100, tradeAssurancePct: 0.0295 });
  assert.equal(withTa.tradeAssuranceFeeUsd, 0.3);
  assert.equal(withTa.landedUnitCostUsd, 13.3);
  assert.ok(withTa.netProfitPerUnitUsd < base.netProfitPerUnitUsd);
  assert.match(withTa.formula, /Trade Assurance/);
  assert.equal(calculateAlibabaProfit({ unitCostUsd: 10, retailPriceUsd: 40, tradeAssurancePct: 0 }).tradeAssuranceFeeUsd, 0);
});

test('ad cost / CPA is an explicit per-unit cost line', () => {
  const noAd = calculateAlibabaProfit({ unitCostUsd: 10, shippingPerUnitUsd: 3, retailPriceUsd: 40, marketplace: 'amazon' });
  const withAd = calculateAlibabaProfit({ unitCostUsd: 10, shippingPerUnitUsd: 3, retailPriceUsd: 40, marketplace: 'amazon', adCostPerUnitUsd: 6 });
  assert.equal(withAd.adCostPerUnitUsd, 6);
  assert.equal(Math.round((noAd.netProfitPerUnitUsd - withAd.netProfitPerUnitUsd) * 100) / 100, 6);
  assert.match(withAd.formula, /ad\/CPA/);
});

test('full stack: real median price + freight + TA + CPA produces a coherent margin', () => {
  const freight = estimateDdpPerUnit({ weightKg: 0.9, qty: 100, destination: 'USA', method: 'air' });
  const r = calculateAlibabaProfit({
    unitCostUsd: 10.99,
    shippingPerUnitUsd: freight.perUnitUsd,
    retailPriceUsd: 68.75,
    marketplace: 'amazon',
    orderQty: 100,
    monthlyUnits: 300,
    tradeAssurancePct: 0.0295,
    adCostPerUnitUsd: 10.31,
  });
  assert.ok(r.landedUnitCostUsd > 10.99 + freight.perUnitUsd);
  assert.ok(r.netProfitPerUnitUsd > 0);
  assert.ok(r.marginPct > 20 && r.marginPct < 45);
  assert.ok(r.monthlyProfitUsd > 0);
  assert.equal(r.verdict === 'strong' || r.verdict === 'healthy' || r.verdict === 'thin', true);
});

/* ------------------------------------ wiring -------------------------------------- */

test('server exposes the live market-price routes with settings-key support', () => {
  const src = readServer();
  assert.match(src, /app\.get\('\/api\/alibaba\/market-price'/);
  assert.match(src, /app\.get\('\/api\/alibaba\/market-price\/probe'/);
  assert.match(src, /fetchMarketBenchmarks/);
  assert.match(src, /probeRetailProviders/);
  assert.match(src, /settings\?\.apiKeys\?\.rapidApiKey/);
  assert.match(src, /res\.status\(payload\.ok \? 200 : 503\)/);
});

test('profit drawer renders the benchmark bar, destination/method, TA line and RFQ copy', () => {
  const view = readView();
  assert.match(view, /Real Market Price Benchmark/);
  assert.match(view, /data-alibaba-market-bar/);
  assert.match(view, /data-alibaba-market-panel/);
  assert.match(view, /data-alibaba-market-status/);
  assert.match(view, /data-alibaba-destination/);
  assert.match(view, /data-alibaba-method/);
  assert.match(view, /Trade Assurance 2\.95%/);
  assert.match(view, /data-alibaba-rfq-copy/);
  assert.match(view, /Copy Supplier RFQ Message/);
  assert.match(view, /Use live median/);
  assert.match(view, /LIVE MARKET AVG/);
  assert.match(view, /Ad cost \/ CPA/);
  // the retail field must auto-fill from the live median, not a static multiplier
  assert.match(view, /setRetail\(String\(bench\.marketMedianUsd\)\)/);
  // benchmark lookups must be lazy (visible cards only), never 36 at once
  assert.match(view, /IntersectionObserver/);
});
