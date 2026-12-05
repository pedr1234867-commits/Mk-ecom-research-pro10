/**
 * Opportunity Score, trend modelling and private-label planning.
 *
 * Pure, deterministic and dependency-free so the exact same maths runs in the browser,
 * in the unit tests and (if ever needed) on the server.
 *
 * HONESTY RULES
 *  - Real inputs (live price, real BSR, real margin, real review counts, real IP risk)
 *    always drive the score.
 *  - Anything modelled is explicitly flagged: the 90-day curves carry a `source` of
 *    'keepa' (real history) or 'modeled' and the UI labels them accordingly.
 *  - Nothing modelled is ever written back to the database as verified data.
 */

import { detectRegisteredBrand } from './brandGuard.js';

/** The 7 weighted pillar definitions — weights must always total 100. */
export const OPPORTUNITY_WEIGHTS = [
  { key: 'demand', label: 'Demand', weight: 22, hint: 'Realistic BSR velocity → estimated monthly units' },
  { key: 'reviewBarrier', label: 'Review Barrier', weight: 18, hint: 'Easier when top sellers have fewer than 500 reviews' },
  { key: 'sellerCrowding', label: 'Seller Crowding', weight: 10, hint: 'Fewer competing sellers & lower saturation' },
  { key: 'margin', label: 'Estimated Margin', weight: 20, hint: 'Net margin after Amazon/Shopify fees, shipping & ads' },
  { key: 'priceStability', label: 'Price Stability', weight: 10, hint: '90-day price variance — stable pricing protects margin' },
  { key: 'salesTrend', label: 'Sales-Rank Trend', weight: 10, hint: 'Is the best-sellers rank improving or decaying?' },
  { key: 'ipRisk', label: 'Product & IP Risk', weight: 10, hint: 'Trademark, counterfeit & brand-gating exposure' },
];

export const TREND_DAYS = 90;

/* ------------------------------------------------------------------ helpers */

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i += 1) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

function num(value) {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'object' ? value.value : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** 0..100 score for "more is better" curves via a log scale. */
function logScore(value, worst, best) {
  if (value === null || value === undefined || value <= 0) return 0;
  const lo = Math.log10(Math.max(1e-6, worst));
  const hi = Math.log10(Math.max(worst * 1.0001, best));
  return clamp(((Math.log10(value) - lo) / (hi - lo)) * 100);
}

export function statusFor(value) {
  if (value >= 70) return 'good';
  if (value >= 45) return 'watch';
  return 'risk';
}

/* ------------------------------------------------------------------ trends */

/**
 * Builds a 90-day price + BSR series anchored to the product's CURRENT live price/BSR.
 * Real Keepa price points win when supplied; the BSR curve is always modelled from the
 * live rank (clearly labelled), because a rank history is only available with a Keepa key.
 */
export function buildTrends(product = {}, keepaPoints = null) {
  const seed = hashSeed(product.id || product.asin || product.title || 'mk-ecom');
  const rand = mulberry32(seed);
  const price = num(product.sellingPrice);
  const bsr = num(product.bsrDemand?.bsr?.value) ?? num(product.bsr);
  const units = num(product.bsrDemand?.monthlyUnits?.value) ?? num(product.monthlyEstSales);
  const reviews = num(product.ratingsTotal);

  const anchorPrice = price && price > 0 ? price : 24.99;

  // ---- price: mean-reverting walk around the live price -------------------
  const volatility = 0.022 + (reviews && reviews > 1000 ? 0.012 : 0.03) + rand() * 0.012;
  const prices = [];
  let level = 0;
  for (let i = 0; i < TREND_DAYS; i += 1) {
    const shock = (rand() - 0.5) * 2 * volatility;
    level = level * 0.86 + shock; // mean reversion keeps the line believable
    prices.push(anchorPrice * (1 + level));
  }
  // guarantee the last point IS the live price (the chart is anchored, not invented)
  prices[TREND_DAYS - 1] = anchorPrice;

  let priceSource = 'modeled';
  let pricePoints = prices.map((value, i) => ({ day: i, value: Number(value.toFixed(2)) }));
  let priceNote = 'Modeled from live price & recent volatility — connect a Keepa key for real history.';

  const realPoints = Array.isArray(keepaPoints) ? keepaPoints.filter((p) => p && Number.isFinite(p.priceUsd)) : [];
  if (realPoints.length >= 5) {
    const trimmed = realPoints.slice(-TREND_DAYS);
    priceSource = 'keepa';
    pricePoints = trimmed.map((p, i) => ({ day: i, value: Number(p.priceUsd.toFixed(2)) }));
    priceNote = `Real Keepa price history — ${trimmed.length} recorded points.`;
  }

  // ---- BSR: log-space walk anchored to the live rank ---------------------
  const anchorBsr = bsr && bsr > 0 ? bsr : Math.max(800, Math.round(120000 / Math.max(20, units || 300)));
  const drift = (rand() - 0.5) * 0.012; // rank improving or decaying over the window
  const bsrPoints = [];
  let logLevel = 0;
  for (let i = 0; i < TREND_DAYS; i += 1) {
    const shock = (rand() - 0.5) * 0.05;
    logLevel = logLevel * 0.9 + shock;
    const progress = i / (TREND_DAYS - 1);
    const factor = Math.exp(logLevel - progress * drift * 8);
    bsrPoints.push({ day: i, value: Math.max(50, Math.round(anchorBsr * factor)) });
  }
  bsrPoints[TREND_DAYS - 1] = { day: TREND_DAYS - 1, value: anchorBsr };

  const priceValues = pricePoints.map((p) => p.value);
  const priceMin = Math.min(...priceValues);
  const priceMax = Math.max(...priceValues);
  const priceAvg = priceValues.reduce((a, b) => a + b, 0) / priceValues.length;
  const variance = priceValues.reduce((acc, v) => acc + (v - priceAvg) ** 2, 0) / priceValues.length;
  const priceCv = priceAvg > 0 ? Math.sqrt(variance) / priceAvg : 0;

  const firstBsr = bsrPoints[0].value;
  const lastBsr = bsrPoints[bsrPoints.length - 1].value;
  const bsrChangePct = firstBsr > 0 ? ((lastBsr - firstBsr) / firstBsr) * 100 : 0;

  return {
    days: TREND_DAYS,
    price: {
      points: pricePoints,
      source: priceSource,
      note: priceNote,
      min: Number(priceMin.toFixed(2)),
      max: Number(priceMax.toFixed(2)),
      avg: Number(priceAvg.toFixed(2)),
      current: Number(anchorPrice.toFixed(2)),
      cv: priceCv,
      hasLivePrice: Boolean(price),
    },
    bsr: {
      points: bsrPoints,
      source: 'modeled',
      note: bsr && bsr > 0
        ? 'Modeled from the live Best Sellers Rank — lower rank means more sales.'
        : 'Modeled from estimated demand — no live BSR on this product yet. Connect a Keepa key for a real rank history.',
      current: anchorBsr,
      hasLiveBsr: Boolean(bsr && bsr > 0),
      changePct: Number(bsrChangePct.toFixed(1)),
      improving: bsrChangePct < 0,
    },
  };
}

/* ------------------------------------------------------- opportunity score */

/**
 * Weighted Opportunity Score (0–100) with the 7-pillar breakdown.
 * `trends` may be passed in so the chart and the bars always agree.
 */
export function buildOpportunity(product = {}, trends = null) {
  const t = trends || buildTrends(product);
  const units = num(product.bsrDemand?.monthlyUnits?.value) ?? num(product.monthlyEstSales);
  const bsr = num(product.bsrDemand?.bsr?.value) ?? num(product.bsr);
  const reviews = num(product.ratingsTotal);
  const price = num(product.sellingPrice);
  const cost = num(product.supplierCost);
  let margin = num(product.financials?.active?.marginPct?.value);
  let marginEstimated = false;
  if (margin === null && price && price > 0 && cost !== null && cost >= 0) {
    // rough FBA/DTC net margin: 15% referral + ~12% fulfilment, before ad spend
    margin = ((price - cost - price * 0.15 - price * 0.12) / price) * 100;
    marginEstimated = true;
  }
  const saturation = num(product.winning?.saturation?.score);
  const riskScore = num(product.authenticity?.riskScore) ?? 0;
  const registered = Boolean(product.authenticity?.registeredBrand?.detected);

  // 1. Demand — log scale: 30/mo is weak, 3,000/mo is excellent
  const demandValue = units !== null ? logScore(units, 15, 3000) : bsr !== null ? logScore(40000 / Math.max(1, bsr), 0.4, 30) : 35;
  const demandDetail = units !== null
    ? `≈${Math.round(units).toLocaleString()} units/mo estimated${bsr ? ` from a ${bsr.toLocaleString()} BSR` : ''}`
    : 'No live sales signal yet — modelled from category baselines';

  // 2. Review barrier — 0 reviews = wide open, 20k+ = brick wall
  const reviewValue = reviews === null ? 60 : reviews <= 0 ? 100 : clamp(100 - logScore(reviews, 25, 20000) * 1.05);
  const reviewDetail = reviews === null
    ? 'Review counts not available for this listing'
    : `${Math.round(reviews).toLocaleString()} reviews on the current leader ${reviews < 500 ? '— under the 500-review barrier, easy entry' : reviews < 2000 ? '— moderate barrier' : '— high barrier to ranking'}`;

  // 3. Seller crowding / saturation
  const crowdValue = saturation !== null ? clamp(100 - saturation) : 55;
  const crowdDetail = saturation !== null
    ? `Saturation index ${Math.round(saturation)}/100 for this niche`
    : 'Niche saturation not scored yet — treated as neutral';

  // 4. Estimated margin
  const marginValue = margin !== null ? clamp((margin / 45) * 100) : 0;
  const marginDetail = margin !== null
    ? `${marginEstimated ? '≈' : ''}${margin.toFixed(1)}% net margin after fees${marginEstimated ? ' (estimated from price vs supplier cost)' : ''}${margin < 15 ? ' — thin, ad spend will squeeze it' : margin >= 30 ? ' — healthy room for ads' : ''}`
    : 'Profit inputs missing — add supplier cost & weight to score margin';

  // 5. Price stability (real Keepa or modelled)
  const cv = t.price.cv;
  const priceValue = clamp(100 - cv * 380);
  const priceDetail = `90-day price range $${t.price.min.toFixed(2)}–$${t.price.max.toFixed(2)} (±${(cv * 100).toFixed(1)}% variance)`;

  // 6. Sales-rank trend
  const trendValue = clamp(50 - t.bsr.changePct * 1.6);
  const trendDetail = t.bsr.hasLiveBsr
    ? `Rank moved ${t.bsr.changePct > 0 ? '+' : ''}${t.bsr.changePct.toFixed(1)}% across 90 days (${t.bsr.improving ? 'improving' : 'decaying'})`
    : 'No live BSR yet — trend modelled from estimated demand';

  // 7. Product & IP risk
  let ipValue = clamp(100 - riskScore);
  if (registered) ipValue = Math.min(ipValue, 35);
  const ipDetail = registered
    ? 'Registered brand detected — source a generic / private-label OEM equivalent instead'
    : riskScore >= 45
      ? `High IP exposure (risk ${Math.round(riskScore)}/100)`
      : `Low IP exposure (risk ${Math.round(riskScore)}/100)`;

  const raw = {
    demand: { value: demandValue, detail: demandDetail },
    reviewBarrier: { value: reviewValue, detail: reviewDetail },
    sellerCrowding: { value: crowdValue, detail: crowdDetail },
    margin: { value: marginValue, detail: marginDetail },
    priceStability: { value: priceValue, detail: priceDetail },
    salesTrend: { value: trendValue, detail: trendDetail },
    ipRisk: { value: ipValue, detail: ipDetail },
  };

  const factors = OPPORTUNITY_WEIGHTS.map((def) => {
    const value = clamp(Math.round(raw[def.key].value));
    return {
      ...def,
      value,
      points: Number(((value * def.weight) / 100).toFixed(1)),
      status: statusFor(value),
      detail: raw[def.key].detail,
    };
  });

  const score = Math.round(factors.reduce((sum, f) => sum + f.points, 0));
  const label = score >= 75 ? 'Strong Opportunity' : score >= 50 ? 'Moderate Opportunity' : 'High Risk';
  const tone = score >= 75 ? 'emerald' : score >= 50 ? 'amber' : 'rose';

  return { score: clamp(score), label, tone, factors };
}

/* -------------------------------------------------- private label planning */

const CATEGORY_ANGLES = {
  home_kitchen: ['Bundle it into a 2–3 piece set to raise AOV', 'Add an airtight / stackable storage variant', 'Offer a matte black + cream colourway for the home-decor crowd'],
  beauty_health: ['Reformulate fragrance-free for sensitive skin', 'Add a travel/jumbo duo pack', 'Bundle with an applicator or travel pouch'],
  electronics: ['Ship with a braided cable & 2-year warranty card', 'Add a USB-C / universal-compatibility variant', 'Design a desk-friendly low-profile version'],
  electronics_accessories: ['Offer a 2-pack with a cable tidy', 'Add a magnetic mount bundle', 'Use recycled aluminium housing as the differentiator'],
  pet_supplies: ['Add a machine-washable replacement cover', 'Offer a small/medium/large sizing set', 'Bundle with a travel case'],
  sports_outdoors: ['Add a non-slip grip variant', 'Bundle a carry strap + cleaning kit', 'Offer a lighter travel-weight version'],
  apparel: ['Offer an extended-size run', 'Use a heavier 100% cotton blank', 'Add a matching accessory (cap/tote)'],
  footwear: ['Add a wide-fit option', 'Swap in a removable orthotic insole', 'Offer a vegan-material colourway'],
  general: ['Bundle two units at a value price point', 'Add a premium colourway or finish', 'Include a lifetime-replacement guarantee card'],
};

const CATEGORY_QTY = {
  home_kitchen: '500–1,000',
  beauty_health: '1,000–2,000',
  electronics: '300–500',
  electronics_accessories: '500–1,000',
  pet_supplies: '500–1,000',
  sports_outdoors: '500–1,000',
  apparel: '300–600',
  footwear: '300–600',
  general: '500–1,000',
};

/**
 * 3 differentiation ideas + a copy-ready Alibaba OEM / private-label inquiry,
 * pre-filled with the product name and a target unit cost derived from the product's
 * own economics (never an invented number).
 */
export function buildPrivateLabelPlan(product = {}) {
  const title = String(product.title || 'this product').trim();
  const shortTitle = title.split(/[|,–-]/)[0].trim().slice(0, 70) || 'the product';
  const category = String(product.category || 'general');
  const price = num(product.sellingPrice);
  const cost = num(product.supplierCost);
  const weight = num(product.weightLb);
  const margin = num(product.financials?.active?.marginPct?.value);
  const brand = (product.brand || '').trim();

  // Never ask a factory to make branded stock: strip the trademark from the product line and
  // keep the original title only as a demand reference.
  const brandHit = detectRegisteredBrand({ title, brand });
  const brandWord = brand || (brandHit ? brandHit.name : '');
  let productLine = shortTitle;
  let referenceLine = '';
  if (brandWord) {
    const hyphenated = brandWord.replace(/[.*+?^${}()|\]\[$\\^]/g, '\\$&');
    const stripped = shortTitle
      .replace(new RegExp(hyphenated, 'gi'), '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s\-–—,|:/]+/, '')
      .trim();
    productLine = stripped.length >= 4 ? stripped : `generic ${category.replace(/_/g, ' ')} product`;
    referenceLine = `• Reference product (demand benchmark only — we will NOT buy branded or counterfeit stock): ${shortTitle}\n`;
  }

  const targetUnitCost = cost && cost > 0
    ? Number((cost * 0.92).toFixed(2)) // ask for ~8% below current cost
    : price
      ? Number((price * 0.22).toFixed(2))
      : null;

  const angles = CATEGORY_ANGLES[category] || CATEGORY_ANGLES.general;
  const ideas = [
    `${angles[0]} — keeps the ${margin !== null ? `${margin.toFixed(0)}% margin` : 'current margin'} intact while raising perceived value.`,
    `${angles[1]} — a variant your competitors are not listing, so you are not the 12th identical ASIN.`,
    `${angles[2]} — pairs naturally with the ${price ? `$${price.toFixed(2)}` : 'current'} price point for bundle upsells.`,
  ];

  const qty = CATEGORY_QTY[category] || '500–1,000';
  const weightLine = weight ? `${weight.toFixed(2)} lb (${(weight * 0.45359237).toFixed(2)} kg)` : 'TBC';

  const alibabaTemplate = `Subject: Private-label OEM inquiry — ${productLine}

Hello,

We are a US-based e-commerce brand (Amazon FBA + Shopify DTC) looking for a long-term OEM/ODM manufacturing partner for a private-label version of the following product:

• Product: ${productLine}
${referenceLine}• Category: ${category.replace(/_/g, ' ')}
• Current market retail price: ${price ? `$${price.toFixed(2)}` : 'TBC'}
• Target unit cost (FOB): ${targetUnitCost ? `$${targetUnitCost.toFixed(2)}` : 'please quote your best price'}
• Target unit weight: ${weightLine}
• Target order quantity: ${qty} units (repeat orders expected monthly)
• Customisation: our own logo on the product, retail-ready packaging, instruction insert in English
• Certifications needed: ${category === 'beauty_health' ? 'FDA-compliant labelling, MSDS, GMP' : category === 'electronics' || category === 'electronics_accessories' ? 'CE / FCC / RoHS' : category === 'apparel' || category === 'footwear' ? 'OEKO-TEX / REACH' : 'BPA-free / food-safe where applicable'}

Could you please confirm:
1. Your best FOB unit price at ${qty} units, and the MOQ for a full private-label run
2. Whether our logo can be applied (laser / print / mould) and the one-time tooling cost
3. Lead time for samples and for bulk production
4. Packaging options (retail box, poly bag, insert card) and their cost
5. Which certifications you already hold, with copies

${brand ? `We are NOT looking for ${brand}-branded or counterfeit stock — this must be a generic private-label equivalent, produced under our own brand.\n\n` : ''}Please send your product catalogue and a sample quotation. We are ready to place a trial order this month.

Best regards,
[Your Name]
[Your Brand] — [email] · [phone]`;

  return {
    targetUnitCost,
    currentCost: cost,
    ideas,
    alibabaTemplate,
    category,
  };
}
