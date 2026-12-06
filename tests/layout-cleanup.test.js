/**
 * TASK 35 — layout cleanup contract.
 *
 * These are source-level guards for the things the owner asked for and must never regress:
 *   1. Quick Tools (2x4) is the ONLY marketplace launcher on the dashboard.
 *   2. The duplicate "Browse by Category" marketplace cards below it are gone for good.
 *   3. The single slim category pill row shows the six headline categories, one line, ~36px tall.
 *   4. Trending Winning Products sits directly after the pills, above the fold.
 *   5. KPI cards stay a 2x2 grid on phones.
 *   6. Xray / AI Hunter overlays can always be escaped (no dead-end modal).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Strip // and /* comments (and JSX {/* *\/} blocks) so assertions only see real code. */
const stripComments = (src) =>
  src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const readCode = (rel) => stripComments(read(rel));

test('T35 1 — Quick Tools is the single marketplace launcher (2x4 grid of 8 tools)', () => {
  const dash = read('src/components/DashboardView.tsx');
  const block = dash.slice(dash.indexOf('const quickTools'), dash.indexOf('// ---------- trending winning products'));
  const labels = [...block.matchAll(/\{ label: '([^']+)', sub: '([^']+)'/g)].map((m) => m[1]);
  assert.deepStrictEqual(
    labels,
    ['Amazon FBA', 'Shopify Live', 'TikTok Shop', 'eBay Live', 'AliExpress', 'Alibaba', 'Black Box', 'Profit'],
    'all eight launcher tiles kept, no more, no less'
  );
  assert.match(block, /tab: 'amazon'/, 'Amazon tile still routes to the Amazon marketplace');
  assert.match(block, /tab: 'shopify'/, 'Shopify tile kept');
  assert.match(block, /tab: 'tiktok'/, 'TikTok tile kept');
  assert.match(block, /tab: 'ebay'/, 'eBay tile kept');
  assert.match(dash, /grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4/, '2-up on phones, 4-up on laptops');
});

test('T35 2 — the duplicated Browse-by-Category marketplace cards are removed', () => {
  const dash = readCode('src/components/DashboardView.tsx');
  assert.doesNotMatch(dash, /BROWSE BY MARKETPLACE/, 'the duplicate section header is gone');
  assert.doesNotMatch(dash, /Browse by Category/, 'no second "Browse by Category" heading on the dashboard');
  // The duplicated cards were `<BrandKind>` cards carrying a live count — Quick Tools tiles look
  // different (no `as BrandKind`, no count), so this pins the removed markup specifically.
  for (const label of ['Amazon FBA', 'Shopify Live', 'TikTok Shop', 'eBay']) {
    assert.doesNotMatch(
      dash,
      new RegExp(`as BrandKind, label: '${label}'`),
      `the "${label}" duplicate marketplace card is not re-introduced`
    );
  }
  assert.doesNotMatch(dash, /count: amazonTotal/, 'the count-carrying category cards are gone');
});

test('T35 3 — one slim, horizontal category pill row with the six headline categories', () => {
  const strip = readCode('src/components/CategoryStrip.tsx');

  // six headline categories the owner listed, in order, starting with All
  const keys = [...strip.matchAll(/\{ key: '([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepStrictEqual(
    keys.slice(0, 6),
    ['all', 'home_kitchen', 'beauty_health', 'electronics', 'sports_outdoors', 'pet_supplies'],
    'All, Home & Kitchen, Beauty & Skincare, Electronics, Sports & Fitness, Pet Supplies'
  );
  for (const label of ['Home & Kitchen', 'Beauty & Skincare', 'Electronics', 'Sports & Fitness', 'Pet Supplies']) {
    assert.ok(strip.includes(`'${label}'`), `${label} pill present`);
  }
  assert.match(strip, /const ALWAYS_VISIBLE = new Set\(\['all', 'home_kitchen'/, 'the six are always visible');
  assert.match(strip, /rounded-full/, 'pills are pills, not 100px cards');
  assert.match(strip, /overflow-x-auto no-scrollbar/, 'one scrollable line on phones');
  assert.match(strip, /data-category-pills="true"/, 'testable handle for the E2E sweep');
  assert.doesNotMatch(strip, /BrandBadge/, 'the old marketplace brand tiles are gone from the strip');
  assert.doesNotMatch(strip, /Browse by Category/, 'the duplicate heading is gone');
  assert.doesNotMatch(strip, /w-\[84px\]|h-\[100px\]/, 'no tall card tiles left that would eat the fold');
});

test('T35 4 — Trending Winning Products sits directly under the pills (above the fold)', () => {
  const dash = read('src/components/DashboardView.tsx');
  const pills = dash.indexOf('<CategoryStrip');
  const trending = dash.indexOf('TRENDING WINNING PRODUCTS');
  assert.ok(pills > 0 && trending > pills, 'pills come first, then Trending');
  assert.strictEqual(
    dash.slice(pills, trending).match(/<section/g)?.length ?? 0,
    0,
    'nothing between the pill row and the Trending section'
  );
  assert.match(dash, /Flame className="w-4 h-4 text-orange-400"/, 'the 🔥 Trending Winning Products header is kept');
  // phone hero + launcher density: no tall phone paddings that would push the fold
  assert.match(dash, /px-3\.5 py-2\.5 sm:px-8 sm:py-5/, 'hero is compact on phones');
  assert.match(dash, /hidden lg:flex flex-wrap items-center gap-4/, 'the brand strip is a desktop-only showcase');
});

test('T35 5 — KPI cards stay 2x2 on phones and 4-up on laptops', () => {
  const dash = read('src/components/DashboardView.tsx');
  assert.match(dash, /grid grid-cols-2 xl:grid-cols-4/, 'two columns on phones, four on desktops');
  assert.match(dash, /data-kpi-card="true"/, 'each KPI card is addressable by the E2E sweep');
  for (const label of ['Total Products Analyzed', 'Avg Profit Margin', 'Potential Monthly Revenue', 'Active Categories']) {
    assert.ok(dash.includes(`'${label}'`), `${label} card kept`);
  }
});

test('T35 6 — Xray / AI Hunter overlays are always escapable', () => {
  const app = read('src/App.tsx');
  assert.match(app, /if \(!xrayOpen && !hunterOpen\) return;/, 'the Escape handler is wired to both overlays');
  assert.match(app, /if \(hunterOpen\) setHunterOpen\(false\);/, 'Escape closes AI Hunter');
  assert.match(app, /if \(xrayOpen\) setXrayOpen\(false\);/, 'Escape closes Xray');
});

test('T35 7 — owner console stays invisible until the owner unlocks it', () => {
  const app = read('src/App.tsx');
  assert.match(app, /ownerModeActive/, 'owner mode gates the console');
  assert.match(app, /secretOwnerMode/, 'and is only reachable via ?mkadmin=1 / Ctrl+Shift+M');
  const consoleSrc = read('src/components/OwnerAccessConsole.tsx');
  assert.match(consoleSrc, /api\/admin\/console\/overview/, 'the console reads the owner-gated endpoint');
  assert.doesNotMatch(app, /Active Friends[\s\S]{0,200}tab === 'dashboard'/, 'no owner widgets on the public dashboard');
});
