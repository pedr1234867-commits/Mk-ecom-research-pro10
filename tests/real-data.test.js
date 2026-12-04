import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFinancials } from '../server/engines/feeEngine.js';
import { estimateBsrDemand, estimateShopifyDemand, categoryKeyFromAmazonLabel } from '../server/engines/bsrEngine.js';
import { fetchLiveProductFromUrl, fetchAmazonDpDirect, parseAmazonHtmlFields } from '../server/engines/supplierEngine.js';
import { readFileSync } from 'node:fs';

/**
 * STRICT ZERO-FAKE-DATA RULES
 * 1. Monthly sales exist ONLY when a real BSR (or user-entered units) exists.
 * 2. Profit margin exists ONLY when a real supplier cost exists.
 * 3. Real Amazon /dp page data (BSR, seller, FBA, ratings) is parsed verbatim — never guesswork.
 */

test('ZERO-FAKE: no BSR and no user units ⇒ monthly/daily/yearly sales stay null', () => {
  const r = estimateBsrDemand({ bsr: null, monthlyEstSales: null, category: 'home_kitchen', sellingPrice: null });
  assert.equal(r.monthlyUnits.value, null);
  assert.equal(r.dailyUnits.value, null);
  assert.equal(r.yearlyUnits.value, null);
  assert.equal(r.bsr.value, null);
  assert.equal(r.bsr.status, 'missing');
  assert.ok(/BSR/i.test(r.monthlyUnits.source));
});

test('ZERO-FAKE: a real BSR produces a sales forecast labelled from the real rank', () => {
  const r = estimateBsrDemand({ bsr: 1200, category: 'home_kitchen' });
  assert.ok(typeof r.monthlyUnits.value === 'number' && r.monthlyUnits.value > 0);
  assert.equal(r.bsr.status, 'verified');
  assert.match(String(r.bsr.source), /BSR #1,200/);
});

test('ZERO-FAKE: no supplier cost ⇒ net profit / margin / ROI are null, never 0 or invented', () => {
  const fin = calculateFinancials({
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: 29.99, status: 'verified', source: 'Amazon buybox' },
    supplierCost: { value: null, status: 'missing', source: 'Not entered' },
    weightLb: { value: 1, status: 'verified', source: 'Amazon specs' },
    inboundShipping: { value: null, status: 'missing', source: 'Not entered' },
    customsDutyRate: 0.03,
    adTacosRate: 0.1,
  });
  assert.equal(fin.active.netProfit.value, null);
  assert.equal(fin.active.marginPct.value, null);
  assert.equal(fin.active.roiPct.value, null);
});

test('ZERO-FAKE: a real supplier cost produces a real margin and is labelled verified', () => {
  const fin = calculateFinancials({
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: 29.99, status: 'verified', source: 'Amazon buybox' },
    supplierCost: { value: 6.5, status: 'verified', source: 'Real Alibaba quote' },
    weightLb: { value: 1, status: 'verified', source: 'Amazon specs' },
    inboundShipping: { value: 1.2, status: 'verified', source: 'Freight quote' },
    customsDutyRate: 0.03,
    adTacosRate: 0.1,
  });
  assert.ok(fin.active.netProfit.value > 0);
  assert.ok(fin.active.marginPct.value > 0);
  assert.equal(fin.inputs.supplierCost.status, 'verified');
});

test('REAL /dp page: ScraperAPI product payload is parsed into real BSR, seller, FBA and ratings', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        name: 'REAL TEST PRODUCT — Stainless Vacuum Bottle 32oz',
        brand: 'RealBrand',
        pricing: '$34.99',
        average_rating: 4.6,
        total_reviews: 18432,
        sold_by: 'Sold by RealBrand Official',
        ships_from: 'Amazon',
        product_information: {
          item_weight: '1.2 pounds',
          best_sellers_rank: ['#1,432 in Home & Kitchen (See Top 100)', '#12 in Tumblers & Water Glasses'],
        },
        high_res_images: ['https://m.media-amazon.com/images/I/realtest.jpg'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  try {
    const product = await fetchLiveProductFromUrl('https://www.amazon.com/dp/B0REALTEST', {
      scraperApiKey: 'test-key-1',
    });
    assert.equal(product.bsr, 1432, 'real BSR must be parsed from the /dp page');
    assert.equal(product.sellerName, 'RealBrand Official');
    assert.equal(product.isFba, true, 'ships from Amazon ⇒ FBA');
    assert.equal(product.ratingsTotal, 18432);
    assert.equal(product.rating, 4.6);
    assert.equal(product.sellingPrice.value, 34.99);
    assert.match(String(product.bsrCategory), /Home & Kitchen/);
    assert.ok(product.verifiedFields.includes('bsr'));
    assert.ok(product.verifiedFields.includes('seller'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('REAL /dp page: when Amazon publishes no rank, BSR stays null (no invented values)', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        name: 'NO RANK PRODUCT',
        pricing: '$19.99',
        average_rating: null,
        total_reviews: 0,
        product_information: { item_weight: '8 ounces' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  try {
    const product = await fetchLiveProductFromUrl('https://www.amazon.com/dp/B0NORANK01', {
      scraperApiKey: 'test-key-1',
    });
    assert.equal(product.bsr, null);
    assert.equal(product.sellerName, null);
    assert.equal(product.isFba, null);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('REAL page HTML parser: extracts BSR, category, seller, FBA and reviews — never guesses', () => {
  const html = `
    <span id="productTitle"> Real Bottle 32oz </span>
    <span class="a-offscreen">$34.99</span>
    Best Sellers Rank: #1,432 in Home &amp; Kitchen (See Top 100)
    <a id="sellerProfileTriggerId">RealBrand Official</a>
    <div>Ships from <span>Amazon</span></div>
    <span>4.6 out of 5 stars</span>
    <span id="acrCustomerReviewText">18,432 ratings</span>`;
  const p = parseAmazonHtmlFields(html);
  assert.equal(p.bsr, 1432);
  assert.equal(p.bsrCategory, 'Home & Kitchen');
  assert.equal(p.seller, 'RealBrand Official');
  assert.equal(p.shipsFrom, 'Amazon');
  assert.equal(p.rating, 4.6);
  assert.equal(p.reviews, 18432);
  assert.equal(p.price, 34.99);

  const blank = parseAmazonHtmlFields('<html><body>nothing here</body></html>');
  assert.equal(blank.bsr, null);
  assert.equal(blank.seller, null);
  assert.equal(blank.price, null);
});

test('SHOPIFY ESTIMATE: always returns a labelled store estimate, never a fake Amazon BSR', () => {
  const est = estimateShopifyDemand({
    category: 'home_kitchen',
    sellingPrice: 29.99,
    reviews: 1200,
    rating: 4.5,
    storeRank: 40,
    netProfit: 8,
  });
  assert.ok(est.monthlyUnits.value > 0, 'Shopify cards must never be empty');
  assert.equal(est.monthlyUnits.status, 'estimated');
  assert.equal(est.isShopifyEstimate, true);
  assert.equal(est.bsr.value, null, 'Shopify must NEVER carry an Amazon BSR');
  assert.match(est.monthlyUnits.source, /Shopify Store Est\./);
  assert.match(est.monthlyUnits.source, /reviews|store rank|price velocity/);
  assert.ok(est.monthlyRevenue.value > 0);
  assert.ok(est.monthlyProfit.value > 0);

  // No signals at all → still a bounded, labelled estimate (never NaN / null / invented BSR)
  const bare = estimateShopifyDemand({ category: 'unknown_cat', sellingPrice: 12 });
  assert.ok(bare.monthlyUnits.value >= 5);
  assert.equal(bare.bsr.value, null);
  assert.equal(bare.monthlyUnits.status, 'estimated');
});

test('SHOPIFY vs AMAZON: Amazon stays strict (no BSR = no sales), Shopify never asks for a BSR', () => {
  const amazon = estimateBsrDemand({ bsr: null, category: 'home_kitchen', sellingPrice: 25 });
  assert.equal(amazon.monthlyUnits.value, null, 'Amazon with no real BSR must stay null');
  assert.equal(amazon.monthlyUnits.status, 'missing');

  const shopify = estimateShopifyDemand({ category: 'home_kitchen', sellingPrice: 25 });
  assert.notEqual(shopify.monthlyUnits.value, null);
  assert.equal(shopify.bsr.value, null);
});

test('DIRECT /dp FETCH: 8s AbortController cap, honest failure — never hangs on Vercel', async () => {
  const started = Date.now();
  const noKey = await fetchAmazonDpDirect('B000809QN4', {});
  assert.equal(noKey.tier, 'no-key');
  assert.equal(noKey.fields.bsr, null);

  const badKey = await fetchAmazonDpDirect('B000809QN4', { scraperApiKey: 'FAKEKEY123' });
  assert.equal(badKey.ok, false);
  assert.equal(badKey.status, 401);
  assert.equal(badKey.fields.bsr, null, 'a failed fetch must never invent a BSR');
  assert.ok(Date.now() - started < 15000, 'direct fetch must fail fast, not hang');
});

test('CARD UI: exactly ONE "Fetch Real BSR" control per card (no duplicate link)', () => {
  const card = readFileSync(new URL('../src/components/ProductGridCard.tsx', import.meta.url), 'utf8');
  const occurrences = (card.match(/Fetch Real BSR →/g) || []).length;
  assert.equal(occurrences, 1, `expected exactly one Fetch Real BSR control, found ${occurrences}`);
});

test('BSR PARSER: every real Amazon rank layout works, and a "#1 Best Seller" badge is NOT a rank', () => {
  const wrap = (inner) => `<html><body>${inner}</body></html>`;
  const cases = [
    ['Best Sellers Rank: #56,691 in Home &amp; Kitchen (See Top 100 in Home &amp; Kitchen)', 56691, 'Home & Kitchen'],
    ['<span class="a-list-item">Best Sellers Rank: #27 in Pet Supplies</span>', 27, 'Pet Supplies'],
    ['Best Sellers Rank: </span><span>1,204 in Beauty &amp; Personal Care', 1204, 'Beauty & Personal Care'],
    ['<a href="/gp/bestsellers/home-garden/1">#8,410 in Home &amp; Kitchen</a>', 8410, 'Home & Kitchen'],
  ];
  for (const [html, bsr, cat] of cases) {
    const p = parseAmazonHtmlFields(wrap(html));
    assert.equal(p.bsr, bsr, `failed layout: ${html}`);
    assert.equal(p.bsrCategory, cat);
  }
  const badge = parseAmazonHtmlFields(wrap('<span>#1 Best Seller in Kitchen Utensils</span>'));
  assert.equal(badge.bsr, null, 'a Best Seller badge is not a Best Sellers Rank');
  const empty = parseAmazonHtmlFields(wrap('<div>Free delivery on this item</div>'));
  assert.equal(empty.bsr, null);
});

test('BSR→SALES CURVE uses the REAL Amazon rank category, not a title guess', () => {
  assert.equal(categoryKeyFromAmazonLabel('Home & Kitchen'), 'home_kitchen');
  assert.equal(categoryKeyFromAmazonLabel('Beauty & Personal Care'), 'beauty_health');
  assert.equal(categoryKeyFromAmazonLabel('Pet Supplies'), 'pet_supplies');
  assert.equal(categoryKeyFromAmazonLabel('Electronics'), 'electronics');
  assert.equal(categoryKeyFromAmazonLabel('Clothing, Shoes & Jewelry'), 'apparel');
  assert.equal(categoryKeyFromAmazonLabel('Nonsense Category'), null);
});

test('GUEST ACCESS: the /dp route no longer blocks guests behind an instant 402 signup wall', () => {
  const src = readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  const route = src.slice(src.indexOf("app.post('/api/amazon/product-details'"), src.indexOf("app.post('/api/amazon/enrich-batch'"));
  assert.ok(!/requiresSignup:\s*true/.test(route), 'guests must not be walled off from the free quota');
  assert.ok(/quota\.exhausted/.test(route), 'quota exhaustion is still enforced');
  assert.ok(/ok:\s*true/.test(route), 'the response exposes an explicit ok flag');
  assert.ok(/maxDuration/.test(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')), 'Vercel function budget must be raised');
});

test('PERSISTENCE: real /dp writes are flushed to Supabase before the response (no lost saves)', () => {
  const src = readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  const dp = src.slice(src.indexOf("app.post('/api/amazon/product-details'"), src.indexOf("app.post('/api/amazon/enrich-batch'"));
  assert.ok(/await waitForPendingWrites\(\)/.test(dp), 'the /dp route must flush pending Supabase writes');
  const bsr = src.slice(src.indexOf("app.get('/api/amazon/bsr'"), src.indexOf("app.post('/api/amazon/enrich-batch'"));
  assert.ok(/await waitForPendingWrites\(\)/.test(bsr), 'the /bsr route must flush pending Supabase writes');
});

test('DEVICE CACHE: a verified /dp result keeps showing after reload even if the server DB is down', () => {
  const src = readFileSync(new URL('../src/utils/localRealData.ts', import.meta.url), 'utf8');
  assert.ok(/saveLocalRealData/.test(src) && /applyLocalRealData/.test(src));
  assert.ok(/bsrVerifiedFromDp: true/.test(src), 'device-cached values must be marked as verified real data');
  assert.ok(/localStorage/.test(src));
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(/applyLocalRealData\(p\)/.test(app), 'catalogue must apply the device cache on load');
});

test('OUTER CARD: the fetch control is a real <button type="button"> that stops propagation', () => {
  const card = readFileSync(new URL('../src/components/ProductGridCard.tsx', import.meta.url), 'utf8');
  const block = card.slice(card.indexOf('Fetch Real BSR →') - 1200, card.indexOf('Fetch Real BSR →') + 40);
  assert.ok(/type="button"/.test(block), 'must be an explicit button');
  assert.ok(/e\.stopPropagation\(\)/.test(block), 'must not bubble into the card click');
  assert.ok(/onFetchAsinData\?\.\(product\)/.test(block), 'must call the shared fetch handler');
});

test('GLOBAL SYNC: a Calculator fetch also updates the outer cards (single shared patch path)', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(/const applyFetchedRealData = /.test(app), 'App must expose one global sync function');
  const fn = app.slice(app.indexOf('const applyFetchedRealData = '), app.indexOf('const handleFetchAsinData'));
  for (const setter of ['setAllCatalog', 'setSavedItems', 'setCompareItems', 'setActiveProduct']) {
    assert.ok(fn.includes(setter), `global sync must patch ${setter}`);
  }
  assert.ok(/saveLocalRealData\(/.test(fn), 'global sync must persist to the device cache');
  const analyzer = readFileSync(new URL('../src/components/AnalyzerView.tsx', import.meta.url), 'utf8');
  assert.ok(/onRealDataFetched\?\.\(/.test(analyzer), 'AnalyzerView must report its fetch to the global sync');
  assert.ok(/productId: draft\.id/.test(analyzer), 'AnalyzerView must send the catalogue id');
  assert.ok(/onRealDataFetched=\{applyFetchedRealData\}/.test(app), 'App must pass the sync fn to AnalyzerView');
});

test('EVERY ProductGridCard render site passes onFetchAsinData (the Dashboard bug that made the button dead)', () => {
  const files = ['../src/App.tsx', '../src/components/DashboardView.tsx', '../src/components/BlackBoxFinderView.tsx'];
  let sites = 0;
  for (const f of files) {
    let src = '';
    try {
      src = readFileSync(new URL(f, import.meta.url), 'utf8');
    } catch {
      continue;
    }
    // every <ProductGridCard ... /> block must include the fetch wiring
    const blocks = src.match(/<ProductGridCard[\s\S]*?\/>/g) || [];
    for (const block of blocks) {
      sites++;
      assert.ok(
        /onFetchAsinData=\{/.test(block),
        `${f}: a <ProductGridCard/> is rendered without onFetchAsinData — the button would do nothing`
      );
      assert.ok(/asinFetching=/.test(block), `${f}: a <ProductGridCard/> is missing asinFetching (no spinner)`);
    }
  }
  assert.ok(sites >= 2, 'expected at least the App grid and the Dashboard trending grid');
});

test('CALCULATOR uses the exact same handler as the outer cards (no duplicated fetch logic)', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const analyzer = readFileSync(new URL('../src/components/AnalyzerView.tsx', import.meta.url), 'utf8');
  assert.ok(/onFetchRealBsr=\{handleFetchAsinData\}/.test(app), 'Calculator must receive the shared handler');
  assert.ok(/if \(onFetchRealBsr\) \{/.test(analyzer), 'Calculator must prefer the shared handler');
  assert.ok(/relative z-30/.test(readFileSync(new URL('../src/components/ProductGridCard.tsx', import.meta.url), 'utf8')), 'card triggers must be z-30');
});

test('OPTIMISTIC SAVE: bookmark + counters update before the network, revert only on failure', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const start = app.indexOf('const handleSaveProduct = async');
  const save = app.slice(start, app.indexOf('const handleDeleteSaved = async'));
  assert.ok(/setSavedItems\(\(items\) => \[\{ \.\.\.p, isSaved: true \}, \.\.\.items\]\)/.test(save), 'save must optimistically prepend');
  assert.ok(save.indexOf('setSavedItems') < save.indexOf("await fetch('/api/saved'"), 'state must update BEFORE the request');
  assert.ok(/catch \{[\s\S]*?setSavedItems\(snapshot\)/.test(save), 'save must revert on failure');

  const del = app.slice(app.indexOf('const handleDeleteSaved = async'), app.indexOf('const handleToggleSaveProduct'));
  assert.ok(/setSavedItems\(\(items\) => items\.filter/.test(del), 'unsave must optimistically remove');
  assert.ok(del.indexOf('setSavedItems') < del.indexOf('await fetch('), 'removal must happen before the request');
  assert.ok(/handleToggleSaveProduct/.test(app) && /onToggleSave=\{handleToggleSaveProduct\}/.test(app), 'cards must use the toggle');
});

test('COMPARE PICKER: searchable input + filtered dropdown replaces the plain select', () => {
  const cmp = readFileSync(new URL('../src/components/CompareView.tsx', import.meta.url), 'utf8');
  assert.ok(!/<select[\s\S]*?Add product to compare/.test(cmp), 'the plain long dropdown must be gone');
  assert.ok(/placeholder="\+ Add product to compare/.test(cmp), 'a search input must offer the same affordance');
  assert.ok(/const results = useMemo\(/.test(cmp), 'results must be filtered as you type');
  assert.ok(/p\.asin/.test(cmp) && /p\.category/.test(cmp), 'search must cover title, category and ASIN');
  assert.ok(/onAdd\(p\.id\)/.test(cmp), 'clicking a result must add it to the comparison');
});

// ==================== AUTOMATIC SMART DEFAULTS (always labelled Est.) ====================
import { enrichProduct } from '../server/index.js';

test('AUTO PROFIT: missing supplier cost/weight are pre-filled as 25% of price and 0.45 lb — labelled estimated, never verified', () => {
  const p = enrichProduct({
    id: 'auto-1',
    title: 'Test Widget',
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: 40, status: 'verified', source: 'Amazon listing' },
    supplierCost: null,
    weightLb: null,
  });
  const inputs = p.financials.inputs;
  assert.equal(inputs.supplierCost.value, 10, '25% of a $40 selling price');
  assert.equal(inputs.supplierCost.status, 'estimated', 'must be labelled EST, not VER');
  assert.equal(inputs.weightLb.value, 0.45);
  assert.equal(inputs.weightLb.status, 'estimated');
  assert.notEqual(p.financials.active.netProfit.value, null, 'net profit must be complete automatically');
  assert.notEqual(p.financials.active.marginPct.value, null, 'margin must be complete automatically');
  assert.notEqual(p.financials.active.fbaFulfillmentFee.value, null, 'FBA fee breakdown must be complete');
});

test('AUTO PROFIT: a real user quote/weight overrides the baseline and stays VERIFIED', () => {
  const p = enrichProduct({
    id: 'auto-2',
    title: 'Test Widget',
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: 40,
    supplierCost: { value: 4.25, status: 'verified', source: 'Verified supplier quote (user entered)' },
    weightLb: { value: 1.2, status: 'verified', source: 'User-verified packaged weight' },
  });
  assert.equal(p.financials.inputs.supplierCost.value, 4.25);
  assert.equal(p.financials.inputs.supplierCost.status, 'verified');
  assert.equal(p.financials.inputs.weightLb.value, 1.2);
  assert.equal(p.financials.inputs.weightLb.status, 'verified');
});

test('AUTO PROFIT: estimates are never persisted as real inputs (only VER is saved)', () => {
  const analyzer = readFileSync(new URL('../src/components/AnalyzerView.tsx', import.meta.url), 'utf8');
  const start = analyzer.indexOf("const verifiedCost");
  const save = analyzer.slice(start, analyzer.indexOf('const handleRunSupplierLookup'));
  assert.ok(/status === 'verified'/.test(save), 'the save call must be gated on verified provenance');
  assert.ok(/supplierCost: verifiedCost/.test(save) && /weightLb: verifiedWeight/.test(save), 'estimates must be stripped before saving');
});

test('MONTHLY PROFIT CARD: net profit per unit x monthly sales + 15% conservative share', () => {
  const analyzer = readFileSync(new URL('../src/components/AnalyzerView.tsx', import.meta.url), 'utf8');
  assert.ok(/Est\. Monthly Net Profit/.test(analyzer), 'the projection card must exist in the calculator');
  assert.ok(/unitProfitValue \* monthlyUnitsValue/.test(analyzer), 'full market share = unit profit x monthly units');
  assert.ok(/0\.15/.test(analyzer), 'a 15% conservative market-share figure must be computed');
  assert.ok(/Full Market Share/.test(analyzer) && /15% Conservative Share/.test(analyzer), 'both figures must be shown');
});

test('CARD BADGE: estimated supplier cost shows a subtle Est. tag next to the margin', () => {
  const card = readFileSync(new URL('../src/components/ProductGridCard.tsx', import.meta.url), 'utf8');
  assert.ok(/supplierCostIsEstimate/.test(card) && /Est\./.test(card), 'the margin chip needs the Est. tag');
});

// ==================== SaaS REVENUE PROTECTION ====================
test('FRESH WEEKLY DROP: deterministic weekly slice + real <7-day pulls, never random per render', () => {
  const base = { title: 'Same Product', platform: 'amazon', category: 'home_kitchen', sellingPrice: 20 };
  const a = enrichProduct({ ...base, id: 'drop-check-1' });
  const b = enrichProduct({ ...base, id: 'drop-check-1' });
  assert.equal(a.isFreshDrop, b.isFreshDrop, 'the same product must keep the same badge all week');
  assert.ok(a.freshDropWeekStart, 'the week start must be exposed for the tooltip');

  // a genuinely fresh /dp pull always qualifies
  const fresh = enrichProduct({
    ...base,
    id: 'not-in-rotation-xyz',
    dpVerifiedAt: new Date().toISOString(),
  });
  assert.equal(fresh.isFreshDrop, true, 'a real pull from the last 7 days is always a fresh drop');

  // roughly a fifth of the catalog rotates in any given week
  const hits = Array.from({ length: 400 }, (_, i) =>
    enrichProduct({ ...base, id: `slice-${i}` }).isFreshDrop,
  ).filter(Boolean).length;
  assert.ok(hits > 40 && hits < 130, `expected ~20% of the catalog each week, got ${hits}/400`);
});

test('FREE SAVED CAP: 6th save opens the Pro upgrade modal; Pro/Owner/VIP are unlimited', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const save = app.slice(app.indexOf('const handleSaveProduct = async'), app.indexOf('const handleDeleteSaved = async'));
  assert.ok(/ent\?\.saved/.test(save), 'the cap must come from the server-resolved tier');
  assert.ok(/savedItems\.length >= SAVED_LIMIT/.test(save), 'the cap must block the next save');
  assert.ok(/openUpgradeModal\(/.test(save), 'a blocked save must open the upgrade modal');
  assert.ok(/\$39\/mo|Pro Plus/.test(save), 'the prompt must point at the plan that lifts the cap');
  assert.ok(!/isPro \|\|/.test(save.split('openUpgradeModal')[0].split('if (')[1] || ''), 'owner/VIP must be exempt via isPro');

  const server = readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  assert.ok(/status\(402\)/.test(server) && /ent\.saved/.test(server), 'the server must backstop the cap by tier');
  assert.ok(/x-saved-implicit/.test(server) && /x-saved-implicit/.test(app), 'comparison adds must bypass the cap so that feature keeps working');
});

test('CSV EXPORT is Pro/Owner only and opens the $19/mo upgrade modal for free users', () => {
  const saved = readFileSync(new URL('../src/components/SavedView.tsx', import.meta.url), 'utf8');
  const csv = saved.slice(saved.indexOf('const handleExportCsv'), saved.indexOf('const handleExportExcel'));
  assert.ok(/if \(!exportAllowed\)/.test(csv), 'CSV must be gated on the export capability (Owner + Pro Plus)');
  assert.ok(/onRequirePro\(/.test(csv) && /Pro Plus/.test(csv), 'a blocked export must ask for the Pro Plus upgrade');
  assert.ok(!/exportProductsToCsv\(filtered\)\s*;[\s\S]{0,60}catch/.test(csv.split('return;')[0] || ''), 'nothing may be generated before the gate');
});

test('FRESH DROP BADGE renders on the product card', () => {
  const card = readFileSync(new URL('../src/components/ProductGridCard.tsx', import.meta.url), 'utf8');
  assert.ok(/product\.isFreshDrop/.test(card), 'the card must read the flag');
  assert.ok(/Fresh Weekly Drop/.test(card), 'the badge text must be present');
});
