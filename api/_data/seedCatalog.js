/**
 * Curated seed catalog — ships with the app so a cold serverless start paints the full
 * catalog instantly (206 Amazon + 125 Shopify) instead of waiting on a live scrape.
 *
 * Plain ESM import (no fs, no JSON import attributes) so Vercel's file tracer always
 * bundles it into the function.
 */
import products from './seed-products.js';

export const SEED_PRODUCTS = Array.isArray(products) ? products : [];
export const SEED_COUNTS = {
  total: SEED_PRODUCTS.length,
  amazon: SEED_PRODUCTS.filter((p) => p.platform === 'amazon').length,
  shopify: SEED_PRODUCTS.filter((p) => p.platform === 'shopify').length,
};
