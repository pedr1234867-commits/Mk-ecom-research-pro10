import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { calculateFinancials } from '../server/engines/feeEngine.js';
import { analyzeAuthenticityRisk } from '../server/engines/authenticityEngine.js';
import { generateProductReview } from '../server/engines/reviewEngine.js';
import { estimateBsrDemand, fetchKeepaHistory } from '../server/engines/bsrEngine.js';
import { analyzeWinningAndSaturation, selectDailyWinningPick } from '../server/engines/winningEngine.js';
import { getOrderedScraperKeys, searchLiveAmazonProducts } from '../server/engines/supplierEngine.js';
import {
  setCachedAsin,
  getCachedAsin,
  getAsinCacheSummary,
  readStore,
  writeStore,
  getDailyQuotaStatus,
  incrementDailyQuotaUsage,
} from '../server/db.js';
import { createApp } from '../server/index.js';

test('Amazon FBA fees, profit, ROI, and exact break-even calculation', () => {
  const result = calculateFinancials({
    platform: 'amazon',
    category: 'home_kitchen', // 15% referral
    sellingPrice: { value: 30.0, status: 'verified', source: 'Test' },
    supplierCost: { value: 5.0, status: 'verified', source: 'Test' },
    weightLb: { value: 1.0, status: 'verified', source: 'Test' },
    dimensionsIn: { length: 10, width: 4, height: 4 },
    inboundShipping: { value: 1.5, status: 'verified', source: 'Test' },
    customsDutyRate: 0.0,
    adTacosRate: 0.0,
  });

  assert.equal(result.inputs.landedUnitCost.value, 6.5);
  assert.equal(result.inputs.landedUnitCost.status, 'verified');
  assert.equal(result.amazon.referralFee.value, 4.5); // 15% of $30
  assert.equal(result.amazon.fbaFulfillmentFee.status, 'verified');
  assert.ok(result.amazon.netProfit.value > 10);
  assert.ok(result.amazon.roiPct.value > 150);

  // Verify break-even algebra: at breakEvenPrice, profit should be ~0
  const bePrice = result.amazon.breakEvenPrice.value;
  assert.ok(bePrice > 6.5 && bePrice < 20);
  const atBe = calculateFinancials({
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: bePrice, status: 'verified', source: 'BE Check' },
    supplierCost: { value: 5.0, status: 'verified', source: 'Test' },
    weightLb: { value: 1.0, status: 'verified', source: 'Test' },
    dimensionsIn: { length: 10, width: 4, height: 4 },
    inboundShipping: { value: 1.5, status: 'verified', source: 'Test' },
    customsDutyRate: 0.0,
    adTacosRate: 0.0,
  });
  assert.ok(Math.abs(atBe.amazon.netProfit.value) <= 0.05, `Expected ~0 profit at BE, got ${atBe.amazon.netProfit.value}`);
});

test('Shopify payment fees, outbound shipping, profit, and break-even calculation', () => {
  const result = calculateFinancials({
    platform: 'shopify',
    shopifyPlan: 'basic', // 2.9% + $0.30
    sellingPrice: { value: 50.0, status: 'verified', source: 'Shopify JSON' },
    supplierCost: { value: 8.0, status: 'verified', source: 'Factory quote' },
    weightLb: { value: 0.5, status: 'verified', source: 'Shopify JSON' },
    inboundShipping: { value: 1.5, status: 'verified', source: 'Freight quote' },
    shopifyOutboundShipping: { value: 5.0, status: 'verified', source: '3PL rate' },
    shopifyCpa: { value: 10.0, status: 'estimated', source: 'Meta CPA' },
  });

  // Payment fee = 50 * 0.029 + 0.30 = 1.75
  assert.equal(result.shopify.paymentFee.value, 1.75);
  // Landed = 9.50, Total Fees = 1.75 + 5.00 + 10.00 = 16.75, Net = 50 - 9.50 - 16.75 = 23.75
  assert.equal(result.shopify.netProfit.value, 23.75);
  assert.equal(result.shopify.netProfit.status, 'estimated'); // weakest link due to estimated CPA
  assert.equal(result.shopify.marginPct.value, 47.5);
  assert.equal(result.shopify.roiPct.value, 250);
});

test('Strict honesty: NEVER invents missing prices, weights, or fake profit', () => {
  const result = calculateFinancials({
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: 39.99, status: 'verified', source: 'Observed' },
    supplierCost: { value: null, status: 'missing', source: 'No quote' },
    weightLb: { value: null, status: 'missing', source: 'Missing' },
  });

  assert.equal(result.inputs.supplierCost.value, null);
  assert.equal(result.inputs.supplierCost.status, 'missing');
  assert.equal(result.inputs.landedUnitCost.value, null);
  assert.equal(result.inputs.landedUnitCost.status, 'missing');
  assert.equal(result.amazon.fbaFulfillmentFee.value, null);
  assert.equal(result.amazon.fbaFulfillmentFee.status, 'missing');
  assert.equal(result.amazon.netProfit.value, null);
  assert.equal(result.amazon.netProfit.status, 'missing');
  assert.equal(result.amazon.roiPct.value, null);
  assert.ok(result.dataIntegrity.counts.missing >= 4);
});

test('Counterfeit & Brand Authenticity Detection: Apple AirPods $14.50 -> CRITICAL', () => {
  const risk = analyzeAuthenticityRisk({
    title: 'Apple AirPods Pro (2nd Gen) MagSafe Earbuds OEM 1:1',
    brand: 'Apple',
    supplierName: 'Shenzhen Wholesale Alibaba',
    sellingPrice: { value: 189, status: 'verified' },
    supplierCost: { value: 14.5, status: 'verified' },
  });

  assert.equal(risk.level, 'CRITICAL');
  assert.equal(risk.isCounterfeitLikely, true);
  assert.ok(risk.riskScore >= 85);
  assert.ok(risk.signals.some((s) => s.code === 'SUPPLIER_PRICE_COUNTERFEIT_ANOMALY'));
  assert.ok(risk.signals.some((s) => s.code === 'COUNTERFEIT_KEYWORD'));
  assert.ok(risk.matchedBrands.some((b) => b.brand === 'Apple'));
});

test('Counterfeit & Brand Authenticity Detection: Nike Sneakers -> CRITICAL', () => {
  const risk = analyzeAuthenticityRisk({
    title: "Nike Air Force 1 '07 Low White Sneakers",
    brand: 'Nike',
    supplierName: 'DHgate Footwear',
    sellingPrice: { value: 110, status: 'verified' },
    supplierCost: { value: 22, status: 'verified' },
  });

  assert.equal(risk.level, 'CRITICAL');
  assert.ok(risk.matchedBrands.some((b) => b.brand === 'Nike'));
  assert.ok(risk.signals.some((s) => s.code === 'SUPPLIER_PRICE_COUNTERFEIT_ANOMALY'));
});

test('Counterfeit Detection nuance: Compatible accessory -> MODERATE, Private Label -> LOW', () => {
  const compatible = analyzeAuthenticityRisk({
    title: 'Silicone Sport Watch Band Compatible with Apple Watch 45mm',
    brand: 'FlexLoop',
    sellingPrice: { value: 18.99, status: 'verified' },
    supplierCost: { value: 1.95, status: 'verified' },
  });
  assert.equal(compatible.level, 'MODERATE');
  assert.equal(compatible.isCompatibleAccessory, true);

  const cleanPl = analyzeAuthenticityRisk({
    title: '40oz Vacuum Insulated Stainless Steel Travel Tumbler',
    brand: 'ArcticSip',
    sellingPrice: { value: 29.99, status: 'verified' },
    supplierCost: { value: 4.85, status: 'verified' },
  });
  assert.equal(cleanPl.level, 'LOW');
  assert.ok(cleanPl.riskScore < 20);
});

test('Review engine produces short professional summary + expandable full analysis', () => {
  const product = {
    title: 'Insulated Travel Tumbler',
    brand: 'ArcticSip',
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: 29.99, status: 'verified', source: 'Verified' },
    supplierCost: { value: 4.85, status: 'verified', source: 'Verified' },
    weightLb: { value: 1.2, status: 'verified', source: 'Verified' },
    dimensionsIn: { length: 10, width: 4, height: 4 },
    inboundShipping: { value: 1.6, status: 'verified', source: 'Verified' },
  };
  const financials = calculateFinancials(product);
  const authenticity = analyzeAuthenticityRisk(product);
  const review = generateProductReview(product, financials, authenticity);

  assert.equal(review.verdict, 'STRONG CANDIDATE');
  assert.ok(review.shortReview.summary.length > 40 && review.shortReview.summary.length < 400);
  assert.equal(review.shortReview.highlights.length, 3);
  assert.equal(review.fullAnalysis.sensitivity.length, 3);
  assert.ok(review.fullAnalysis.channelRecommendation.length > 20);
  assert.ok(review.fullAnalysis.nextSteps.length >= 1);
});

test('REST API endpoints respond properly end-to-end', async () => {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    const catalog = await fetch(`${base}/api/catalog`).then((r) => r.json());
    assert.ok(catalog.total >= 6);

    const analyze = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Nike Jordan 4 Retro',
        brand: 'Nike',
        platform: 'amazon',
        sellingPrice: { value: 210, status: 'verified' },
        supplierCost: { value: 28, status: 'verified' },
        weightLb: { value: 2.5, status: 'verified' },
      }),
    }).then((r) => r.json());
    assert.equal(analyze.authenticity.level, 'CRITICAL');
    assert.equal(analyze.review.verdict, 'DO NOT SOURCE');

    const lookup = await fetch(`${base}/api/supplier-lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'stainless steel tumbler', category: 'home_kitchen', sellingPrice: 30 }),
    }).then((r) => r.json());
    assert.ok(lookup.verificationLinks.length >= 4);
    assert.equal(lookup.benchmarkEstimate.status, 'estimated');

    // Verify dedicated Amazon & Shopify & Category filtering + real live Shopify data
    const amz = await fetch(`${base}/api/catalog?platform=amazon&includeLive=false`).then((r) => r.json());
    assert.ok(amz.items.length >= 5);
    assert.ok(amz.items.every((p) => p.platform === 'amazon' && Boolean(p.imageUrl)));

    const beauty = await fetch(`${base}/api/catalog?category=beauty_health&includeLive=false`).then((r) => r.json());
    assert.ok(beauty.items.length >= 2);
    assert.ok(beauty.items.every((p) => p.category === 'beauty_health'));

    const keepa = await fetch(`${base}/api/keepa/B00TTD9BRC`).then((r) => r.json());
    assert.equal(keepa.status, 'missing');
    assert.ok(keepa.externalLinks.length >= 2);
  } finally {
    server.close();
  }
});

test('Amazon BSR Estimator computes estimated monthly sales/revenue and stays honest when BSR is missing', async () => {
  const est = estimateBsrDemand({
    bsr: 1850,
    category: 'home_kitchen',
    sellingPrice: { value: 29.99, status: 'verified' },
    netProfit: { value: 10.5, status: 'verified' },
  });
  assert.equal(est.monthlyUnits.status, 'estimated');
  // Calibrated anchor curve: BSR #1,850 in Home & Kitchen lands in the 2,000–3,000 band
  // (the old single-exponent curve returned ~350 — far below what these listings really move).
  assert.ok(est.monthlyUnits.value > 2000 && est.monthlyUnits.value < 4000);
  assert.equal(est.yearlyUnits.value, est.monthlyUnits.value * 12);
  assert.equal(est.monthlyRevenue.status, 'estimated');
  assert.ok(est.monthlyRevenue.value > 5000);
  assert.ok(est.yearlyRevenue.value > 60000);
  assert.ok(est.yearlyProfit.value > 20000);

  const shopifyEst = estimateBsrDemand({
    bsr: null,
    monthlyEstSales: 200,
    category: 'beauty_health',
    sellingPrice: { value: 40, status: 'verified' },
    netProfit: { value: 12, status: 'verified' },
  });
  assert.equal(shopifyEst.monthlyUnits.value, 200);
  assert.equal(shopifyEst.yearlyUnits.value, 2400);
  assert.equal(shopifyEst.monthlyProfit.value, 2400);
  assert.equal(shopifyEst.yearlyProfit.value, 28800);

  const missingBsr = estimateBsrDemand({ bsr: null, category: 'home_kitchen' });
  assert.equal(missingBsr.monthlyUnits.status, 'missing');
  assert.equal(missingBsr.monthlyUnits.value, null);

  const keepaNoKey = await fetchKeepaHistory('B0D1XD1ZV3', '');
  assert.equal(keepaNoKey.status, 'missing');
  assert.equal(keepaNoKey.points.length, 0);
});

test('24-Hour Persistent ASIN Database Cache saves free API credits on repeat lookups', () => {
  const testAsin = 'B0TESTCACH';
  setCachedAsin(
    testAsin,
    {
      platform: 'amazon',
      asin: testAsin,
      title: 'Cached Test Product',
      sellingPrice: { value: 24.99, status: 'verified', source: 'RapidAPI' },
    },
    'RapidAPI Real-Time Amazon Data'
  );

  const hit = getCachedAsin(testAsin);
  assert.ok(hit);
  assert.equal(hit.cached, true);
  assert.equal(hit.sellingPrice.value, 24.99);
  assert.ok(hit.fetchedVia.includes('24h DB Cache'));

  const summary = getAsinCacheSummary();
  assert.ok(summary.cachedAsinsCount >= 1);
  assert.ok(summary.savedCredits >= 1);

  // Clean up only the test ASIN without touching real user cached searches
  const store = readStore();
  delete store.asinCache[testAsin];
  writeStore(store);
  assert.equal(getCachedAsin(testAsin), null);
});

test('Winning Score (1–100), Saturation Checker (Green/Yellow/Red), and 24h Daily Winning Pick', () => {
  const safeFin = calculateFinancials({
    platform: 'amazon',
    category: 'home_kitchen',
    sellingPrice: { value: 24.99, status: 'verified' },
    supplierCost: { value: 4.0, status: 'verified' },
    weightLb: { value: 0.4, status: 'verified' },
    inboundShipping: { value: 1.0, status: 'verified' },
  });
  const safeAuth = analyzeAuthenticityRisk({ title: 'Bamboo Drawer Organizer Set', brand: 'HomeTidy' });
  const safeBsr = estimateBsrDemand({
    bsr: 650,
    category: 'home_kitchen',
    sellingPrice: safeFin.inputs.sellingPrice,
    netProfit: safeFin.active.netProfit,
  });

  const safeWin = analyzeWinningAndSaturation(
    { platform: 'amazon', rating: 4.7, ratingsTotal: 850 },
    safeFin,
    safeAuth,
    safeBsr
  );
  assert.ok(safeWin.winningScore >= 80, `Expected strong winning score >=80, got ${safeWin.winningScore}`);
  assert.equal(safeWin.saturation.level, 'LOW');
  assert.equal(safeWin.saturation.color, 'emerald');

  // Counterfeit Apple AirPods must NEVER get a high Winning Score and must be Red HIGH saturation
  const fakeAuth = analyzeAuthenticityRisk({
    title: 'Apple AirPods Pro 2 1:1 OEM',
    brand: 'Apple',
    sellingPrice: { value: 189, status: 'verified' },
    supplierCost: { value: 14, status: 'verified' },
  });
  const fakeWin = analyzeWinningAndSaturation({ platform: 'amazon', ratingsTotal: 45000 }, safeFin, fakeAuth, safeBsr);
  assert.ok(fakeWin.winningScore <= 25);
  assert.equal(fakeWin.saturation.level, 'HIGH');
  assert.equal(fakeWin.saturation.color, 'rose');

  const pick = selectDailyWinningPick([
    {
      id: 'safe-1',
      title: 'Bamboo Drawer Organizer',
      imageUrl: '/images/test.jpg',
      financials: safeFin,
      authenticity: safeAuth,
      bsrDemand: safeBsr,
      winning: safeWin,
    },
    {
      id: 'fake-1',
      title: 'Apple AirPods Pro 2 1:1 OEM',
      imageUrl: '/images/airpods-pro-2.jpg',
      financials: safeFin,
      authenticity: fakeAuth,
      bsrDemand: safeBsr,
      winning: fakeWin,
    },
  ]);
  assert.ok(pick);
  assert.equal(pick.product.id, 'safe-1');
  assert.ok(pick.refreshesIn.includes('h'));
});

test('Multi-Key Auto-Rotation (BYOK -> #1 -> #2 -> #3) & Local DB Zero-Credit Fallback', async () => {
  // Verify rotation order + deduplication
  const ordered = getOrderedScraperKeys({
    byokScraperApiKey: 'user-byok-key',
    scraperApiKey: 'primary-key-1',
    scraperApiKey2: 'backup-key-2',
    scraperApiKey3: 'primary-key-1', // duplicate should be skipped
  });
  assert.equal(ordered.length, 3);
  assert.equal(ordered[0].label, 'BYOK ScraperAPI');
  assert.equal(ordered[0].key, 'user-byok-key');
  assert.equal(ordered[1].label, 'ScraperAPI Key #1');
  assert.equal(ordered[2].label, 'ScraperAPI Key #2');

  // Verify zero-credit Local Database Fallback when no API keys are provided
  const fallback = await searchLiveAmazonProducts('skillet', {}, 1);
  assert.equal(fallback.fallbackMode, 'local_database');
  assert.equal(fallback.cached, true);
  assert.ok(fallback.provider.includes('Local Database'));
  assert.ok(fallback.items.length >= 1, 'Expected at least 1 real local Amazon product matching "skillet"');
});

test('SaaS Admin PIN Protection & Daily Public User Live Search Quota', async () => {
  // 1. Daily quota enforcement for public client
  const testClient = 'test-client-quota-check';
  let q = getDailyQuotaStatus(testClient);
  assert.equal(q.used, 0);
  assert.equal(q.exhausted, false);

  for (let i = 0; i < q.limit; i++) {
    q = incrementDailyQuotaUsage(testClient);
  }
  assert.equal(q.remaining, 0);
  assert.equal(q.exhausted, true);

  // Clean up test client quota entry
  const s = readStore();
  const today = new Date().toISOString().slice(0, 10);
  delete s.dailyUsage[`${today}::${testClient}`];
  writeStore(s);

  // 2. Admin PIN endpoint & protected settings guard
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const badPin = await fetch(`${base}/api/admin/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: 'wrong-pin-999' }),
    });
    assert.equal(badPin.status, 401);

    const unauthKeyUpdate = await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKeys: { scraperApiKey2: 'hacked' } }),
    });
    assert.equal(unauthKeyUpdate.status, 403);

    const publicPrefUpdate = await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultCurrency: 'USD' }),
    });
    assert.equal(publicPrefUpdate.status, 200);
  } finally {
    server.close();
  }
});

test('SaaS V15 Auth, Per-User Watchlist Isolation, 3-Free-Credit Guest Allowance & Lemon Squeezy Webhook', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const suffix = Date.now();
  const emailA = `free_user_a_${suffix}@example.com`;
  const emailB = `free_user_b_${suffix}@example.com`;
  const testSecret = 'ls-test-webhook-secret-v15';

  // Temporarily configure Lemon Squeezy test webhook secret
  const beforeStore = readStore();
  const prevSecret = beforeStore.settings?.saas?.lemonSqueezyWebhookSecret || '';
  beforeStore.settings = beforeStore.settings || {};
  beforeStore.settings.saas = { ...(beforeStore.settings.saas || {}), lemonSqueezyWebhookSecret: testSecret };
  writeStore(beforeStore);

  try {
    // 1. Signup User A & User B
    const signupA = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ali Seller', email: emailA, password: 'password123' }),
    });
    assert.equal(signupA.status, 201);
    const dataA = await signupA.json();
    assert.equal(dataA.user.plan, 'free');
    assert.ok(dataA.token);

    const signupB = await fetch(`${base}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Sara Store', email: emailB, password: 'password123' }),
    });
    assert.equal(signupB.status, 201);
    const dataB = await signupB.json();

    // 2. Verify /api/auth/me returns User A
    const meRes = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${dataA.token}` },
    });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.user.email, emailA);
    assert.equal(meJson.effectivePlan, 'free');

    // 3. Per-user Saved Watchlist Isolation
    const saveRes = await fetch(`${base}/api/saved`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dataA.token}` },
      body: JSON.stringify({
        id: `test-prod-${suffix}`,
        title: 'User A Private Winning Product',
        platform: 'amazon',
        category: 'home_kitchen',
      }),
    });
    assert.equal(saveRes.status, 200);

    const savedA = await (await fetch(`${base}/api/saved`, { headers: { Authorization: `Bearer ${dataA.token}` } })).json();
    const savedB = await (await fetch(`${base}/api/saved`, { headers: { Authorization: `Bearer ${dataB.token}` } })).json();
    assert.equal(savedA.items.length, 1);
    assert.equal(savedB.items.length, 0, 'User B must NOT see User A saved products');

    // 4a. Guests get the SAME 3 free live-search credits per day (no signup wall).
    const anonQuota = await (await fetch(`${base}/api/quota`, { headers: { 'x-client-id': `guest-${suffix}` } })).json();
    assert.equal(anonQuota.freeCreditsPerDay, 3);
    assert.equal(anonQuota.remaining, 3, 'a fresh guest starts with 3 free live credits');

    // a guest search is NOT walled behind signup any more
    const guestId = `guest-${suffix}`;
    const guestHeaders = { 'Content-Type': 'application/json', 'x-client-id': guestId };
    const guestSearch = await fetch(`${base}/api/amazon/search`, {
      method: 'POST', headers: guestHeaders, body: JSON.stringify({ query: `kitchen gadgets ${suffix}` }),
    });
    if (guestSearch.status === 402) {
      const body = await guestSearch.json();
      assert.notEqual(body.requiresSignup, true, 'guests must never be stopped by a signup wall');
    }

    // once the 3 free daily credits are spent, the same guest is asked to upgrade
    const guestQuota = getDailyQuotaStatus(guestId);
    for (let i = guestQuota.used; i < guestQuota.limit; i += 1) incrementDailyQuotaUsage(guestId);
    const guestBlocked = await fetch(`${base}/api/amazon/search`, {
      method: 'POST', headers: guestHeaders, body: JSON.stringify({ query: `pet toys ${suffix}` }),
    });
    assert.equal(guestBlocked.status, 402, 'an exhausted guest quota is blocked until tomorrow');
    const guestBlockedBody = await guestBlocked.json();
    assert.equal(guestBlockedBody.requiresPro, true);
    assert.equal(guestBlockedBody.dailyQuota.remaining, 0);

    // 4b. Signed-up free users get 3 free live credits per day (then 402 requiresPro)
    const quotaBody = await (
      await fetch(`${base}/api/quota`, { headers: { Authorization: `Bearer ${dataA.token}` } })
    ).json();
    assert.equal(quotaBody.freeCreditsPerDay, 3);
    assert.equal(quotaBody.signedIn, true);
    assert.ok(quotaBody.remaining >= 0 && quotaBody.remaining <= 3, 'remaining credits within the daily allowance');

    // fetch-url stays Pro-only (server credits are never spent on arbitrary URLs)

    const blockedFetch = await fetch(`${base}/api/fetch-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dataA.token}` },
      body: JSON.stringify({ url: 'https://www.amazon.com/dp/B0D1XD1ZV3' }),
    });
    assert.equal(blockedFetch.status, 402);

    // 5. Lemon Squeezy Webhook auto-upgrades User A from Free -> Pro!
    const lsPayload = JSON.stringify({
      meta: { event_name: 'subscription_created', custom_data: { user_id: dataA.user.id, email: emailA } },
      data: { id: 'sub_test_123', attributes: { user_email: emailA, customer_id: 'cust_test_123', status: 'active' } },
    });
    const sig = crypto.createHmac('sha256', testSecret).update(lsPayload).digest('hex');

    const hookRes = await fetch(`${base}/api/webhooks/lemonsqueezy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': sig },
      body: lsPayload,
    });
    assert.equal(hookRes.status, 200);
    const hookJson = await hookRes.json();
    assert.equal(hookJson.targetPlan, 'pro');

    // Verify /api/auth/me now reports Pro!
    const meAfter = await (await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${dataA.token}` } })).json();
    assert.equal(meAfter.user.plan, 'pro');
    assert.equal(meAfter.effectivePlan, 'pro');
  } finally {
    server.close();
    // Clean up test accounts & restore previous webhook secret
    const clean = readStore();
    clean.users = (clean.users || []).filter((u) => u.email !== emailA && u.email !== emailB);
    if (clean.userSavedProducts) {
      for (const k of Object.keys(clean.userSavedProducts)) {
        if (!clean.users.some((u) => u.id === k)) delete clean.userSavedProducts[k];
      }
    }
    if (clean.settings?.saas) {
      clean.settings.saas.lemonSqueezyWebhookSecret = prevSecret;
    }
    writeStore(clean);
  }
});


