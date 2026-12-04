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
  assert.ok(/request\.mode === 'navigate'/.test(sw), 'navigations are network-first with an offline shell fallback');
  assert.ok(/stale-while-revalidate/.test(sw), 'static assets use stale-while-revalidate');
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
  assert.ok(/promptInstall\(\)/.test(button), 'fires the 1-click native prompt where available');
  assert.ok(/setModalOpen\(true\)/.test(button), 'falls back to visual instructions elsewhere');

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
