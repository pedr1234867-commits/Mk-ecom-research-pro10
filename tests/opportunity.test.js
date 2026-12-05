import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAuthenticityRisk, REGISTERED_BRANDS, PROTECTED_BRANDS } from '../server/engines/authenticityEngine.js';
import {
  buildTrends,
  buildOpportunity,
  buildPrivateLabelPlan,
  OPPORTUNITY_WEIGHTS,
  TREND_DAYS,
  statusFor,
} from '../src/utils/opportunity.js';
import { CLIENT_REGISTERED_BRANDS, detectRegisteredBrand, applyBrandGuard } from '../src/utils/brandGuard.js';

const product = (extra = {}) => ({
  id: 'test-1',
  title: 'Insulated Travel Tumbler 40oz',
  brand: '',
  description: '',
  url: '',
  supplierName: '',
  sellingPrice: 32.99,
  supplierCost: 8.4,
  ratingsTotal: 420,
  bsr: 8400,
  ...extra,
});

/* ------------------------------------------------------------ IP detection */

test('registered K-beauty brands are detected and never scored low risk', () => {
  for (const title of [
    'medicube PDRN Pink Collagen Serum 30ml',
    'COSRX Advanced Snail 96 Mucin Power Essence',
    'Laneige Water Sleeping Mask 70ml',
    'The Ordinary Niacinamide 10% + Zinc 1%',
    'Anua Heartleaf 77% Soothing Toner',
    'Beauty of Joseon Relief Sun Rice + Probiotics',
  ]) {
    const result = analyzeAuthenticityRisk(product({ title }));
    assert.equal(result.registeredBrand.detected, true, `${title} should be detected`);
    assert.equal(result.registeredBrand.ipProtected, true, `${title} should be IP protected`);
    assert.ok(result.riskScore >= 60, `${title} risk ${result.riskScore} should be >= 60`);
    assert.ok(['HIGH', 'CRITICAL'].includes(result.level), `${title} level ${result.level}`);
    assert.ok(
      result.signals.some((s) => s.code === 'REGISTERED_BRAND_IP_PROTECTED'),
      `${title} should raise the registered-brand signal`,
    );
  }
});

test('bare drinkware and appliance trademarks are detected ("Stanley Quilted Tumbler", Ninja)', () => {
  const stanley = analyzeAuthenticityRisk(product({ title: 'Stanley Quilted Tumbler 40oz' }));
  assert.equal(stanley.registeredBrand.name, 'Stanley');
  assert.equal(stanley.level, 'HIGH');
  assert.ok(stanley.riskScore >= 60);

  const ninja = analyzeAuthenticityRisk(product({ title: 'Ninja Creami Deluxe Ice Cream Maker' }));
  assert.equal(ninja.registeredBrand.name, 'Ninja');
  assert.ok(ninja.riskScore >= 60);

  const hydro = analyzeAuthenticityRisk(product({ title: 'Hydro Flask Wide Mouth 32oz Bottle' }));
  assert.equal(hydro.registeredBrand.name, 'Hydro Flask');
});

test('generic private-label copy stays low risk', () => {
  const generic = analyzeAuthenticityRisk(product({ title: 'Ceramic Tumbler With Handle 40oz' }));
  assert.equal(generic.registeredBrand.detected, false);
  assert.equal(generic.level, 'LOW');
  assert.ok(generic.riskScore <= 20);
});

test('"compatible with" accessories stay moderate instead of critical', () => {
  const accessory = analyzeAuthenticityRisk(product({ title: 'Clear Case Compatible with Anker PowerCore 10000' }));
  assert.equal(accessory.registeredBrand.detected, true);
  assert.equal(accessory.registeredBrand.ipProtected, false);
  assert.ok(accessory.riskScore < 45, `accessory risk ${accessory.riskScore} should stay moderate`);
});

test('the client guard keyword set never drifts ahead of the server list', () => {
  const serverKeywords = new Set();
  for (const entry of REGISTERED_BRANDS) for (const kw of entry.keywords) serverKeywords.add(kw.toLowerCase());
  for (const entry of PROTECTED_BRANDS) for (const kw of entry.keywords) serverKeywords.add(kw.toLowerCase());

  for (const entry of CLIENT_REGISTERED_BRANDS) {
    for (const kw of entry.keywords) {
      assert.ok(serverKeywords.has(kw.toLowerCase()), `client keyword "${kw}" (${entry.name}) missing on the server`);
    }
  }
});

test('client guard upgrades a stale LOW 5/100 report for a registered brand', () => {
  const stale = {
    riskScore: 5,
    level: 'LOW',
    isCounterfeitLikely: false,
    isCompatibleAccessory: false,
    matchedBrands: [],
    signals: [],
    amazonGatingStatus: 'LIKELY UNGATED (VERIFY IN SELLER CENTRAL)',
    shopifyPolicyStatus: 'SAFE FOR PRIVATE LABEL / DTC',
    checklist: [],
  };
  assert.equal(detectRegisteredBrand({ title: 'STANLEY Quencher H2.0 FlowState Tumbler' }).name, 'Stanley');

  const guarded = applyBrandGuard(stale, { title: 'STANLEY Quencher H2.0 FlowState Tumbler', brand: '' });
  assert.equal(guarded.registeredBrand.ipProtected, true);
  assert.ok(guarded.riskScore >= 60);
  assert.notEqual(guarded.level, 'LOW');
  assert.equal(guarded.signals[0].code, 'REGISTERED_BRAND_IP_PROTECTED');

  const clean = applyBrandGuard(stale, { title: 'Ceramic Tumbler With Handle', brand: '' });
  assert.equal(clean.riskScore, 5);
  assert.equal(clean.level, 'LOW');
});

/* ------------------------------------------------------- opportunity score */

test('opportunity weights cover the 7 required pillars and total 100%', () => {
  assert.equal(OPPORTUNITY_WEIGHTS.length, 7);
  assert.equal(OPPORTUNITY_WEIGHTS.reduce((sum, f) => sum + f.weight, 0), 100);
  assert.deepEqual(
    OPPORTUNITY_WEIGHTS.map((f) => f.key),
    ['demand', 'reviewBarrier', 'sellerCrowding', 'margin', 'priceStability', 'salesTrend', 'ipRisk'],
  );
  assert.equal(statusFor(70), 'good');
  assert.equal(statusFor(45), 'watch');
  assert.equal(statusFor(44), 'risk');
});

test('opportunity score is 0-100 and equals the weighted sum of its 7 pillars', () => {
  const result = buildOpportunity(product());
  assert.ok(result.score >= 0 && result.score <= 100);
  const weighted = Math.round(result.factors.reduce((sum, f) => sum + (f.value * f.weight) / 100, 0));
  assert.equal(result.score, weighted);
  assert.ok(['Strong Opportunity', 'Moderate Opportunity', 'High Risk'].includes(result.label));
  for (const factor of result.factors) assert.ok(factor.detail.length > 0);
});

test('a registered brand caps the IP pillar and drags the score down', () => {
  const clean = buildOpportunity(product({ authenticity: { riskScore: 5, registeredBrand: { detected: false } } }));
  const branded = buildOpportunity(product({ authenticity: { riskScore: 88, registeredBrand: { detected: true } } }));
  const ipOf = (r) => r.factors.find((f) => f.key === 'ipRisk').value;
  assert.ok(ipOf(branded) <= 35);
  assert.ok(ipOf(clean) >= 90);
  assert.ok(branded.score < clean.score);
});

test('a low-review listing scores a wider-open review barrier than a 20k-review leader', () => {
  const easy = buildOpportunity(product({ ratingsTotal: 120 }));
  const wall = buildOpportunity(product({ ratingsTotal: 26000 }));
  const review = (r) => r.factors.find((f) => f.key === 'reviewBarrier').value;
  assert.ok(review(easy) > review(wall));
});

/* ------------------------------------------------------------------ trends */

test('90-day trends are anchored to the live price and BSR and labelled as modelled', () => {
  const trends = buildTrends(product({ sellingPrice: 29.99, bsr: 5400 }), null);
  assert.equal(trends.days, TREND_DAYS);
  assert.equal(trends.price.points.length, TREND_DAYS);
  assert.equal(trends.bsr.points.length, TREND_DAYS);
  assert.equal(trends.price.source, 'modeled');
  assert.equal(trends.bsr.source, 'modeled');
  assert.equal(trends.price.current, 29.99);
  assert.equal(trends.price.points[TREND_DAYS - 1].value, 29.99);
  assert.equal(trends.bsr.hasLiveBsr, true);
  assert.equal(trends.bsr.current, 5400);
  assert.ok(/model+ed/i.test(trends.price.note));
  for (const point of trends.price.points) assert.ok(point.value > 0);
});

test('real Keepa points take precedence over the modelled curve', () => {
  const points = Array.from({ length: 20 }, (_, i) => ({
    date: `2026-11-${String(i + 1).padStart(2, '0')}`,
    priceUsd: 30 + (i % 3),
  }));
  const trends = buildTrends(product(), points);
  assert.equal(trends.price.source, 'keepa');
  assert.equal(trends.price.points.length, 20);
  assert.ok(/keepa/i.test(trends.price.note));
  assert.equal(trends.bsr.source, 'modeled');
});

/* ------------------------------------------------------- private label plan */

test('private label plan returns 3 ideas, a target unit cost and a copy-ready OEM inquiry', () => {
  const plan = buildPrivateLabelPlan(product({ title: 'Bamboo Cutting Board Set', category: 'home_kitchen' }));
  assert.equal(plan.ideas.length, 3);
  for (const idea of plan.ideas) assert.ok(idea.length > 20);
  assert.ok(plan.targetUnitCost > 0);
  assert.ok(plan.targetUnitCost < plan.currentCost, 'target cost should undercut the current cost');
  assert.ok(plan.alibabaTemplate.includes('Bamboo Cutting Board Set'));
  assert.ok(plan.alibabaTemplate.includes(`$${plan.targetUnitCost.toFixed(2)}`));
  assert.ok(/private\s*label|OEM/i.test(plan.alibabaTemplate));
});

test('private label template refuses to reproduce branded stock copy', () => {
  const plan = buildPrivateLabelPlan(
    product({ title: 'Stanley Quilted Tumbler 40oz', brand: 'Stanley', category: 'home_kitchen' }),
  );
  assert.ok(/generic/i.test(plan.alibabaTemplate));
  assert.ok(!/^\s*•\s*Product:\s*Stanley/m.test(plan.alibabaTemplate), 'template must not request branded units');
});
