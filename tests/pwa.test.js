import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('PWA: manifest declares the required identity, display mode, colours and high-res icons', () => {
  const manifest = JSON.parse(read('public/manifest.json'));
  assert.equal(manifest.name, 'Mk EcomResearch Pro');
  assert.equal(manifest.short_name, 'MkEcomPro');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#0B0F14');
  assert.equal(manifest.theme_color, '#10B981');
  assert.equal(manifest.start_url, '/?source=pwa');
  assert.equal(manifest.scope, '/');

  const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
  assert.ok(sizes.includes('192x192:any'), 'a 192x192 any-purpose icon is required for installability');
  assert.ok(sizes.includes('512x512:any'), 'a 512x512 any-purpose icon is required for installability');
  assert.ok(sizes.includes('192x192:maskable') && sizes.includes('512x512:maskable'), 'Android maskable icons exist');
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(new URL(`../public${icon.src}`, import.meta.url)), `icon file exists: ${icon.src}`);
  }
});

test('PWA: service worker caches the shell but never API data, and is versioned', () => {
  const sw = read('public/sw.js');
  assert.match(sw, /SW_VERSION = 'mk-ecompro-v\d+'/, 'the worker is versioned so deploys can invalidate it');
  assert.ok(/pathname\.startsWith\('\/api\/'\)/.test(sw), 'API traffic is never cached');
  assert.ok(/request\.mode === 'navigate'/.test(sw), 'navigations are network-first');
  assert.ok(/No Internet Connection/.test(sw), 'a failed navigation gets the offline notice, never an old build');
  assert.ok(/fetch\(request, \{ cache: 'no-store' \}\)/.test(sw), 'HTML/JS always come from the network (never stale)');
  assert.ok(/self\.skipWaiting\(\)/.test(sw), 'a new deploy activates without trapping users on old code');
});

test('PWA: index.html exposes the install + iOS meta tags and links the manifest', () => {
  const html = read('index.html');
  assert.ok(/<link rel="manifest" href="\/manifest\.json"/.test(html), 'manifest is linked');
  assert.ok(/name="theme-color" content="#10B981"/.test(html), 'theme colour matches the manifest');
  assert.ok(/name="apple-mobile-web-app-capable" content="yes"/.test(html), 'iOS standalone capable');
  assert.ok(/name="apple-mobile-web-app-title" content="MkEcomPro"/.test(html), 'iOS home-screen name');
  assert.ok(/rel="apple-touch-icon" sizes="180x180" href="\/icons\/apple-touch-icon-180\.png"/.test(html), 'iOS icon');
  assert.ok(/name="mobile-web-app-capable" content="yes"/.test(html), 'Chrome Android capable');
});

test('PWA: the install button routes to the native prompt, iOS/macOS instructions, and hides when installed', () => {
  const pwa = read('src/utils/pwa.ts');
  assert.ok(/beforeinstallprompt/.test(pwa), 'the native prompt event is captured early');
  assert.ok(/event\.preventDefault\(\)/.test(pwa), 'the default mini-infobar is replaced by our own button');
  assert.ok(/display-mode: \$\{mode\}/.test(pwa), 'standalone detection covers the installed app');
  assert.ok(/maxTouchPoints/.test(pwa), 'iPadOS desktop-class UA is detected');

  const button = read('src/components/InstallAppButton.tsx');
  assert.ok(/if \(standalone \|\| installed\) return null;/.test(button), 'hidden once running as an installed app');
  assert.ok(/runInstallFlow\(\)/.test(button), 'one tap runs the cross-platform install flow');
  assert.ok(/InstallToast/.test(button), 'the result is reported as a single-line toast, not a wall of steps');

  // The one-tap flow itself: native prompt on Chromium, native Share Sheet on iOS/macOS Safari.
  assert.ok(/export async function runInstallFlow/.test(pwa), 'the shared flow lives in utils/pwa');
  assert.ok(/nav\.share\(/.test(pwa) && /title: 'Mk EcomResearch Pro',?[\s\S]{0,80}url: window\.location\.origin/.test(pwa), 'iPhone/iPad gets navigator.share({ title, url }) immediately');
  assert.ok(/waitForPrompt/.test(pwa) && /export async function promptInstall/.test(pwa), 'desktop/Android fires beforeinstallprompt.prompt()');
  assert.ok(/return 'fallback'/.test(pwa), 'a missing prompt degrades to a one-line hint');

  const toast = read('src/components/InstallToast.tsx');
  assert.ok(/Add to Home Screen/.test(toast), 'the iOS caption tells the user exactly which tap finishes the install');

  const modal = read('src/components/InstallInstructionsModal.tsx');
  assert.ok(/Add to Home Screen/.test(modal) && /Add to Dock/.test(modal), 'both iOS and macOS Safari paths exist');
  assert.ok(/createPortal/.test(modal), 'the overlay renders on <body> so it is always viewport-centred');

  const banner = read('src/components/InstallBanner.tsx');
  assert.ok(/dismissBanner\(\)/.test(banner), 'the banner is dismissible');
  assert.ok(/isBannerDismissed\(\)/.test(banner), 'the dismissal is remembered');

  const app = read('src/App.tsx');
  assert.ok(/<InstallAppButton variant="sidebar" \/>/.test(app), 'sidebar entry point');
  assert.ok(/<InstallBanner \/>/.test(app), 'smart banner is mounted');
  const footer = read('src/components/Footer.tsx');
  assert.ok(/InstallAppButton variant="footer"/.test(footer), 'footer entry point');
});

test('iOS STANDALONE: the sticky header clears the status bar via safe-area insets', () => {
  const html = read('index.html');
  assert.ok(/viewport-fit=cover/.test(html), 'viewport-fit=cover is required for env(safe-area-inset-*) to resolve');
  assert.ok(/name="apple-mobile-web-app-status-bar-style" content="black-translucent"/.test(html), 'iOS standalone draws under the status bar');

  const css = read('src/index.css');
  assert.ok(/\.safe-top\s*\{[^}]*env\(safe-area-inset-top/.test(css), '.safe-top applies the top inset');
  assert.ok(/\.safe-bottom\s*\{[^}]*env\(safe-area-inset-bottom/.test(css), 'the bottom nav keeps its inset too');

  const app = read('src/App.tsx');
  const headerTag = app.match(/<header className="[^"]*safe-top[^"]*"/);
  assert.ok(headerTag, 'the top header carries safe-top');
  assert.ok(/sticky top-0 bg-\[#0B0F14\] z-10 safe-top/.test(app), 'the mobile drawer header carries safe-top too');
});

test('FAST START: catalogue renders from a localStorage SWR cache and heavy tabs are code-split', () => {
  const cache = read('src/utils/catalogCache.ts');
  assert.ok(/localStorage\.setItem\(CATALOG_KEY/.test(cache), 'the catalogue slice is persisted');
  assert.ok(/localStorage\.getItem\(CATALOG_KEY/.test(cache), 'and read back synchronously');
  assert.ok(/MAX_ITEMS = \d+/.test(cache) && /slice\(0, MAX_ITEMS\)/.test(cache), 'only a small slice is cached');

  const app = read('src/App.tsx');
  assert.ok(/const BOOT_CACHE = readCachedCatalog\(\);/.test(app), 'hydration happens before the first render');
  assert.ok(/useState<EnrichedProduct\[\]>\(\(\) =>\s*\(BOOT_CACHE\?\.items \|\| \[\]\)/.test(app), 'products are seeded from the cache');
  assert.ok(/writeCachedCatalog\(\{/.test(app), 'every successful refresh updates the cache');
  assert.ok(/bootSlow && \(loading \|\| !meta\) && allCatalog\.length === 0/.test(app),
    'the shell paints instantly; a skeleton only appears after the 350ms grace window');
  assert.ok(/const FIRST_PAGE_SIZE = 12;/.test(app), 'the first request pulls only the top 12 products');
  // lazy chunks
  for (const view of ['BlackBoxFinderView', 'TrendingStoresView', 'AnalyzerView', 'CompareView', 'SavedView', 'SettingsView']) {
    assert.ok(new RegExp(`lazy\\(\\(\\) =>\\s*import\\('\\./components/${view}'`).test(app), `${view} is code-split`);
  }
  assert.ok(/<Suspense/.test(app) && /loadMoreRef/.test(app), 'lazy views have a fallback and the grid paginates on scroll');
});
