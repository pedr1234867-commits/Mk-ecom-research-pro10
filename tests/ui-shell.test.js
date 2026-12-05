import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const MODALS = [
  'src/components/UpgradeModal.tsx',
  'src/components/AuthModal.tsx',
  'src/components/VipAccessModal.tsx',
  'src/components/OwnerUnlockModal.tsx',
  'src/components/InstallInstructionsModal.tsx',
  'src/components/Footer.tsx',
  'src/components/XrayMarketModal.tsx',
];

test('iOS PWA modals: the shell reserves the status-bar inset and the card is height-capped', () => {
  const css = read('src/index.css');

  // padding-top: max(1rem, env(safe-area-inset-top)) — never under the notch / Dynamic Island
  assert.match(
    css,
    /\.modal-shell\s*\{[^}]*padding-top:\s*max\(1rem,\s*env\(safe-area-inset-top/,
    '.modal-shell must add the status-bar inset to the top padding',
  );
  assert.match(
    css,
    /\.modal-shell\s*\{[^}]*padding-bottom:\s*max\([^)]*env\(safe-area-inset-bottom/,
    '.modal-shell must respect the home-indicator inset at the bottom',
  );
  // the card may never be taller than the visible area minus the insets (prevents clipping)
  assert.match(css, /\.modal-card\s*\{[^}]*max-height:\s*calc\(100dvh[^}]*env\(safe-area-inset-top/, '.modal-card caps its height with dvh + insets');
  // a solid header strip, never a blurred / gradient one that clips on iOS
  assert.match(css, /\.modal-head\s*\{[^}]*background-color:\s*#0b0f14/i, '.modal-head is solid #0B0F14');
  assert.match(css, /\.modal-head\s*\{[^}]*position:\s*sticky/, '.modal-head sticks so the title + close button stay reachable');
});

test('every modal mounts the safe-area shell and a solid header', () => {
  for (const file of MODALS) {
    const src = read(file);
    assert.match(src, /modal-shell/, `${file} must use the .modal-shell safe-area wrapper`);
    assert.match(src, /modal-head/, `${file} must render a solid .modal-head strip`);
    // the old blurred header strip (bg-.../95 + backdrop-blur) must be gone
    assert.ok(!/sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-slate-900\/95 backdrop-blur/.test(src), `${file} still has the blurred header`);
  }
});

test('Windows/Edge native dropdowns are forced dark so no option renders white-on-white', () => {
  const css = read('src/index.css');
  assert.match(css, /select\s*\{[^}]*color-scheme:\s*dark/, 'selects declare color-scheme: dark');
  assert.match(css, /select option,?\s*\n?select optgroup\s*\{[^}]*background-color:\s*#131a22/i, 'options get the dark #131A22 background');
  assert.match(css, /select option,?\s*\n?select optgroup\s*\{[^}]*color:\s*#fff/i, 'options get white text');
});

test('the navbar never shows a price tag — it reads Upgrade or the current plan', () => {
  const app = read('src/App.tsx');
  assert.ok(!/>\s*Pro \$19\s*</.test(app), 'the old "Pro $19" navbar pill must be gone');
  assert.match(app, /isPro \? planBadgeLabel : 'Upgrade'/, 'free visitors see "Upgrade"');
  assert.match(app, /\{planBadgeLabel\}/, 'paying members see their plan label');
  for (const label of ['Elite Plan', 'Pro Plus Plan', 'Pro Plan', 'Friend VIP', 'Owner']) {
    assert.ok(app.includes(`'${label}'`), `plan label "${label}" is derived`);
  }
});

test('mobile header offers a one-tap ← Back out of every sub-page', () => {
  const app = read('src/App.tsx');
  assert.match(app, /aria-label="Back to previous page"/, 'the back button is labelled for a11y');
  assert.match(app, /tab !== 'dashboard' && \(/, 'it only appears once the user leaves the dashboard');
  assert.match(app, /lastMainTabRef/, 'it remembers the tab the user came from (product detail → its list)');
  assert.match(app, /ArrowLeft/, 'it renders a ← arrow icon');
});

test('search reaches every catalogue match instead of a handful', () => {
  const app = read('src/App.tsx');
  assert.match(app, /Show all \{totalAvailableProducts \|\| searchTotal\} matching results/, 'a "Show all matching results" control exists');
  assert.match(app, /setVisibleCount\(totalAvailableProducts \+ 1\)/, 'it reveals every match in one click');
  assert.match(app, /totalAvailableProducts = searchResultProducts \? searchResultProducts\.length : freeLimitedProducts\.length/, 'the total match count is always known');
});

test('live keyword search returns 20+ products and never truncates the cached matches', () => {
  const server = read('server/index.js');
  // cached branch: every match is returned (was sliced to 40)
  assert.match(server, /items: cached\.slice\(0, 250\)/, 'cached matches are no longer capped at 40');
  assert.match(server, /items: \[\.\.\.persisted, \.\.\.cached\]\.slice\(0, 250\)/, 'the live payload is no longer capped at 40');
  // page-2 top-up so a thin first page still yields 20+ live products
  assert.match(server, /amazonItems\.length < 20 && canTopUp/, 'a thin page 1 triggers the page-2 top-up');
  assert.match(server, /searchLiveAmazonProducts\(query, effectiveKeys, 2\)/, 'page 2 is fetched when needed');
  assert.match(server, /for \(const p of amazonItems\.slice\(0, 48\)\) liveItems\.push/, 'up to 48 live products flow into the response');
  // the free-plan paywall still applies on the client
  const app = read('src/App.tsx');
  assert.match(app, /liveSearch\.items\.slice\(0, FREE_CARDS_LIMIT\)/, 'the free-plan 5-card paywall is intact');
});

test('the page never scrolls itself: no scrollIntoView / scrollTo / scrollTop / autoFocus anywhere', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(rel);
    }
  };
  walk('src');
  for (const file of files) {
    const src = read(file);
    assert.ok(!/scrollIntoView\s*\(/.test(src), `${file} must not call scrollIntoView`);
    assert.ok(!/window\.scrollTo\s*\(|document\.documentElement\.scrollTo\s*\(/.test(src), `${file} must not call scrollTo`);
    assert.ok(!/\.scrollTop\s*=/.test(src), `${file} must not assign scrollTop`);
    assert.ok(!/\bautoFocus\b/.test(src), `${file} must not auto-focus inputs (iOS jumps the page)`);
  }
  // The search box needs a 16px font on phones or iOS Safari zooms/shifts on focus.
  const app = read('src/App.tsx');
  assert.match(app, /text-\[16px\] lg:text-\[13px\][^"]*placeholder-slate-500/, 'the search input is 16px on touch widths');
});
