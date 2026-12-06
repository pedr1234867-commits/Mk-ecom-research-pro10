/**
 * Curated seed catalog — ships with the app so a cold serverless start paints the full
 * catalog instantly (206 Amazon + 125 Shopify) instead of waiting on a live scrape.
 *
 * Plain ESM import (no fs, no JSON import attributes) so Vercel's file tracer always
 * bundles it into the function.
 */
import products from './seed-products.js';
import { TIKTOK_SEED, EBAY_SEED } from './marketplace-seed.js';

const CURATED = Array.isArray(products) ? products : [];

// TikTok Shop + eBay are first-class marketplaces: their seeded catalogues ship with the app
// exactly like the Amazon/Shopify rows (all prices labelled as seeded benchmarks, never verified).
export const SEED_PRODUCTS = [...CURATED, ...TIKTOK_SEED, ...EBAY_SEED];

export const SEED_COUNTS = {
  total: SEED_PRODUCTS.length,
  amazon: SEED_PRODUCTS.filter((p) => p.platform === 'amazon').length,
  shopify: SEED_PRODUCTS.filter((p) => p.platform === 'shopify').length,
  tiktok: SEED_PRODUCTS.filter((p) => p.platform === 'tiktok').length,
  ebay: SEED_PRODUCTS.filter((p) => p.platform === 'ebay').length,
};
