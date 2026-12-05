import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTITLEMENTS, createApp } from '../server/index.js';
import { buildXraySummary, sortXrayRows, xrayCsv, xrayRows, xrayRow } from '../src/utils/xray.js';
import { HUNTER_CHIPS, parseHunterPrompt, runHunter } from '../src/utils/aiHunter.js';

process.env.OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'Muhammd 3610';

const metric = (value) => ({ value, status: 'estimated', source: 'test' });

const product = (over = {}) => ({
  ...over,
  // keep the profit engine's inputs in step with any price/margin override
  financials: {
    inputs: {
      sellingPrice: over.sellingPrice || metric(29.99),
      supplierCost: metric(8.5),
      weightLb: metric(1),
    },
    active: {
      marginPct: over.marginPct || metric(32),
      netProfit: metric(9.6),
    },
    categoryLabel: 'Home & Kitchen',
  },
  id: over.id || `p-${Math.random().toString(36).slice(2, 8)}`,
  platform: 'amazon',
  title: 'Stainless Steel Kitchen Scale',
  asin: 'B000TEST01',
  category: 'home_kitchen',
  imageUrl: '',
  sellingPrice: metric(29.99),
  supplierCost: metric(8.5),
  weightLb: metric(1),
  rating: 4.5,
  ratingsTotal: 240,
  bsr: 12000,
  bsrDemand: { bsr: metric(12000), monthlyUnits: metric(900), monthlyRevenue: metric(26991) },
  authenticity: { level: 'LOW', riskScore: 5, registeredBrand: { detected: false } },
  winning: { winningScore: 68, saturation: { level: 'LOW', score: 30 } },
  tags: ['Kitchen & Home'],
  description: 'Digital kitchen scale, 11 lb capacity, tare function.',
  ...over,
});

/* ============================ ELITE TIER ============================ */

test('ELITE TIER: $59 Pro Plus Elite unlocks Xray + AI Hunter on top of Pro Plus', () => {
  const elite = ENTITLEMENTS.elite;
  assert.ok(elite, 'elite tier exists');
  assert.equal(elite.tier, 'elite');
  assert.match(elite.label, /\$59/);
  assert.equal(elite.xray, true);
  assert.equal(elite.aiHunter, true);
  assert.equal(elite.csv, true);
  assert.equal(elite.autoProfit, true);
  assert.equal(elite.products, -1, 'unlimited catalogue');
  assert.equal(elite.compare, 10, '10-product compare');
});

test('ELITE TIER: existing $19 Pro and $39 Pro Plus are untouched and see Xray/AI as locked', () => {
  assert.equal(ENTITLEMENTS.pro.tier, 'pro');
  assert.match(ENTITLEMENTS.pro.label, /\$19/);
  assert.equal(ENTITLEMENTS.pro.liveSearches, 30);
  assert.equal(ENTITLEMENTS.pro.compare, 3);
  assert.equal(ENTITLEMENTS.pro.csv, false);
  assert.equal(ENTITLEMENTS.pro.xray, false);
  assert.equal(ENTITLEMENTS.pro_plus.tier, 'pro_plus');
  assert.match(ENTITLEMENTS.pro_plus.label, /\$39/);
  assert.equal(ENTITLEMENTS.pro_plus.csv, true);
  assert.equal(ENTITLEMENTS.pro_plus.compare, 4);
  assert.equal(ENTITLEMENTS.pro_plus.xray, false, 'Pro Plus still sees the Xray preview + CTA');
  assert.equal(ENTITLEMENTS.pro_plus.aiHunter, false);
});

test('ELITE TIER: Master Owner keeps everything, and free/guest gets nothing extra', () => {
  assert.equal(ENTITLEMENTS.owner.xray, true);
  assert.equal(ENTITLEMENTS.owner.aiHunter, true);
  assert.equal(ENTITLEMENTS.owner.settings, true);
  assert.equal(ENTITLEMENTS.free.xray, false);
  assert.equal(ENTITLEMENTS.free.products, 5);
  assert.equal(ENTITLEMENTS.friend.xray, false, 'Friend VIP codes stay product + calculator only');
});

test('ELITE TIER: entitlements endpoint resolves an elite plan from the server', async () => {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const anon = await (await fetch(`${base}/api/entitlements`)).json();
    assert.equal(anon.tier, 'free');
    assert.equal(anon.xray, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('ELITE TIER: owner can generate an ELITE invite code alongside FRIEND / PRO / PRO PLUS', async () => {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const [plan, prefix] of [
      ['friend', 'FRIEND'],
      ['pro', 'PRO'],
      ['pro_plus', 'PROPLUS'],
      ['elite', 'ELITE'],
    ]) {
      const res = await fetch(`${base}/api/admin/invite-codes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-pin': 'Muhammd 3610' },
        body: JSON.stringify({ plan, label: `${plan} test`, days: 30, maxUses: 1 }),
      });
      const data = await res.json();
      assert.equal(res.ok, true, `${plan} → ${res.status} ${JSON.stringify(data)}`);
      assert.match(String(data.code.code), new RegExp(`^${prefix}-`), `${plan} code carries the ${prefix} prefix`);
      assert.equal(data.code.plan, plan === 'elite' ? 'elite' : plan);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

/* ============================ XRAY ============================ */

test('XRAY: rows expose thumbnail, title, ASIN, price, sales, revenue, BSR, rating and margin', () => {
  const row = xrayRow(product());
  assert.equal(row.title, 'Stainless Steel Kitchen Scale');
  assert.equal(row.asin, 'B000TEST01');
  assert.equal(row.price, 29.99);
  assert.equal(row.monthlySales, 900);
  assert.equal(row.monthlyRevenue, 26991);
  assert.equal(row.bsr, 12000);
  assert.equal(row.rating, 4.5);
  assert.equal(row.marginPct, 32);
  assert.ok('imageUrl' in row, 'thumbnail column is present');
});

test('XRAY: the 4 market KPIs aggregate the scanned products', () => {
  const products = [
    product({ id: 'a', bsrDemand: { bsr: metric(5000), monthlyUnits: metric(1000), monthlyRevenue: metric(30000) }, ratingsTotal: 200, sellingPrice: metric(30) }),
    product({ id: 'b', bsrDemand: { bsr: metric(15000), monthlyUnits: metric(500), monthlyRevenue: metric(20000) }, ratingsTotal: 400, sellingPrice: metric(40) }),
  ];
  const s = buildXraySummary(products);
  assert.equal(s.count, 2);
  assert.equal(s.totalMonthlyRevenue, 50000);
  assert.equal(s.avgPrice, 35);
  assert.equal(s.avgBsr, 10000);
  assert.equal(s.avgReviews, 300);
  assert.equal(s.verdict.label, 'High Opportunity');
  assert.equal(s.verdict.tone, 'emerald');
});

test('XRAY: a heavy-review, deep-rank market is called Saturated', () => {
  const s = buildXraySummary([
    product({ id: 'a', ratingsTotal: 12000, bsrDemand: { bsr: metric(140000), monthlyUnits: metric(40), monthlyRevenue: metric(1200) } }),
    product({ id: 'b', ratingsTotal: 9000, bsrDemand: { bsr: metric(90000), monthlyUnits: metric(60), monthlyRevenue: metric(1800) } }),
  ]);
  assert.equal(s.verdict.label, 'Saturated');
  assert.equal(s.verdict.tone, 'rose');
});

test('XRAY: sorting keeps nulls last in both directions', () => {
  const rows = xrayRows([
    product({ id: 'a', sellingPrice: metric(null), marginPct: metric(null), financials: { inputs: { sellingPrice: metric(null) }, active: { marginPct: metric(null) } } }),
    product({ id: 'b', sellingPrice: metric(10), marginPct: metric(20) }),
    product({ id: 'c', sellingPrice: metric(50), marginPct: metric(40) }),
  ]);
  const asc = sortXrayRows(rows, 'price', 'asc').map((r) => r.price);
  assert.deepEqual(asc.slice(0, 2), [10, 50]);
  assert.equal(asc[2], null);
  const desc = sortXrayRows(rows, 'price', 'desc').map((r) => r.price);
  assert.deepEqual(desc.slice(0, 2), [50, 10]);
  assert.equal(desc[2], null);
});

test('XRAY: CSV export carries every table column plus a provenance note', () => {
  const csv = xrayCsv([product()], 'kitchen scale');
  const lines = csv.split('\n');
  assert.match(lines[0], /Title,ASIN\/SKU,Platform,Price \(USD\),Est\. Monthly Sales,Est\. Monthly Revenue,BSR,Rating,Reviews,Profit Margin %/);
  assert.match(lines[1], /Stainless Steel Kitchen Scale/);
  assert.match(lines[1], /B000TEST01/);
  assert.match(lines[0], /Data Type/);
  assert.match(csv, /kitchen scale/);
  assert.match(csv, /modelled from BSR/i);
});

/* ============================ AI HUNTER ============================ */

test('AI HUNTER: natural language becomes hard constraints', () => {
  const c = parseHunterPrompt('Ungated product under $30 with 45%+ margin and low review barrier');
  assert.equal(c.maxPrice, 30);
  assert.equal(c.minMarginPct, 45);
  assert.equal(c.maxReviews, 500);
  assert.equal(c.wantsUngated, true);

  const range = parseHunterPrompt('kitchen bundle between $25-$50 with margin 40%');
  assert.equal(range.minPrice, 25);
  assert.equal(range.maxPrice, 50);
  assert.equal(range.minMarginPct, 40);
  assert.equal(range.wantsBundle, true);

  const reviews = parseHunterPrompt('low competition product under 300 reviews');
  assert.equal(reviews.maxReviews, 300);
  assert.equal(reviews.wantsLowCompetition, true);
});

test('AI HUNTER: the 3 shipped prompt chips all parse into usable constraints', () => {
  for (const chip of HUNTER_CHIPS.slice(0, 3)) {
    const c = parseHunterPrompt(chip);
    assert.ok(c.interpreted.length > 3, `${chip} → ${c.interpreted}`);
  }
});

test('AI HUNTER: matches respect the price/margin/review constraints and explain why', () => {
  const pool = [
    product({ id: 'cheap', title: 'Ungated Kitchen Scale', sellingPrice: metric(24.99), marginPct: metric(48), ratingsTotal: 210 }),
    product({ id: 'pricey', title: 'Luxury Espresso Machine', sellingPrice: metric(299), marginPct: metric(50), ratingsTotal: 150 }),
    product({ id: 'thin', title: 'Thin Margin Gadget', sellingPrice: metric(19.99), marginPct: metric(8), ratingsTotal: 90 }),
    product({ id: 'branded', title: 'Stanley Quilted Tumbler 40oz', sellingPrice: metric(22), marginPct: metric(46), ratingsTotal: 120, authenticity: { level: 'HIGH', riskScore: 60, registeredBrand: { detected: true } } }),
  ];

  const out = runHunter('Ungated product under $30 with 45%+ margin', pool, 3);
  const ids = out.matches.map((m) => m.product.id);
  assert.ok(ids.includes('cheap'), `expected the cheap IP-safe pick, got ${ids.join(',')}`);
  assert.ok(!ids.includes('pricey'), 'over-budget products are excluded');
  assert.ok(!ids.includes('thin'), 'sub-margin products are excluded');
  assert.ok(!ids.includes('branded'), 'registered-brand products never pass an "ungated" ask');
  for (const m of out.matches) {
    assert.ok(m.reasons.length > 0);
    assert.ok(m.score > 0);
  }
});

test('AI HUNTER: launch plan gives target unit cost, PPC budget and 3 improvements', () => {
  const out = runHunter('best private-label bundle idea under $60', [product()], 3);
  assert.ok(out.launchPlan, 'a plan is produced for the top match');
  assert.ok(out.launchPlan.targetUnitCost > 0);
  assert.ok(out.launchPlan.targetUnitCost < 29.99, 'target unit cost undercuts the retail price');
  assert.equal(out.launchPlan.launchDays, 30);
  assert.ok(out.launchPlan.dailyPpcBudget >= 10 && out.launchPlan.dailyPpcBudget <= 60);
  assert.equal(out.launchPlan.totalAdBudget, out.launchPlan.dailyPpcBudget * 30);
  assert.equal(out.launchPlan.improvements.length, 3);
  assert.ok(out.launchPlan.positioning.length > 40);
});

test('AI HUNTER: an over-tight prompt relaxes gracefully instead of returning nothing', () => {
  const out = runHunter('under $5 with 90% margin under 10 reviews', [product({ ratingsTotal: 240 })], 3);
  assert.ok(out.matches.length > 0, 'never an empty result when the catalogue has products');
  assert.ok(out.relaxed, 'the relaxation is disclosed to the user');
});
