/**
 * Curated seed catalog — committed with the app so a cold serverless start can paint the
 * full catalog instantly (206 Amazon + 125 Shopify) without waiting on live scraping.
 *
 * The JSON is imported statically (import attributes) so Vercel's file tracer bundles it
 * into the serverless function. A filesystem read would be invisible to the tracer and the
 * function would crash with "Cannot find module" in production.
 */
import products from './seed-products.json' with { type: 'json' };

export const SEED_PRODUCTS = Array.isArray(products) ? products : [];
export const SEED_COUNTS = {
  total: SEED_PRODUCTS.length,
  amazon: SEED_PRODUCTS.filter((p) => p.platform === 'amazon').length,
  shopify: SEED_PRODUCTS.filter((p) => p.platform === 'shopify').length,
};
