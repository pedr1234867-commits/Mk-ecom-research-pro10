/**
 * TASK 34 — REAL HD PRODUCT PHOTOS ON EVERY TIKTOK SHOP & EBAY CARD
 *
 * The seeded TikTok Shop (42) and eBay (42) catalogues used to ship with `imageUrl: null`, which is
 * why those cards rendered a "photo pending" tile. Every row now carries a real, validated HD CDN
 * photo, and a server-side proxy guarantees a real photo even when a CDN URL dies.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import './helpers/isolate-data.js';
import { createApp } from '../server/index.js';
import { TIKTOK_SEED, EBAY_SEED } from '../api/_data/marketplace-seed.js';
import { SEED_PRODUCTS } from '../api/_data/seedCatalog.js';

process.env.OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'Muhammd 3610';

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const MARKETPLACE_ROWS = [...TIKTOK_SEED, ...EBAY_SEED];

test('T34 1: 100% of TikTok Shop + eBay seed rows carry a real HD photo URL (zero nulls)', () => {
  assert.equal(TIKTOK_SEED.length, 42, '42 TikTok Shop rows');
  assert.equal(EBAY_SEED.length, 42, '42 eBay rows');

  const missing = MARKETPLACE_ROWS.filter((p) => !p.imageUrl || !String(p.imageUrl).trim());
  assert.deepEqual(missing.map((p) => p.id), [], 'no seeded marketplace row may lack a photo');

  for (const p of MARKETPLACE_ROWS) {
    assert.match(p.imageUrl, /^https:\/\//, `${p.id} must be an absolute https CDN URL`);
    assert.match(p.imageUrl, /m\.media-amazon\.com\/images\//, `${p.id} must be a real Amazon CDN photo`);
    // Standard Amazon product shots are upgraded to the 1000px HD variant; a few brand-store paths
    // (/images/X/…) have no size suffix at all — those are served at full size already.
    if (/\/images\/I\//.test(p.imageUrl)) {
      assert.match(p.imageUrl, /_AC_SL1000_/, `${p.id} must request the 1000px HD variant`);
    }
    assert.ok(p.imageSource && /Amazon CDN/.test(p.imageSource), `${p.id} must record where the photo came from`);
    assert.ok(p.imageAsin, `${p.id} must record the matched retail ASIN`);
  }

  const unique = new Set(MARKETPLACE_ROWS.map((p) => p.imageUrl));
  assert.equal(unique.size, MARKETPLACE_ROWS.length, 'every card gets its own photo (no duplicated filler image)');
});

test('T34 2: the whole public catalogue (Amazon + Shopify + TikTok + eBay) has a photo on every row', () => {
  const noPhoto = SEED_PRODUCTS.filter((p) => !p.imageUrl);
  assert.deepEqual(
    noPhoto.map((p) => `${p.platform}:${p.id}`),
    [],
    'every one of the 415 catalogue rows must ship a photo'
  );
  const byPlatform = {};
  for (const p of SEED_PRODUCTS) byPlatform[p.platform] = (byPlatform[p.platform] || 0) + 1;
  assert.deepEqual(byPlatform, { amazon: 206, shopify: 125, tiktok: 42, ebay: 42 });
});

test('T34 3: /api/catalog sends photo URLs for every TikTok + eBay card (no nulls in the API)', async () => {
  await withServer(async (base) => {
    // owner PIN reveals the full catalogue (public visitors are paywalled to 5 cards per platform)
    const res = await fetch(`${base}/api/catalog?platform=all&includeLive=false`, {
      headers: { 'x-admin-pin': process.env.OWNER_PASSWORD },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    const market = data.items.filter((i) => i.platform === 'tiktok' || i.platform === 'ebay');
    assert.ok(market.length >= 80, `expected the full marketplace slice, got ${market.length}`);
    const noPhoto = market.filter((i) => !i.imageUrl);
    assert.deepEqual(noPhoto.map((i) => i.id), [], 'the API never returns a TikTok/eBay card without a photo');
    for (const i of market.slice(0, 10)) {
      assert.match(i.imageUrl, /^https:\/\/m\.media-amazon\.com\/images\//);
    }
  });
});

test('T34 4: /api/img proxies real product photos and refuses arbitrary hosts (SSRF guard)', async () => {
  await withServer(async (base) => {
    // A real Amazon CDN photo comes back as image bytes
    const real = TIKTOK_SEED[0].imageUrl;
    const proxied = await fetch(`${base}/api/img?u=${encodeURIComponent(real)}`);
    assert.equal(proxied.status, 200, 'the proxy serves the photo');
    assert.match(String(proxied.headers.get('content-type')), /^image\//);
    const bytes = Buffer.from(await proxied.arrayBuffer());
    assert.ok(bytes.length > 5000, `expected real image bytes, got ${bytes.length}`);

    // Resolving by product id works even without a source URL
    const byId = await fetch(`${base}/api/img?id=${encodeURIComponent(TIKTOK_SEED[3].id)}&p=tiktok`);
    assert.equal(byId.status, 200);
    assert.match(String(byId.headers.get('content-type')), /^image\//);

    // A hostile / internal URL is never fetched: it falls back to a shipped real photo
    const hostile = await fetch(`${base}/api/img?u=${encodeURIComponent('http://169.254.169.254/latest/meta-data/')}`);
    assert.equal(hostile.status, 200, 'still answers with a real photo instead of failing');
    assert.match(String(hostile.headers.get('content-type')), /^image\//);
    assert.match(hostile.url, /\/images\//, 'it redirects to a photo that ships with the app');
  });
});

test('T34 5: the card UI has no "photo pending" path and walks a 3-step fallback chain', () => {
  const grid = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProductGridCard.tsx'), 'utf-8');
  const card = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProductCard.tsx'), 'utf-8');
  const helper = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/productImage.ts'), 'utf-8');

  assert.equal(/photo pending/i.test(grid), false, 'the "photo pending" text must be gone');
  assert.equal(/No Photo/i.test(card), false, 'the "No Photo" tile must be gone');
  assert.ok(/useProductImage/.test(grid) && /useProductImage/.test(card), 'both cards use the resolver');
  assert.ok(/onError/.test(grid) && /onError/.test(card), 'both cards recover from broken URLs');
  assert.ok(/object-contain/.test(grid), 'photos are object-contain on a clean background');
  assert.ok(/\/api\/img\?u=/.test(helper), 'step 2 goes through the server proxy');
  assert.ok(/\/api\/img\?/.test(helper), 'step 3 asks the server by product id');
  assert.ok(/referrerPolicy/.test(grid), 'no referrer leaks to the image CDN');
});

test('T34 6: seeded photos are distinct real product shots (spot-check known brands)', () => {
  const byId = new Map(MARKETPLACE_ROWS.map((p) => [p.id, p]));
  const cosrx = byId.get('tt-cosrx-snail-mucin');
  assert.ok(cosrx && /cosrx/i.test(cosrx.imageMatchedTitle || ''), 'COSRX serum matched a COSRX listing');
  const kitchenaid = byId.get('ebay-kitchenaid-stand-mixer');
  assert.ok(kitchenaid && /kitchenaid/i.test(kitchenaid.imageMatchedTitle || ''), 'KitchenAid matched KitchenAid');
  const nike = byId.get('ebay-nike-air-max-90-pair');
  assert.ok(nike && /air max 90/i.test(nike.imageMatchedTitle || ''), 'Nike Air Max 90 matched Air Max 90');
  const lego = byId.get('ebay-lego-technic-bugatti');
  assert.ok(lego && /lego/i.test(lego.imageMatchedTitle || ''), 'LEGO matched LEGO');
});
