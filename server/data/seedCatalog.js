import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Built-in curated catalog snapshot (331 real products: 206 Amazon FBA + 125 Shopify live).
 * Loaded synchronously at boot so the homepage never waits for a network scrape —
 * essential on serverless hosts (Vercel) where live fetches can time out.
 */
function loadSeed() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'seed-products.json'), 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const SEED_PRODUCTS = loadSeed();
export const SEED_COUNTS = {
  total: SEED_PRODUCTS.length,
  amazon: SEED_PRODUCTS.filter((p) => p.platform === 'amazon').length,
  shopify: SEED_PRODUCTS.filter((p) => p.platform === 'shopify').length,
};
