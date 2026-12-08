/**
 * LIVE ACCURACY GUARDS (Task 37)
 * ------------------------------------------------------------------------------------------
 * 1. Monthly sales: Amazon's own “X+ bought in past month” badge wins; otherwise the calibrated
 *    per-category power law must return realistic mid-rank volumes (BSR #1,262 ⇒ 3,000+/mo).
 * 2. One-click live sync: image, reviews, rating, price, sellers and the badge all come off the
 *    same /dp page and travel together.
 * 3. Net profit includes PPC (ACoS/TACoS) + a returns/damage buffer, and ROI follows it.
 * 4. Competition signals: seller count and “Amazon is the seller”.
 * 5. Supplier shortcut: a real Alibaba search link built from the product title.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  estimateBsrDemand,
  unitsFromCategoryRank,
  parseSoldBadgeToUnits,
} from '../server/engines/bsrEngine.js';
import { parseAmazonHtmlFields } from '../server/engines/supplierEngine.js';
import { calculateFinancials } from '../server/engines/feeEngine.js';
import { alibabaSearchUrl, alibabaManufacturerUrl } from '../src/utils/supplierLinks.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ------------------------------- 1. REAL MONTHLY SALES ------------------------------- */

test('CALIBRATED CURVE: BSR #1,262 in Home & Kitchen forecasts 3,000+ units/mo (not 534)', () => {
  const units = unitsFromCategoryRank(1262, 'home_kitchen');
  assert.ok(units >= 3000, `expected ≥3,000 units/mo at BSR #1,262, got ${units}`);

  const est = estimateBsrDemand({
    bsr: 1262,
    category: 'home_kitchen',
    sellingPrice: { value: 29.99, status: 'verified' },
    netProfit: { value: 9, status: 'verified' },
  });
  assert.equal(est.monthlyUnits.status, 'estimated');
  assert.ok(est.monthlyUnits.value >= 3000);
  assert.ok(est.monthlyRevenue.value > 80000);
  assert.match(est.monthlyUnits.source, /Category BSR curve/i);
});

test('CALIBRATED CURVE: every category is monotonic (better rank ⇒ more units) and bounded', () => {
  for (const cat of ['home_kitchen', 'beauty_health', 'electronics', 'general', 'watches']) {
    const ranks = [10, 100, 1000, 5000, 10000, 50000, 100000];
    const units = ranks.map((r) => unitsFromCategoryRank(r, cat));
    for (let i = 1; i < units.length; i += 1) {
      assert.ok(units[i] < units[i - 1], `${cat}: rank ${ranks[i]} must sell less than ${ranks[i - 1]}`);
    }
    assert.ok(units[0] > 5000 && units[units.length - 1] >= 5);
  }
});

test('REAL BADGE WINS: “3K+ bought in past month” overrides the BSR curve, verbatim', () => {
  const est = estimateBsrDemand({
    bsr: 1262,
    category: 'home_kitchen',
    soldBadge: '3K+ bought in past month',
    sellingPrice: { value: 29.99, status: 'verified' },
  });
  assert.equal(est.monthlyUnits.value, 3000);
  assert.match(est.monthlyUnits.source, /badge \(real/i);
  assert.match(est.curveNote, /real published data/i);
  // the real BSR is still reported — a badge never hides the rank
  assert.equal(est.bsr.value, 1262);
  assert.equal(est.bsr.status, 'verified');
});

test('BADGE PARSER: K / M / comma / plain buckets all convert, junk returns null', () => {
  assert.equal(parseSoldBadgeToUnits('3K+ bought in past month'), 3000);
  assert.equal(parseSoldBadgeToUnits('2.5K+ bought in past month'), 2500);
  assert.equal(parseSoldBadgeToUnits('1,200+ bought in past month'), 1200);
  assert.equal(parseSoldBadgeToUnits('50+ bought in past month'), 50);
  assert.equal(parseSoldBadgeToUnits('1M+ purchased in past month'), 1000000);
  assert.equal(parseSoldBadgeToUnits('no badge here'), null);
  assert.equal(parseSoldBadgeToUnits(''), null);
});

/* --------------------------- 2. ONE-CLICK LIVE DATA SYNC --------------------------- */

const AMAZON_PAGE = `
  <span id="productTitle">Ninja CREAMi Ice Cream Maker NC301</span>
  <img id="landingImage" src="https://m.media-amazon.com/images/I/71abc._AC_SL1500_.jpg">
  <span class="a-size-base">3K+ bought in past month</span>
  <span>New (12) from $149.99</span>
  <div id="merchant-info">Sold by Amazon.com Services LLC</div>
  <span id="acrCustomerReviewText">1,235 ratings</span>
  <span class="a-icon-alt">4.7 out of 5 stars</span>
  <span class="a-offscreen">$199.99</span>
  <div>Best Sellers Rank: #1,262 in Home &amp; Kitchen (See Top 100 in Home &amp; Kitchen)</div>
`;

test('ONE CALL, EVERY FIELD: /dp parse returns BSR + reviews + rating + price + image + badge + sellers', () => {
  const f = parseAmazonHtmlFields(AMAZON_PAGE);
  assert.equal(f.bsr, 1262);
  assert.equal(f.bsrCategory, 'Home & Kitchen');
  assert.equal(f.reviews, 1235);
  assert.equal(f.rating, 4.7);
  assert.equal(f.price, 199.99);
  assert.equal(f.imageUrl, 'https://m.media-amazon.com/images/I/71abc._AC_SL1500_.jpg');
  assert.equal(f.soldBadge, '3K+ bought in past month');
  assert.equal(f.soldUnits, 3000);
  assert.equal(f.sellersCount, 12);
  assert.equal(f.amazonIsSeller, true);
});

test('ONE CALL, EVERY FIELD: reviews/price/image are wired into the SAME product-details merge', () => {
  const src = read('server/index.js');
  const details = src.slice(src.indexOf("app.post('/api/amazon/product-details'"), src.indexOf("app.get('/api/diagnostics/persist'"));
  for (const field of ['imageUrl', 'soldBadge', 'soldUnits', 'sellersCount', 'amazonIsSeller', 'ratingsTotal', 'rating', 'sellingPrice']) {
    assert.ok(details.includes(field), `product-details must merge ${field}`);
  }
  assert.match(details, /verifiedFields/);
  assert.match(details, /'image'/);
});

/* --------------------- 3. NET PROFIT = PPC + RETURNS BUFFER --------------------- */

const baseInput = {
  platform: 'amazon',
  category: 'home_kitchen',
  sellingPrice: { value: 29.99, status: 'verified' },
  supplierCost: { value: 7.5, status: 'verified' },
  weightLb: { value: 1, status: 'verified' },
  adTacosRate: 0.12,
};

test('NET PROFIT: PPC (ACoS/TACoS) and the returns buffer both reduce net profit and ROI', () => {
  const noAdsNoBuffer = calculateFinancials({ ...baseInput, adTacosRate: 0, returnBufferPct: 0 });
  const withAds = calculateFinancials({ ...baseInput, returnBufferPct: 0 });
  const withBoth = calculateFinancials({ ...baseInput, returnBufferPct: 0.06 });

  assert.ok(withAds.active.netProfit.value < noAdsNoBuffer.active.netProfit.value, 'PPC must cost money');
  assert.ok(withBoth.active.netProfit.value < withAds.active.netProfit.value, 'buffer must cost money');
  assert.equal(withBoth.active.returnBuffer.value, 1.8); // 6% of $29.99
  assert.equal(withBoth.returnBufferPct, 0.06);
  assert.match(withBoth.active.returnBuffer.source, /6%/);
  assert.ok(withBoth.active.roiPct.value < withAds.active.roiPct.value, 'ROI must follow net profit');
});

test('NET PROFIT: buffer applies to Shopify, TikTok and eBay too, and never invents a value at 0%', () => {
  for (const platform of ['shopify', 'tiktok', 'ebay']) {
    const a = calculateFinancials({ ...baseInput, platform, returnBufferPct: 0 });
    const b = calculateFinancials({ ...baseInput, platform, returnBufferPct: 0.05 });
    assert.equal(a.active.returnBuffer.value, 0);
    assert.equal(a.active.returnBuffer.status, 'verified');
    assert.ok(b.active.returnBuffer.value > 0, `${platform} must carry the buffer line`);
    assert.ok(b.active.netProfit.value < a.active.netProfit.value);
  }
});

test('NET PROFIT: the calculator UI exposes the buffer input and lists it in the ledger', () => {
  const ui = read('src/components/AnalyzerView.tsx');
  assert.match(ui, /data-return-buffer="true"/);
  assert.match(ui, /Returns \/ Damage Buffer/);
  assert.match(ui, /returnBufferPct/);
  assert.match(ui, /active\.returnBuffer/);
  const types = read('src/types.ts');
  assert.match(types, /returnBuffer\?: TrackedMetric;/);
});

/* ------------------------ 4. COMPETITION / SELLER SIGNALS ------------------------ */

test('COMPETITION: many sellers and Amazon-as-seller are detected from the real page', () => {
  const thirdParty = `
    <span id="productTitle">Random Gadget</span>
    <span>200+ bought in past month</span>
    <span>17 new offers from $12.99</span>
    <div id="merchant-info">Sold by TechDeals LLC</div>
    <div>Best Sellers Rank: #8,410 in Tools &amp; Home Improvement</div>
    <div>Ships from Amazon</div>
  `;
  const f = parseAmazonHtmlFields(thirdParty);
  assert.equal(f.sellersCount, 17);
  assert.equal(f.sellersCount >= 10, true, '10+ sellers ⇒ wholesale/arbitrage label');
  assert.equal(f.amazonIsSeller, false);
  assert.equal(f.seller, 'TechDeals LLC');
  assert.equal(f.bsrCategory, 'Tools & Home Improvement');

  const amazonOwned = parseAmazonHtmlFields(AMAZON_PAGE);
  assert.equal(amazonOwned.amazonIsSeller, true);
  assert.match(amazonOwned.seller, /Amazon/);
});

test('COMPETITION: the analyzer surfaces badge / sellers / Amazon-seller chips and the Alibaba button', () => {
  const ui = read('src/components/AnalyzerView.tsx');
  assert.match(ui, /data-sold-badge="true"/);
  assert.match(ui, /data-sellers-count=/);
  assert.match(ui, /data-amazon-seller="true"/);
  assert.match(ui, /Find on Alibaba/);
  assert.match(ui, /data-alibaba-link="true"/);
  assert.match(ui, /Verify Live/);
  const grid = read('src/components/ProductGridCard.tsx');
  assert.match(grid, /alibabaSearchUrl/);
  assert.match(grid, /data-alibaba-link="true"/);
});

/* --------------------------- 5. SUPPLIER DIRECT LINK --------------------------- */

test('ALIBABA LINK: built from the live title, fully encoded, no guessing', () => {
  const url = alibabaSearchUrl('Ninja CREAMi Ice Cream Maker, NC301 (Pint)');
  assert.ok(url.startsWith('https://www.alibaba.com/trade/search?'));
  const params = new URL(url).searchParams;
  assert.equal(params.get('SearchText'), 'Ninja CREAMi Ice Cream Maker NC301 Pint');
  assert.equal(params.get('minOrderQuantity'), '2');
  assert.match(alibabaManufacturerUrl('Anker USB C Cable'), /supplierType=verified/);

  // never an empty query, never an encoded-off-the-rails URL
  assert.match(alibabaSearchUrl(''), /SearchText=product/);
  assert.ok(!alibabaSearchUrl('a'.repeat(300)).includes('a'.repeat(200)));
});

test('WIRING: enrichProduct feeds the badge into the demand engine ahead of the curve', () => {
  const src = read('server/index.js');
  assert.match(src, /soldBadge: merged\.soldBadge \|\| null/);
  assert.match(read('server/engines/bsrEngine.js'), /parseSoldBadgeToUnits\(soldBadge\)/);
});
