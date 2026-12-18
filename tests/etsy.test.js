/**
 * ETSY MODULE GUARDS
 * ------------------------------------------------------------------------------------------
 * Additive module: these tests prove (a) the Etsy math is real and transparent, (b) nothing is
 * ever fabricated when no live source is configured, and (c) no existing tab/route was removed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ETSY_FEES, calculateEtsyProfit } from '../src/utils/etsyFees.js';
import {
  classifyEtsyProductType,
  estimateEtsySales,
  parseEtsySearchHtml,
  buildEtsySupplierOptions,
  applyEtsyFilters,
  buildEtsyTrending,
  enrichEtsyListing,
  podItemFromTitle,
  normalizeEtsyApiListing,
  parseBingRssListings,
  parseDuckDuckGoListings,
  parseSearchJsonListings,
  parseBingHtmlListings,
  parseQwantLiteListings,
  parseBraveSearchListings,
  classifyEtsySubcategory,
  estimateBlendedDemand,
  DEMAND_SIGNAL_WEIGHTS,
  ETSY_SOURCING_PARTNERS,
  isEtsyListingImage,
  etsyListingMatchesCategory,
  ETSY_CATEGORY_SUBCATEGORIES,
  ETSY_IMAGE_HOSTS,
  extractEtsyImageFromPayload,
  ETSY_CATEGORY_FEEDS,
  decodeBingRedirect,
  recordEtsyIndexSnapshot,
  computeEtsyIndexMomentum,
  listingFromSearchHit,
  POD_BASE_COSTS,
} from '../server/engines/etsyEngine.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* --------------------------------- 1. REAL ETSY FEES --------------------------------- */

test('ETSY FEES: published rates are encoded exactly once and shared with the UI', () => {
  assert.equal(ETSY_FEES.listingFeeUsd, 0.2);
  assert.equal(ETSY_FEES.transactionRate, 0.065);
  assert.equal(ETSY_FEES.paymentRate, 0.03);
  assert.equal(ETSY_FEES.paymentFixedUsd, 0.25);
  assert.equal(ETSY_FEES.offsiteAdsLowRate, 0.12);
  assert.equal(ETSY_FEES.offsiteAdsHighRate, 0.15);
});

test('ETSY FEES: $29.99 physical item → every fee line adds up to net profit', () => {
  const r = calculateEtsyProfit({ price: 29.99, productionCost: 9, shippingCost: 4.5 });
  assert.equal(r.listingFee.value, 0.2);
  assert.equal(r.transactionFee.value, Math.round((29.99 + 4.5) * 0.065 * 100) / 100);
  assert.equal(r.paymentFee.value, Math.round(((29.99 + 4.5) * 0.03 + 0.25) * 100) / 100);
  assert.equal(r.offsiteAdsFee.value, 0);
  const manualSum =
    Math.round((29.99 + 4.5 - r.totalFees.value - 9 - 4.5) * 100) / 100;
  assert.equal(r.netProfit.value, manualSum);
  assert.equal(r.marginPct.value, Math.round((r.netProfit.value / 34.49) * 100 * 100) / 100);
});

test('ETSY FEES: offsite ads toggle switches between 12% and 15% and is labelled', () => {
  const low = calculateEtsyProfit({ price: 20, productionCost: 5, offsiteAdsRate: 0.12 });
  const high = calculateEtsyProfit({ price: 20, productionCost: 5, offsiteAdsRate: 0.15 });
  assert.equal(low.offsiteAdsFee.value, 2.4);
  assert.equal(high.offsiteAdsFee.value, 3);
  assert.ok(high.netProfit.value < low.netProfit.value);
  assert.match(low.offsiteAdsFee.source, /12%/);
});

test('ETSY FEES: digital downloads never carry production or shipping cost', () => {
  const digital = calculateEtsyProfit({ price: 12, productionCost: 7, shippingCost: 6, isDigital: true });
  assert.equal(digital.isDigital, true);
  assert.equal(digital.transactionFee.value, Math.round(12 * 0.065 * 100) / 100);
  assert.equal(digital.netProfit.value, Math.round((12 - digital.totalFees.value) * 100) / 100);
  assert.ok(digital.marginPct.value > 80, 'a digital download should keep most of $12');
});

test('ETSY FEES: no price ⇒ nulls with a helpful source, never 0 or invented', () => {
  const r = calculateEtsyProfit({ price: null });
  assert.equal(r.ok, false);
  assert.equal(r.netProfit.value, null);
  assert.equal(r.marginPct.status, 'missing');
  assert.match(r.netProfit.source, /price/i);
});

test('ETSY FEES: monthly net profit uses the estimate and ROI uses the real cost basis', () => {
  const r = calculateEtsyProfit({ price: 25, productionCost: 8, shippingCost: 4, monthlyUnits: 150 });
  assert.equal(r.monthlyNetProfit.value, Math.round(r.netProfit.value * 150 * 100) / 100);
  assert.ok(Math.abs(r.roiPct.value - Math.round((r.netProfit.value / 12) * 100 * 100) / 100) < 0.01);
});

/* ------------------------- 2. SALES ESTIMATION (NO FAKE DATA) ------------------------- */

test('ESTIMATE: reviews ÷ review-rate ÷ listing age, with the formula printed', () => {
  const e = estimateEtsySales({ price: 20, reviews: 120, listingAgeDays: 365, favorites: 900 });
  // 120 reviews / 12% = 1000 orders over 12 months
  assert.equal(e.monthlyUnits.value, 83);
  assert.equal(e.monthlyUnits.status, 'estimated');
  assert.match(e.monthlyUnits.source, /12%/);
  assert.equal(e.monthlyRevenue.value, Math.round(83 * 20 * 100) / 100);
});

test('ESTIMATE: no reviews and no favorites ⇒ missing (never a made-up number)', () => {
  const e = estimateEtsySales({ price: 20, reviews: null, favorites: null });
  assert.equal(e.monthlyUnits.value, null);
  assert.equal(e.monthlyUnits.status, 'missing');
  assert.equal(e.monthlyRevenue.value, null);
});

test('ESTIMATE: favorites-only fallback is labelled and conservative', () => {
  const e = estimateEtsySales({ price: 15, reviews: null, favorites: 600, listingAgeDays: 180 });
  assert.ok(e.monthlyUnits.value !== null && e.monthlyUnits.value > 0);
  assert.match(e.monthlyUnits.source, /favorites/i);
});

test('ESTIMATE: competition score maps demand vs active listings to low/medium/high', () => {
  const low = estimateEtsySales({ price: 20, reviews: 400, listingAgeDays: 365, competitorListings: 500 });
  const high = estimateEtsySales({ price: 20, reviews: 5, listingAgeDays: 365, competitorListings: 90000 });
  assert.equal(low.competition.level, 'low');
  assert.equal(high.competition.level, 'high');
  assert.ok(low.competition.score < high.competition.score);
});

/* ------------------------------ 3. PRODUCT-TYPE TAXONOMY ------------------------------ */

test('PRODUCT TYPES: digital / POD / jewelry / vintage / handmade / home are separated', () => {
  assert.equal(classifyEtsyProductType('Printable Wall Art Instant Download PDF'), 'digital_downloads');
  assert.equal(classifyEtsyProductType('Funny Cat T-Shirt Unisex Tee'), 'pod');
  assert.equal(classifyEtsyProductType('Personalized Name Necklace Gold Filled'), 'jewelry');
  assert.equal(classifyEtsyProductType('Vintage 1980s Denim Jacket'), 'vintage');
  assert.equal(classifyEtsyProductType('Hand-poured Soy Candle Vanilla'), 'handmade');
  assert.equal(classifyEtsyProductType('Linen Throw Pillow Cover'), 'home_living');
});

test('POD ITEMS: title maps to the right fulfilment product', () => {
  assert.equal(podItemFromTitle('Cozy Hoodie'), 'hoodie');
  assert.equal(podItemFromTitle('11oz Coffee Mug'), 'mug');
  assert.equal(podItemFromTitle('Motivational Poster'), 'poster');
  assert.equal(podItemFromTitle('Canvas Tote Bag'), 'tote');
  assert.equal(podItemFromTitle('Graphic T-Shirt'), 'tshirt');
});

/* --------------------------- 4. LIVE PAGE PARSER (REAL HTML) --------------------------- */

const ETSY_HTML = `
<div class="wt-grid">
  <div class="v2-listing-card">
    <a href="https://www.etsy.com/listing/1234567890/printable-wall-art?ref=shop"><img src="https://i.etsystatic.com/123/r/il/abc/5678/il_570xN.5678.jpg" alt=""></a>
    <h3 title="Printable Wall Art Set of 3 | Instant Download">Printable Wall Art Set of 3</h3>
    <span class="currency-value">12.50</span>
    <span class="wt-text-caption">1,204 reviews</span>
    <span class="wt-text-caption">2.1K favorites</span>
    <a href="https://www.etsy.com/shop/PaperAndPine">PaperAndPine</a>
    <span class="badge">Digital download</span>
  </div>
  <div class="v2-listing-card">
    <a href="https://www.etsy.com/listing/9988776655/funny-cat-tshirt"><img src="https://i.etsystatic.com/999/r/il/def/1111/il_570xN.1111.jpg" alt=""></a>
    <h3 title="Funny Cat T-Shirt | Unisex Tee">Funny Cat T-Shirt</h3>
    <span class="currency-value">26.00</span>
    <span class="wt-text-caption">318 reviews</span>
    <a href="https://www.etsy.com/shop/CatShirtCo">CatShirtCo</a>
  </div>
</div>`;

test('PARSER: real listing cards yield price, reviews, favorites, shop and image', () => {
  const items = parseEtsySearchHtml(ETSY_HTML);
  assert.equal(items.length, 2);
  const [first, second] = items;
  assert.equal(first.listingId, 1234567890);
  assert.equal(first.price, 12.5);
  assert.equal(first.reviews, 1204);
  assert.equal(first.favorites, 2100);
  assert.equal(first.shopName, 'PaperAndPine');
  assert.match(first.imageUrl, /etsystatic\.com/);
  assert.equal(first.isDigital, true);
  assert.equal(second.price, 26);
  assert.equal(second.isDigital, false);
});

test('PARSER: the React grid (data-listing-id) and embedded JSON are both understood', () => {
  const gridHtml = `
  <li data-listing-id="7001000001">
    <a href="/listing/7001000001/"><img alt="Personalized Name Necklace 18k Gold" src="https://i.etsystatic.com/x/7001000001.jpg"></a>
    <span class="currency-value">$42.00</span> <span>860 reviews</span> <span>5.4K favorites</span>
    <a href="/shop/LunaLuxe">LunaLuxe</a>
  </li>`;
  const gridItems = parseEtsySearchHtml(gridHtml);
  assert.equal(gridItems.length, 1);
  assert.equal(gridItems[0].title, 'Personalized Name Necklace 18k Gold');
  assert.equal(gridItems[0].price, 42);
  assert.equal(gridItems[0].reviews, 860);
  assert.equal(gridItems[0].favorites, 5400);

  const jsonHtml = `<script>window.__STATE__={"listing_id":9001000002,"title":"Digital Planner 2026 Goodnotes","price":850,"divisor":100,"num_favorers":312,"shop_name":"PlanHub"}</script>`;
  const jsonItems = parseEtsySearchHtml(jsonHtml);
  assert.equal(jsonItems.length, 1);
  assert.equal(jsonItems[0].title, 'Digital Planner 2026 Goodnotes');
  assert.equal(jsonItems[0].price, 8.5);
  assert.equal(jsonItems[0].favorites, 312);
  assert.equal(jsonItems[0].shopName, 'PlanHub');
});

test('PARSER: ld+json ItemList is a fourth real shape', () => {
  const ld = `<script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"item":{"name":"Hand-poured Soy Candle","url":"https://www.etsy.com/listing/8001000003/candle","offers":{"price":"18.00"},"image":"https://i.etsystatic.com/8001000003.jpg"}}]}</script>`;
  const items = parseEtsySearchHtml(ld);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Hand-poured Soy Candle');
  assert.equal(items[0].price, 18);
});

test('PARSER: junk HTML yields an empty list (never invented listings)', () => {
  assert.deepEqual(parseEtsySearchHtml('<html><body>Robot check</body></html>'), []);
  assert.deepEqual(parseEtsySearchHtml(''), []);
  assert.deepEqual(parseEtsySearchHtml(null), []);
});

test('API NORMALISER: Etsy v3 price/divisor, age and tags are converted honestly', () => {
  const l = normalizeEtsyApiListing({
    listing_id: 555,
    title: 'Digital Planner 2025 Goodnotes',
    price: { amount: 850, divisor: 100, currency_code: 'USD' },
    creation_timestamp: Math.floor(Date.now() / 1000) - 86400 * 200,
    num_favorers: 42,
    tags: ['planner', 'digital'],
    is_digital: true,
  });
  assert.equal(l.price, 8.5);
  assert.equal(l.favorites, 42);
  assert.ok(l.listingAgeDays >= 199 && l.listingAgeDays <= 201);
  assert.equal(l.productType, 'digital_downloads');
  assert.equal(l.isDigital, true);
  assert.equal(l.rawSource, 'Etsy Open API v3');
});

/* --------------------------------- 5. SUPPLIER SOURCING --------------------------------- */

test('SUPPLIERS: 8 verified partners are offered (Printify, Printful, Gelato + wholesale/dropship/bulk)', () => {
  const res = buildEtsySupplierOptions({ listing: { title: 'Funny Cat T-Shirt', productType: 'pod' }, price: 26 });
  const providers = res.options.map((o) => o.provider);
  assert.equal(providers.length, 8, 'expanded sourcing list must offer exactly 8 partners');
  for (const name of ['Printify', 'Printful', 'Gelato', 'Faire / Abound', 'Spocket', 'CJdropshipping', 'Alibaba', '1688 & AliExpress']) {
    assert.ok(providers.includes(name), `${name} must be offered`);
  }
  assert.equal(ETSY_SOURCING_PARTNERS.length, 8);
  for (const opt of res.options) {
    assert.ok(opt.unitCostUsd > 0);
    assert.equal(opt.status, 'estimated');
    assert.ok(opt.netPerUnit !== null && opt.netPerUnit < 26);
    assert.match(opt.url, /^https:\/\//, 'every partner needs a direct search link');
    assert.ok(opt.landedCostUsd >= opt.unitCostUsd, 'landed cost includes inbound shipping');
    assert.ok(opt.covers && opt.covers.length > 4, 'every partner says what it covers');
  }
  const printify = res.options.find((o) => o.provider === 'Printify');
  assert.equal(printify.unitCostUsd, POD_BASE_COSTS.printify.items.tshirt);
  assert.equal(printify.landedCostUsd, printify.unitCostUsd + printify.shippingUsd);
});

test('SUPPLIERS: physical goods compare wholesale, dropship and bulk partners with landed cost', () => {
  const res = buildEtsySupplierOptions({ listing: { title: 'Ceramic Planter', productType: 'handmade' }, price: 40 });
  const providers = res.options.map((o) => o.provider);
  assert.deepEqual(providers.slice().sort(), ['1688 & AliExpress', 'Alibaba', 'CJdropshipping', 'Faire / Abound', 'Spocket']);
  assert.equal(res.options.length, 5);
  for (const opt of res.options) {
    assert.match(opt.url, /^https:\/\//);
    assert.ok(opt.unitCostUsd > 0 && opt.unitCostUsd < 40);
    assert.ok(opt.landedCostUsd > opt.unitCostUsd);
    assert.ok(opt.netPerUnit < 40);
  }
  // 1688 also exposes the AliExpress fallback link for low-MOQ sampling.
  const cn = res.options.find((o) => o.provider === '1688 & AliExpress');
  assert.match(cn.altUrl, /aliexpress\.com/);
  const faire = res.options.find((o) => o.provider === 'Faire / Abound');
  assert.match(faire.altUrl, /abound\.com/);
});

test('SUPPLIERS: digital downloads carry zero sourcing cost (physical routes still offered)', () => {
  const res = buildEtsySupplierOptions({ listing: { title: 'Printable Wall Art', productType: 'digital_downloads' }, price: 9 });
  const digital = res.options.filter((o) => o.kind === 'digital');
  assert.equal(digital.length, 1);
  assert.equal(digital[0].unitCostUsd, 0);
  assert.equal(digital[0].shippingUsd, 0);
  assert.ok(res.options.some((o) => o.kind === 'pod'), 'a seller can still see how to print this design');
  assert.ok(res.notes.some((note) => /no supplier/.test(note)));
});

/* ---------------------------------- 6. FILTERS / TRENDING ---------------------------------- */

const fixtureItems = () => [
  enrichEtsyListing({ id: 'a', title: 'Printable Wall Art', price: 9, reviews: 240, listingAgeDays: 365, isDigital: true, rawSource: 'Etsy Open API v3', starSeller: true }, { competitorListings: 800 }),
  enrichEtsyListing({ id: 'b', title: 'Funny Cat T-Shirt', price: 26, reviews: 60, listingAgeDays: 365, rawSource: 'Live Etsy search page' }, { competitorListings: 40000 }),
  enrichEtsyListing({ id: 'c', title: 'Vintage Brass Lamp', price: 120, reviews: 8, listingAgeDays: 730, rawSource: 'Live Etsy search page' }, { competitorListings: 5000 }),
];

test('FILTERS: product type, price, sales, revenue, reviews, star seller and competition', () => {
  const all = fixtureItems();
  assert.equal(applyEtsyFilters(all, { productType: 'digital_downloads' }).length, 1);
  assert.equal(applyEtsyFilters(all, { maxPrice: 30 }).length, 2);
  assert.equal(applyEtsyFilters(all, { minPrice: 100 }).length, 1);
  assert.equal(applyEtsyFilters(all, { minReviews: 100 }).length, 1);
  assert.equal(applyEtsyFilters(all, { starSellerOnly: true }).length, 1);
  assert.equal(applyEtsyFilters(all, { minMonthlySales: 999999 }).length, 0);
  assert.equal(applyEtsyFilters(all, { minMonthlyRevenue: 1 }).length >= 1, true);
  const lowComp = applyEtsyFilters(all, { competition: 'low' });
  assert.ok(lowComp.every((i) => i.estimate.competition.level === 'low'));
});

test('ENRICH: confidence labels follow the real source, never the other way round', () => {
  const [api, live] = fixtureItems();
  assert.equal(api.confidence, 'verified-api');
  assert.equal(api.confidenceLabel, 'Verified Etsy API');
  assert.equal(live.confidence, 'live-velocity');
  assert.equal(live.confidenceLabel, 'Live Market Velocity');
  assert.ok(api.profit && api.profit.netProfit.value !== null);
});

test('TRENDING: niches get 7-day and 30-day momentum plus fast-growing listings', () => {
  const t = buildEtsyTrending(fixtureItems());
  assert.ok(t.niches.length >= 2);
  for (const n of t.niches) {
    assert.ok(n.momentum7d >= 0 && n.momentum7d <= 100);
    assert.ok(n.momentum30d >= 0 && n.momentum30d <= 100);
  }
  assert.ok(Array.isArray(t.fastGrowing));
  assert.ok(t.nicheIdeas.digital_downloads.length > 0);
});

/* ------------------------------- 7. ROUTES + NON-DESTRUCTIVE ------------------------------- */

test('ROUTES: the four Etsy endpoints exist and never fabricate data', () => {
  const src = read('server/index.js');
  for (const route of [
    "app.get('/api/etsy/research'",
    "app.post('/api/etsy/research'",
    "app.get('/api/etsy/trending'",
    "app.post('/api/etsy/suppliers'",
    "app.post('/api/etsy/profit'",
  ]) {
    assert.ok(src.includes(route), `missing route ${route}`);
  }
  // the key-free public-index path is wired into research, and the credits banner is gone
  assert.match(src, /fetchEtsyListingsFromSearchIndex/);
  assert.match(src, /nothing fake is ever shown/);
  assert.ok(
    !/exhausted the API Credits/i.test(src) && !/credits are exhausted/i.test(src),
    'the yellow ScraperAPI-credits banner must not come back'
  );
  // the Etsy key is stored like every other provider key
  assert.match(src, /'etsyApiKey',/);
  // no hardcoded listing arrays anywhere in the Etsy route block
  const block = src.slice(src.indexOf("// ETSY RESEARCH MODULE"), src.indexOf("app.post('/api/fetch-url'"));
  assert.ok(!/const\s+(ETSY_)?(DUMMY|MOCK|SAMPLE|FALLBACK)_?(LISTINGS|ITEMS|DATA)\s*=/i.test(block));
});

test('NON-DESTRUCTIVE: every pre-existing tab, route and view is still wired', () => {
  const app = read('src/App.tsx');
  for (const id of ['dashboard', 'amazon', 'shopify', 'tiktok', 'ebay', 'blackbox', 'stores', 'calculator', 'compare', 'saved', 'settings']) {
    assert.ok(app.includes(`'${id}'`), `tab ${id} disappeared`);
  }
  assert.ok(app.includes("{ id: 'etsy', label: 'Etsy Research'"), 'Etsy tab missing');
  assert.match(app, /const MARKETPLACE_TABS = \['amazon', 'shopify', 'tiktok', 'ebay'\] as const;/);
  assert.match(app, /mobileNavIds=\['dashboard','amazon','shopify','calculator','saved'\]/);
  const server = read('server/index.js');
  for (const route of ['/api/catalog', '/api/amazon/product-details', '/api/amazon/bsr', '/api/analyze', '/api/supplier-lookup', '/api/fetch-url']) {
    assert.ok(server.includes(route), `existing route ${route} disappeared`);
  }
});

test('UI: dark emerald module with filters, visual card grid, profit + supplier actions and no notification pills', () => {
  const ui = read('src/components/EtsyResearchView.tsx');
  const card = read('src/components/EtsyProductCard.tsx');
  assert.match(ui, /data-etsy-module="true"/);
  assert.match(ui, /#0B0F0E/);
  assert.match(ui, /#10B981|emerald-500/);
  for (const marker of [
    'data-etsy-search="true"',
    'data-etsy-type={t.key}',
    'data-etsy-filter={f.key}',
    'data-etsy-filter="starSeller"',
    'data-etsy-filter="competition"',
    'data-etsy-sort="true"',
    'data-etsy-profit-modal="true"',
    'data-etsy-trending="true"',
    'data-etsy-grid="true"',
    'data-etsy-category={t.key}',
  ]) {
    assert.ok(ui.includes(marker), `missing ${marker}`);
  }
  assert.ok(!/NotificationPill|notification-pill|toast-pill/i.test(ui), 'no notification pills allowed');

  // the rich visual card: real photo, category badge, complete metrics, both actions
  for (const marker of [
    'data-etsy-product-card="true"',
    'data-etsy-profit-button="true"',
    'data-etsy-suppliers-button="true"',
    '/api/img?',
    'onImgError',
  ]) {
    assert.ok(card.includes(marker), `card missing ${marker}`);
  }
  assert.match(card, /Calculate Profit/);
  assert.match(card, /View Suppliers/);
  assert.match(card, /<img/, 'card must render a real product photo');
  for (const metric of ['Price', 'Est. sales / mo', 'Est. revenue / mo', 'Net profit / unit', 'Search rank', 'Reviews']) {
    assert.ok(card.includes(metric), `card missing metric box "${metric}"`);
  }
  // no bare dash placeholders inside the metric grid
  assert.ok(!/\{money\([^)]*\) \|\| '—'\}/.test(card), 'metric cells must never fall back to a bare dash');
  // the old plain table is gone
  assert.ok(!ui.includes('data-etsy-table="true"'), 'the plain text table was replaced by the card grid');
});

test('SETTINGS: the Etsy Open API v3 key is configurable and masked', () => {
  const settings = read('src/components/SettingsView.tsx');
  assert.match(settings, /data-etsy-key-input="true"/);
  assert.match(settings, /Etsy Open API v3 Key/);
  const server = read('server/index.js');
  assert.match(server, /etsyApiKey: settings\?\.apiKeys\?\.etsyApiKey \? '••••••••'/);
});


/* ------------------- 8. FREE PUBLIC SEARCH-INDEX PATH (NO KEY, NO CREDITS) ------------------- */

const parseIndexBing = parseBingRssListings;
const parseIndexDdg = parseDuckDuckGoListings;
const parseIndexJson = parseSearchJsonListings;

test('INDEX: Bing RSS results become real listings with price, shop and review counts', () => {
  const xml = `<rss><channel>
    <item>
      <title>Printable Wall Art Set of 3 - Etsy</title>
      <link>https://www.etsy.com/listing/1234567890/printable-wall-art-set</link>
      <description>4.8 (2,431) &#183; $12.50 &#183; from shop PaperAndPine &#183; 1,204 favorites</description>
    </item>
    <item>
      <title>Free shipping coupon - Etsy</title>
      <link>https://www.etsy.com/market/coupons</link>
      <description>not a listing</description>
    </item>
  </channel></rss>`;
  const items = parseIndexBing(xml);
  assert.equal(items.length, 1, 'non-listing URLs must be dropped');
  assert.equal(items[0].listingId, 1234567890);
  assert.equal(items[0].title, 'Printable Wall Art Set of 3');
  assert.equal(items[0].price, 12.5);
  assert.equal(items[0].reviews, 2431);
  assert.equal(items[0].favorites, 1204);
  assert.equal(items[0].shopName, 'PaperAndPine');
  assert.equal(items[0].url, 'https://www.etsy.com/listing/1234567890');
  assert.equal(items[0].rawSource, 'Live Etsy search index');
});

test('INDEX: DuckDuckGo HTML (redirect + snippet) and generic JSON are understood', () => {
  const html = `<div class="result results_links">
      <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.etsy.com%2Flisting%2F9876543210%2Ffunny-cat-mug">Funny Cat Mug | Etsy</a>
      <a class="result__snippet">$18.99 · 312 reviews · Digital download</a>
    </div>`;
  const ddg = parseIndexDdg(html);
  assert.equal(ddg.length, 1);
  assert.equal(ddg[0].listingId, 9876543210);
  assert.equal(ddg[0].price, 18.99);
  assert.equal(ddg[0].reviews, 312);
  assert.equal(ddg[0].isDigital, true);

  const json = JSON.stringify({
    results: [
      {
        title: 'Personalized Name Necklace - Etsy',
        url: 'https://www.etsy.com/listing/5555555555/name-necklace',
        snippet: '$42.00 · 860 reviews · by LunaLuxe',
      },
    ],
  });
  const parsed = parseIndexJson(json);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].price, 42);
  assert.equal(parsed[0].reviews, 860);
});

test('INDEX: unknown age stays unknown — estimates say so, nothing is invented', () => {
  const [row] = parseIndexBing(`<item><title>Soy Candle Hand Poured - Etsy</title>
    <link>https://www.etsy.com/listing/1111222233/candle</link>
    <description>$24.00 &#183; 120 reviews</description></item>`);
  assert.equal(row.listingAgeDays, null);
  const enriched = enrichEtsyListing(row, { competitorListings: 30 });
  assert.equal(enriched.estimate.monthlyUnits.status, 'estimated');
  assert.match(enriched.estimate.monthlyUnits.source, /12-month assumed listing life/);
  assert.notEqual(enriched.confidence, 'verified-api', 'index data must never claim Verified API');
  assert.equal(enriched.confidenceLabel, 'Live Market Velocity');
});

test('INDEX: an empty or blocked provider response yields zero listings (never a dummy array)', () => {
  assert.deepEqual(parseIndexBing(''), []);
  assert.deepEqual(parseIndexDdg('<html><body>anomaly detected</body></html>'), []);
  assert.deepEqual(parseIndexJson('{"results":[]}'), []);
});

test('MOMENTUM: 7d/30d growth is measured from our own snapshots and stays null until it can be', () => {
  const now = Date.UTC(2026, 11, 1);
  const day = 86400000;
  let history = [];
  history = recordEtsyIndexSnapshot(history, { keyword: 'printable wall art', monthlyUnits: 100, listings: 20, at: now - 40 * day });
  history = recordEtsyIndexSnapshot(history, { keyword: 'printable wall art', monthlyUnits: 120, listings: 22, at: now - 10 * day });
  const fresh = computeEtsyIndexMomentum(history, 'printable wall art', 150, now);
  assert.equal(fresh.momentum30dGrowthPct, 50, '150 vs the 40-day-old 100 = +50%');
  assert.equal(fresh.momentum7dGrowthPct, 25, '150 vs the 10-day-old 120 = +25%');
  assert.match(fresh.basis, /our own earlier live snapshots/);

  const empty = computeEtsyIndexMomentum([], 'nobody measured me', 150, now);
  assert.equal(empty.momentum7dGrowthPct, null);
  assert.equal(empty.momentum30dGrowthPct, null);
  assert.match(empty.basis, /First measurement/);
});


test('INDEX: Bing HTML (b_algo + ck/a redirect) and Qwant-lite are parsed too', () => {
  // Bing wraps destinations in bing.com/ck/a?...&u=a1<base64url>
  const target = 'https://www.etsy.com/listing/2468013579/macrame-wall-hanging';
  const b64 = Buffer.from(target, 'utf8').toString('base64url');
  const wrapped = `https://www.bing.com/ck/a?!&&p=abc&u=a1${b64}&ntb=1`;
  assert.equal(decodeBingRedirect(wrapped), target);

  const bingHtml = `<ol><li class="b_algo"><h2><a href="${wrapped}">Macrame Wall Hanging - Etsy</a></h2>
    <p>$34.00 · 512 reviews · by KnotAndSage</p></li></ol>`;
  const bing = parseBingHtmlListings(bingHtml);
  assert.equal(bing.length, 1);
  assert.equal(bing[0].listingId, 2468013579);
  assert.equal(bing[0].price, 34);
  assert.equal(bing[0].reviews, 512);

  const qwant = `<ul><li><a href="https://www.etsy.com/listing/1357924680/svg-bundle">SVG Bundle | Etsy</a>
    <span class="desc">$9.99 · 2,006 reviews · Instant download</span></li></ul>`;
  const q = parseQwantLiteListings(qwant);
  assert.equal(q.length, 1);
  assert.equal(q[0].price, 9.99);
  assert.equal(q[0].reviews, 2006);
  assert.equal(q[0].isDigital, true);
});


test('INDEX: Brave Search result cards (the verified working free surface) are parsed', () => {
  const html = `<div class="snippet svelte-1">
      <div class="title svelte-2"><a href="https://www.etsy.com/listing/539514518/printable-wall-art">Printable Wall Art Set - Etsy</a></div>
      <div class="snippet-description svelte-3">$12.50 · 4.9 (2,431) · Instant Download · from shop PaperAndPine</div>
    </div>
    <div class="snippet svelte-1">
      <div class="title svelte-2"><a href="https://www.etsy.com/listing/668560257/boho-print">Boho Print - Etsy</a></div>
      <div class="snippet-description">$8.00 · 512 reviews</div>
    </div>`;
  const items = parseBraveSearchListings(html);
  assert.equal(items.length, 2);
  const first = items.find((i) => i.listingId === 539514518);
  assert.equal(first.title, 'Printable Wall Art Set');
  assert.equal(first.price, 12.5);
  assert.equal(first.reviews, 2431);
  assert.equal(first.shopName, 'PaperAndPine');
  assert.equal(first.isDigital, true);
  assert.equal(first.url, 'https://www.etsy.com/listing/539514518');
  assert.equal(first.rawSource, 'Live Etsy search index');
  const second = items.find((i) => i.listingId === 668560257);
  assert.equal(second.price, 8);
  assert.equal(second.reviews, 512);
});


test('INDEX: Brave embedded SERP payload (product + faq objects) gives real titles and prices', () => {
  const html = `var payload={faq:{items:[{question:"Q",answer:"A",
      title:"Digital Art Print, Printable Wall Art, Geometric Home Decor - Etsy",
      url:"https://www.etsy.com/listing/668560257/digital-art-print-printable-wall-art",
      meta_url:{scheme:"https"}}]},
    product:{type:"Product",name:"Printable Wall Art, Digital Prints, Minimalist Wall Art",
      url:"https://www.etsy.com/listing/1544297491/printable-wall-art-digital-prints",
      price:"9.99",thumbnail:{src:"https://i.etsystatic.com/x.jpg"}}};`;
  const items = parseBraveSearchListings(html);
  assert.equal(items.length, 2);
  const faqItem = items.find((i) => i.listingId === 668560257);
  const productItem = items.find((i) => i.listingId === 1544297491);
  assert.equal(faqItem.title, 'Digital Art Print, Printable Wall Art, Geometric Home Decor');
  assert.equal(productItem.title, 'Printable Wall Art, Digital Prints, Minimalist Wall Art');
  assert.equal(productItem.price, 9.99);
  assert.equal(faqItem.isDigital, true);
});


/* --------------------- 9. VISUAL GRID ENGINE (cards, images, complete metrics) --------------------- */

test('CATEGORIES: every pill maps to real shopper queries covering all major niches', () => {
  for (const key of ['all', 'apparel', 'bags', 'pod', 'jewelry', 'home', 'digital']) {
    const feed = ETSY_CATEGORY_FEEDS[key];
    assert.ok(feed, `missing category feed ${key}`);
    assert.ok(feed.queries.length >= 3, `${key} needs real queries`);
    assert.ok(feed.label.length > 3);
  }
  assert.ok(ETSY_CATEGORY_FEEDS.all.queries.length >= 6, 'All Products must mix several niches');
});

test('CARDS: sub-category badges are real (T-shirts, totes, mugs, necklaces, candles, planners)', () => {
  const cases = {
    'Vintage Graphic T-Shirt Unisex Cotton Tee': 'tshirt',
    'Embroidered Sweatshirt Custom Hoodie': 'hoodie',
    'Canvas Tote Bag Reusable Shopper': 'tote',
    'Leather Crossbody Bag Handmade': 'crossbody',
    'Custom Ceramic Mug 11oz': 'mug',
    'iPhone 15 Phone Case Clear': 'phonecase',
    'Personalized Name Necklace 18k Gold': 'necklace',
    'Minimalist Stacking Ring Set': 'ring',
    'Hand-poured Soy Candle 8oz': 'candle',
    'Linen Throw Pillow Cover 18x18': 'pillow',
    'Digital Planner 2026 Goodnotes': 'planner',
    'SVG Bundle Cut Files for Cricut': 'svg',
  };
  for (const [title, key] of Object.entries(cases)) {
    assert.equal(classifyEtsySubcategory(title).key, key, `wrong badge for "${title}"`);
  }
});

test('IMAGES: the real Etsy CDN photo is extracted (direct URL + Brave base64 proxy)', () => {
  const direct = extractEtsyImageFromPayload(
    'original:"https://i.etsystatic.com/18625072/r/il/1b22cc/1770228899/il_1080xN.1770228899_eq0p.jpg"'
  );
  assert.equal(direct, 'https://i.etsystatic.com/18625072/r/il/1b22cc/1770228899/il_1080xN.1770228899_eq0p.jpg');

  const b64 =
    'aHR0cHM6Ly9pLmV0c3lzdGF0aWMuY29tLzQwNDE3OTcxL3Iv/aWwvOTZhZDc0LzUxODYzMDEzODIvaWxfZnVsbHhmdWxsLjUxODYzMDEzODIuanBn';
  const viaProxy = extractEtsyImageFromPayload(
    `thumbnail:{src:"https://imgs.search.brave.com/1IGQR65MvRFni4SZohFo9vD9zvF3p2a8GNjCjQUOeH4/rs:fit:360:283:1:0/g:ce/${b64}"}`
  );
  assert.match(viaProxy, /^https:\/\/i\.etsystatic\.com\//);
  assert.equal(extractEtsyImageFromPayload('nothing here'), null);
});

test('METRICS: blended velocity model fills sales/revenue from every real signal', () => {
  const strong = estimateBlendedDemand({ searchRank: 1, price: 20, nicheMedianPrice: 20, surfacedCount: 40, isDigital: false });
  const weak = estimateBlendedDemand({ searchRank: 40, price: 20, nicheMedianPrice: 20, surfacedCount: 40, isDigital: false });
  assert.ok(strong.monthlyUnits > weak.monthlyUnits, 'better rank must model more demand');
  assert.ok(strong.monthlyUnits > 0 && strong.monthlyUnits < 20000);
  assert.match(strong.source, /Blended velocity model/);
  assert.equal(strong.method, 'blended');
  assert.equal(strong.coveragePct, 20, 'rank alone is 20% of the signal weight');
  assert.equal(estimateBlendedDemand({}).monthlyUnits, null, 'no signal → no invented number');

  // Weights must cover reviews, review velocity, favourites, shop sales and rank.
  assert.deepEqual(Object.keys(DEMAND_SIGNAL_WEIGHTS).sort(), ['favorites', 'rank', 'reviews', 'shopSales', 'velocity']);

  const full = estimateBlendedDemand({
    reviews: 540,
    favorites: 1200,
    shopSales: 9000,
    shopListingCount: 60,
    listingAgeDays: 900,
    searchRank: 4,
    price: 24,
    nicheMedianPrice: 22,
    surfacedCount: 60,
  });
  assert.equal(full.coveragePct, 100);
  for (const key of ['reviews', 'velocity', 'favorites', 'shopSales', 'rank']) {
    assert.ok(full.signals[key] > 0, `${key} must contribute to the blend`);
  }

  // Favourites alone must move the number: more favourites → more modelled demand.
  const lowFav = estimateBlendedDemand({ reviews: 120, favorites: 50, listingAgeDays: 365 });
  const highFav = estimateBlendedDemand({ reviews: 120, favorites: 5000, listingAgeDays: 365 });
  assert.ok(highFav.monthlyUnits > lowFav.monthlyUnits, 'favourites must raise the estimate');

  const enriched = enrichEtsyListing(
    { id: 'etsy-1', listingId: 1, title: 'Personalized Name Necklace 18k Gold', price: 42, reviews: null, rawSource: 'Live Etsy search index' },
    { competitorListings: 38, rank: 3, nicheMedianPrice: 38 }
  );
  assert.equal(enriched.estimate.monthlyUnits.status, 'modelled');
  assert.ok(enriched.estimate.monthlyUnits.value > 0);
  assert.ok(enriched.estimate.monthlyRevenue.value > 0);
  assert.equal(enriched.estimate.model, 'blended');
  assert.equal(enriched.estimate.coveragePct, 20);
  assert.equal(enriched.signals.searchRank, 3);
  assert.match(enriched.estimate.formula, /Blended velocity model/);
  assert.ok(enriched.estimate.competition.score != null);
  assert.equal(enriched.subcategory.key, 'necklace');
  assert.ok(enriched.profit.netProfit.value > 0, 'net profit/unit must be filled from the real price');
});

test('METRICS: a listing without a published price falls back to the niche median and says so', () => {
  const enriched = enrichEtsyListing(
    { id: 'etsy-2', listingId: 2, title: 'Canvas Tote Bag Reusable Shopper', price: null, reviews: null, rawSource: 'Live Etsy search index' },
    { competitorListings: 30, rank: 5, nicheMedianPrice: 24 }
  );
  assert.equal(enriched.price, 24);
  assert.equal(enriched.priceStatus, 'estimated');
  assert.match(enriched.priceSource, /niche median/);
  assert.ok(enriched.estimate.monthlyUnits.value > 0);
});

/* ------------------------- 10. TASK 41: AUTHENTIC IMAGES / CARD SIGNALS ------------------------- */

test('IMAGES: only authentic i.etsystatic.com photos (or our own clean tiles) are allowed', () => {
  assert.deepEqual(ETSY_IMAGE_HOSTS, ['etsystatic.com']);
  assert.equal(isEtsyListingImage('https://i.etsystatic.com/123/r/il/abc/def/il_1080xN.123.jpg'), true);
  assert.equal(isEtsyListingImage('https://i2.etsystatic.com/123/il_fullxfull.1.jpg'), true);
  assert.equal(isEtsyListingImage('/images/etsy-default.svg'), true);
  assert.equal(isEtsyListingImage('/images/etsy-digital.svg'), true);
  assert.equal(isEtsyListingImage('https://ih1.redbubble.net/image/123.jpg'), false, 'third-party marketplace banners are rejected');
  assert.equal(isEtsyListingImage('https://imgs.search.brave.com/abc/rs:fit/x.jpg'), false, 'search-proxy mirrors are rejected');
  assert.equal(isEtsyListingImage('https://cdn.shopify.com/x.jpg'), false);
  assert.equal(isEtsyListingImage(null), false);
  assert.equal(isEtsyListingImage(''), false);
});

test('IMAGES: a non-authentic image URL is stripped before it reaches the card', () => {
  const enriched = enrichEtsyListing(
    { id: 'etsy-3', listingId: 3, title: 'Ceramic Mug', price: 18, imageUrl: 'https://ih1.redbubble.net/x.jpg', rawSource: 'Live Etsy search index' },
    { competitorListings: 20, rank: 6, nicheMedianPrice: 18 }
  );
  assert.equal(enriched.imageUrl, null, 'Redbubble banner must never be shown');
  const ok = enrichEtsyListing(
    { id: 'etsy-4', listingId: 4, title: 'Ceramic Mug', price: 18, imageUrl: 'https://i.etsystatic.com/1/r/il/a/b/il_1080xN.1.jpg', rawSource: 'Live Etsy search index' },
    { competitorListings: 20, rank: 6, nicheMedianPrice: 18 }
  );
  assert.match(ok.imageUrl, /etsystatic\.com/);
});

test('UI: the product card shows the exact review / favourite / coverage signals', () => {
  const card = readFileSync(new URL('../src/components/EtsyProductCard.tsx', import.meta.url), 'utf8');
  assert.match(card, /data-etsy-signals="true"/);
  assert.match(card, /data-etsy-signal=\{chip\.key\}/);
  assert.ok(card.includes("label: 'Reviews'"), 'review count shown inline');
  assert.ok(card.includes("label: 'Favourites'"), 'favourites shown inline');
  assert.ok(card.includes("label: 'Signal'"), 'signal coverage shown inline');
  assert.match(card, /blended velocity model/);
  assert.match(card, /1688-AliExpress/, 'supplier button advertises all 8 partners');
});

test('UI: the suppliers drawer renders landed cost, coverage and every partner row', () => {
  const view = readFileSync(new URL('../src/components/EtsyResearchView.tsx', import.meta.url), 'utf8');
  assert.match(view, /data-etsy-supplier-count=/);
  assert.match(view, /verified partners/);
  assert.match(view, /landed \$/);
  assert.match(view, /opt\.covers/);
  assert.match(view, /opt\.altUrl/);
});

test('CATEGORY RESCUE: a throttled niche only reuses listings that truly belong to it', () => {
  assert.deepEqual(ETSY_CATEGORY_SUBCATEGORIES.jewelry, ['necklace', 'ring', 'earrings']);
  const necklace = { title: 'Personalized Name Necklace 18k Gold' };
  const tote = { title: 'Canvas Tote Bag Reusable Shopper' };
  const planner = { title: 'Digital Planner Printable PDF', isDigital: true };
  assert.equal(etsyListingMatchesCategory(necklace, 'jewelry'), true);
  assert.equal(etsyListingMatchesCategory(tote, 'jewelry'), false);
  assert.equal(etsyListingMatchesCategory(tote, 'bags'), true);
  assert.equal(etsyListingMatchesCategory(tote, 'apparel'), false);
  assert.equal(etsyListingMatchesCategory(planner, 'digital'), true);
  assert.equal(etsyListingMatchesCategory(planner, 'home'), false);
  assert.equal(etsyListingMatchesCategory(necklace, 'all'), true, 'the mixed feed keeps everything');
});
