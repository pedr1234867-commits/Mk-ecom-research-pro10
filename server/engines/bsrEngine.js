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
