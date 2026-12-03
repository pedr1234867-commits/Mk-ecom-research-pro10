/**
 * Amazon BSR & Sales Velocity -> Daily, Monthly & Yearly Sales, Revenue & Net Profit Estimator
 * + Keepa Historical Price Integration
 *
 * STRICT PROVENANCE:
 * - BSR / volume-based projections are ALWAYS labeled 'estimated' (never 'verified').
 * - When BSR / volume is missing, metrics are honestly labeled 'missing' with value: null.
 * - Live Keepa API history is labeled 'verified' ONLY when retrieved using user's Keepa API key.
 */

import { round2 } from './feeEngine.js';

const CATEGORY_BSR_CURVES = {
  home_kitchen: { base: 145000, exp: 0.72, label: 'Home & Kitchen' },
  beauty_health: { base: 135000, exp: 0.73, label: 'Beauty & Personal Care' },
  electronics: { base: 110000, exp: 0.74, label: 'Electronics' },
  electronics_accessories: { base: 105000, exp: 0.74, label: 'Electronics Accessories' },
  toys_games: { base: 120000, exp: 0.73, label: 'Toys & Games' },
  sports_outdoors: { base: 98000, exp: 0.73, label: 'Sports & Outdoors' },
  pet_supplies: { base: 90000, exp: 0.72, label: 'Pet Supplies' },
  apparel: { base: 115000, exp: 0.75, label: 'Clothing & Apparel' },
  footwear: { base: 85000, exp: 0.74, label: 'Shoes & Footwear' },
  office_products: { base: 72000, exp: 0.73, label: 'Office Products' },
  automotive: { base: 78000, exp: 0.73, label: 'Automotive' },
  watches: { base: 38000, exp: 0.75, label: 'Watches' },
  general: { base: 85000, exp: 0.74, label: 'General US Marketplace' },
};

export function estimateBsrDemand({
  bsr,
  monthlyEstSales = null,
  category = 'general',
  sellingPrice = null,
  netProfit = null,
}) {
  const rank = bsr !== null && bsr !== undefined && bsr !== '' ? Number(bsr) : null;
  const manualUnits =
    monthlyEstSales !== null && monthlyEstSales !== undefined && monthlyEstSales !== ''
      ? Number(monthlyEstSales)
      : null;
  const curve = CATEGORY_BSR_CURVES[category] || CATEGORY_BSR_CURVES.general;

  let monthlyUnitsVal = null;
  let unitsSource = 'Enter Amazon BSR or Monthly Units to forecast sales & profit';
  let bsrMetric = {
    value: null,
    status: 'missing',
    source: 'Enter Amazon Best Sellers Rank (BSR) or Monthly Units',
  };

  if (rank !== null && !Number.isNaN(rank) && rank > 0) {
    const rawUnits = curve.base * Math.pow(rank, -curve.exp);
    monthlyUnitsVal = Math.max(5, Math.round(rawUnits));
    unitsSource = `Category BSR curve (${curve.label}, BSR #${Math.round(rank).toLocaleString()})`;
    bsrMetric = {
      value: Math.round(rank),
      status: 'verified',
      source: `Amazon US BSR #${Math.round(rank).toLocaleString()} in ${curve.label}`,
    };
  } else if (manualUnits !== null && !Number.isNaN(manualUnits) && manualUnits > 0) {
    monthlyUnitsVal = Math.round(manualUnits);
    unitsSource = `User-entered monthly sales estimate (${monthlyUnitsVal.toLocaleString()} units/mo)`;
  }

  if (monthlyUnitsVal === null) {
    return {
      bsr: bsrMetric,
      dailyUnits: { value: null, status: 'missing', source: 'Add a real BSR (or your own monthly units) to forecast sales' },
      monthlyUnits: { value: null, status: 'missing', source: unitsSource },
      yearlyUnits: { value: null, status: 'missing', source: 'Add a real BSR (or your own monthly units) to forecast sales' },
      monthlyRevenue: { value: null, status: 'missing', source: 'Volume and selling price required' },
      yearlyRevenue: { value: null, status: 'missing', source: 'Volume and selling price required' },
      monthlyProfit: { value: null, status: 'missing', source: 'Volume and complete unit profit required' },
      yearlyProfit: { value: null, status: 'missing', source: 'Volume and complete unit profit required' },
      demandTier: 'VOLUME NOT VERIFIED',
      curveNote: `${curve.label} BSR curve ready — enter Amazon BSR or expected monthly units.`,
    };
  }

  const dailyUnitsVal = round2(monthlyUnitsVal / 30);
  const yearlyUnitsVal = monthlyUnitsVal * 12;

  let demandTier = 'NICHE / SLOW';
  if (monthlyUnitsVal >= 3000) demandTier = 'VIRAL / TOP 1%';
  else if (monthlyUnitsVal >= 800) demandTier = 'HIGH DEMAND';
  else if (monthlyUnitsVal >= 250) demandTier = 'SOLID STEADY';
  else if (monthlyUnitsVal >= 80) demandTier = 'MODERATE NICHE';

  const priceVal = typeof sellingPrice === 'object' ? sellingPrice?.value : sellingPrice;
  const profitVal = typeof netProfit === 'object' ? netProfit?.value : netProfit;

  const hasPrice = priceVal !== null && priceVal !== undefined && !Number.isNaN(priceVal);
  const hasProfit = profitVal !== null && profitVal !== undefined && !Number.isNaN(profitVal);

  const monthlyRevVal = hasPrice ? round2(monthlyUnitsVal * priceVal) : null;
  const yearlyRevVal = hasPrice ? round2(yearlyUnitsVal * priceVal) : null;
  const monthlyProfVal = hasProfit ? round2(monthlyUnitsVal * profitVal) : null;
  const yearlyProfVal = hasProfit ? round2(yearlyUnitsVal * profitVal) : null;

  return {
    bsr: bsrMetric,
    dailyUnits: {
      value: dailyUnitsVal,
      status: 'estimated',
      source: `~${dailyUnitsVal} units/day (30-day avg)`,
    },
    monthlyUnits: {
      value: monthlyUnitsVal,
      status: 'estimated',
      source: unitsSource,
    },
    yearlyUnits: {
      value: yearlyUnitsVal,
      status: 'estimated',
      source: `12-month annualized (${monthlyUnitsVal.toLocaleString()} × 12)`,
    },
    monthlyRevenue: hasPrice
      ? {
          value: monthlyRevVal,
          status: 'estimated',
          source: `${monthlyUnitsVal.toLocaleString()} units/mo × $${Number(priceVal).toFixed(2)}`,
        }
      : {
          value: null,
          status: 'missing',
          source: 'Selling price required for monthly revenue',
        },
    yearlyRevenue: hasPrice
      ? {
          value: yearlyRevVal,
          status: 'estimated',
          source: `${yearlyUnitsVal.toLocaleString()} units/yr × $${Number(priceVal).toFixed(2)}`,
        }
      : {
          value: null,
          status: 'missing',
          source: 'Selling price required for yearly revenue',
        },
    monthlyProfit: hasProfit
      ? {
          value: monthlyProfVal,
          status: 'estimated',
          source: `${monthlyUnitsVal.toLocaleString()} units/mo × $${Number(profitVal).toFixed(2)} net/unit`,
        }
      : {
          value: null,
          status: 'missing',
          source: 'Complete supplier cost & weight required for monthly net profit',
        },
    yearlyProfit: hasProfit
      ? {
          value: yearlyProfVal,
          status: 'estimated',
          source: `${yearlyUnitsVal.toLocaleString()} units/yr × $${Number(profitVal).toFixed(2)} net/unit`,
        }
      : {
          value: null,
          status: 'missing',
          source: 'Complete supplier cost & weight required for yearly net profit',
        },
    demandTier,
    curveNote:
      rank !== null && rank > 0
        ? `Modeled using Amazon US ${curve.label} BSR velocity curve (BSR #${Math.round(rank).toLocaleString()}). Always cross-check seasonality with Keepa.`
        : `Projected from user monthly volume (${monthlyUnitsVal.toLocaleString()} units/mo). Adjust volume for seasonality.`,
  };
}

/**
 * SHOPIFY STORE DEMAND ESTIMATOR
 * --------------------------------------------------------------------------
 * Shopify stores have NO Amazon Best Sellers Rank. Instead of (wrongly) asking for a BSR,
 * we derive an *explicitly labelled estimate* from the signals a Shopify product actually has:
 *   1. Shopify store best-seller position (store rank)  -> rank curve
 *   2. Review count (lifetime social proof)             -> review curve
 *   3. Price velocity (cheaper unit = faster repeat)    -> price elasticity
 *   4. Star rating (conversion health)                  -> quality factor
 * Every factor is bounded, deterministic and printed in `source`, so the number is auditable.
 * Status is ALWAYS 'estimated' — a Shopify estimate is never passed off as verified data.
 */
const SHOPIFY_CATEGORY_BASE = {
  home_kitchen: 380,
  beauty_health: 440,
  electronics: 300,
  electronics_accessories: 320,
  toys_games: 400,
  sports_outdoors: 340,
  pet_supplies: 460,
  apparel: 380,
  footwear: 260,
  office_products: 240,
  automotive: 200,
  watches: 120,
  general: 300,
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Map a REAL Amazon category label (from the /dp Best Sellers Rank line) to the internal
 * curve key, so the sales forecast always uses the curve of the category Amazon actually
 * ranks the product in — never a title guess.
 */
export function categoryKeyFromAmazonLabel(label = '') {
  const t = String(label || '').toLowerCase();
  if (!t) return null;
  if (/home & kitchen|kitchen|dining|furniture|bedding|bath/.test(t)) return 'home_kitchen';
  if (/beauty|personal care|health|household/.test(t)) return 'beauty_health';
  if (/electronics accessory|camera & photo|cell phone|computer accessory/.test(t)) return 'electronics_accessories';
  if (/electronics|computers|tv & video|audio/.test(t)) return 'electronics';
  if (/toys|games/.test(t)) return 'toys_games';
  if (/sports|outdoors|fitness/.test(t)) return 'sports_outdoors';
  if (/pet supplies/.test(t)) return 'pet_supplies';
  if (/clothing|apparel|fashion/.test(t)) return 'apparel';
  if (/shoes|footwear|jewelry/.test(t)) return 'footwear';
  if (/office products|office/.test(t)) return 'office_products';
  if (/automotive|industrial/.test(t)) return 'automotive';
  if (/watch/.test(t)) return 'watches';
  return null;
}

export function estimateShopifyDemand({
  category = 'general',
  sellingPrice = null,
  reviews = null,
  rating = null,
  storeRank = null,
  netProfit = null,
} = {}) {
  const key = SHOPIFY_CATEGORY_BASE[category] ? category : 'general';
  const base = SHOPIFY_CATEGORY_BASE[key];

  const price = Number(sellingPrice) > 0 ? Number(sellingPrice) : null;
  const priceFactor = price ? clamp(Math.pow(30 / price, 0.55), 0.3, 2.4) : 1;

  const revCount = Number(reviews) > 0 ? Number(reviews) : null;
  const reviewFactor = revCount ? clamp(0.6 + (0.4 * Math.log10(1 + revCount)) / 3.2, 0.6, 2.2) : 1;

  const rank = Number(storeRank) > 0 ? Number(storeRank) : null;
  const rankFactor = rank ? clamp(Math.pow(200 / rank, 0.3), 0.4, 2.5) : 1;

  const stars = Number(rating) >= 3 && Number(rating) <= 5 ? Number(rating) : null;
  const ratingFactor = stars ? clamp(0.72 + (stars - 4) * 0.28, 0.62, 1.15) : 1;

  const monthlyUnitsVal = Math.max(
    5,
    Math.round(base * priceFactor * reviewFactor * rankFactor * ratingFactor)
  );

  const parts = [
    `${key.replace(/_/g, ' ')} Shopify baseline ${base}/mo`,
    price ? `price velocity $${price} (×${priceFactor.toFixed(2)})` : 'no price signal (×1.00)',
    revCount ? `${revCount.toLocaleString()} reviews (×${reviewFactor.toFixed(2)})` : 'no review signal (×1.00)',
    rank ? `store rank #${rank} (×${rankFactor.toFixed(2)})` : 'no store-rank signal (×1.00)',
    stars ? `${stars}★ (×${ratingFactor.toFixed(2)})` : 'no rating signal (×1.00)',
  ];

  const source = `Shopify Store Est. — ${parts.join(' · ')} = ${monthlyUnitsVal.toLocaleString()} units/mo`;
  const unitProfit = Number(netProfit) > 0 ? Number(netProfit) : null;

  return {
    bsr: {
      value: null,
      status: 'missing',
      source: 'Shopify stores have no Amazon BSR — demand is estimated from store rank, reviews & price velocity',
    },
    dailyUnits: { value: round2(monthlyUnitsVal / 30), status: 'estimated', source },
    monthlyUnits: { value: monthlyUnitsVal, status: 'estimated', source },
    yearlyUnits: { value: Math.round(monthlyUnitsVal * 12), status: 'estimated', source },
    monthlyRevenue: {
      value: price ? round2(monthlyUnitsVal * price) : null,
      status: price ? 'estimated' : 'missing',
      source: price ? `Est. units × real selling price $${price}` : 'Selling price required',
    },
    yearlyRevenue: {
      value: price ? round2(monthlyUnitsVal * 12 * price) : null,
      status: price ? 'estimated' : 'missing',
      source: price ? `Est. units × 12 × real selling price $${price}` : 'Selling price required',
    },
    monthlyProfit: {
      value: unitProfit ? round2(monthlyUnitsVal * unitProfit) : null,
      status: unitProfit ? 'estimated' : 'missing',
      source: unitProfit ? 'Est. units × your real verified unit profit' : 'Add supplier cost for real unit profit',
    },
    yearlyProfit: {
      value: unitProfit ? round2(monthlyUnitsVal * 12 * unitProfit) : null,
      status: unitProfit ? 'estimated' : 'missing',
      source: unitProfit ? 'Est. units × 12 × your real verified unit profit' : 'Add supplier cost for real unit profit',
    },
    demandTier: 'SHOPIFY STORE EST.',
    curveNote: `Shopify store estimate (no Amazon BSR on this platform): ${parts.join('; ')}.`,
    isShopifyEstimate: true,
  };
}

export async function fetchKeepaHistory(asin, keepaApiKey) {
  const cleanAsin = String(asin || '').trim().toUpperCase();
  const externalLinks = cleanAsin
    ? [
        { name: 'Open Keepa Chart', url: `https://keepa.com/#!product/1-${cleanAsin}` },
        { name: 'CamelCamelCamel History', url: `https://camelcamelcamel.com/product/${cleanAsin}` },
        { name: 'Amazon Listing', url: `https://www.amazon.com/dp/${cleanAsin}` },
      ]
    : [];

  if (!cleanAsin) {
    return {
      status: 'missing',
      connected: Boolean(keepaApiKey),
      source: 'Valid 10-character Amazon ASIN required for Keepa history',
      points: [],
      stats: null,
      externalLinks: [],
    };
  }

  if (!keepaApiKey) {
    return {
      status: 'missing',
      connected: false,
      source:
        'Keepa API key not configured in Settings — no fake chart generated. Add your Keepa key for verified 90-day price & BSR trends, or open live Keepa/CamelCamelCamel links below.',
      points: [],
      stats: null,
      externalLinks,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const url = `https://api.keepa.com/product?key=${encodeURIComponent(keepaApiKey)}&domain=1&asin=${encodeURIComponent(cleanAsin)}&stats=90&history=1`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        status: 'missing',
        connected: true,
        source: `Keepa API returned HTTP ${res.status} — check API key or token quota`,
        points: [],
        stats: null,
        externalLinks,
      };
    }
    const json = await res.json();
    const prod = json?.products?.[0];
    if (!prod) {
      return {
        status: 'missing',
        connected: true,
        source: `ASIN ${cleanAsin} not found in Keepa US database`,
        points: [],
        stats: null,
        externalLinks,
      };
    }

    const priceArr = prod.csv?.[1] || prod.csv?.[0] || [];
    const points = [];
    for (let i = Math.max(0, priceArr.length - 60); i < priceArr.length; i += 2) {
      const keepaMin = priceArr[i];
      const cents = priceArr[i + 1];
      if (cents > 0) {
        const tsMs = (keepaMin + 21564000) * 60000;
        points.push({
          date: new Date(tsMs).toISOString().slice(0, 10),
          priceUsd: round2(cents / 100),
        });
      }
    }

    const avg90Cents = prod.stats?.avg90?.[1] > 0 ? prod.stats.avg90[1] : prod.stats?.avg90?.[0];
    const min90Cents = prod.stats?.minInInterval?.[1]?.[1] > 0 ? prod.stats.minInInterval[1][1] : null;
    const max90Cents = prod.stats?.maxInInterval?.[1]?.[1] > 0 ? prod.stats.maxInInterval[1][1] : null;
    const currentBsr = prod.stats?.current?.[3] > 0 ? prod.stats.current[3] : null;

    return {
      status: 'verified',
      connected: true,
      source: 'Keepa Live API (US 90-Day Verified History)',
      points: points.slice(-24),
      stats: {
        avg90PriceUsd: avg90Cents > 0 ? round2(avg90Cents / 100) : null,
        min90PriceUsd: min90Cents > 0 ? round2(min90Cents / 100) : null,
        max90PriceUsd: max90Cents > 0 ? round2(max90Cents / 100) : null,
        currentBsr,
      },
      externalLinks,
    };
  } catch {
    return {
      status: 'missing',
      connected: true,
      source: 'Keepa API request timed out — verify network or use direct links',
      points: [],
      stats: null,
      externalLinks,
    };
  }
}
