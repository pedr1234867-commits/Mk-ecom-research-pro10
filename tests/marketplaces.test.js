import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { calculateFinancials, MARKETPLACE_FEES } from '../server/engines/feeEngine.js';
import { SEED_PRODUCTS, SEED_COUNTS } from '../api/_data/seedCatalog.js';
import { TIKTOK_SEED, EBAY_SEED } from '../api/_data/marketplace-seed.js';
import {
  parseEbaySearchHtml,
  parseTikTokShopHtml,
  searchLiveEbayProducts,
  searchLiveTikTokProducts,
  hasEbayBrowseCredentials,
} from '../server/engines/marketplaceScraperEngine.js';
import { createApp } from '../server/index.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ------------------------------------------------------------------ seed data */

test('T32 SEEDS: 40+ TikTok Shop and 40+ eBay products ship in the catalog', () => {
  assert.ok(TIKTOK_SEED.length >= 40, `TikTok seed has ${TIKTOK_SEED.length} products (need 40+)`);
  assert.ok(EBAY_SEED.length >= 40, `eBay seed has ${EBAY_SEED.length} products (need 40+)`);

  assert.equal(SEED_COUNTS.tiktok, TIKTOK_SEED.length);
  assert.equal(SEED_COUNTS.ebay, EBAY_SEED.length);
  assert.ok(SEED_COUNTS.total >= 415, 'the whole catalogue never shrinks (zero data loss)');
  assert.equal(SEED_PRODUCTS.length, SEED_COUNTS.total);
});

test('T32 SEEDS: every marketplace row carries its native signals and honest provenance', () => {
  for (const p of TIKTOK_SEED) {
    assert.equal(p.platform, 'tiktok', 'tiktok seed rows are tagged tiktok');
    assert.ok(typeof p.creatorCommissionPct === 'number' && p.creatorCommissionPct > 0, `${p.id} has a creator commission`);
    assert.ok(typeof p.viralVelocity === 'string' && p.viralVelocity.length > 0, `${p.id} has a viral velocity label`);
    assert.equal(p.sellingPrice.status, 'estimated', 'seeded benchmark prices are labelled estimated, never verified');
    assert.ok(p.title && p.title.length > 5);
  }
  for (const p of EBAY_SEED) {
    assert.equal(p.platform, 'ebay', 'ebay seed rows are tagged ebay');
    assert.ok(typeof p.sellThroughRatePct === 'number' && p.sellThroughRatePct > 0, `${p.id} has a sell-through rate`);
    assert.ok(typeof p.soldCount === 'number' && p.soldCount > 0, `${p.id} has a sold count`);
    assert.equal(p.sellingPrice.status, 'estimated', 'seeded benchmark prices are labelled estimated, never verified');
  }
  // no duplicate ids across platforms
  const ids = SEED_PRODUCTS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'product ids stay unique after merging the new seeds');
});

/* ------------------------------------------------------------------ fee engine */

test('T32 FEES: TikTok Shop = 6% referral + payment + creator commission; eBay = 13.25% FVF + $0.30', () => {
  assert.equal(MARKETPLACE_FEES.tiktok.referralRate, 0.06);
  assert.equal(MARKETPLACE_FEES.tiktok.paymentFixed, 0.3);
  assert.equal(MARKETPLACE_FEES.ebay.finalValueRate, 0.1325);
  assert.equal(MARKETPLACE_FEES.ebay.paymentFixed, 0.3);

  const base = {
    category: 'home_kitchen',
    sellingPrice: { value: 40, status: 'verified', source: 'Test' },
    supplierCost: { value: 10, status: 'verified', source: 'Test' },
    weightLb: { value: 0.5, status: 'verified', source: 'Test' },
    inboundShipping: { value: 0, status: 'verified', source: 'Test' },
    customsDutyRate: 0,
    adTacosRate: 0,
    isQ4Peak: false,
  };

  const tiktok = calculateFinancials({ ...base, platform: 'tiktok', creatorCommissionPct: 20 });
  // referral 6% of $40 = 2.40; creator 20% of $40 = 8.00
  assert.ok(Math.abs(tiktok.tiktok.marketplaceFee.value - 2.4) < 0.01, `tiktok referral ${tiktok.tiktok.marketplaceFee.value}`);
  assert.ok(Math.abs(tiktok.tiktok.creatorCommission.value - 8) < 0.01, `creator ${tiktok.tiktok.creatorCommission.value}`);
  assert.equal(tiktok.platform, 'tiktok');
  assert.equal(tiktok.active, tiktok.tiktok, 'the active summary follows the selected platform');
  // a bigger creator cut must always lower net profit
  const tiktokLow = calculateFinancials({ ...base, platform: 'tiktok', creatorCommissionPct: 5 });
  assert.ok(tiktokLow.tiktok.netProfit.value > tiktok.tiktok.netProfit.value, 'creator commission feeds straight into net profit');

  const ebay = calculateFinancials({ ...base, platform: 'ebay' });
  // 13.25% of $40 = 5.30 on its own line, plus the $0.30 per-order fee
  assert.ok(Math.abs(ebay.ebay.marketplaceFee.value - 5.3) < 0.01, `ebay FVF ${ebay.ebay.marketplaceFee.value}`);
  assert.ok(Math.abs(ebay.ebay.paymentFee.value - 0.3) < 0.01, `ebay per-order fee ${ebay.ebay.paymentFee.value}`);
  // TikTok payment processing is 2.9% + $0.30 = $1.46 at $40
  assert.ok(Math.abs(tiktok.tiktok.paymentFee.value - 1.46) < 0.01, `tiktok payment ${tiktok.tiktok.paymentFee.value}`);
  assert.equal(ebay.platform, 'ebay');
  assert.equal(ebay.active, ebay.ebay);

  // the same product evaluated on all four channels is returned in one payload (calculator tabs)
  const all = calculateFinancials({ ...base, platform: 'amazon' });
  for (const key of ['amazon', 'shopify', 'tiktok', 'ebay']) {
    assert.ok(all[key], `${key} summary is always present`);
    assert.ok(all[key].netProfit && all[key].breakEvenPrice && all[key].breakEvenUnits, `${key} exposes profit + break-even`);
  }
  assert.ok(all.tiktok.netProfit.value < all.amazon.netProfit.value, 'TikTok fees make it less profitable than Amazon for the same price');
});

/* -------------------------------------------------------------------- parsers */

const EBAY_FIXTURE = `
<li class="s-item s-item__pl-on-bottom">
  <div class="s-item__wrapper">
    <a class="s-item__link" href="https://www.ebay.com/itm/355123456789?hash=abc">
      <img class="s-item__image-img" src="https://i.ebayimg.com/images/g/abc/s-l225.jpg" />
    </a>
    <div class="s-item__title"><span role="heading" aria-level="3">LED Sunset Projection Lamp</span></div>
    <span class="s-item__price">$24.99</span>
    <span class="s-item__hotness">1,482 sold</span>
    <span class="s-item__seller-info-text">sunshine_trading (12,345)</span>
    <span class="SECONDARY_INFO">Brand New</span>
    <span class="s-item__shipping">+$4.50 shipping</span>
  </div>
</li>
<li class="s-item s-item__pl-on-bottom">
  <div class="s-item__wrapper">
    <a class="s-item__link" href="https://www.ebay.com/itm/355987654321">
      <img class="s-item__image-img" src="https://i.ebayimg.com/images/g/xyz/s-l225.jpg" />
    </a>
    <div class="s-item__title"><span role="heading" aria-level="3">Magnetic Phone Mount Kit</span></div>
    <span class="s-item__price">$13.49 to $19.99</span>
    <span class="s-item__hotness">302 sold</span>
  </div>
</li>`;

test('T32 EBAY PARSER: real titles, prices, item URLs, images and sold counts', () => {
  const items = parseEbaySearchHtml(EBAY_FIXTURE);
  assert.equal(items.length, 2);
  const [first, second] = items;
  assert.equal(first.itemId, '355123456789');
  assert.equal(first.title, 'LED Sunset Projection Lamp');
  assert.equal(first.price, 24.99);
  assert.equal(first.soldCount, 1482);
  assert.match(first.imageUrl, /^https:\/\/i\.ebayimg\.com/);
  assert.equal(first.imageUrl.includes('s-l500'), true, 'images are upgraded to a crisp size');
  assert.equal(first.url, 'https://www.ebay.com/itm/355123456789', 'query strings are stripped from item URLs');
  assert.equal(second.price, 13.49, 'a price range keeps the lowest Buy-It-Now price');
  assert.equal(second.soldCount, 302);
});

test('T32 TIKTOK PARSER: reads the hydration JSON product cards', () => {
  const html = `<html><script>window.x={"data":{"product_id":"1729400000000000001","title":"Cloud Slime Kit","price":{"sale_price":"1899"},"cover":{"url_list":["https://p16.tiktokcdn.com/a.jpg"]},"sold_count":5400,"video_views":1200000,"commission_rate":0.15}};</script></html>`;
  const cards = parseTikTokShopHtml(html);
  assert.equal(cards.length, 1);
  const card = cards[0];
  assert.equal(card.productId, '1729400000000000001');
  assert.equal(card.title, 'Cloud Slime Kit');
  assert.equal(card.price, 18.99, 'cents payloads are converted to dollars');
  assert.equal(card.soldCount, 5400);
  assert.equal(Math.round(card.commissionPct), 15);
  assert.match(card.url, /shop\.tiktok\.com\/view\/product\/1729400000000000001/);
});

test('T32 LIVE SCRAPE: no ScraperAPI key returns an explicit, honest explanation (never a silent empty)', async () => {
  const ebay = await searchLiveEbayProducts('led lamp', {});
  assert.equal(ebay.items.length, 0);
  assert.equal(ebay.fallbackMode, 'no_key');
  assert.match(ebay.failoverNote, /EBAY_CLIENT_ID|ScraperAPI/i, 'the eBay note names a real fix');

  const tiktok = await searchLiveTikTokProducts('slime kit', {});
  assert.equal(tiktok.items.length, 0);
  assert.equal(tiktok.fallbackMode, 'no_key');
  assert.match(tiktok.failoverNote, /ScraperAPI key/i);
});

/* --------------------------------------------------------------------- routes */

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '0.0.0.0');
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('T32 API: /api/catalog counts all four marketplaces and filters by platform', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/catalog?platform=all&includeLive=false`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.countsByPlatform.tiktok >= 40, `tiktok count ${body.countsByPlatform.tiktok}`);
    assert.ok(body.countsByPlatform.ebay >= 40, `ebay count ${body.countsByPlatform.ebay}`);
    assert.equal(
      body.countsByPlatform.all,
      body.countsByPlatform.amazon + body.countsByPlatform.shopify + body.countsByPlatform.tiktok + body.countsByPlatform.ebay,
      'the four platform counts add up to the catalogue size',
    );

    const tiktokOnly = await (await fetch(`${base}/api/catalog?platform=tiktok&includeLive=false`)).json();
    assert.ok(tiktokOnly.items.length > 0, 'the tiktok platform filter returns products');
    assert.ok(tiktokOnly.items.every((p) => p.platform === 'tiktok'), 'no Amazon/Shopify rows leak into the TikTok tab');
    assert.ok(tiktokOnly.items.every((p) => p.financials?.tiktok), 'each TikTok card carries its TikTok fee channel');

    const ebayOnly = await (await fetch(`${base}/api/catalog?platform=ebay&includeLive=false`)).json();
    assert.ok(ebayOnly.items.length > 0);
    assert.ok(ebayOnly.items.every((p) => p.platform === 'ebay'));
    assert.ok(ebayOnly.items.every((p) => p.financials?.ebay), 'each eBay card carries its eBay fee channel');
  });
});

test('T32 API: /api/marketplace/search validates its platform and serves catalog matches', async () => {
  await withServer(async (base) => {
    const bad = await fetch(`${base}/api/marketplace/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'amazon', query: 'lamp' }),
    });
    assert.equal(bad.status, 400);

    const res = await fetch(`${base}/api/marketplace/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-unlock': '1' },
      body: JSON.stringify({ platform: 'ebay', query: 'lamp' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.platform, 'ebay');
    assert.ok(Array.isArray(body.items));
    assert.ok(body.items.every((p) => p.platform === 'ebay'), 'the response is eBay-only');
    assert.match(String(body.note || ''), /eBay|match/i);
  });
});

test('T32 API: /api/meta advertises the four channels and their real fee labels', async () => {
  await withServer(async (base) => {
    const meta = await (await fetch(`${base}/api/meta`)).json();
    const keys = (meta.marketplaces || []).map((m) => m.key);
    assert.deepEqual(keys, ['amazon', 'shopify', 'tiktok', 'ebay']);
    const tiktok = meta.marketplaces.find((m) => m.key === 'tiktok');
    assert.match(tiktok.referralRateDisplay, /6\.00% referral/);
    assert.match(tiktok.feeSummary, /creator/i);
    const ebay = meta.marketplaces.find((m) => m.key === 'ebay');
    assert.match(ebay.referralRateDisplay, /13\.25% final value fee/);
    assert.ok(meta.seedCatalog.tiktok >= 40 && meta.seedCatalog.ebay >= 40);
  });
});

/* ------------------------------------------------------------------ client UI */

test('T32 UI: sidebar + drawer list TikTok Shop and eBay Live directly below Shopify Live', () => {
  const app = read('src/App.tsx');
  const order = ['Amazon FBA', 'Shopify Live', 'TikTok Shop', 'eBay Live'].map((label) => app.indexOf(`label: '${label}'`));
  assert.ok(order.every((idx) => idx > 0), 'all four nav entries exist');
  assert.ok(order[2] > order[1] && order[3] > order[2], 'TikTok Shop then eBay Live sit right below Shopify Live');
  assert.match(app, /id: 'tiktok'/, 'tiktok tab id');
  assert.match(app, /id: 'ebay'/, 'ebay tab id');
  // the phone bottom bar keeps its five familiar tabs
  // Dashboard · Amazon · Shopify · Calculator · Saved — selected BY ID so adding a tab (Etsy
  // Research) can never shift them the way brittle array indexes would.
  assert.match(app, /mobileNavIds=\['dashboard','amazon','shopify','calculator','saved'\]/);
  const navBlock = app.slice(app.indexOf('const desktopNav:'), app.indexOf('const mobileNav'));
  const navOrder = [...navBlock.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(
    navOrder.includes('Calculator') && navOrder.includes('Saved') && navOrder.includes('Dashboard'),
    `phone tabs must still resolve Dashboard/Amazon/Shopify/Calculator/Saved — got ${navOrder.join(' > ')}`,
  );
});

test('T32 UI: keyword search has an All / Amazon / Shopify / TikTok / eBay marketplace selector', () => {
  const app = read('src/App.tsx');
  assert.match(app, /const \[searchMarketplace, setSearchMarketplace\] = useState<'all' \| 'amazon' \| 'shopify' \| 'tiktok' \| 'ebay'>\('all'\)/);
  for (const label of ['All', 'Amazon', 'Shopify', 'TikTok', 'eBay']) {
    assert.ok(app.includes(`label: '${label}'`), `selector option ${label}`);
  }
  assert.match(app, /platform: scope/, 'the selector scopes the live pull');
  assert.match(app, /aria-pressed=\{active\}/, 'the pills are accessible');
});

test('T32 UI: product cards label TikTok/eBay and show their native badges', () => {
  const card = read('src/components/ProductGridCard.tsx');
  assert.match(card, /product\.platform === 'tiktok'\s*\?\s*'TikTok Shop'/);
  assert.match(card, /product\.platform === 'ebay'\s*\?\s*'eBay'/);
  assert.match(card, /creatorCommissionPct/);
  assert.match(card, /viralVelocity/);
  assert.match(card, /sellThroughRatePct/);
  assert.match(card, /soldCount/);
});

test('T32 UI: calculator offers TikTok Shop and eBay channel tabs', () => {
  const calc = read('src/components/AnalyzerView.tsx');
  assert.match(calc, /recalc\(\{ platform: 'tiktok' \}\)/);
  assert.match(calc, /recalc\(\{ platform: 'ebay' \}\)/);
  assert.match(calc, /TikTok Shop Referral Fee \(6%\)/);
  assert.match(calc, /Creator \/ Affiliate Commission/);
  assert.match(calc, /eBay Final Value Fee \(13\.25%\)/);
  assert.match(calc, /Creator \/ Affiliate Commission \(%\)/, 'the creator commission is editable');
});

test('T32 UI: official TikTok Shop + eBay logos exist and appear on the dashboard', () => {
  const svg = read('src/components/brandSvg.ts');
  assert.match(svg, /export const TIKTOK_SVG/, 'TikTok logo is inlined');
  assert.match(svg, /#25F4EE/, 'official TikTok cyan');
  assert.match(svg, /#FE2C55/, 'official TikTok pink');
  assert.match(svg, /export const EBAY_SVG/, 'eBay logo is inlined');
  for (const colour of ['#e53238', '#0064d2', '#f5af02', '#86b817']) {
    assert.ok(svg.includes(colour), `official eBay colour ${colour}`);
  }
  const logos = read('src/components/BrandLogos.tsx');
  assert.match(logos, /tiktok: TIKTOK_SVG/);
  assert.match(logos, /ebay: EBAY_SVG/);

  const dash = read('src/components/DashboardView.tsx');
  assert.match(dash, /<MarketplaceIcon kind="tiktok" \/>/, 'welcome banner strip shows TikTok Shop');
  assert.match(dash, /<MarketplaceIcon kind="ebay" \/>/, 'welcome banner strip shows eBay');
  const stripe = dash.slice(dash.indexOf('<MarketplaceIcon kind="amazon" />'), dash.indexOf('<MarketplaceIcon kind="alibaba" />'));
  assert.match(stripe, /kind="tiktok"/, 'TikTok Shop sits in the same banner strip');
  assert.match(stripe, /kind="ebay"/, 'eBay sits in the same banner strip');
  assert.match(dash, /brand: 'tiktok', tab: 'tiktok' as Tab/, 'Quick Tools has a TikTok tile');
  assert.match(dash, /brand: 'ebay', tab: 'ebay' as Tab/, 'Quick Tools has an eBay tile');
  // Task 35: the duplicate "Browse by Category" marketplace cards under Quick Tools were removed —
  // Quick Tools is the single marketplace launcher, and the category row is now a slim pill strip.
  assert.doesNotMatch(
    dash,
    /brand: 'tiktok' as BrandKind, label: 'TikTok Shop'/,
    'the duplicated TikTok Shop category card is gone'
  );
  assert.doesNotMatch(dash, /brand: 'ebay' as BrandKind, label: 'eBay'/, 'the duplicated eBay category card is gone');
  assert.match(dash, /import \{ CategoryStrip \} from '\.\/CategoryStrip'/, 'the dashboard uses the slim pill strip');
  assert.match(dash, /<CategoryStrip/, 'and renders it');
});

test('T32 STORE: the first-boot seed caches all four marketplaces', () => {
  const db = read('server/db.js');
  assert.match(db, /for \(const platform of \['amazon', 'shopify', 'tiktok', 'ebay'\]\)/, 'the seed loops every marketplace');
  assert.match(db, /seed_catalog_v1_\$\{platform\}/);
});

test('T32 UI: eBay / TikTok tabs expose their own quick pulls and a live search button', () => {
  const app = read('src/App.tsx');
  assert.match(app, /\['viral slime', 'led lamp', 'skincare serum', 'pet hair remover', 'mini projector'\]/, 'TikTok quick pulls');
  assert.match(app, /\['iphone unlocked', 'vintage watch', 'lego sealed', 'tool set', 'graphics card'\]/, 'eBay quick pulls');
  assert.match(app, /Search live \{tab === 'tiktok' \? 'TikTok' : 'eBay'\}/, 'a live marketplace pull button per tab');
  // the platform-scoped search must never be able to drop a marketplace from "All"
  assert.match(app, /const scope = platformOverride \?\? searchMarketplace;/, 'the scope defaults to the selector');
  assert.match(app, /scope === 'all' \|\| \(p\.platform \|\| 'amazon'\) === scope/, '"All" really means every marketplace');
});

test('T32 DEMAND: TikTok/eBay sold counts become a labelled monthly-units estimate (never verified)', () => {
  const server = read('server/index.js');
  assert.match(server, /marketplaceSold/, 'the sold count is read');
  assert.match(server, /const derivedMonthlyUnits =\s*/, 'a monthly estimate is derived');
  assert.match(server, /\$\{marketplaceLabel\} sold count \(/, 'the source label names the marketplace');
  assert.match(server, /status: 'estimated', source \}/, 'the derived units stay estimated');
  assert.match(server, /÷ 12 months/, 'the conversion is documented in the label');
  assert.match(server, /DERIVED_UNITS_CAP/, 'derived units are capped so no single listing inflates totals');
});

test('T32 API: a marketplace-scoped /api/search/live runs end-to-end (no 500s, honest empty state)', async () => {
  await withServer(async (base) => {
    for (const platform of ['ebay', 'tiktok']) {
      const res = await fetch(`${base}/api/search/live`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-unlock': '1' },
        body: JSON.stringify({ query: 'led light', forceLive: true, platform }),
      });
      assert.equal(res.status, 200, `${platform} scoped live search must not throw`);
      const body = await res.json();
      assert.equal(typeof body.triggeredLive, 'boolean');
      assert.ok(Array.isArray(body.items), 'items is always an array');
      assert.ok(body.items.every((p) => p.platform === platform), `${platform} results stay on-platform`);
      // with no key configured the reason must be explicit, never a silent empty payload
      if (body.liveCount === 0) assert.ok(body.liveError || body.note, 'an empty live pull explains itself');
    }

    // the unscoped search still works and never mixes marketplace-only pulls into "All"
    const all = await fetch(`${base}/api/search/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-unlock': '1' },
      body: JSON.stringify({ query: 'kitchen', forceLive: false }),
    });
    assert.equal(all.status, 200);
    const allBody = await all.json();
    assert.ok(Array.isArray(allBody.items));
  });
});

test('T32 EBAY API: the official Browse API is used whenever credentials are configured', () => {
  const engine = read('server/engines/marketplaceScraperEngine.js');
  assert.match(engine, /api\.ebay\.com\/identity\/v1\/oauth2\/token/, 'OAuth client-credentials token');
  assert.match(engine, /api\.ebay\.com\/buy\/browse\/v1\/item_summary\/search/, 'Browse API search endpoint');
  assert.match(engine, /X-EBAY-C-MARKETPLACE-ID': 'EBAY_US'/, 'US marketplace header');
  assert.match(engine, /process\.env\.EBAY_CLIENT_ID/, 'env credentials are supported');
  // credentials are optional: without them the key-less path still explains itself
  assert.equal(hasEbayBrowseCredentials({}), false);
  assert.equal(hasEbayBrowseCredentials({ ebayClientId: 'a', ebayClientSecret: 'b' }), true);
  const server = read('server/index.js');
  assert.match(server, /marketplaceLive:/, 'the API tells the UI which live source is active');
});
