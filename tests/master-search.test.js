import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('LAYOUT: exactly one master search bar — the duplicate keyword/ASIN card is gone', () => {
  const app = read('src/App.tsx');

  // one input, inside the header form, with the emerald submit button inside it
  assert.equal((app.match(/placeholder="Search ANY keyword or paste Amazon ASIN/g) || []).length, 1, 'exactly one master search input');
  assert.ok(/placeholder="Search ANY keyword or paste Amazon ASIN — press Enter for live results\.\.\."/.test(app), 'keyword + ASIN in one placeholder');
  assert.ok(/aria-label="Search live Amazon and Shopify"/.test(app), 'the emerald button inside the bar submits it');
  assert.ok(/bg-emerald-500 hover:bg-emerald-400 text-slate-950/.test(app.split('aria-label="Search live Amazon and Shopify"')[1].slice(0, 400)), 'the submit button is emerald');

  // the bulky body card (its old placeholder + heading) must be gone
  assert.ok(!/Search LIVE Amazon US by keyword/.test(app), 'the duplicate orange search box is deleted');
  assert.ok(!/Paste ANY Shopify store URL/.test(app), 'the duplicate Shopify input is deleted');
  assert.ok(!/Winning <span className="text-emerald-400">Product Research<\/span>/.test(app), 'the bulky title card is removed from the body');

  // the quick-pull pills survived, in one slim strip driven by the same master search
  for (const kw of ['kitchen gadgets', 'beauty skincare', 'pet toys', 'fitness gear', 'phone accessories']) {
    assert.ok(app.includes(`'${kw}'`), `quick-pull pill ${kw} kept`);
  }
  assert.ok(/onClick=\{\(\) => handleMasterSearch\(kw\)\}/.test(app), 'pills run the unified search');
});

test('LAYOUT: one handler routes keyword, ASIN, Amazon link and Shopify store', () => {
  const app = read('src/App.tsx');
  assert.ok(/const handleMasterSearch = \(raw: string\) => \{/.test(app), 'single entry point');
  assert.ok(/looksLikeAsin/.test(app) && /looksLikeAmazon/.test(app) && /looksLikeStore/.test(app), 'ASIN / Amazon / store detection');
  assert.ok(/handleFetchUrl\(\{ preventDefault\(\) \{\} \} as React\.FormEvent, value\)/.test(app), 'ASIN + URLs reuse the audited fetch/import pipeline');
  assert.ok(/handleUniversalSearch\(value\)/.test(app), 'keywords reuse the live Amazon + Shopify search');
  assert.ok(/const raw = \(directValue \?\? urlInput\)\.trim\(\)/.test(app), 'handleFetchUrl accepts the value directly (no stale state)');
});

test('LAYOUT: Ask AI Hunter is on demand — header toggle, sidebar, mobile drawer, no permanent panel', () => {
  const app = read('src/App.tsx');
  assert.ok(/const \[hunterOpen, setHunterOpen\] = useState\(false\)/.test(app), 'dialog state');
  assert.ok(/onClick=\{\(\) => setHunterOpen\(true\)\}/.test(app), 'opens from the header / sidebar / drawer buttons');
  assert.ok(/<span className="hidden lg:inline">AI Hunter<\/span>/.test(app), 'sleek header toggle next to Xray Scan');
  assert.ok(/<AskAIHunter[\s\S]{0,400}variant="panel"/.test(app), 'rendered inside the dialog');
  const inlineBar = /variant="bar"\s*\/>\s*<\/Suspense>/.test(app);
  assert.equal(inlineBar, false, 'the always-on inline AI Hunter panel is gone');
  // Xray is untouched
  assert.ok(/<XrayScanButton onClick=\{\(\) => setXrayOpen\(true\)\} unlocked=\{xrayUnlocked\} variant="header" \/>/.test(app), 'Xray Scan still in the header');
});

test('LAYOUT: nothing that existed before was dropped', () => {
  const app = read('src/App.tsx');
  assert.ok(/<XrayMarketModal/.test(app), 'Xray scanner modal still mounted');
  assert.ok(/<InstallBanner \/>/.test(app), 'install banner still mounted');
  assert.ok(/<InstallAppButton variant="sidebar" \/>/.test(app), 'sidebar install entry kept');
  assert.ok(/<InstallAppButton variant="mobile" \/>/.test(app), 'header install entry kept');
  assert.ok(/OwnerUnlockModal/.test(app) && /VipAccessModal/.test(app), 'Owner + Friend VIP modals kept');
  const footer = read('src/components/Footer.tsx');
  assert.ok(/Legal|Privacy|Terms/i.test(footer), 'footer legal links kept');
});
