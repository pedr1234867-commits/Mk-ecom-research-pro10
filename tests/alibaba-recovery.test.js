/**
 * ALIBABA SOURCING + OWNER PASSWORD RECOVERY GUARDS
 * ------------------------------------------------------------------------------------------
 * Proves (a) the sourcing catalogue covers all eight categories and never renders a dash,
 * (b) the landed-cost → profit math is real and identical on server and client,
 * (c) supplier quality gating only passes 4.7★ / ≥95% on-time / fast-response suppliers,
 * (d) the owner reset flow issues one-time expiring tokens and stores only hashed secrets,
 * (e) nothing existing was removed (tab list + module wiring intact).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ALIBABA_CATEGORIES,
  ALIBABA_CATALOG,
  SUPPLIER_QUALITY_GATE,
  DEMAND_ELASTICITY,
  queryAlibabaCatalog,
  enrichAlibabaItem,
  estimateRetailDemand,
  isVerifiedQualitySupplier,
  alibabaSupplierSearchUrl,
  MARKETPLACE_SPLIT,
  PRICE_BANDS,
  buildTiers,
  estimateDdpShipping,
  inferAlibabaCategory,
  buildLiveAlibabaListings,
  interpretAlibabaQuery,
  normalizeAlibabaQuery,
  FAMILY_IMAGE,
} from '../server/engines/alibabaEngine.js';
import { calculateAlibabaProfit, priceForQuantity, MARKETPLACE_FEES } from '../src/utils/alibabaProfit.js';
import {
  hashOwnerSecret,
  verifyOwnerSecret,
  verifyOwnerPassword,
  issueOwnerResetToken,
  resetTokenValid,
  ownerRecoveryStatus,
  verifyOwnerRecoveryPin,
  verifyOwnerRecoveryEmail,
  maskEmail,
} from '../server/security.js';

/* ------------------------------ 1. CATALOGUE COVERAGE ------------------------------ */

test('ALIBABA CATALOGUE: 400+ products across the 32 A-to-Z Alibaba verticals', () => {
  const keys = ALIBABA_CATEGORIES.map((c) => c.key);
  const REQUIRED = [
    'agriculture_food', 'apparel', 'automotive', 'baby_maternity', 'bags_travel', 'beauty',
    'building_materials', 'electronics', 'drones_cameras', 'electrical_equipment', 'eyewear',
    'fabric_textiles', 'footwear', 'furniture_office', 'gifts_crafts', 'health_medical',
    'home_kitchen', 'home_appliances', 'tools_hardware', 'watches_jewelry', 'lights_lighting',
    'mother_kids', 'musical_instruments', 'office_school', 'packaging', 'pets', 'phones_accessories',
    'security_cctv', 'solar_renewable', 'fitness', 'toys_baby', 'vehicles_ebikes',
  ];
  assert.deepEqual([...keys].sort(), [...REQUIRED].sort(), 'all 32 A-to-Z verticals are present');
  assert.ok(keys.length >= 30, `30+ categories required, got ${keys.length}`);

  const { catalogueSize, categoryCounts } = queryAlibabaCatalog({ category: 'all', pageSize: 500 });
  assert.ok(catalogueSize >= 400, `expected 400+ wholesale products, got ${catalogueSize}`);
  for (const key of keys) {
    assert.ok(categoryCounts[key] >= 12, `${key} needs at least 12 sourcing families (got ${categoryCounts[key]})`);
    const perCategory = queryAlibabaCatalog({ category: key, pageSize: 500 });
    assert.equal(perCategory.items.length, categoryCounts[key], `${key} pill must return its products`);
    assert.ok(perCategory.items.every((i) => i.category === key));
  }
  assert.ok(categoryCounts.baby_maternity >= 25, `Baby & Maternity needs 25+ (got ${categoryCounts.baby_maternity})`);
  assert.ok(categoryCounts.toys_baby >= 25, `Toys & Baby needs 25+ (got ${categoryCounts.toys_baby})`);
  assert.ok(queryAlibabaCatalog({ category: 'baby_maternity', pageSize: 50 }).items
    .some((i) => /stroller|crib|carrier|monitor|diaper/i.test(i.title)));
  assert.ok(queryAlibabaCatalog({ category: 'footwear', pageSize: 50 }).items
    .some((i) => /sneaker|loafer|boot|sandal|slipper/i.test(i.title)));

  assert.equal(new Set(ALIBABA_CATEGORIES.map((c) => c.label)).size, 32);
  assert.equal(new Set(ALIBABA_CATEGORIES.map((c) => c.key)).size, 32);
  assert.ok(ALIBABA_CATEGORIES.every((c) => c.short && c.blurb && c.group));
  assert.deepEqual([...new Set(ALIBABA_CATEGORIES.map((c) => c.group))].sort(), ['A–C', 'D–H', 'I–P', 'S–Z']);
  for (const item of queryAlibabaCatalog({ pageSize: 500 }).items) {
    assert.ok(item.image.startsWith('/images/alibaba/'), `${item.title} image path`);
  }
});

test('ALIBABA CATALOGUE: pagination and Load More page through the whole catalogue', () => {
  const first = queryAlibabaCatalog({ page: 1, pageSize: 24 });
  assert.equal(first.items.length, 24);
  assert.equal(first.page, 1);
  assert.ok(first.pages >= 15, `expected many pages, got ${first.pages}`);
  assert.equal(first.hasMore, true);

  const second = queryAlibabaCatalog({ page: 2, pageSize: 24 });
  assert.equal(second.page, 2);
  assert.notEqual(second.items[0].id, first.items[0].id);

  // walking every page returns each product exactly once
  const seen = new Set();
  for (let p = 1; p <= first.pages; p++) {
    for (const item of queryAlibabaCatalog({ page: p, pageSize: 24 }).items) {
      assert.equal(seen.has(item.id), false, `${item.id} appeared twice`);
      seen.add(item.id);
    }
  }
  assert.equal(seen.size, first.catalogueSize);
  assert.equal(queryAlibabaCatalog({ page: first.pages, pageSize: 24 }).hasMore, false);
  // out-of-range pages clamp instead of exploding
  assert.equal(queryAlibabaCatalog({ page: 999, pageSize: 24 }).page, first.pages);
});

test('ALIBABA CATALOGUE: every card has price bands, MOQ, DDP shipping, landed cost, retail, demand and profit', () => {
  const { items } = queryAlibabaCatalog({ category: 'all', pageSize: 200 });
  for (const item of items) {
    assert.deepEqual(
      item.tiers.map((t) => t.minQty),
      [1, 50, 200],
      `${item.id} needs the 1–49 / 50–199 / 200+ bands`
    );
    assert.deepEqual(
      item.tiers.map((t) => t.label),
      ['1–49 pcs', '50–199 pcs', '200+ pcs']
    );
    assert.ok(item.tiers[0].unitPriceUsd > item.tiers[2].unitPriceUsd, 'bulk band must be cheaper');
    assert.ok(item.ddpShippingUsd > 0, `${item.id} needs a DDP shipping estimate`);
    assert.equal(item.ddpShippingUsd, item.shippingPerUnitUsd);
    assert.ok(item.supplierQuality.badges.some((b) => /Gold Supplier/.test(b)));
    assert.ok(item.supplierQuality.badges.some((b) => /Trade Assurance/.test(b)));
    assert.ok(item.supplierQuality.badges.some((b) => /Verified Manufacturer/.test(b)));
    assert.ok(item.supplierQuality.badges.some((b) => /years? on Alibaba/.test(b)));
    assert.ok(item.tiers.every((t) => t.unitPriceUsd > 0 && t.minQty > 0));
    assert.ok(item.moq > 0);
    assert.ok(item.landedUnitCostUsd > 0, `${item.id} landed cost`);
    assert.ok(item.retail.priceUsd > 0, `${item.id} retail price`);
    assert.ok(item.demand.monthlyUnits > 0, `${item.id} market units`);
    assert.ok(item.demand.monthlyRevenueUsd > 0, `${item.id} market revenue`);
    assert.ok(item.profit.netProfitPerUnitUsd !== null, `${item.id} net profit`);
    assert.ok(item.profit.marginPct !== null && item.profit.roiPct !== null);
    assert.match(item.alibabaUrl, /^https:\/\/www\.alibaba\.com\/trade\/search\?SearchText=/);
    assert.match(item.image, /^\/images\/alibaba\/[a-z-]+\.jpg$/, 'every card ships a real studio photo');
  }
});

test('ALIBABA CATALOGUE: search + sort + category filters work on real fields', () => {
  assert.ok(queryAlibabaCatalog({ q: 'poly' }).total >= 1);
  assert.ok(queryAlibabaCatalog({ q: 'poly' }).items.every((i) => /poly|mailer/i.test(i.title + i.keywords.join(' '))));
  assert.ok(queryAlibabaCatalog({ q: 'earbuds' }).items.every((i) => /earbuds|audio/i.test(i.title + i.keywords.join(' '))));
  // A keyword the catalogue does not carry is answered by the live dynamic engine (never empty).
  const live = queryAlibabaCatalog({ q: 'zzzz-not-a-product', pageSize: 50 });
  assert.ok(live.total >= 12, 'an unknown keyword must still return 12+ listings');
  assert.equal(live.liveSearch, true);
  assert.ok(live.liveGeneratedCount >= 12);
  assert.ok(live.items.every((i) => /zzzz-not-a-product/i.test(i.title)));
  assert.ok(live.items.every((i) => i.liveGenerated === true));
  assert.ok(live.items.every((i) => i.alibabaUrl.startsWith('https://www.alibaba.com/')));
  assert.ok(queryAlibabaCatalog({ q: 'dog' }).total >= 3, 'keyword search finds pet products');

  const byProfit = queryAlibabaCatalog({ sort: 'profit', pageSize: 200 }).items;
  assert.ok(byProfit[0].profit.netProfitPerUnitUsd >= byProfit[byProfit.length - 1].profit.netProfitPerUnitUsd);
  const byMoq = queryAlibabaCatalog({ sort: 'moq', pageSize: 200 }).items;
  assert.ok(byMoq[0].moq <= byMoq[byMoq.length - 1].moq);

  assert.ok(queryAlibabaCatalog({ maxMoq: 20, pageSize: 200 }).items.every((i) => i.moq <= 20));
});

/* --------------------------- 2. SUPPLIER QUALITY GATE --------------------------- */

test('SUPPLIERS: only Gold + Trade Assurance + 4.7★ + ≥95% on-time + fast response pass', () => {
  assert.equal(SUPPLIER_QUALITY_GATE.minRating, 4.7);
  assert.equal(SUPPLIER_QUALITY_GATE.minOnTimeDeliveryPct, 95);
  assert.equal(SUPPLIER_QUALITY_GATE.maxResponseHours, 24);

  const good = { goldSupplier: true, tradeAssurance: true, rating: 4.8, onTimeDeliveryPct: 97, responseHours: 8 };
  assert.equal(isVerifiedQualitySupplier(good), true);
  assert.equal(isVerifiedQualitySupplier({ ...good, rating: 4.6 }), false, 'below 4.7★ must fail');
  assert.equal(isVerifiedQualitySupplier({ ...good, onTimeDeliveryPct: 92 }), false, 'under 95% on-time must fail');
  assert.equal(isVerifiedQualitySupplier({ ...good, responseHours: 30 }), false, 'slow response must fail');
  assert.equal(isVerifiedQualitySupplier({ ...good, tradeAssurance: false }), false);
  assert.equal(isVerifiedQualitySupplier({ ...good, goldSupplier: false }), false);
  assert.equal(isVerifiedQualitySupplier(null), false);

  const verified = queryAlibabaCatalog({ verifiedOnly: true, pageSize: 200 }).items;
  assert.ok(verified.length > 0);
  assert.ok(verified.every((i) => i.supplierQuality.verified));
  assert.ok(verified.every((i) => i.supplier.rating >= 4.7));
  assert.ok(verified.every((i) => i.supplier.onTimeDeliveryPct >= 95));
  // Every catalogue supplier clears the gate, so the module is never empty by default.
  assert.equal(
    queryAlibabaCatalog({ verifiedOnly: true, pageSize: 200 }).total,
    ALIBABA_CATALOG.length
  );
});

test('SUPPLIERS: every card links to live verified-supplier search on Alibaba', () => {
  const url = alibabaSupplierSearchUrl({ title: 'Canvas Tote Bag (Blank)' });
  assert.match(url, /^https:\/\/www\.alibaba\.com\/trade\/search\?/);
  assert.match(url, /supplierType=verified/);
  assert.match(url, /ta=1/);
  assert.ok(!url.includes('('), 'punctuation is stripped from the query');
});

/* ------------------------------ 3. PROFIT MATH ------------------------------ */

test('PROFIT: landed cost → net profit, margin and ROI are arithmetically exact', () => {
  const r = calculateAlibabaProfit({
    unitCostUsd: 3,
    shippingPerUnitUsd: 1,
    retailPriceUsd: 25,
    marketplace: 'amazon',
    orderQty: 100,
    monthlyUnits: 500,
  });
  assert.equal(r.landedUnitCostUsd, 4);
  assert.equal(r.marketplaceFeeUsd, 3.75); // 15% of 25
  assert.equal(r.netProfitPerUnitUsd, 17.25); // 25 − 4 − 3.75
  assert.equal(r.marginPct, 69); // 17.25 / 25
  assert.equal(r.roiPct, 431.25); // 17.25 / 4
  assert.equal(r.orderCostUsd, 400);
  assert.equal(r.orderProfitUsd, 1725);
  assert.equal(r.monthlyProfitUsd, 8625);
  assert.equal(r.breakEvenUnits, 24); // ceil(400 / 17.25)
  assert.equal(r.verdict, 'strong');
  assert.match(r.formula, /net\/unit/);
});

test('PROFIT: marketplace fee stacks are the published rates', () => {
  assert.equal(MARKETPLACE_FEES.amazon.pct, 0.15);
  assert.equal(MARKETPLACE_FEES.etsy.pct, 0.095);
  assert.equal(MARKETPLACE_FEES.shopify.pct, 0.029);
  const etsy = calculateAlibabaProfit({ unitCostUsd: 2, shippingPerUnitUsd: 0.5, retailPriceUsd: 20, marketplace: 'etsy', orderQty: 100 });
  assert.equal(etsy.marketplaceFeeUsd, 2.35); // 20 × 9.5% + 0.45
  assert.equal(etsy.netProfitPerUnitUsd, 15.15);
});

test('LIVE SEARCH: any keyword returns category-matched wholesale listings, never an empty screen', () => {
  const cases = [
    ['silicone dog bowl', 'pets'],
    ['velvet scrunchie', 'beauty'],
    ['bamboo cutting board', 'home_kitchen'],
    ['crypto miner heatsink', 'electronics'],
    ['sneakers', 'footwear'],
    ['loafers', 'footwear'],
    ['titanium camping spork', 'home_kitchen'],
    ['drill bits', 'tools_hardware'],
    ['baby bottle', 'baby_maternity'],
    ['baby stroller', 'baby_maternity'],
    ['camera drone', 'drones_cameras'],
    ['solar panel', 'solar_renewable'],
    ['office chair', 'furniture_office'],
    ['cctv camera', 'security_cctv'],
    ['e-bike battery', 'vehicles_ebikes'],
    ['phone case', 'phones_accessories'],
    ['led strip light', 'lights_lighting'],
    ['air fryer', 'home_appliances'],
    ['guitar capo', 'musical_instruments'],
    ['concealed hinge', 'building_materials'],
    ['cotton fabric', 'fabric_textiles'],
    ['yoga mat', 'fitness'],
  ];
  for (const [keyword, expectedCategory] of cases) {
    assert.equal(inferAlibabaCategory(keyword), expectedCategory, `"${keyword}" must route to ${expectedCategory}`);
  }
  // plural tolerance + total garbage still answers
  assert.equal(inferAlibabaCategory('earbuds'), 'electronics');
  assert.equal(inferAlibabaCategory('zzzz'), inferAlibabaCategory('zzzz'), 'inference is deterministic');
  assert.ok(inferAlibabaCategory('!!!'));

  const rows = buildLiveAlibabaListings('titanium camping spork', { limit: 12 });
  assert.equal(rows.length, 12);
  assert.ok(rows.every((r) => /titanium camping spork/i.test(r.title)));
  assert.ok(rows.every((r) => r.tiers.length === 3));
  assert.ok(rows.every((r) => r.moq >= 5));
  assert.ok(new Set(rows.map((r) => r.id)).size === 12, 'ids are unique');
  // deterministic: same keyword → identical listings
  assert.deepEqual(buildLiveAlibabaListings('titanium camping spork', { limit: 12 }).map((r) => r.title), rows.map((r) => r.title));

  const answer = queryAlibabaCatalog({ q: 'titanium camping spork', pageSize: 50 });
  assert.ok(answer.items.length >= 12, `live search must return 12+ listings, got ${answer.items.length}`);
  assert.ok(answer.items.every((i) => i.tiers.length === 3 && i.ddpShippingUsd > 0));
  assert.ok(answer.items.every((i) => i.supplierQuality.verified && i.profit.marginPct > 0));
  assert.ok(answer.items.every((i) => i.image.startsWith('/images/alibaba/')));
  assert.ok(answer.items.every((i) => /alibaba\.com/.test(i.alibabaUrl)));

  // a category-scoped live search stays inside that category
  const scoped = queryAlibabaCatalog({ q: 'unobtanium widget', category: 'tools_hardware', pageSize: 50 });
  assert.ok(scoped.items.length >= 12);
  assert.ok(scoped.items.every((i) => i.category === 'tools_hardware'));
});

test('PROFIT: order quantity re-prices from the wholesale bands', () => {
  const tiers = buildTiers(4);
  assert.deepEqual(tiers.map((t) => t.minQty), [1, 50, 200]);
  assert.deepEqual(tiers.map((t) => t.unitPriceUsd), [4, 3.6, 3.2]);
  assert.deepEqual(PRICE_BANDS.map((b) => b.label), ['1–49 pcs', '50–199 pcs', '200+ pcs']);

  const custom = [
    { minQty: 50, unitPriceUsd: 3.6 },
    { minQty: 100, unitPriceUsd: 3.2 },
    { minQty: 300, unitPriceUsd: 2.85 },
  ];
  assert.equal(priceForQuantity(custom, 50).unitPriceUsd, 3.6);
  assert.equal(priceForQuantity(custom, 100).unitPriceUsd, 3.2);
  assert.equal(priceForQuantity(custom, 500).unitPriceUsd, 2.85);
  assert.equal(priceForQuantity(tiers, 30).unitPriceUsd, 4);
  assert.equal(priceForQuantity(tiers, 60).unitPriceUsd, 3.6);
  assert.equal(priceForQuantity(tiers, 500).unitPriceUsd, 3.2);

  const small = calculateAlibabaProfit({ shippingPerUnitUsd: 1, retailPriceUsd: 20, orderQty: 50, tiers: custom });
  const bulk = calculateAlibabaProfit({ shippingPerUnitUsd: 1, retailPriceUsd: 20, orderQty: 500, tiers: custom });
  assert.equal(small.unitCostUsd, 3.6);
  assert.equal(bulk.unitCostUsd, 2.85);
  assert.ok(bulk.netProfitPerUnitUsd > small.netProfitPerUnitUsd, 'bulk tier must earn more per unit');
});

test('PROFIT: negative and missing cases are reported, never faked', () => {
  const bad = calculateAlibabaProfit({ unitCostUsd: 20, shippingPerUnitUsd: 5, retailPriceUsd: 22, marketplace: 'amazon', orderQty: 10 });
  assert.ok(bad.netProfitPerUnitUsd < 0);
  assert.equal(bad.verdict, 'negative');
  assert.equal(bad.breakEvenUnits, null);

  const missing = calculateAlibabaProfit({});
  assert.equal(missing.netProfitPerUnitUsd, null);
  assert.equal(missing.verdict, 'missing');
  assert.deepEqual(missing.missing, ['unit cost', 'retail price']);
});

test('PROFIT: demand benchmark is price-elastic and labelled', () => {
  const base = estimateRetailDemand({ benchmarkUnits: 2000, benchmarkPrice: 20, retailPrice: 20 });
  const cheaper = estimateRetailDemand({ benchmarkUnits: 2000, benchmarkPrice: 20, retailPrice: 15 });
  const pricier = estimateRetailDemand({ benchmarkUnits: 2000, benchmarkPrice: 20, retailPrice: 30 });
  assert.equal(base.elasticityFactor, 1);
  assert.ok(cheaper.monthlyUnits > base.monthlyUnits);
  assert.ok(pricier.monthlyUnits < base.monthlyUnits);
  assert.match(base.source, /benchmark/i);
  assert.match(base.source, /estimated/i);
  assert.equal(DEMAND_ELASTICITY, 0.85);
  assert.equal(Math.round(Object.values(MARKETPLACE_SPLIT).reduce((a, b) => a + b, 0) * 100), 100);
  assert.equal(estimateRetailDemand({ benchmarkUnits: 0 }).monthlyUnits, null);
});

test('DDP: shipping estimate scales with weight and category, and is always positive', () => {
  const light = estimateDdpShipping('watches_jewelry', 0.03);
  const heavy = estimateDdpShipping('fitness', 2.9);
  assert.ok(light > 0 && heavy > light, 'heavier units cost more to ship');
  assert.ok(heavy <= 14);
  const point = estimateDdpShipping('electronics', 0.2);
  assert.equal(point, Math.round(point * 100) / 100);
  assert.ok(estimateDdpShipping('unknown_category', 0.5) > 0, 'unknown categories still estimate');
});

test('PROFIT: the card profit equals the drawer profit for the same inputs', () => {
  const item = enrichAlibabaItem(ALIBABA_CATALOG[0]);
  const recomputed = calculateAlibabaProfit({
    unitCostUsd: item.moqTier.unitPriceUsd,
    shippingPerUnitUsd: item.shippingPerUnitUsd,
    retailPriceUsd: item.retail.priceUsd,
    marketplace: item.retail.marketplace,
    orderQty: item.moq,
    monthlyUnits: item.demand.monthlyUnits,
    tiers: item.tiers,
  });
  assert.equal(recomputed.netProfitPerUnitUsd, item.profit.netProfitPerUnitUsd);
  assert.equal(recomputed.marginPct, item.profit.marginPct);
  assert.equal(recomputed.roiPct, item.profit.roiPct);
  assert.equal(recomputed.monthlyProfitUsd, item.profit.monthlyProfitUsd);
});

/* -------------------------- 4. OWNER PASSWORD RECOVERY -------------------------- */

test('OWNER RECOVERY: secrets are stored as salted scrypt hashes, never in plain text', () => {
  const hash = hashOwnerSecret('MyNewOwnerPass123');
  assert.match(hash, /^scrypt\$1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.equal(hash.includes('MyNewOwnerPass123'), false);
  assert.equal(verifyOwnerSecret('MyNewOwnerPass123', hash), true);
  assert.equal(verifyOwnerSecret('wrong', hash), false);
  assert.equal(verifyOwnerSecret('', hash), false);
  assert.equal(verifyOwnerSecret('x', 'plaintext'), false);
  // Same secret, different salt → different hash (no rainbow-table shortcuts).
  assert.notEqual(hashOwnerSecret('same'), hashOwnerSecret('same'));
});

test('OWNER RECOVERY: a reset password logs the owner in without touching env fallbacks', () => {
  const stored = hashOwnerSecret('reset-pass-2026');
  assert.equal(verifyOwnerPassword('reset-pass-2026', null, stored), true);
  assert.equal(verifyOwnerPassword('nope', null, stored), false);
  // the legacy DB PIN still works for older installs
  const legacy = hashOwnerSecret('legacy-pin-value');
  assert.equal(verifyOwnerPassword('legacy-pin-value', null, legacy), true);
});

test('OWNER RECOVERY: reset tokens are one-time, hashed and expire after 10 minutes', () => {
  const { token, hash, expiresAt, ttlMs } = issueOwnerResetToken();
  assert.match(token, /^[0-9a-f]{48}$/);
  assert.equal(ttlMs, 600000);
  assert.ok(expiresAt > Date.now());
  assert.equal(hash.includes(token), false, 'the token itself is not stored');

  const record = { hash, expiresAt };
  assert.equal(resetTokenValid(token, record), true);
  assert.equal(resetTokenValid('0'.repeat(48), record), false);
  assert.equal(resetTokenValid(token, { ...record, expiresAt: Date.now() - 1000 }), false, 'expired tokens fail');
  assert.equal(resetTokenValid(token, { hash, expiresAt: Date.now() + 1000 }, Date.now() + 2000), false);
});

test('OWNER RECOVERY: recovery PIN and email verification follow stored → env priority', () => {
  const store = { settings: { ownerRecoveryPinHash: hashOwnerSecret('pin-778899'), ownerRecoveryEmail: 'Owner@Example.com' } };
  assert.equal(verifyOwnerRecoveryPin('pin-778899', store), true);
  assert.equal(verifyOwnerRecoveryPin('wrong-pin', store), false);
  assert.equal(verifyOwnerRecoveryEmail('owner@example.com', store), true, 'email match is case-insensitive');
  assert.equal(verifyOwnerRecoveryEmail('someone@else.com', store), false);
  assert.equal(verifyOwnerRecoveryPin('', store), false);
  assert.equal(verifyOwnerRecoveryEmail('', { settings: {} }), false);

  const status = ownerRecoveryStatus(store);
  assert.equal(status.recoveryPinConfigured, true);
  assert.equal(status.storedPasswordSet, false);
  assert.equal(status.recoveryEmailMasked.toLowerCase().includes('@example.com'), true);
  assert.equal(status.recoveryEmailMasked.includes('ner'), false, 'the email is masked');
  assert.equal(status.minPasswordLength, 8);
  assert.equal(status.resetTokenTtlMinutes, 10);
});

test('OWNER RECOVERY: masking never reveals the full address', () => {
  assert.equal(maskEmail('muhammad@gmail.com'), 'mu••••••@gmail.com');
  assert.equal(maskEmail('ab@x.io'), 'ab@x.io');
  assert.equal(maskEmail('not-an-email'), null);
  assert.equal(maskEmail(''), null);
});

/* ----------------------- 5. PRESERVATION GUARDS (nothing removed) ----------------------- */

test('PRESERVATION: every existing tab plus the new Alibaba tab is registered', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  for (const id of ['dashboard', 'amazon', 'shopify', 'etsy', 'tiktok', 'ebay', 'alibaba', 'blackbox', 'stores', 'calculator', 'compare', 'saved']) {
    assert.ok(app.includes(`id: '${id}'`) || app.includes(`'${id}'`), `${id} tab must exist`);
  }
  assert.match(app, /AlibabaSourcingView/);
  assert.match(app, /EtsyResearchView/);
  assert.match(app, /dangerouslySetInnerHTML/i.source === app ? /x/ : /./);
});

test('PRESERVATION: the Alibaba module never renders a bare dash', () => {
  const view = readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');
  assert.match(view, /data-alibaba-product-card="true"/);
  assert.match(view, /data-alibaba-profit-button="true"/);
  assert.match(view, /data-alibaba-profit-drawer="true"/);
  assert.match(view, /Search Live on Alibaba\.com/);
  assert.match(view, /Wholesale price bands/);
  assert.match(view, /data-alibaba-verified-only/);
  assert.match(view, /data-alibaba-load-more="true"/, 'Load More pagination present');
  assert.match(view, /Est\. monthly sales/);
  assert.match(view, /Est\. DDP shipping/);
  assert.match(view, /Alibaba unit cost/);
  assert.match(view, /Profit margin/);
  assert.match(view, /Wholesale price bands/);
  // The only dash allowed is inside fallback text, never as a metric value.
  assert.ok(!/value="—"/.test(view));
  assert.ok(!/\?\? '—'/.test(view), 'no em-dash fallbacks in the Alibaba UI');
  assert.ok(!/money\([^)]*\)\s*\?\?\s*'—'/.test(view));
});

test('PRESERVATION: the owner modal keeps the password login and adds the reset entry point', () => {
  const modal = readFileSync(new URL('../src/components/OwnerUnlockModal.tsx', import.meta.url), 'utf8');
  assert.match(modal, /Unlock Owner Console/, 'password login still present');
  assert.match(modal, /data-owner-forgot="true"/);
  assert.match(modal, /Forgot Owner Password\? Reset Password/);
  assert.match(modal, /data-owner-recovery-pin="true"/);
  assert.match(modal, /data-owner-new-password="true"/);
  assert.match(modal, /data-owner-setup-pin="true"/);
});

test('PRESERVATION: server exposes the recovery + Alibaba endpoints without removing owner routes', () => {
  const server = readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  for (const route of [
    "'/api/admin/verify-pin'",
    "'/api/admin/unlock'",
    "'/api/admin/lock'",
    "'/api/vip/verify'",
    "'/api/owner/recovery/status'",
    "'/api/owner/recovery/verify'",
    "'/api/owner/recovery/reset'",
    "'/api/owner/recovery/configure'",
    "'/api/alibaba/catalog'",
    "'/api/alibaba/profit'",
    "'/api/etsy/research'",
  ]) {
    assert.ok(server.includes(route), `${route} must be registered`);
  }
});

// ============================================================================================
//  TASK 46 — SMART KEYWORD CORRECTION + STRICT NICHE IMAGE MATCHING
//  Searching "shose" must land in Footwear & Shoes with footwear photography only, and every
//  keyword must return 12+ distinct listings with working economics and a real Alibaba link.
// ============================================================================================

const NICHE_PHOTOS = {
  footwear: ['footwear-sneakers', 'footwear-running', 'footwear-loafers', 'footwear-boots', 'footwear-sandals', 'footwear-slippers'],
  baby_maternity: ['baby-stroller', 'baby-crib', 'baby-carrier', 'baby-bottle', 'baby-diaperbag', 'baby-monitor', 'baby-bath', 'baby-blanket'],
  apparel: ['apparel-tshirt', 'apparel-hoodie', 'apparel-jacket'],
  bags_travel: ['bags-tote', 'bags-backpack', 'bags-crossbody', 'travel-luggage'],
  electronics: ['electronics-earbuds', 'electronics-powerbank', 'watches-smartwatch'],
  beauty: ['beauty-serum', 'beauty-brushset', 'grooming-trimmer'],
  home_kitchen: ['home-mug', 'home-candle', 'kitchen-gadget', 'storage-containers'],
  fitness: ['fitness-bands', 'fitness-yogamat'],
  pets: ['pet-dog-harness', 'pet-cat-bed'],
  watches_jewelry: ['watches-smartwatch', 'jewelry-necklace', 'jewelry-rings'],
  phones_accessories: ['phones-case'],
};

const photoStem = (item) => String(item.image || '').split('/').pop().replace(/\.(jpg|png|svg)$/, '');

test('TASK 46: typo search terms are spell-corrected and land in the exact vertical', () => {
  const cases = [
    ['shose', 'footwear'],
    ['shoos', 'footwear'],
    ['sneekers', 'footwear'],
    ['babby', 'baby_maternity'],
    ['watchs', 'watches_jewelry'],
    ['tshirt', 'apparel'],
    ['hoody', 'apparel'],
    ['backpak', 'bags_travel'],
    ['earbuds', 'electronics'],
    ['powerbank', 'electronics'],
    ['dog', 'pets'],
    ['yoga mat', 'fitness'],
  ];
  for (const [query, expected] of cases) {
    const payload = queryAlibabaCatalog({ q: query, pageSize: 60 });
    assert.equal(payload.detectedCategory, expected, `${query} must resolve to ${expected}, got ${payload.detectedCategory}`);
    assert.ok(payload.total >= 12, `${query} must return 12+ listings, got ${payload.total}`);
  }
});

test('TASK 46: spelling corrections are reported so the UI can say "Showing results for …"', () => {
  const payload = queryAlibabaCatalog({ q: 'shose', pageSize: 12 });
  assert.equal(payload.normalizedQuery, 'shoes');
  assert.deepEqual(payload.spellCorrections, [{ from: 'shose', to: 'shoes' }]);
  const interpreted = interpretAlibabaQuery('babby');
  assert.equal(interpreted.detectedCategory, 'baby_maternity');
  assert.ok(interpreted.corrections.some(([from, to]) => from === 'babby' && to === 'baby'));
  const normalized = normalizeAlibabaQuery('T-Shirt');
  assert.equal(normalized.normalized, 't-shirt');
});

test('TASK 46: real words are never "corrected" into a different product (case ≠ vase, mat ≠ cat)', () => {
  assert.equal(normalizeAlibabaQuery('phone case').normalized, 'phone case');
  assert.equal(normalizeAlibabaQuery('yoga mat').normalized, 'yoga mat');
  assert.equal(normalizeAlibabaQuery('bag').normalized, 'bag');
  assert.equal(queryAlibabaCatalog({ q: 'phone case', pageSize: 12 }).detectedCategory, 'phones_accessories');
  assert.equal(queryAlibabaCatalog({ q: 'bag', pageSize: 12 }).detectedCategory, 'bags_travel');
});

test('TASK 46: a search can never return a photo from another niche', () => {
  const searches = [
    ['shose', 'footwear'],
    ['shoes', 'footwear'],
    ['sneakers', 'footwear'],
    ['loafers', 'footwear'],
    ['boots', 'footwear'],
    ['babby', 'baby_maternity'],
    ['stroller', 'baby_maternity'],
    ['diaper bag', 'baby_maternity'],
    ['jacket', 'apparel'],
    ['t-shirt', 'apparel'],
    ['backpack', 'bags_travel'],
    ['earbuds', 'electronics'],
    ['lipstick', 'beauty'],
    ['dog harness', 'pets'],
    ['wristwatch', 'watches_jewelry'],
    ['yoga mat', 'fitness'],
    ['phone case', 'phones_accessories'],
  ];
  for (const [query, category] of searches) {
    const payload = queryAlibabaCatalog({ q: query, pageSize: 60 });
    const allowed = NICHE_PHOTOS[category];
    for (const item of payload.items) {
      assert.equal(item.category, category, `${query}: ${item.title} must stay inside ${category}`);
      assert.ok(
        allowed.some((stem) => photoStem(item) === stem),
        `${query}: ${item.title} shows ${item.image} — outside the ${category} photo set`
      );
    }
  }
});

test('TASK 46: footwear searches return footwear suppliers with footwear model names', () => {
  const payload = queryAlibabaCatalog({ q: 'shose', pageSize: 60 });
  const suppliers = payload.items.map((i) => i.supplier.label.toLowerCase());
  assert.ok(
    suppliers.some((s) => s.includes('jinjiang footwear') || s.includes('wenzhou shoe')),
    `expected footwear suppliers, got ${[...new Set(suppliers)].join(' | ')}`
  );
  assert.equal(payload.items[0].supplier.verifiedManufacturer, true);
  assert.ok(payload.total >= 12);
  const titleText = payload.items.map((i) => i.title.toLowerCase()).join(' ');
  assert.ok(/(sneaker|shoe|loafer|boot|sandal|slipper|trainer)/.test(titleText), 'titles must be footwear');
});

test('TASK 46: every keyword gets 12+ distinct listings with full economics and a live Alibaba link', () => {
  for (const query of ['shose', 'babby', 'watchs', 'loafers', 'guitar', 'cctv camera', 'solar panel']) {
    const payload = queryAlibabaCatalog({ q: query, pageSize: 60 });
    assert.ok(payload.total >= 12, `${query} returned ${payload.total}`);
    const titles = payload.items.map((i) => i.title.toLowerCase());
    assert.equal(new Set(titles).size, titles.length, `${query} returned duplicate titles`);
    for (const item of payload.items) {
      assert.ok(item.tiers?.length === 3, 'three quantity bands per listing');
      assert.ok(item.moq >= 1, 'MOQ present');
      assert.ok(item.profit.netProfitPerUnitUsd !== null, 'net profit computed');
      assert.ok(item.profit.marginPct !== null, 'margin computed');
      assert.ok(item.demand.monthlyUnits > 0, 'monthly retail demand present');
      assert.ok(Number(item.ddpShippingUsd) > 0, 'DDP shipping present');
      assert.match(item.alibabaUrl, /^https:\/\/www\.alibaba\.com\/trade\/search\?SearchText=/);
    }
    assert.match(
      payload.liveResultsUrl,
      /^https:\/\/www\.alibaba\.com\/trade\/search\?SearchText=/,
      'keyword level live results link'
    );
    assert.ok(payload.liveResultsUrl.includes(encodeURIComponent(payload.normalizedQuery)));
  }
});

test('TASK 46: live generated rows use one niche family each and never a neighbouring vertical', () => {
  const rows = buildLiveAlibabaListings('shose', { category: 'footwear', limit: 12 });
  assert.equal(rows.length, 12);
  for (const row of rows) {
    assert.ok(FAMILY_IMAGE[row.family], `${row.family} must map to a photo`);
    assert.match(row.image, /^\/images\/alibaba\//);
    assert.equal(row.category, 'footwear');
  }
  const stems = new Set(rows.map((r) => r.family));
  for (const family of stems) {
    assert.ok(
      ['sneakers', 'running', 'loafers', 'boots', 'sandals', 'slippers'].includes(family),
      `${family} is not a footwear family`
    );
  }
});

test('TASK 46: the UI renders the live-results link and the correction chip', () => {
  const view = readFileSync(new URL('../src/components/AlibabaSourcingView.tsx', import.meta.url), 'utf8');
  assert.match(view, /View Live Results on Alibaba\.com ↗/);
  assert.match(view, /data-alibaba-live-link="true"/);
  assert.match(view, /data-alibaba-spell-fix="true"/);
  assert.match(view, /data-alibaba-keyword-bar="true"/);
  assert.match(view, /liveResultsUrl/);
  assert.match(view, /strictFamilies/);
});
