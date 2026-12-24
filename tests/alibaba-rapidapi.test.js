/**
 * TASK 48 — REAL ALIBABA.COM DATA VIA RAPIDAPI (alibaba-datahub)
 * ------------------------------------------------------------------------------------------
 * Proves the live path field-by-field against a payload shaped exactly like
 * `https://alibaba-datahub.p.rapidapi.com/item_search?q=&page=` :
 *   (a) headers carry x-rapidapi-key (from process.env.RAPIDAPI_KEY only) + x-rapidapi-host
 *   (b) HD image URLs: `https:` added, `_50x50` / `_220x220` thumbnail suffixes stripped
 *   (c) real title, real price bands, real MOQ, real supplier + gold / Trade Assurance, real itemUrl
 *   (d) every card keeps the full economics block (monthly sales, revenue, DDP, retail, profit, margin)
 *   (e) dedupe by itemId AND image URL, including across pages (Load More never repeats a card)
 *   (f) honest fallback + no static clone arrays on the served path
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DEFAULT_RAPIDAPI_KEY } from '../server/config/rapidapiKey.js';

import {
  PROVIDERS,
  RAPIDAPI_HOST, // = PROVIDERS[0].host (Alibaba DataHub)
  fetchRapidAlibabaSearch,
  probeAlibabaProviders,
  providerList,
  rapidApiConfigured,
  rapidApiKeySource,
  rapidApiKeys,
  normalizeLiveRow,
  resetProviderCache,
  mapRapidItem,
  parseMoq,
  parsePriceModule,
  parseSeller,
  resetRapidDedupe,
  liveMatchesSub,
  toHdImageUrl,
} from '../server/engines/rapidAlibaba.js';

const readServer = () => readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
const readView = () => readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');

/* ----------------------------------------------------------------------------------------- */
/*  fixture shaped like the real DataHub response                                            */
/* ----------------------------------------------------------------------------------------- */

const row = (over = {}) => ({
  itemId: '1600000000001',
  title: 'Waterproof Hiking Boots Men Genuine Leather Outdoor Work Shoes',
  image: '//s.alicdn.com/@sc04/kf/H123abc456def.jpg_220x220.jpg',
  itemUrl: '//www.alibaba.com/product-detail/waterproof-hiking-boots_1600000000001.html',
  sku: {
    def: {
      priceModule: {
        minPrice: 12.4,
        maxPrice: 18.9,
        currency: 'USD',
        priceRanges: [
          { startQuantity: 2, price: 18.9 },
          { startQuantity: 50, price: 15.2 },
          { startQuantity: 200, price: 12.4 },
        ],
      },
      quantityModule: { minOrderQuantity: 2, unitType: 'Pair' },
    },
  },
  seller: {
    companyName: 'Fujian Walkwell Footwear Co., Ltd.',
    city: 'Quanzhou',
    tradeYears: 9,
    goldSupplier: true,
    tradeAssurance: true,
    rating: 4.8,
    onTimeDelivery: 97,
    responseHours: 6,
  },
  ...over,
});

const pagePayload = (rows, totalResults = 1000) => ({
  code: 200,
  message: 'success',
  data: { result: { resultList: rows, totalResults } },
});

function stubFetch(handler) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init });
    const out = handler(url, init);
    return {
      ok: out.status ? out.status < 400 : true,
      status: out.status || 200,
      text: async () => (typeof out.body === 'string' ? out.body : JSON.stringify(out.body)),
    };
  };
  return {
    calls,
    restore: () => { globalThis.fetch = original; },
  };
}

/* ----------------------------------------------------------------------------------------- */
/*  (a) request shaping                                                                      */
/* ----------------------------------------------------------------------------------------- */

test('TASK 51: the DataHub call uses the key chain (settings → active default) with the rapidapi host header', async () => {
  resetRapidDedupe();
  process.env.RAPIDAPI_KEY = 'legacy-env-key-not-subscribed';
  const spy = stubFetch(() => ({ body: pagePayload([row()]) }));
  process.env.__TEST = '1';
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'hiking boots', page: 3, provider: 'datahub' });
    assert.equal(res.ok, true, res.reason || '');
    assert.equal(spy.calls.length, 1);
    const { url, init } = spy.calls[0];
    const datahubHost = PROVIDERS.find((p) => p.id === 'datahub').host;
    assert.ok(url.startsWith(`https://${datahubHost}/item_search`), url);
    assert.ok(url.includes('q=hiking%20boots'), url);
    assert.ok(url.includes('page=3'), url);
    // the active default key wins over the legacy env key
    assert.equal(init.headers['x-rapidapi-key'], DEFAULT_RAPIDAPI_KEY);
    assert.equal(init.headers['x-rapidapi-host'], PROVIDERS.find((p) => p.id === 'datahub').host);
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 51: the key chain order is settings → hardcoded active key → legacy env', () => {
  delete process.env.RAPIDAPI_KEY;
  const settingsKey = 'adminkey0123456789abcdef';
  assert.deepEqual(rapidApiKeys([settingsKey]), [settingsKey, DEFAULT_RAPIDAPI_KEY]);
  assert.deepEqual(rapidApiKeys([]), [DEFAULT_RAPIDAPI_KEY]);
  process.env.RAPIDAPI_KEY = 'legacyenv0123456789abcdef';
  assert.deepEqual(rapidApiKeys([]), [DEFAULT_RAPIDAPI_KEY, 'legacyenv0123456789abcdef']);
  assert.equal(rapidApiConfigured(), true, 'the hardcoded active key always exists');
  assert.equal(rapidApiKeySource(settingsKey), 'settings');
  assert.equal(rapidApiKeySource(''), 'default');
  delete process.env.RAPIDAPI_KEY;
});

test('TASK 52: the hardcoded key outranks RAPIDAPI_KEY and placeholders are rejected', () => {
  delete process.env.RAPIDAPI_KEY;
  process.env.RAPIDAPI_KEY = 'rotatedenv0123456789abcdef';
  try {
    const chain = rapidApiKeys(['PASTE_FULL_1F3D_KEY_HERE', 'mock-key', '']);
    assert.deepEqual(chain, [DEFAULT_RAPIDAPI_KEY, 'rotatedenv0123456789abcdef']);
    assert.equal(chain[0], DEFAULT_RAPIDAPI_KEY, 'hardcoded key comes first');
    assert.equal(chain.indexOf(DEFAULT_RAPIDAPI_KEY) < chain.indexOf('rotatedenv0123456789abcdef'), true);
  } finally {
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 51: a rejected key (403) automatically walks to the next key in the chain', async () => {
  resetRapidDedupe();
  resetProviderCache();
  process.env.RAPIDAPI_KEY = 'legacyrejected0123456789ab';
  const original = globalThis.fetch;
  const seenKeys = [];
  globalThis.fetch = async (url, init = {}) => {
    const key = init.headers['x-rapidapi-key'];
    seenKeys.push(key);
    if (key === 'adminrejected0123456789abcd') {
      return { ok: false, status: 403, text: async () => '{"message":"You are not subscribed to this API."}' };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(pagePayload([row()])) };
  };
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'boots', page: 1, provider: 'datahub', apiKeys: ['adminrejected0123456789abcd'] });
    assert.equal(res.ok, true, res.reason || '');
    assert.equal(res.keySource, 'default', 'the second key in the chain is the active default');
    assert.equal(seenKeys[0], 'adminrejected0123456789abcd', 'settings key is tried first');
    assert.ok(seenKeys.includes(DEFAULT_RAPIDAPI_KEY), 'active default key is used after the rejection');
  } finally {
    globalThis.fetch = original;
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 52: a dirty settings key is filtered, so keySource reports the hardcoded key honestly', () => {
  delete process.env.RAPIDAPI_KEY;
  assert.equal(rapidApiKeySource('PASTE_FULL_1F3D_KEY_HERE'), 'default');
  assert.equal(rapidApiKeySource('mock-key'), 'default');
  assert.equal(rapidApiKeySource(`${DEFAULT_RAPIDAPI_KEY}'`), 'settings');
  assert.equal(rapidApiKeySource(''), 'default');
});

test('TASK 52: parent 429 quota answer is surfaced as a quota failure on the hardcoded key', async () => {
  resetRapidDedupe();
  resetProviderCache();
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 429,
    text: async () =>
      '{"message":"You have exceeded the MONTHLY quota for Requests on your current plan, BASIC. Upgrade your plan at https://rapidapi.com/"}',
  });
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'boots', page: 1, provider: 'datahub', apiKeys: ['PASTE_FULL_1F3D_KEY_HERE'] });
    assert.equal(res.ok, false);
    assert.equal(res.status, 429);
    assert.match(res.reason, /429/);
    assert.match(res.message, /MONTHLY quota/i);
    assert.equal(res.keyQuotaExceeded, true);
    assert.equal(res.keySource, 'default', 'the placeholder settings value never wins');
    assert.equal(res.keyMasked, `${DEFAULT_RAPIDAPI_KEY.slice(0, 8)}…${DEFAULT_RAPIDAPI_KEY.slice(-4)}`);
    assert.deepEqual(res.keysTried, [{ source: 'default', mask: `${DEFAULT_RAPIDAPI_KEY.slice(0, 8)}…${DEFAULT_RAPIDAPI_KEY.slice(-4)}` }]);
    assert.equal(res.items.length, 0, 'no card is invented while the quota is exhausted');
  } finally {
    globalThis.fetch = original;
  }
});

test('TASK 48: a 401 / non-200 answer surfaces the reason instead of inventing products', async () => {
  process.env.RAPIDAPI_KEY = 'expired-key';
  const spy = stubFetch(() => ({ status: 401, body: { message: 'Invalid API key. Please subscribe to continue.' } }));
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'boots', page: 1, provider: 'datahub' });
    assert.equal(res.ok, false);
    assert.match(res.reason, /401|403/);
    assert.match(res.reason, /Invalid API key/);
    assert.equal(res.items.length, 0);
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

/* ----------------------------------------------------------------------------------------- */
/*  (b) HD images                                                                            */
/* ----------------------------------------------------------------------------------------- */

test('TASK 48: every thumbnail suffix is stripped so cards load the HD photo', () => {
  assert.equal(toHdImageUrl('//s.alicdn.com/@sc04/kf/H123.jpg_220x220.jpg'), 'https://s.alicdn.com/@sc04/kf/H123.jpg');
  assert.equal(toHdImageUrl('//s.alicdn.com/@sc04/kf/H123.jpg_50x50.jpg'), 'https://s.alicdn.com/@sc04/kf/H123.jpg');
  assert.equal(toHdImageUrl('https://s.alicdn.com/@sc04/kf/H123.png_960x960q75.png'), 'https://s.alicdn.com/@sc04/kf/H123.png');
  assert.equal(toHdImageUrl('//sc04.alicdn.com/kf/H9.webp'), 'https://sc04.alicdn.com/kf/H9.webp');
  assert.equal(toHdImageUrl('https://s.alicdn.com/@sc04/kf/H1.jpg_.webp'), 'https://s.alicdn.com/@sc04/kf/H1.jpg');
  assert.equal(toHdImageUrl(''), null);
  assert.equal(toHdImageUrl(null), null);
});

/* ----------------------------------------------------------------------------------------- */
/*  (c) real fields                                                                          */
/* ----------------------------------------------------------------------------------------- */

test('TASK 48: price module → the three real published bands, cheapest at the top quantity', () => {
  const price = parsePriceModule(row().sku.def.priceModule);
  assert.equal(price.minPrice, 12.4);
  assert.equal(price.maxPrice, 18.9);
  assert.equal(price.currency, 'USD');
  assert.deepEqual(
    price.tiers.map((t) => [t.minQty, t.unitPriceUsd]),
    [[2, 18.9], [50, 15.2], [200, 12.4]]
  );
});

test('TASK 48: MOQ comes from quantityModule, with the ladder as a last resort', () => {
  assert.equal(parseMoq(row().sku.def.quantityModule, []), 2);
  assert.equal(parseMoq({ minOrderQuantity: '100' }, []), 100);
  assert.equal(parseMoq(null, [{ minQty: 5, unitPriceUsd: 3 }]), 5);
  assert.equal(parseMoq(null, []), 1);
});

test('TASK 48: supplier block carries company, years, gold supplier and Trade Assurance', () => {
  const seller = parseSeller(row().seller, row());
  assert.equal(seller.label, 'Fujian Walkwell Footwear Co., Ltd.');
  assert.equal(seller.city, 'Quanzhou');
  assert.equal(seller.years, 9);
  assert.equal(seller.rating, 4.8);
  assert.equal(seller.onTimeDeliveryPct, 97);
  assert.equal(seller.responseHours, 6);
  assert.equal(seller.goldSupplier, true);
  assert.equal(seller.tradeAssurance, true);
  assert.equal(seller.verified, true);

  const sparse = parseSeller({ companyName: 'Shenzhen Modest Tech Co., Ltd.' }, {});
  assert.equal(sparse.rating, null, 'unknown rating stays unknown, never invented');
  assert.equal(sparse.years, null);
});

test('TASK 48: a mapped card shows the real listing AND the full economics block', () => {
  const item = mapRapidItem(row(), 0);
  assert.equal(item.title, 'Waterproof Hiking Boots Men Genuine Leather Outdoor Work Shoes');
  assert.equal(item.image, 'https://s.alicdn.com/@sc04/kf/H123abc456def.jpg');
  assert.equal(item.alibabaUrl, 'https://www.alibaba.com/product-detail/waterproof-hiking-boots_1600000000001.html');
  assert.equal(item.moq, 2);
  assert.equal(item.itemId, '1600000000001');
  assert.deepEqual(item.priceRange, { min: 12.4, max: 18.9, currency: 'USD' });
  assert.equal(item.tiers.length, 3);
  assert.equal(item.supplier.label, 'Fujian Walkwell Footwear Co., Ltd.');

  // the eight figures the cards must always show
  assert.ok(item.demand.monthlyUnits > 0, 'estimated monthly retail sales');
  assert.ok(item.demand.monthlyRevenueUsd > 0, 'monthly revenue');
  assert.ok(item.ddpShippingUsd > 0, 'DDP shipping estimate');
  assert.ok(item.retail.priceUsd > item.tiers[0].unitPriceUsd, 'suggested retail above unit cost');
  assert.ok(Number.isFinite(item.profit.netProfitPerUnitUsd), 'net profit per unit');
  assert.ok(Number.isFinite(item.profit.marginPct), 'profit margin %');
  assert.equal(item.liveGenerated, true);
  assert.equal(item.status, 'live-alibaba');
  assert.match(item.source, /RapidAPI/);
});

test('TASK 48: rows with no price or no photo are dropped instead of rendered half-empty', () => {
  assert.equal(mapRapidItem(row({ sku: {} }), 0), null);
  assert.equal(mapRapidItem(row({ image: '' }), 0), null);
  assert.equal(mapRapidItem(row({ title: '' }), 0), null);
  assert.equal(mapRapidItem(null, 0), null);
});

/* ----------------------------------------------------------------------------------------- */
/*  (e) dedupe + paging                                                                      */
/* ----------------------------------------------------------------------------------------- */

test('TASK 48: page one drops duplicate itemIds and duplicate photos', async () => {
  resetRapidDedupe();
  process.env.RAPIDAPI_KEY = 'test-key';
  const rows = [
    row({ itemId: 'A' }),
    row({ itemId: 'A' }), // same listing twice
    row({ itemId: 'B' }), // same photo, different id → still a duplicate photo
    row({ itemId: 'C', image: '//s.alicdn.com/@sc04/kf/H999.jpg_50x50.jpg', title: 'Steel Toe Work Boots Men' }),
  ];
  const spy = stubFetch(() => ({ body: pagePayload(rows, 240) }));
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'work boots', page: 1, provider: 'datahub' });
    assert.equal(res.ok, true);
    assert.equal(res.rawCount, 4);
    assert.equal(res.items.length, 2, 'only two truly distinct listings survive');
    assert.deepEqual(res.items.map((i) => i.itemId), ['A', 'C']);
    assert.equal(new Set(res.items.map((i) => i.image)).size, res.items.length);
    assert.equal(res.dedupedOut, 2);
    assert.equal(res.totalResults, 240);
    assert.equal(res.hasMore, true);
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 48: Load More (page 2) never repeats a card already shown on page 1', async () => {
  resetRapidDedupe();
  process.env.RAPIDAPI_KEY = 'test-key';
  const p1 = [row({ itemId: 'A' }), row({ itemId: 'B', image: '//s.alicdn.com/@sc04/kf/H2.jpg_220x220.jpg' })];
  const p2 = [
    row({ itemId: 'A' }), // repeated by the API
    row({ itemId: 'B', image: '//s.alicdn.com/@sc04/kf/H2.jpg_220x220.jpg' }), // repeated photo
    row({ itemId: 'D', image: '//s.alicdn.com/@sc04/kf/H4.jpg_220x220.jpg', title: 'Trail Running Shoes Men Sports' }),
  ];
  let call = 0;
  const spy = stubFetch(() => ({ body: pagePayload(call++ === 0 ? p1 : p2, 120) }));
  try {
    const first = await fetchRapidAlibabaSearch({ q: 'trail shoes', page: 1, provider: 'datahub' });
    const second = await fetchRapidAlibabaSearch({ q: 'trail shoes', page: 2, provider: 'datahub' });
    assert.deepEqual(first.items.map((i) => i.itemId), ['A', 'B']);
    assert.deepEqual(second.items.map((i) => i.itemId), ['D'], 'page 2 shows only unseen listings');
    assert.equal(spy.calls[1].url.includes('page=2'), true);
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 48: the quick sub filters work on live listings', () => {
  const men = mapRapidItem(row(), 0);
  const kids = mapRapidItem(row({ itemId: 'K', title: 'Kids LED Sneakers Girls Sport Shoes', image: '//s.alicdn.com/@sc04/kf/Hk.jpg_220x220.jpg' }), 1);
  assert.equal(liveMatchesSub(men, 'men'), true);
  assert.equal(liveMatchesSub(men, 'kids'), false);
  assert.equal(liveMatchesSub(kids, 'kids'), true);
  assert.equal(liveMatchesSub(kids, 'women'), false);
  assert.equal(liveMatchesSub(kids, 'sports'), true);
  assert.equal(liveMatchesSub(men, 'lowmoq'), true);
  assert.equal(liveMatchesSub({ title: 'x', moq: 500 }, 'lowmoq'), false);
});

/* ----------------------------------------------------------------------------------------- */
/*  (f) wiring: live first, catalogue only as an honest fallback, no cloning on the path     */
/* ----------------------------------------------------------------------------------------- */

test('TASK 49: /api/alibaba-search is LIVE-ONLY — the static catalogue is gone from the served path', () => {
  const server = readServer();
  const routeStart = server.indexOf("app.get('/api/alibaba-search'");
  assert.ok(routeStart > -1, 'route exists');
  const nextRoute = server.indexOf("app.post('/api/alibaba/profit'", routeStart + 10);
  const route = server.slice(routeStart, nextRoute > -1 ? nextRoute : routeStart + 9000);
  assert.ok(route.indexOf('fetchRapidAlibabaSearch') > -1, 'route calls the RapidAPI engine');

  // no static / generated catalogue may answer this route any more
  assert.doesNotMatch(route, /searchAlibabaProductsLive/, 'catalogue engine must not be called');
  assert.doesNotMatch(route, /catalogue-fallback/, 'no fallback source may be advertised');
  assert.doesNotMatch(route, /ALIBABA_CATALOG/, 'no static catalogue array in the route');

  // the whole server no longer imports the clone generator at all
  assert.doesNotMatch(server, /alibabaSearchEngine/, 'server must not import the clone engine');

  // failures carry the exact API status to the screen
  assert.match(route, /liveStatus/);
  assert.match(route, /httpStatus/);
  assert.match(route, /res\.status\(503\)/);
});

test('TASK 49: the clone generator file and its catalogue tests are deleted from the repo', () => {
  const gone = ['../server/engines/alibabaSearchEngine.js', '../tests/alibaba-search.test.js'];
  for (const file of gone) {
    assert.equal(existsSync(new URL(file, import.meta.url)), false, `${file} still exists`);
  }
  const view = readView();
  assert.doesNotMatch(view, /catalogue fallback/i, 'the UI must not advertise a fallback');
  assert.match(view, /data-alibaba-api-status/, 'the UI renders the exact API status when it fails');
});

test('TASK 49: a failing API returns 503 with host, http status, request URL and message — and zero items', async () => {
  process.env.RAPIDAPI_KEY = 'expired-key';
  const spy = stubFetch(() => ({ status: 403, body: { message: 'You are not subscribed to this API.' } }));
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'shoes', page: 1, provider: 'datahub' });
    assert.equal(res.ok, false);
    assert.equal(res.status, 403);
    assert.equal(res.message, 'You are not subscribed to this API.');
    assert.match(res.reason, /403/);
    assert.equal(res.items.length, 0, 'never a stand-in product');
    assert.match(res.requestUrl, /alibaba-datahub\.p\.rapidapi\.com\/item_search/);
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 49: successful calls report the HTTP status back to the route', async () => {
  resetRapidDedupe();
  process.env.RAPIDAPI_KEY = 'test-key';
  const spy = stubFetch(() => ({ status: 200, body: pagePayload([row()]) }));
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'shoes', page: 1, provider: 'datahub' });
    assert.equal(res.ok, true);
    assert.equal(res.status, 200);
    assert.match(res.requestUrl, /\?q=shoes&page=1$/);
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 51: the RapidAPI key literal lives only in server/config/rapidapiKey.js', () => {
  for (const file of ['../server/index.js', '../server/engines/rapidAlibaba.js', '../src/components/AlibabaSourcingView.tsx']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /x-rapidapi-key['"]?\s*:\s*['"][A-Za-z0-9]{20,}/i, `${file} hardcodes a key`);
    assert.doesNotMatch(text, /[a-z0-9]{8,}msh[a-z0-9]{10,}/i, `${file} embeds the live key`);
  }
  const config = readFileSync(new URL('../server/config/rapidapiKey.js', import.meta.url), 'utf8');
  assert.match(config, /DEFAULT_RAPIDAPI_KEY\s*=\s*'[a-z0-9]{8,}msh[a-z0-9]{10,}'/i, 'the active key is a documented constant');
  assert.equal(DEFAULT_RAPIDAPI_KEY.length > 30, true);
  // and the key never reaches the browser bundle
  const view = readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(view, new RegExp(DEFAULT_RAPIDAPI_KEY));
});

test('TASK 48: the card keeps every figure the task requires and tolerates unknown supplier data', () => {
  const view = readView();
  for (const label of [
    'Est. monthly sales',
    'Monthly revenue',
    'Est. DDP shipping',
    'Suggested retail',
    'Net profit / unit',
    'Wholesale price bands',
  ]) {
    assert.ok(view.includes(label), `card lost "${label}"`);
  }
  assert.ok(view.includes("item.supplier.rating ?? 'n/a'"), 'unknown rating renders as n/a, not a fake star');
  assert.ok(view.includes('onCalculateProfit'), 'Calculate Profit drawer still wired');
  assert.ok(view.includes('data-alibaba-gold-badge'), 'gold supplier / Trade Assurance badge rendered from the API');
});

test('TASK 49: a fresh page 1 search is not starved by the Load More seen-set', async () => {
  resetRapidDedupe();
  process.env.RAPIDAPI_KEY = 'test-key';
  const rows = [row({ itemId: 'A' }), row({ itemId: 'B', image: '//s.alicdn.com/@sc04/kf/H2.jpg_220x220.jpg' })];
  const spy = stubFetch(() => ({ body: pagePayload(rows, 60) }));
  try {
    const first = await fetchRapidAlibabaSearch({ q: 'sneakers', page: 1, provider: 'datahub' });
    const refresh = await fetchRapidAlibabaSearch({ q: 'sneakers', page: 1, provider: 'datahub' });
    const p2 = await fetchRapidAlibabaSearch({ q: 'sneakers', page: 2, provider: 'datahub' });
    assert.equal(first.items.length, 2);
    assert.equal(refresh.items.length, 2, 'pressing Refresh on page 1 must still show the listings');
    assert.equal(p2.items.length, 0, 'page 2 has nothing new to add, since page 1 already covered these ids');
  } finally {
    spy.restore();
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 49: a 404 on the documented path retries the provider\'s other paths', async () => {
  resetRapidDedupe();
  process.env.RAPIDAPI_KEY = 'test-key';
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    seen.push(url);
    const notFound = seen.length === 1;
    return {
      ok: !notFound,
      status: notFound ? 404 : 200,
      text: async () => (notFound ? '{"message":"Not Found"}' : JSON.stringify(pagePayload([row()]))),
    };
  };
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'boots', page: 1, provider: 'datahub', apiKeys: ['only-key'] });
    assert.equal(res.ok, true, res.reason || 'a later documented path succeeded');
    assert.ok(seen.length >= 2, `expected a retry, saw ${seen.length}`);
    assert.match(seen[0], /\/item_search\?/);
    assert.match(seen[1], /\/item_search_2\?/);
  } finally {
    globalThis.fetch = original;
    delete process.env.RAPIDAPI_KEY;
  }
});

test('TASK 50: only genuine Alibaba.com providers are registered — no AliExpress, no 1688', () => {
  assert.ok(PROVIDERS.length >= 3, `${PROVIDERS.length} providers`);
  for (const p of PROVIDERS) {
    assert.equal(p.marketplace, 'Alibaba.com', `${p.id} must be Alibaba.com`);
    assert.equal(/aliexpress|1688|taobao/i.test(`${p.host} ${p.label} ${p.subscribeUrl}`), false, `${p.id} must not be an AliExpress/1688 feed`);
    assert.match(p.host, /\.p\.rapidapi\.com$/, `${p.id} host`);
    assert.match(p.subscribeUrl, /^https:\/\/rapidapi\.com\/.+\/pricing$/, `${p.id} subscribe URL`);
  }
  const ids = PROVIDERS.map((p) => p.id);
  assert.ok(ids.includes('datamenu'), 'DataMenu Alibaba API registered');
  assert.equal(providerList().length, PROVIDERS.length);
});

test('TASK 50: the DataMenu Alibaba payload maps to a full card (title, HD photo, price range, MOQ, supplier, sold)', () => {
  const raw = {
    productImage: 'https://s.alicdn.com/@sc04/kf/H9.jpg_220x220.jpg',
    productTitle: 'High-Quality Waterproof Car Cover',
    productPrice: '$20.00 - $35.00',
    minOrder: '10 pieces',
    totalSold: '500',
    companyName: 'ABC Auto Ltd.',
    companyURL: 'https://abc-auto.en.alibaba.com',
    companyYears: '5',
    companyCountry: 'China',
    rating: '4.8',
    reviews: '120',
    verified: true,
  };
  const item = mapRapidItem(raw, 0, { id: 'datamenu', label: 'Alibaba API (DataMenu)', marketplace: 'Alibaba.com' });
  assert.equal(item.title, 'High-Quality Waterproof Car Cover');
  assert.equal(item.image, 'https://s.alicdn.com/@sc04/kf/H9.jpg');
  assert.equal(item.moq, 10);
  assert.deepEqual(item.priceRange, { min: 20, max: 35, currency: 'USD' });
  assert.equal(item.tiers[0].unitPriceUsd, 35, 'small quantity costs the most');
  assert.equal(item.tiers[2].unitPriceUsd, 20, '200+ pcs drops to the low end');
  assert.equal(item.supplier.label, 'ABC Auto Ltd.');
  assert.equal(item.supplier.years, 5);
  assert.equal(item.supplier.rating, 4.8);
  assert.equal(item.supplierQuality.verified, true, 'Alibaba verified flag is preserved');
  assert.equal(item.soldUnits, 500, 'real units sold from Alibaba');
  assert.match(item.demand.source, /units sold/i);
  assert.ok(item.profit.netProfitPerUnitUsd > 0 && item.profit.marginPct > 0);
  assert.match(item.alibabaUrl, /alibaba\.com/);
});

test('TASK 50: auto mode falls through failing providers and caches the one that answers', async () => {
  resetRapidDedupe();
  resetProviderCache();
  process.env.RAPIDAPI_KEY = 'test-key';
  delete process.env.ALIBABA_PROVIDER;
  const original = globalThis.fetch;
  const hits = [];
  globalThis.fetch = async (url) => {
    hits.push(url);
    const isDataMenu = /alibaba-api2/.test(url);
    if (!isDataMenu) {
      return { ok: false, status: 403, text: async () => '{"message":"You are not subscribed to this API."}' };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ products: [{
      productImage: 'https://s.alicdn.com/kf/A1.jpg_50x50.jpg', productTitle: 'Steel Water Bottle 500ml', productPrice: '$1.20 - $2.40',
      minOrder: '50 pieces', companyName: 'Zhejiang Bottle Co., Ltd.', companyYears: '7', rating: '4.9', verified: true,
    }] }) };
  };
  try {
    const res = await fetchRapidAlibabaSearch({ q: 'bottle', page: 1 });
    assert.equal(res.ok, true, res.reason || '');
    assert.equal(res.provider.id, 'datamenu');
    assert.equal(res.items[0].title, 'Steel Water Bottle 500ml');
    assert.ok(res.attempts.length >= 2, 'every attempt is reported');
    assert.ok(res.attempts.some((a) => a.httpStatus === 403));

    // second call for the same query must lead with the cached winner
    const hitsBefore = hits.length;
    const again = await fetchRapidAlibabaSearch({ q: 'bottle', page: 1 });
    assert.equal(again.ok, true);
    assert.match(hits[hitsBefore], /alibaba-api2/, 'cached winner is tried first');
  } finally {
    globalThis.fetch = original;
    delete process.env.RAPIDAPI_KEY;
    resetProviderCache();
  }
});

test('TASK 50: the probe route reports each Alibaba.com provider status', () => {
  const server = readServer();
  assert.match(server, /app\.get\('\/api\/alibaba-live-probe'/);
  assert.match(server, /probeAlibabaProviders/);
});

test('TASK 50: the UI lists the subscribe links and the per-provider status table', () => {
  const view = readView();
  assert.match(view, /Subscribe: \{p\.label\}/);
  assert.match(view, /data-alibaba-provider-links/);
  assert.match(view, /liveStatus\.attempts/);
});

/* ----------------------------------------------------------------------------------------- */
/*  the real Alibaba DataHub envelope: { item, seller, company }                              */
/* ----------------------------------------------------------------------------------------- */

const datahubRow = () => ({
  item: {
    itemId: '1600144892214',
    title: 'GUYISA Brand Work Boot Fashion Black Anti Slip Waterproof Leather Steel Toe Safety Shoes for Men',
    itemUrl: '//www.alibaba.com/product-detail/_1600144892214.html',
    image: '//s.alicdn.com/@sc04/kf/H2d36595727eb48989987473eac0301cbv.jpg',
    sku: {
      def: {
        priceModule: {
          price: '9.51-10.99',
          priceFormatted: '$9.51-10.99',
          priceList: [
            { price: '10.99', minQuantity: 1, maxQuantity: 99, unit: 'pair' },
            { price: '10.63', minQuantity: 100, maxQuantity: 499, unit: 'pairs' },
            { price: '10.03', minQuantity: 500, maxQuantity: 9999, unit: 'pairs' },
            { price: '9.51', minQuantity: 10000, maxQuantity: -1, unit: 'pairs' },
          ],
        },
        quantityModule: { minOrder: { quantity: '1', unit: 'pair', quantityFormatted: '1 pair' } },
      },
    },
  },
  seller: {
    storeUrl: '//jingtushoes.en.alibaba.com/',
    storeAge: '9',
    storeEvaluates: [
      { title: 'Product as Described', score: '4.7' },
      { title: 'Store Service', score: '4.6' },
      { title: 'On time Shipping', score: '4.6' },
      { title: 'Product Review', score: '4.8' },
    ],
  },
  company: {
    companyName: 'Weifang Zhonghai Shoes Industry Co., Ltd.',
    status: { assessed: true, gold: true, verified: false, tradeAssurance: '1' },
    companyAddress: { country: 'China', countryCode: 'CN' },
  },
});

test('TASK 51: the DataHub { item, seller, company } envelope maps into a complete card', () => {
  const row2 = datahubRow();
  const flat = normalizeLiveRow(row2);
  assert.equal(flat.title, row2.item.title, 'title lifted out of item');
  assert.equal(flat.moq ?? undefined, undefined, 'moq comes from the sku module, not the envelope');

  const item = mapRapidItem(row2, 0, { id: 'datahub', label: 'Alibaba DataHub', marketplace: 'Alibaba.com' });
  assert.equal(item.itemId, '1600144892214');
  assert.match(item.title, /GUYISA Brand Work Boot/);
  assert.equal(item.image, 'https://s.alicdn.com/@sc04/kf/H2d36595727eb48989987473eac0301cbv.jpg', 'HD photo, https, no thumbnail suffix');
  assert.equal(item.moq, 1, 'MOQ read from quantityModule.minOrder.quantity');
  assert.deepEqual(item.priceRange, { min: 9.51, max: 10.99, currency: 'USD' });
  assert.deepEqual(item.tiers.map((t) => [t.minQty, t.unitPriceUsd]), [[1, 10.99], [500, 10.03], [10000, 9.51]]);
  assert.equal(item.supplier.label, 'Weifang Zhonghai Shoes Industry Co., Ltd.');
  assert.equal(item.supplier.years, 9, 'storeAge → years on Alibaba');
  assert.equal(item.supplier.rating, 4.68, 'average of the store scores');
  assert.equal(item.supplier.goldSupplier, true);
  assert.equal(item.supplier.tradeAssurance, true);
  assert.equal(item.supplierQuality.verified, true);
  assert.equal(item.alibabaUrl, 'https://www.alibaba.com/product-detail/_1600144892214.html');
  assert.ok(item.profit.netProfitPerUnitUsd > 0);
  assert.ok(item.profit.marginPct > 0);
  assert.ok(item.demand.monthlyUnits > 0);
  assert.equal(item.category, 'footwear');
});

test('TASK 51: DataHub is the first provider and its documented paths are tried in order', () => {
  assert.equal(PROVIDERS[0].id, 'datahub');
  assert.equal(PROVIDERS[0].host, 'alibaba-datahub.p.rapidapi.com');
  const paths = PROVIDERS[0].tries.map((t) => `${t.path}?${t.param}`);
  assert.deepEqual(paths, ['/item_search?q', '/item_search_2?q', '/item_search?keyword', '/item_search_2?keyword']);
});

test('TASK 51: the route asks the settings store for the admin RapidAPI key before falling back', () => {
  const server = readServer();
  const route = server.slice(
    server.indexOf("app.get('/api/alibaba-search'"),
    server.indexOf("app.post('/api/alibaba/profit'")
  );
  assert.match(route, /settings\?\.apiKeys\?\.rapidApiKey/, 'admin-saved key is read first');
  assert.match(route, /apiKeys: rapidKeys/, 'the chain is handed to the engine');
  assert.match(route, /keySource/);
  assert.match(route, /keyMasked/);
});

test('TASK 52: the UI shows the quota state and the key actually in use', () => {
  const view = readView();
  assert.match(view, /data-alibaba-quota-banner/);
  assert.match(view, /monthly quota exceeded/i);
  assert.match(view, /hardcoded fallback key/);
  assert.match(view, /key in use:/);
  assert.match(view, /keysTried\?\.length/);
});
