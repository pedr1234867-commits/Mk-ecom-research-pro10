/**
 * Task 55 — zero-quota Alibaba engine (no API key, no quota).
 * Fixtures mirror the real shape of https://www.alibaba.com/countrysearch/<CC>/<slug>.html
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  alibabaSlug,
  zeroQuotaAlibabaUrls,
  ZERO_QUOTA_COUNTRIES,
  zeroQuotaCountryForPage,
  detectAlibabaBlockedPage,
  extractJsonArrayAt,
  extractAlibabaProductItems,
  extractAlibabaJsonLdProducts,
  zeroQuotaRowFromItem,
  parseAlibabaZeroQuotaHtml,
  fetchAlibabaZeroQuota,
  ZERO_QUOTA_PROVIDER,
} from '../server/engines/zeroQuotaAlibaba.js';

const item = (over = {}) => ({
  id: '1601234567890',
  title: '<strong>Waterproof</strong> Work Boots Steel Toe',
  url: '//www.alibaba.com/product-detail/waterproof-work-boots_1601234567890.html',
  image: '//s.alicdn.com/@sc04/kf/Habc123_300x300.jpg',
  price: '$7.99-16.99',
  promotionPrice: null,
  moq: '1 pair',
  supplier: {
    name: 'Shenzhen Boot Factory Co., Ltd.',
    years: 7,
    country: 'CN',
    href: '//boots.en.alibaba.com',
    tradeAssurance: true,
    orderCount: 1240,
    salesText: '1,240 sold',
    displayStarLevel: 4,
  },
  review: { score: 4.8, count: 96 },
  ...over,
});

const pageHtml = (items) =>
  `<html><body><script>window.__INIT__={"products":{"items":[${items
    .map((i) => JSON.stringify(i))
    .join(',')}]},"other":1};</script></body></html>`;

test('alibabaSlug builds a safe SEO slug', () => {
  assert.equal(alibabaSlug('Work Boots'), 'work-boots');
  assert.equal(alibabaSlug('  LED   desk lamp!  '), 'led-desk-lamp');
  assert.equal(alibabaSlug('men’s & women’s shoes'), 'men-s-women-s-shoes');
  assert.equal(alibabaSlug(''), '');
});

test('country grid rotates with the page number so "load more" returns new products', () => {
  assert.deepEqual(ZERO_QUOTA_COUNTRIES, ['CN', 'US', 'IN', 'PK', 'VN', 'TR']);
  assert.equal(zeroQuotaCountryForPage(1), 'CN');
  assert.equal(zeroQuotaCountryForPage(2), 'US');
  assert.equal(zeroQuotaCountryForPage(3), 'IN');
  // wraps around instead of returning nothing
  assert.equal(zeroQuotaCountryForPage(ZERO_QUOTA_COUNTRIES.length + 1), 'CN');
  assert.equal(zeroQuotaCountryForPage(0), 'CN');
});

test('URL ladder starts on the country grid and never needs a key', () => {
  const urls = zeroQuotaAlibabaUrls('work boots', 2);
  assert.ok(urls.length >= 1);
  assert.equal(urls[0], 'https://www.alibaba.com/countrysearch/US/work-boots.html');
  for (const url of urls) {
    assert.match(url, /^https:\/\/www\.alibaba\.com\//);
    assert.doesNotMatch(url, /api\.scraperapi\.com|rapidapi/);
  }
});

test('detectAlibabaBlockedPage spots the anti-bot punish page and passes real pages', () => {
  assert.equal(detectAlibabaBlockedPage(pageHtml([item()])).blocked, false);
  const punish = '<html><body><div id="punish-component">slidecaptcha _____tmd_____</div></body></html>';
  const res = detectAlibabaBlockedPage(punish);
  assert.equal(res.blocked, true);
  assert.ok(res.marker);
});

test('extractJsonArrayAt returns a balanced array even with nested objects and strings', () => {
  const text = 'x"items":[{"a":{"b":[1,2,{"c":"]"}]},"d":"a ]string"}],"after":true';
  const raw = extractJsonArrayAt(text, 8);
  assert.ok(raw);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].a.b[2].c, ']');
  assert.equal(parsed[0].d, 'a ]string');
  assert.equal(extractJsonArrayAt('no array here', 0), null);
});

test('extractAlibabaProductItems reads the products.items payload', () => {
  const items = extractAlibabaProductItems(pageHtml([item(), item({ id: '1609999999999', image: '//s.alicdn.com/@sc04/kf/Hdef_300x300.png' })]));
  assert.equal(items.length, 2);
  assert.equal(items[0].moq, '1 pair');
  assert.equal(extractAlibabaProductItems('<html></html>').length, 0);
});

test('JSON-LD ItemList mirror is parsed as a fallback source', () => {
  const ld = {
    '@type': 'ItemList',
    itemListElement: [
      {
        item: {
          name: 'Steel Toe Work Boot',
          url: 'https://www.alibaba.com/product-detail/x_1601111111111.html',
          image: 'https://s.alicdn.com/@sc04/kf/Hld_300x300.jpg',
          offers: { price: '12.50' },
          brand: { name: 'Boot Factory' },
          aggregateRating: { ratingValue: '4.7', reviewCount: '18' },
        },
      },
    ],
  };
  const html = `<script type="application/ld+json">${JSON.stringify(ld)}</script>`;
  const rows = extractAlibabaJsonLdProducts(html);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, '1601111111111');
});

test('zeroQuotaRowFromItem maps real fields, HD image, price range, MOQ and supplier', () => {
  const row = zeroQuotaRowFromItem(item());
  assert.equal(row.itemId, '1601234567890');
  assert.equal(row.title, 'Waterproof Work Boots Steel Toe'); // <strong> stripped
  assert.equal(row.image, 'https://s.alicdn.com/@sc04/kf/Habc123.jpg'); // _300x300 dropped
  assert.equal(row.priceText, 'US$7.99-16.99');
  assert.equal(row.moq, '1 pair');
  assert.equal(row.itemUrl, 'https://www.alibaba.com/product-detail/waterproof-work-boots_1601234567890.html');
  assert.equal(row.seller.companyName, 'Shenzhen Boot Factory Co., Ltd.');
  assert.equal(row.seller.years, 7);
  assert.equal(row.seller.rating, 4.8);
  assert.equal(row.tradeAssurance, true);
  assert.equal(row.soldUnits, 1240);
});

test('zeroQuotaRowFromItem marks missing prices instead of inventing one', () => {
  const row = zeroQuotaRowFromItem(item({ price: null, promotionPrice: null }));
  assert.equal(row, null, 'a listing with no price is dropped, never guessed');
  const single = zeroQuotaRowFromItem(item({ price: '$8.65' }));
  assert.equal(single.priceText, 'US$8.65');
});

test('zeroQuotaRowFromItem rejects rows without an image, title or id', () => {
  assert.equal(zeroQuotaRowFromItem(item({ image: null })), null);
  assert.equal(zeroQuotaRowFromItem(item({ title: '   ' })), null);
  assert.equal(zeroQuotaRowFromItem(item({ id: '', url: '' })), null);
  assert.equal(zeroQuotaRowFromItem(null), null);
});

test('parseAlibabaZeroQuotaHtml dedupes by listing id and keeps distinct listings on a shared photo', () => {
  const sharedPhoto = '//s.alicdn.com/@sc04/kf/Hsame_300x300.jpg';
  const rows = [
    item({ id: '111', image: sharedPhoto }),
    item({ id: '111', image: sharedPhoto }), // same listing twice
    item({ id: '222', image: sharedPhoto, title: 'Different Boot Model' }), // same photo, other product
  ];
  const out = parseAlibabaZeroQuotaHtml(pageHtml(rows));
  assert.equal(out.ok, true);
  assert.equal(out.strategy, 'products-json');
  assert.equal(out.rows.length, 2);
  assert.deepEqual(out.rows.map((r) => r.itemId), ['111', '222']);
});

test('parseAlibabaZeroQuotaHtml reports the blocked page honestly', () => {
  const out = parseAlibabaZeroQuotaHtml('<html><body>_____tmd_____ nocaptcha</body></html>');
  assert.equal(out.ok, false);
  assert.equal(out.blocked, true);
  assert.equal(out.rows.length, 0);
  assert.match(out.reason, /anti-bot/);
});

test('parseAlibabaZeroQuotaHtml reports an empty payload honestly', () => {
  const out = parseAlibabaZeroQuotaHtml('<html><body>nothing useful</body></html>');
  assert.equal(out.ok, false);
  assert.equal(out.rows.length, 0);
  assert.equal(out.blocked, false);
  assert.match(out.reason, /no product payload/);
});

test('fetchAlibabaZeroQuota returns real rows with quotaCost 0 and a via tag', async () => {
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push({ url, ua: opts?.headers?.['user-agent'] || opts?.headers?.['User-Agent'] });
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => pageHtml([item(), item({ id: '1602222222222', image: '//s.alicdn.com/@sc04/kf/Hb_300x300.jpg' })]),
    };
  };
  const res = await fetchAlibabaZeroQuota({ q: 'work boots', page: 1, fetchImpl, maxUrls: 1 });
  assert.equal(res.ok, true);
  assert.equal(res.via, 'zero-quota');
  assert.equal(res.quotaCost, 0);
  assert.equal(res.strategy, 'products-json');
  assert.equal(res.rows.length, 2);
  assert.equal(res.provider.id, ZERO_QUOTA_PROVIDER.id);
  assert.equal(res.attempts[0].quotaCost, 0);
  assert.equal(seen.length, 1);
  assert.match(seen[0].url, /countrysearch\/CN\/work-boots\.html/);
  assert.match(String(seen[0].ua), /Mozilla\/5\.0 .*Chrome\//);
});

test('fetchAlibabaZeroQuota paginates via the country grid, not ?page=', async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => pageHtml([item()]) };
  };
  await fetchAlibabaZeroQuota({ q: 'work boots', page: 2, fetchImpl, maxUrls: 1 });
  assert.match(urls[0], /countrysearch\/US\/work-boots\.html/);
  assert.doesNotMatch(urls[0], /[?&]page=/);
});

test('fetchAlibabaZeroQuota refuses to fabricate when every URL is blocked', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    text: async () => '<html><body>punish-component _____tmd_____</body></html>',
  });
  const res = await fetchAlibabaZeroQuota({ q: 'work boots', fetchImpl, maxUrls: 2 });
  assert.equal(res.ok, false);
  assert.equal(res.rows.length, 0);
  assert.equal(res.blocked, true);
  assert.match(res.reason, /alibaba-zero-quota-blocked/);
  assert.equal(res.attempts.length, 2);
  assert.ok(res.attempts.every((a) => a.quotaCost === 0));
});

test('fetchAlibabaZeroQuota survives a network error and reports it', async () => {
  const fetchImpl = async () => {
    throw new Error('ENOTFOUND www.alibaba.com');
  };
  const res = await fetchAlibabaZeroQuota({ q: 'work boots', fetchImpl, maxUrls: 1 });
  assert.equal(res.ok, false);
  assert.equal(res.rows.length, 0);
  assert.match(String(res.reason), /zero-quota|ENOTFOUND/);
});

test('fetchAlibabaZeroQuota with an empty query makes no request', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => pageHtml([item()]) };
  };
  const res = await fetchAlibabaZeroQuota({ q: '   ', fetchImpl });
  assert.equal(res.ok, false);
  assert.equal(calls, 0);
});

test('hdImage strips the size suffix without duplicating the extension', () => {
  const withExt = zeroQuotaRowFromItem(item({ image: '//s.alicdn.com/@sc04/kf/Habc.png_300x300.png' }));
  assert.equal(withExt.image, 'https://s.alicdn.com/@sc04/kf/Habc.png');
  const noExt = zeroQuotaRowFromItem(item({ image: '//s.alicdn.com/@sc04/kf/Habc_220x220.jpg' }));
  assert.equal(noExt.image, 'https://s.alicdn.com/@sc04/kf/Habc.jpg');
  const plain = zeroQuotaRowFromItem(item({ image: '//s.alicdn.com/@sc04/kf/Habc.webp' }));
  assert.equal(plain.image, 'https://s.alicdn.com/@sc04/kf/Habc.webp');
});
