/**
 * TASK 47 — ALIBABA LIVE SEARCH: STRICT UNIQUE IMAGES, 36 PER PAGE, SUB FILTERS
 * ------------------------------------------------------------------------------------------
 * Proves:
 *   (a) the expanded catalogue is 1,000+ items and EVERY item owns a different image URL
 *   (b) page after page returns 36 cards with zero repeated photos, and every photo file exists
 *   (c) Men's / Women's / Kids' / Luxury / Sports / Low MOQ sub-filters behave
 *   (d) searched keywords route to the right vertical and keep the full economics on each card
 *   (e) the /api/alibaba-search route is registered and nothing existing was removed
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import {
  searchAlibabaProducts,
  searchAlibabaProductsLive,
  fetchLiveAlibabaProducts,
  ALIBABA_SEARCH_META,
  ALIBABA_SUBFILTERS,
} from '../server/engines/alibabaSearchEngine.js';

const PAGE = 36;
const publicPath = (url) => new URL(`../public${url}`, import.meta.url);
const imagesOf = (payload) => payload.items.map((i) => i.image);

test('TASK 47: the expanded catalogue carries 1,000+ listings with a unique photo on every one', () => {
  assert.ok(ALIBABA_SEARCH_META.catalogueItems >= 1000, `catalogue is ${ALIBABA_SEARCH_META.catalogueItems}`);
  assert.equal(ALIBABA_SEARCH_META.duplicates, 0, 'no duplicated image anywhere in the catalogue');
  assert.equal(ALIBABA_SEARCH_META.uniqueImages, ALIBABA_SEARCH_META.catalogueItems, 'images === items');

  const all = searchAlibabaProducts({ pageSize: 120, page: 1 });
  assert.equal(all.imageAudit.catalogueDuplicateImages, 0);
  assert.ok(all.imageAudit.poolSize >= 1000, `image pool ${all.imageAudit.poolSize}`);
});

test('TASK 47: every page shows 36 cards and no photo ever repeats across pages', () => {
  const seen = new Set();
  for (const page of [1, 2, 3, 4, 5]) {
    const payload = searchAlibabaProducts({ q: 'shoes', page, pageSize: PAGE });
    assert.equal(payload.items.length, PAGE, `page ${page} must have ${PAGE} cards`);
    assert.equal(payload.imageAudit.duplicateImagesOnPage, 0, `page ${page} has duplicate photos`);
    for (const image of imagesOf(payload)) {
      assert.ok(!seen.has(image), `photo ${image} repeated on page ${page}`);
      seen.add(image);
    }
  }
  assert.equal(seen.size, PAGE * 5, '180 different photos across five pages');
});

test('TASK 47: every image URL points at a real file on disk', () => {
  const payload = searchAlibabaProducts({ pageSize: 120, page: 1 });
  for (const item of payload.items) {
    assert.match(item.image, /^\/images\/(alibaba|alibaba-u)\//, `${item.image} must be a local studio photo`);
    assert.ok(existsSync(publicPath(item.image)), `missing file for ${item.image}`);
  }
});

test('TASK 47: sub filters split the catalogue into Men / Women / Kids / Luxury / Sports / Low MOQ', () => {
  assert.deepEqual(
    ALIBABA_SUBFILTERS.map((f) => f.key),
    ['all', 'men', 'women', 'kids', 'luxury', 'sports', 'lowmoq']
  );
  const counts = {};
  for (const { key } of ALIBABA_SUBFILTERS) {
    const payload = searchAlibabaProducts({ q: 'shoes', sub: key, pageSize: PAGE });
    counts[key] = payload.total;
    assert.ok(payload.total >= 12, `${key} returned ${payload.total}`);
    assert.equal(payload.sub, key === 'all' ? 'all' : key);
    assert.equal(payload.imageAudit.duplicateImagesOnPage, 0, `${key} has duplicate photos`);
    if (key === 'men') assert.ok(payload.items.every((i) => /men'?s/i.test(i.title) || i.audience === 'Men'));
    if (key === 'women') assert.ok(payload.items.every((i) => /women'?s/i.test(i.title) || i.audience === 'Women'));
    if (key === 'kids') assert.ok(payload.items.every((i) => /kids?|baby|toddler/i.test(i.title) || ['Kids', 'Baby'].includes(i.audience)));
    if (key === 'lowmoq') assert.ok(payload.items.every((i) => Number(i.moq) <= 10));
  }
  assert.ok(counts.all > counts.men, 'filters actually narrow the list');
  assert.ok(counts.women >= 36 && counts.men >= 36 && counts.kids >= 12, JSON.stringify(counts));
});

test('TASK 47: keyword searches land in the right vertical with footwear / baby / watch photography', () => {
  const cases = [
    ['shoes', 'footwear', /footwear-/],
    ['heels', 'footwear', /footwear-heels/],
    ['sneakers', 'footwear', /footwear-(sneakers|running|trainers|canvas|kids)/],
    ['baby', 'baby_maternity', /baby-/],
    ['watches', 'watches_jewelry', /watches-smartwatch|jewelry-/],
    ['bags', 'bags_travel', /bags-|travel-luggage/],
    ['electronics', 'electronics', /electronics-|watches-smartwatch/],
  ];
  for (const [q, category, photo] of cases) {
    const payload = searchAlibabaProducts({ q, pageSize: PAGE });
    assert.equal(payload.detectedCategory, category, `${q} → ${payload.detectedCategory}`);
    assert.ok(payload.items.length >= 15, `${q} returned only ${payload.items.length}`);
    assert.ok(
      payload.items.every((i) => photo.test(i.image)),
      `${q} must only show ${category} photos`
    );
    assert.equal(payload.imageAudit.duplicateImagesOnPage, 0);
  }
});

test('TASK 47: every card keeps tiers, MOQ, DDP, demand, profit and the Calculate Profit payload', () => {
  const payload = searchAlibabaProducts({ q: 'shoes', pageSize: PAGE });
  for (const item of payload.items) {
    assert.equal(item.tiers.length, 3, 'three wholesale bands');
    assert.ok(item.moq > 0);
    assert.ok(Number(item.ddpShippingUsd) > 0);
    assert.ok(Number(item.demand.monthlyUnits) > 0, 'estimated monthly market sales');
    assert.ok(Number(item.demand.monthlyRevenueUsd) > 0, 'monthly revenue');
    assert.ok(item.profit.netProfitPerUnitUsd !== null, 'net profit / unit');
    assert.ok(item.profit.marginPct !== null, 'margin %');
    assert.equal(item.supplier.goldSupplier, true, 'verified gold supplier');
    assert.equal(item.supplier.tradeAssurance, true);
    assert.equal(item.supplierQuality.verified, true);
    assert.match(item.alibabaUrl, /^https:\/\/www\.alibaba\.com\/trade\/search\?SearchText=/);
  }
});

test('TASK 47: Load More pages keep flowing (hasMore + totals)', () => {
  const first = searchAlibabaProducts({ q: 'shoes', page: 1, pageSize: PAGE });
  assert.equal(first.hasMore, true);
  assert.ok(first.pages >= 5, `only ${first.pages} pages`);
  const last = searchAlibabaProducts({ q: 'shoes', page: first.pages, pageSize: PAGE });
  assert.equal(last.hasMore, false);
  assert.ok(last.items.length > 0);
});

test('TASK 47: live Alibaba attempt is real, memoised and degrades to the catalogue', async () => {
  const live = await fetchLiveAlibabaProducts('shoes', { timeoutMs: 2500 });
  assert.ok(Array.isArray(live), 'live attempt returns an array');
  const payload = await searchAlibabaProductsLive({ q: 'shoes', pageSize: PAGE });
  assert.equal(payload.ok, true);
  assert.equal(payload.items.length, PAGE);
  assert.ok(payload.liveAlibaba && 'reason' in payload.liveAlibaba, 'live status is reported, never faked');
  assert.equal(payload.liveAlibaba.ok, live.length > 0, 'status matches what was actually fetched');
});

test('TASK 47: /api/alibaba-search is registered and the view is wired to it', () => {
  const server = readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  assert.match(server, /app\.get\('\/api\/alibaba-search'/);
  assert.match(server, /searchAlibabaProductsLive\(/);

  const view = readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');
  assert.match(view, /\/api\/alibaba-search\?/);
  assert.match(view, /const PAGE_SIZE = 36;/);
  assert.match(view, /Load More Products \(\+\$\{PAGE_SIZE\}\)/);
  assert.match(view, /data-alibaba-sub=/);
  assert.match(view, /data-alibaba-sub-rail="true"/);
  assert.match(view, /data-alibaba-image-audit="true"/);
  // unique image guard on the client too
  assert.match(view, /const seen = new Set\(prev\.map\(\(i\) => i\.image\)\)/);
});

test('TASK 47 PRESERVATION: every existing module and the Alibaba card contract are intact', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  for (const label of [
    'Dashboard', 'Amazon FBA', 'Shopify Live', 'Etsy Research', 'TikTok Shop', 'eBay Live',
    'Alibaba Sourcing', 'Black Box Finder', 'AI Hunter', 'Xray Market Scan', 'Calculator',
  ]) {
    assert.ok(app.includes(label), `${label} must still be present`);
  }
  const view = readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');
  for (const attr of [
    'data-alibaba-view="true"',
    'data-alibaba-grid="true"',
    'data-alibaba-product-card="true"',
    'data-alibaba-search="true"',
    'data-alibaba-pill-rail="true"',
    'data-alibaba-category-select="true"',
    'data-alibaba-profit-button="true"',
    'data-alibaba-link="true"',
    'Search Live on Alibaba.com',
    'Calculate Profit',
  ]) {
    assert.ok(view.includes(attr), `${attr} must be preserved`);
  }
});
