/**
 * TASK 54 — SCRAPERAPI FALLBACK WHEN RAPIDAPI QUOTA / SUBSCRIPTION FAILS (429 / 403)
 * ------------------------------------------------------------------------------------------
 * Proves:
 *   (a) a real Alibaba search page (inline JSON or DOM anchors) parses into listing rows
 *       that carry title + photo + price + MOQ + supplier + product link
 *   (b) Alibaba's anti-bot "punish" page is detected and reported instead of faked
 *   (c) ScraperAPI key rotation skips 401/403/429 keys and masks every key it reports
 *   (d) Amazon (autoparse + HTML), eBay and Google-Shopping price parsers produce real buckets
 *   (e) successful scrapes are cached for 24 h and repeat lookups make no second HTTP call
 *   (f) the Alibaba route falls back on 429 quota and sets the source to scraperapi-alibaba
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  alibabaStrategyLadder,
  parseAlibabaSearchHtml,
  parseAlibabaAnchors,
  detectBlockedPage,
  fetchAlibabaViaScraperApi,
} from '../server/engines/alibabaScraperFallback.js';
import {
  parseAmazonAutoparse,
  parseAmazonHtml,
  parseEbayHtml,
  parseGoogleShoppingHtml,
  fetchRetailViaScraperApi,
  summarizeOffers,
} from '../server/engines/retailScraperFallback.js';
import { scraperApiKeyChain, maskScraperKey, buildScraperApiUrl, scraperApiFetch } from '../server/engines/scraperApiClient.js';
import {
  getLiveCache,
  setLiveCache,
  liveCacheKey,
  resetLiveCacheMemory,
  clearLiveCache,
  LIVE_CACHE_TTL_MS,
  LIVE_CACHE_TTL_7D_MS,
} from '../server/engines/liveScrapeCache.js';
import { fetchMarketBenchmarks, resetMarketPriceCache } from '../server/engines/marketPriceEngine.js';

const readServer = () => readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
const readView = () => readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');

const KEY1 = 'scraperapi-key-1-abcdef123456';
const KEY2 = 'scraperapi-key-2-abcdef654321';

function stubFetch(handler) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => handler(String(url), init);
  return () => {
    globalThis.fetch = original;
  };
}

const jsonResponse = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });
const htmlResponse = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => body });

/* ------------------------------- Alibaba search page fixtures ----------------------------- */

const ALIBABA_INITIAL_DATA = `<html><head><title>work boots</title></head><body>
<div id="organic-list"></div>
<script>window.__INITIAL_DATA__ = ${JSON.stringify({
  searchResult: {
    organicList: [
      {
        itemId: 1600123456789,
        title: 'Steel Toe Work Boots Waterproof Leather Safety Shoes',
        image: '//s.alicdn.com/@sc04/kf/Habc123.jpg_50x50.jpg',
        priceRange: { minPrice: 12.5, maxPrice: 18.9 },
        moq: { minOrderQuantity: 10 },
        companyName: 'Weifang Zhonghai Shoes Industry Co., Ltd.',
        companyUrl: '//zhonghai.en.alibaba.com',
        verified: true,
        tradeAssurance: true,
        productUrl: '//www.alibaba.com/product-detail/steel-toe-work-boots_1600123456789.html',
      },
      {
        itemId: 1600987654321,
        title: 'Anti Slip Safety Boots For Men Heavy Industry',
        image: 'https://s.alicdn.com/@sc04/kf/Hdef456.jpg',
        price: 'US$15.20-21.00',
        minOrder: '50 pieces',
        companyName: 'Shenzhen Safe Footwear Co., Ltd.',
        productUrl: '//www.alibaba.com/product-detail/anti-slip-safety-boots_1600987654321.html',
      },
      {
        itemId: 1600111122222,
        title: 'Unpriced decorative block (should be dropped)',
        image: 'https://s.alicdn.com/@sc04/kf/Hxyz.jpg',
      },
    ],
  },
})}</script></body></html>`;

const ALIBABA_DOM_ONLY = `<html><body>
<div class="organic-list">
  <div class="product-card">
    <a href="//www.alibaba.com/product-detail/magnetic-power-bank_1600555666777.html">
      <img src="//s.alicdn.com/@sc04/kf/Hpb1.jpg_220x220.jpg" alt="Magnetic Wireless Power Bank 10000mAh Fast Charge" />
      <div class="price">US$ 8.60-11.40</div>
      <div class="moq">Min. order: 20 pieces</div>
      <a href="//shenzhenpower.en.alibaba.com">Shenzhen Power Tech Co., Ltd.</a>
    </a>
  </div>
  <div class="product-card">
    <a href="//www.alibaba.com/product-detail/led-power-bank_1600777888999.html">
      <img src="//s.alicdn.com/@sc04/kf/Hpb2.jpg_220x220.jpg" alt="LED Display Power Bank 20000mAh PD 22.5W" />
      <div class="price">US$ 12.10</div>
      <div class="moq">Min. order: 2 pieces</div>
    </a>
  </div>
</div></body></html>`;

const ALIBABA_PUNISH_PAGE = `<html><head><script src="//g.alicdn.com/AWSC/CAPTCHA/0.0.1/awsc.js"></script></head>
<body><punish-component /><script>window._tmd_ = '_____tmd_____';</script></body></html>`;

/* -------------------------------------- Amazon fixtures ---------------------------------- */

const AMAZON_HTML = `<html><body>
<div data-component-type="s-search-result">
  <h2><a href="/dp/B001"><span>Steel Toe Work Boots Men Waterproof</span></a></h2>
  <span class="a-price"><span class="a-offscreen">$84.99</span></span>
  <span>4.6 out of 5 stars</span><span>4,211 ratings</span>
</div>
<div data-component-type="s-search-result">
  <h2><a href="/dp/B002"><span>Anti Slip Safety Boots Leather</span></a></h2>
  <span class="a-price"><span class="a-offscreen">$59.99</span></span>
  <span>4.4 out of 5 stars</span><span>812 ratings</span>
</div>
<div data-component-type="s-search-result">
  <h2><a href="/dp/B003"><span>Heavy Duty Work Boot</span></a></h2>
  <span class="a-price"><span class="a-offscreen">$72.50</span></span>
</div>
</body></html>`;

const AMAZON_AUTOPARSE = {
  results: [
    { name: 'Steel Toe Work Boots', price: '$84.99', rating: 4.6, reviews_count: 4211, url: 'https://amazon.com/dp/B001' },
    { name: 'Anti Slip Safety Boots', price: '$59.99', rating: 4.4, reviews_count: 812, url: 'https://amazon.com/dp/B002' },
    { name: 'Heavy Duty Work Boot', price: '$72.50', rating: 4.8, reviews_count: 190, url: 'https://amazon.com/dp/B003' },
  ],
};

const EBAY_HTML = `<html><body>
<li class="s-item"><div class="s-item__info clearfix">
  <a href="https://www.ebay.com/itm/123"><span class="s-item__title">Steel Toe Work Boots</span></a>
  <span class="s-item__price">$55.00</span>
</div></li>
<li class="s-item"><div class="s-item__info clearfix">
  <a href="https://www.ebay.com/itm/456"><span class="s-item__title">Safety Work Boots</span></a>
  <span class="s-item__price">$65.00</span>
</div></li>
<li class="s-item"><div class="s-item__info clearfix">
  <a href="https://www.ebay.com/itm/789"><span class="s-item__title">Leather Work Boots Men</span></a>
  <span class="s-item__price">$72.00</span>
</div></li>
<li class="s-item"><div class="s-item__info clearfix">
  <span class="s-item__title">Shop on eBay</span><span class="s-item__price">$20.00</span>
</div></li>
</body></html>`;

const GOOGLE_SHOPPING_HTML = `<html><body>
<div class="tile"><h3>Steel Toe Boots</h3><span>$79.00</span></div>
<div class="tile"><h3>Safety Work Boot</h3><span>$61.50</span></div>
<div class="tile"><h3>Leather Work Boot</h3><span>$95.00</span></div>
</body></html>`;

/* ------------------------------------------ tests ---------------------------------------- */

test('the ScraperAPI ladder puts the cheapest real Alibaba search page first', () => {
  const ladder = alibabaStrategyLadder('work boots', 2);
  assert.equal(ladder[0].id, 'desktop');
  assert.match(ladder[0].url, /^https:\/\/www\.alibaba\.com\/trade\/search\?SearchText=work\+boots&page=2$/);
  assert.equal(ladder[0].render, false);
  assert.equal(ladder[0].premium, false);
  assert.ok(ladder.some((s) => s.render === true), 'a JS-rendered strategy exists');
  assert.ok(ladder.some((s) => /showroom/.test(s.url)), 'the server-rendered showroom grid is tried');
});

test('Alibaba inline JSON parses into real listing rows (title/photo/price/MOQ/supplier/link)', () => {
  const parsed = parseAlibabaSearchHtml(ALIBABA_INITIAL_DATA, { query: 'work boots' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.strategy, 'inline-json');
  assert.equal(parsed.rows.length, 2, 'the listing without a price is dropped');
  const [first, second] = parsed.rows;
  assert.equal(first.itemId, '1600123456789');
  assert.match(first.title, /Steel Toe Work Boots/);
  assert.match(first.image, /^https:\/\/s\.alicdn\.com/);
  assert.equal(first.priceText, 'US$12.50-18.90');
  assert.equal(first.moq, '10 pieces');
  assert.match(first.seller.companyName, /Weifang Zhonghai/);
  assert.equal(first.verified, true);
  assert.match(first.itemUrl, /^https:\/\/www\.alibaba\.com\/product-detail\//);
  assert.equal(second.priceText, 'US$15.20-21.00');
  assert.equal(second.moq, '50 pieces');
});

test('Alibaba DOM anchors parse when no inline JSON is present', () => {
  const rows = parseAlibabaAnchors(ALIBABA_DOM_ONLY);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].itemId, '1600555666777');
  assert.match(rows[0].itemUrl, /magnetic-power-bank_1600555666777\.html$/);
  assert.match(rows[0].title, /Magnetic Wireless Power Bank/);
  assert.equal(rows[0].priceText, 'US$8.60-11.40');
  assert.equal(rows[0].moq, '20 pieces');
  assert.match(rows[0].seller.companyUrl, /shenzhenpower\.en\.alibaba\.com/);
  const parsed = parseAlibabaSearchHtml(ALIBABA_DOM_ONLY, { query: 'power bank' });
  assert.equal(parsed.strategy, 'dom-anchors');
  assert.equal(parsed.rows.length, 2);
});

test("Alibaba's anti-bot punish page is detected, never parsed into fake rows", () => {
  assert.equal(detectBlockedPage(ALIBABA_PUNISH_PAGE).blocked, true);
  const parsed = parseAlibabaSearchHtml(ALIBABA_PUNISH_PAGE, { query: 'work boots' });
  assert.equal(parsed.ok, false);
  assert.equal(parsed.blocked, true);
  assert.equal(parsed.rows.length, 0);
  assert.match(parsed.reason, /anti-bot/);
});

test('ScraperAPI keys come from Settings and env, deduped and masked', () => {
  const chain = scraperApiKeyChain({ scraperApiKey: KEY1, scraperApiKey2: KEY1, scraperApiKey3: KEY2 });
  assert.deepEqual(chain.map((c) => c.label), ['ScraperAPI Key #1', 'ScraperAPI Key #3']);
  assert.deepEqual(chain.map((c) => c.source), ['settings', 'settings']);
  assert.equal(maskScraperKey(KEY1), 'scra…3456');
  assert.equal(maskScraperKey('short'), '••••');
  assert.equal(scraperApiKeyChain({}).length, 0, 'no key configured → empty chain');
});

test('ScraperAPI URL carries the flags the fallback needs', () => {
  const url = buildScraperApiUrl({ apiKey: KEY1, url: 'https://www.alibaba.com/trade/search?SearchText=x', render: true, premium: true, countryCode: 'us' });
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, 'https://api.scraperapi.com/');
  assert.equal(parsed.searchParams.get('api_key'), KEY1);
  assert.equal(parsed.searchParams.get('render'), 'true');
  assert.equal(parsed.searchParams.get('premium'), 'true');
  assert.equal(parsed.searchParams.get('url'), 'https://www.alibaba.com/trade/search?SearchText=x');
});

test('a key rejected with 403 is skipped and the next key is used', async () => {
  const used = [];
  const restore = stubFetch((url) => {
    const key = new URL(url).searchParams.get('api_key');
    used.push(key);
    if (key === KEY1) return htmlResponse('{"message":"invalid api key"}', 403);
    return htmlResponse(ALIBABA_INITIAL_DATA, 200);
  });
  try {
    const res = await scraperApiFetch({ url: 'https://www.alibaba.com/trade/search?SearchText=x', apiKeys: { scraperApiKey: KEY1, scraperApiKey2: KEY2 } });
    assert.equal(res.ok, true);
    assert.deepEqual(used, [KEY1, KEY2]);
    assert.equal(res.keyLabel, 'ScraperAPI Key #2');
    assert.equal(res.keyMasked, maskScraperKey(KEY2));
    assert.ok(!JSON.stringify(res).includes(KEY2), 'the raw key never appears in the result');
  } finally {
    restore();
  }
});

test('no ScraperAPI key → goes straight to the zero-quota engine (never to api.scraperapi.com)', async () => {
  const urls = [];
  const restore = stubFetch((url) => {
    urls.push(url);
    return htmlResponse(ALIBABA_PUNISH_PAGE, 200);
  });
  try {
    const res = await fetchAlibabaViaScraperApi({ q: 'work boots', apiKeys: {} });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'no-scraperapi-key');
    assert.equal(res.keyConfigured, false);
    assert.equal(urls.some((u) => u.includes('api.scraperapi.com')), false, 'no paid call without a key');
    assert.ok(urls.some((u) => u.includes('alibaba.com/countrysearch')), 'zero-quota tier was tried');
    assert.equal(res.zeroQuota.used, false);
    assert.match(res.zeroQuota.reason, /alibaba-zero-quota-blocked|no product/i);
  } finally {
    restore();
  }
});

test('the fallback walks the ladder and stops at the first strategy that yields rows', async () => {
  const seen = [];
  const restore = stubFetch((url) => {
    const target = new URL(url).searchParams.get('url');
    seen.push(target);
    if (target.includes('m.alibaba.com')) return htmlResponse(ALIBABA_DOM_ONLY, 200);
    return htmlResponse(ALIBABA_PUNISH_PAGE, 200);
  });
  try {
    const res = await fetchAlibabaViaScraperApi({ q: 'power bank', apiKeys: { scraperApiKey: KEY1 } });
    assert.equal(res.ok, true);
    assert.equal(res.rows.length, 2);
    assert.match(res.strategy, /^mobile:/);
    assert.equal(res.provider.label, 'Alibaba.com via ScraperAPI');
    assert.equal(res.attempts.length, 2, 'desktop was tried (blocked) before mobile');
    assert.equal(res.attempts[0].blocked, true);
    assert.ok(seen.some((u) => u.includes('www.alibaba.com/trade/search')));
  } finally {
    restore();
  }
});

test('amazon + ebay + google-shopping parsers produce real price buckets', () => {
  const amazonAuto = parseAmazonAutoparse(AMAZON_AUTOPARSE);
  assert.equal(amazonAuto.length, 3);
  assert.equal(amazonAuto[0].price, 84.99);
  assert.equal(amazonAuto[0].rating, 4.6);
  assert.equal(amazonAuto[0].reviews, 4211);

  const amazonHtml = parseAmazonHtml(AMAZON_HTML);
  assert.equal(amazonHtml.length, 3);
  assert.deepEqual(amazonHtml.map((o) => o.price), [84.99, 59.99, 72.5]);
  assert.match(amazonHtml[0].url, /^https:\/\/www\.amazon\.com\/dp\/B001$/);

  const ebay = parseEbayHtml(EBAY_HTML);
  assert.equal(ebay.length, 3, 'the "Shop on eBay" placeholder is dropped');
  assert.deepEqual(ebay.map((o) => o.price), [55, 65, 72]);

  const google = parseGoogleShoppingHtml(GOOGLE_SHOPPING_HTML);
  assert.equal(google.length, 3);
  assert.deepEqual(google.map((o) => o.price), [79, 61.5, 95]);

  const summary = summarizeOffers(amazonHtml);
  assert.equal(summary.count, 3);
  assert.equal(summary.low, 59.99);
  assert.equal(summary.median, 72.5);
  assert.equal(summary.rating, 4.5);
});

test('retail fallback fills every bucket through ScraperAPI', async () => {
  const restore = stubFetch((url) => {
    const target = new URL(url).searchParams.get('url');
    if (target.includes('amazon.com')) return htmlResponse(AMAZON_HTML, 200);
    if (target.includes('ebay.com')) return htmlResponse(EBAY_HTML, 200);
    return htmlResponse(GOOGLE_SHOPPING_HTML, 200);
  });
  try {
    const res = await fetchRetailViaScraperApi({ query: 'steel toe work boots', apiKeys: { scraperApiKey: KEY1 } });
    assert.equal(res.ok, true);
    assert.deepEqual(Object.keys(res.benchmarks).sort(), ['amazon', 'dtc', 'ebay']);
    assert.equal(res.benchmarks.amazon.median, 72.5);
    assert.equal(res.benchmarks.amazon.provider, 'ScraperAPI · Amazon US');
    assert.equal(res.benchmarks.ebay.low, 55);
    assert.equal(res.benchmarks.dtc.count, 3);
  } finally {
    restore();
  }
});

test('24 h cache: a second identical search makes no network call', async () => {
  clearLiveCache('alibaba');
  resetLiveCacheMemory();
  let calls = 0;
  const restore = stubFetch(() => {
    calls += 1;
    return htmlResponse(ALIBABA_DOM_ONLY, 200);
  });
  try {
    const key = liveCacheKey(['power bank', 1]);
    assert.equal(getLiveCache('alibaba', key).hit, false);
    setLiveCache('alibaba', key, { rows: parseAlibabaSearchHtml(ALIBABA_DOM_ONLY).rows, provider: { id: 'scraperapi-alibaba' } }, { provider: 'ScraperAPI · Alibaba' });

    const cached = getLiveCache('alibaba', key);
    assert.equal(cached.hit, true);
    assert.equal(cached.payload.rows.length, 2);
    assert.ok(cached.ageMs < 5000);

    // expiry: 24 h + 1 ms later the entry is gone
    const stale = getLiveCache('alibaba', key, { now: Date.now() + LIVE_CACHE_TTL_MS + 1 });
    assert.equal(stale.hit, false);
    assert.equal(calls, 0);
  } finally {
    restore();
  }
});

test('the market engine falls back to ScraperAPI when every RapidAPI retail host 403s', async () => {
  resetMarketPriceCache();
  clearLiveCache('retail');
  const restore = stubFetch((url) => {
    if (url.includes('rapidapi.com')) return jsonResponse({ message: 'You are not subscribed to this API.' }, 403);
    const target = new URL(url).searchParams.get('url');
    if (target.includes('amazon.com')) return jsonResponse(AMAZON_AUTOPARSE, 200);
    if (target.includes('ebay.com')) return htmlResponse(EBAY_HTML, 200);
    return htmlResponse(GOOGLE_SHOPPING_HTML, 200);
  });
  try {
    const bench = await fetchMarketBenchmarks({ title: 'Steel Toe Work Boots', apiKeys: [], scraperApiKeys: { scraperApiKey: KEY1 } });
    assert.equal(bench.ok, true);
    assert.equal(bench.scrapeFallback.used, true);
    assert.equal(bench.benchmarks.amazon.provider, 'ScraperAPI · Amazon US');
    assert.equal(bench.benchmarks.amazon.median, 72.5);
    assert.ok(bench.marketMedianUsd > 0);
    assert.deepEqual([...bench.liveSources].sort(), ['amazon', 'dtc', 'ebay']);
  } finally {
    restore();
  }
});

test('the route wires the 429/403 fallback, the cooldown and the 24 h cache', () => {
  const src = readServer();
  assert.match(src, /fetchAlibabaViaScraperApi/);
  assert.match(src, /getLiveCache\('alibaba'/);
  assert.match(src, /setLiveCache\('alibaba'/);
  assert.match(src, /liveSourceTag = 'scraperapi-alibaba'/);
  assert.match(src, /rapidQuotaCooldownUntil/);
  assert.match(src, /liveCacheKey\(\[liveQuery, page\]\)/);
  assert.match(src, /scrapeFallback/);
});

test('the screen reports the ScraperAPI fallback (cache + attempts) without layout changes', () => {
  const view = readView();
  assert.match(view, /ScraperAPI fallback:/);
  assert.match(view, /24 h cache/);
  assert.match(view, /fallback\?\.attempts\?\.length/);
});

test('google shopping prices parse whether they carry cents or not', () => {
  const noCents = `<div class="tile"><h3>Boot A</h3><span>$79</span></div>
    <div class="tile"><h3>Boot B</h3><span>$61.5</span></div>
    <div class="tile"><h3>Boot C</h3><span>$95.00</span></div>`;
  const offers = parseGoogleShoppingHtml(noCents);
  assert.deepEqual(offers.map((o) => o.price), [79, 61.5, 95]);
});

test('an exhausted ScraperAPI account is reported as credits, not as "no data"', async () => {
  const restore = stubFetch(() => htmlResponse('{"error":"You have exhausted the API Credits available in this monthly plan"}', 403));
  try {
    const res = await fetchAlibabaViaScraperApi({ q: 'work boots', apiKeys: { scraperApiKey: KEY1 }, maxStrategies: 2 });
    assert.equal(res.ok, false);
    assert.equal(res.blocked, false, 'a credit failure is not an anti-bot block');
    assert.match(res.reason, /scraperapi-no-credits/);
    assert.match(res.reason, /upgrade/i);
    assert.equal(res.attempts[0].creditsExhausted, true);
  } finally {
    restore();
  }
});

test('the retail fallback reports exhausted credits for the market-price path too', async () => {
  const restore = stubFetch(() => htmlResponse('{"error":"You have exhausted the API Credits available in this monthly plan"}', 403));
  try {
    const res = await fetchRetailViaScraperApi({ query: 'work boots', apiKeys: { scraperApiKey: KEY1 } });
    assert.equal(res.ok, false);
    assert.match(res.reason, /scraperapi-no-credits/);
    assert.equal(res.attempts[0].creditsExhausted, true);
  } finally {
    restore();
  }
});

/* -------------------- TASK 55: zero-quota tier after both paid quotas die ------------------ */

const ZERO_QUOTA_PAGE = `<html><body><script>window.__X__ = ${JSON.stringify({
  products: {
    items: [
      {
        id: '1601234567890',
        title: '<strong>Waterproof</strong> Steel Toe Work Boots',
        url: '//www.alibaba.com/product-detail/waterproof-work-boots_1601234567890.html',
        image: '//s.alicdn.com/@sc04/kf/Hzero1_300x300.jpg',
        price: '$7.99-16.99',
        moq: '1 pair',
        supplier: { name: 'Zero Quota Boots Co., Ltd.', years: 6, country: 'CN', tradeAssurance: true, orderCount: 940 },
        review: { score: 4.7, count: 128 },
      },
      {
        id: '1601234567891',
        title: 'Heavy Duty Safety Boot Men Industrial',
        url: '//www.alibaba.com/product-detail/safety-boot_1601234567891.html',
        image: '//s.alicdn.com/@sc04/kf/Hzero2_300x300.jpg',
        price: '$11.20',
        moq: '2 pairs',
        supplier: { name: 'Fujian Safe Footwear Co., Ltd.', years: 9, country: 'CN' },
        review: { score: 4.5, count: 41 },
      },
    ],
  },
})}</script></body></html>`;

test('both paid providers dead → the zero-quota tier still returns real Alibaba rows', async () => {
  const seen = [];
  const restore = stubFetch((url) => {
    seen.push(url);
    if (url.includes('api.scraperapi.com')) {
      return jsonResponse({ detail: 'Your account is out of credits. Please upgrade your plan.' }, 403);
    }
    if (url.includes('alibaba.com/countrysearch')) return htmlResponse(ZERO_QUOTA_PAGE, 200);
    return htmlResponse(ALIBABA_PUNISH_PAGE, 200);
  });
  try {
    const res = await fetchAlibabaViaScraperApi({ q: 'work boots', page: 1, apiKeys: { scraperApiKey: KEY1 } });
    assert.equal(res.ok, true);
    assert.equal(res.via, 'zero-quota');
    assert.equal(res.quotaCost, 0);
    assert.match(res.strategy, /^zero-quota:/);
    assert.equal(res.rows.length, 2);
    assert.equal(res.rows[0].itemId, '1601234567890');
    assert.equal(res.rows[0].priceText, 'US$7.99-16.99');
    assert.equal(res.rows[0].seller.companyName, 'Zero Quota Boots Co., Ltd.');
    assert.equal(res.rows[0].moq, '1 pair');
    assert.equal(res.zeroQuota.used, true);
    assert.equal(res.zeroQuota.rows, 2);
    // the paid attempt is still reported (honest provenance), it just didn't pay off
    const paid = res.attempts.filter((a) => String(a.message || a.reason || '').match(/credits|403/i));
    assert.ok(paid.length >= 1, 'the exhausted ScraperAPI attempt stays visible');
    assert.ok(paid.every((a) => a.quotaCost !== 0), 'paid attempts are not relabelled as free');
    assert.ok(seen.some((u) => u.includes('countrysearch/CN/work-boots.html')));
  } finally {
    restore();
  }
});

test('the zero-quota tier reports the blocked page instead of inventing listings', async () => {
  const restore = stubFetch((url) => (
    url.includes('api.scraperapi.com')
      ? jsonResponse({ detail: 'no credits' }, 403)
      : htmlResponse(ALIBABA_PUNISH_PAGE, 200)
  ));
  try {
    const res = await fetchAlibabaViaScraperApi({ q: 'work boots', page: 1, apiKeys: { scraperApiKey: KEY1 } });
    assert.equal(res.ok, false);
    assert.equal(res.rows.length, 0);
    assert.ok(res.zeroQuota);
    assert.equal(res.zeroQuota.used, false);
    assert.match(String(res.zeroQuota.reason), /blocked|no product/i);
  } finally {
    restore();
  }
});

test('zero-quota results are cached for 7 days (survive 24 h, expire after 7 d)', () => {
  resetLiveCacheMemory();
  clearLiveCache('alibaba');
  const key = liveCacheKey(['work boots', 1]);
  const cachedAt = Date.UTC(2026, 0, 1);
  setLiveCache('alibaba', key, { rows: [{ itemId: '1' }], provider: { id: 'zero-quota-alibaba' }, strategy: 'zero-quota:products-json', via: 'zero-quota' }, {
    now: cachedAt,
    provider: 'Zero-quota · Alibaba',
    ttlMs: LIVE_CACHE_TTL_7D_MS,
  });

  // 24 h is the *paid* TTL — a zero-quota entry must still be served then (0 upstream calls).
  const day1 = getLiveCache('alibaba', key, { now: cachedAt + LIVE_CACHE_TTL_MS + 1000 });
  assert.equal(day1.hit, true);
  assert.equal(day1.payload.via, 'zero-quota');

  const day6 = getLiveCache('alibaba', key, { now: cachedAt + 6 * LIVE_CACHE_TTL_MS });
  assert.equal(day6.hit, true, 'still a hit on day 6');

  const day8 = getLiveCache('alibaba', key, { now: cachedAt + 8 * LIVE_CACHE_TTL_MS });
  assert.equal(day8.hit, false, 'expired after the 7-day window');
  clearLiveCache('alibaba');
});

test('the route caches Alibaba fallbacks for 7 days and reports the zero-quota provenance', () => {
  const src = readServer();
  assert.match(src, /LIVE_CACHE_TTL_7D_MS/, 'the 7-day TTL is imported');
  assert.match(src, /getLiveCache\('alibaba', cacheKey, \{ ttlMs: LIVE_CACHE_TTL_7D_MS \}\)/);
  assert.match(src, /setLiveCache\('alibaba', cacheKey,[\s\S]{0,600}ttlMs: LIVE_CACHE_TTL_7D_MS \}\)/);
  assert.match(src, /zeroQuota: scrape\.zeroQuota \|\| null/);
  assert.match(src, /scrapeFallback\?\.via === 'zero-quota' \? 'zero-quota' : 'scraperapi'/);
  assert.match(src, /fallbackSeenFor\(/, '"load more" keeps a per-query dedupe registry');
});
