/**
 * Winning Score (1–100) & Competition Saturation Checker Engine
 *
 * Computes two clear, deterministic, transparent decision indicators for every product:
 * 1. Winning Score (1–100) with transparent factor breakdown:
 *    - Demand & Velocity (0–30 pts)
 *    - Profit / Fee Headroom (0–30 pts)
 *    - Brand & IP Safety (0–25 pts)
 *    - Competition Headroom (0–15 pts)
 *    (Counterfeit CRITICAL products are hard-capped <= 25 so risky IP items never score high.)
 * 2. Saturation Checker (Green LOW / Yellow MEDIUM / Red HIGH):
 *    - Evaluates review moat, brand gating, and margin headroom honestly.
 */

export function analyzeWinningAndSaturation(product = {}, financials, authenticity, bsrDemand) {
  const active = financials?.active;
  const price = financials?.inputs?.sellingPrice?.value ?? null;
  const netProfit = active?.netProfit?.value ?? null;
  const marginPct = active?.marginPct?.value ?? null;
  const roiPct = active?.roiPct?.value ?? null;

  const monthlyUnits = bsrDemand?.monthlyUnits?.value ?? null;
  const reviews = Number(product.ratingsTotal || 0);
  const rating = Number(product.rating || 0);
  const authLevel = authenticity?.level || 'LOW';
  const authScore = Number(authenticity?.riskScore || 0);

  // ==================== 1. SATURATION CHECKER (LOW / MEDIUM / HIGH) ====================
  let saturationLevel = 'MEDIUM'; // 'LOW' | 'MEDIUM' | 'HIGH'
  let saturationScore = 55; // 0 (wide open) -> 100 (fully saturated)
  let saturationColor = 'amber'; // 'emerald' | 'amber' | 'rose'
  let saturationLabel = 'Medium Competition';
  let saturationTip = 'Needs good creatives, PPC budget, and clear product differentiation.';

  if (authLevel === 'CRITICAL') {
    saturationLevel = 'HIGH';
    saturationScore = 96;
    saturationColor = 'rose';
    saturationLabel = 'High / Saturated (IP Risk)';
    saturationTip = 'Protected brand / counterfeit risk — risky to invest without official LOA.';
  } else if (authLevel === 'HIGH') {
    saturationLevel = 'HIGH';
    saturationScore = 88;
    saturationColor = 'rose';
    saturationLabel = 'High / Brand Gated';
    saturationTip = 'Dominated by major gated brand — requires authorized distributor invoice.';
  } else if (reviews >= 40000) {
    saturationLevel = 'HIGH';
    saturationScore = 85;
    saturationColor = 'rose';
    saturationLabel = 'High / Saturated';
    saturationTip = `${reviews.toLocaleString()}+ reviews create a heavy review moat — risky for beginners.`;
  } else if (netProfit !== null && (netProfit <= 0 || (marginPct !== null && marginPct < 10))) {
    saturationLevel = 'HIGH';
    saturationScore = 82;
    saturationColor = 'rose';
    saturationLabel = 'High / Margin Squeeze';
    saturationTip = 'Tight margins leave almost no room for PPC ads or shipping spikes.';
  } else if (
    authLevel === 'LOW' &&
    reviews > 0 &&
    reviews < 3500 &&
    (marginPct === null || marginPct >= 15)
  ) {
    saturationLevel = 'LOW';
    saturationScore = 28;
    saturationColor = 'emerald';
    saturationLabel = 'Low Competition';
    saturationTip = 'Ungated niche with manageable review count — strong opportunity for new sellers.';
  } else if (
    authLevel === 'LOW' &&
    product.platform === 'shopify' &&
    price !== null &&
    price >= 18 &&
    price <= 120
  ) {
    saturationLevel = 'LOW';
    saturationScore = 34;
    saturationColor = 'emerald';
    saturationLabel = 'Low Competition (DTC Niche)';
    saturationTip = 'Good DTC price point ($18–$120) with room for branded Shopify store angle.';
  } else if (reviews >= 3500 && reviews < 40000) {
    saturationLevel = 'MEDIUM';
    saturationScore = 58;
    saturationColor = 'amber';
    saturationLabel = 'Medium Competition';
    saturationTip = `${reviews.toLocaleString()} reviews — proven demand, but requires PPC & bundle differentiation.`;
  } else {
    saturationLevel = 'MEDIUM';
    saturationScore = 52;
    saturationColor = 'amber';
    saturationLabel = 'Medium Competition';
    saturationTip = 'Balanced niche — verify top 5 competitors & ad CPA before scaling.';
  }

  // ==================== 2. WINNING SCORE (1 to 100) ====================
  // A. Demand & Sales Velocity (0–30 pts)
  let demandPts = 14;
  if (monthlyUnits !== null) {
    if (monthlyUnits >= 3000) demandPts = 30;
    else if (monthlyUnits >= 1000) demandPts = 26;
    else if (monthlyUnits >= 400) demandPts = 22;
    else if (monthlyUnits >= 150) demandPts = 17;
    else demandPts = 11;
  } else if (reviews > 0) {
    if (reviews >= 5000) demandPts = 25;
    else if (reviews >= 1000) demandPts = 22;
    else if (reviews >= 200) demandPts = 18;
    else demandPts = 14;
  } else if (price !== null && price >= 18 && price <= 95) {
    demandPts = 18; // impulse/mid-ticket DTC sweet spot
  }
  if (rating >= 4.5) demandPts = Math.min(30, demandPts + 2);
  else if (rating > 0 && rating < 3.8) demandPts = Math.max(6, demandPts - 5);

  // B. Profit Margin & Fee Headroom (0–30 pts)
  let profitPts = 15;
  if (netProfit !== null && marginPct !== null) {
    if (netProfit <= 0) profitPts = 2;
    else if (marginPct >= 30 && (roiPct ?? 0) >= 80) profitPts = 30;
    else if (marginPct >= 22 && (roiPct ?? 0) >= 50) profitPts = 25;
    else if (marginPct >= 15) profitPts = 20;
    else if (marginPct >= 10) profitPts = 13;
    else profitPts = 7;
  } else if (price !== null) {
    // No supplier cost yet -> score based on real retail-to-fee headroom (never inventing profit!)
    const fba = financials?.amazon?.fbaFulfillmentFee?.value ?? financials?.shopify?.outboundShipping?.value ?? 0;
    const ref = financials?.amazon?.referralFee?.value ?? financials?.shopify?.paymentFee?.value ?? 0;
    const feeRatio = price > 0 ? (fba + ref) / price : 0.4;
    if (price >= 20 && price <= 85 && feeRatio <= 0.32) profitPts = 22;
    else if (price >= 14 && feeRatio <= 0.40) profitPts = 18;
    else if (price < 12) profitPts = 11;
    else profitPts = 15;
  }

  // C. Brand Safety & IP Clearance (0–25 pts)
  let safetyPts = 25;
  if (authLevel === 'CRITICAL') safetyPts = 0;
  else if (authLevel === 'HIGH') safetyPts = 6;
  else if (authLevel === 'MODERATE') safetyPts = 16;
  else safetyPts = Math.max(20, 25 - Math.round(authScore / 5));

  // D. Competition Headroom (0–15 pts)
  const competitionPts =
    saturationLevel === 'LOW' ? 15 : saturationLevel === 'MEDIUM' ? 9 : 3;

  let totalScore = Math.round(demandPts + profitPts + safetyPts + competitionPts);

  // Guardrails: never let CRITICAL counterfeit or negative-profit items appear as "Winners"
  if (authLevel === 'CRITICAL') totalScore = Math.min(totalScore, 22);
  else if (authLevel === 'HIGH') totalScore = Math.min(totalScore, 48);
  else if (netProfit !== null && netProfit <= 0) totalScore = Math.min(totalScore, 35);

  totalScore = Math.max(1, Math.min(100, totalScore));

  let scoreLabel = 'Moderate';
  let scoreTone = 'amber';
  if (totalScore >= 80) {
    scoreLabel = 'Hot Winner';
    scoreTone = 'emerald';
  } else if (totalScore >= 65) {
    scoreLabel = 'Strong Pick';
    scoreTone = 'sky';
  } else if (totalScore >= 45) {
    scoreLabel = 'Moderate';
    scoreTone = 'amber';
  } else {
    scoreLabel = 'High Risk';
    scoreTone = 'rose';
  }

  return {
    winningScore: totalScore,
    scoreLabel,
    scoreTone,
    breakdown: {
      demandPts,
      profitPts,
      safetyPts,
      competitionPts,
    },
    saturation: {
      level: saturationLevel,
      score: saturationScore,
      color: saturationColor,
      label: saturationLabel,
      tip: saturationTip,
    },
  };
}

/**
 * Deterministic 24-Hour Daily Winning Pick Selector
 * Automatically rotates once every 24 hours (based on UTC date YYYY-MM-DD).
 * Picks strictly from safe, high-scoring real products with verified prices & real photos.
 */
export function selectDailyWinningPick(enrichedProducts = []) {
  const todayStr = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  // Prefer safe (LOW/MODERATE) real products with real photos, high Winning Score, and positive profit or strong demand
  const eligible = enrichedProducts
    .filter(
      (p) =>
        p &&
        p.imageUrl &&
        p.financials?.inputs?.sellingPrice?.value !== null &&
        (p.authenticity?.level === 'LOW' || p.authenticity?.level === 'MODERATE') &&
        (p.winning?.winningScore ?? 0) >= 65 &&
        (p.financials?.active?.netProfit?.value === null || p.financials.active.netProfit.value > 0)
    )
    .sort((a, b) => {
      // Prioritize items with real profit + BSR first, then highest winning score
      const aComplete = a.financials.active.netProfit.value !== null && a.bsrDemand?.monthlyUnits?.value ? 1 : 0;
      const bComplete = b.financials.active.netProfit.value !== null && b.bsrDemand?.monthlyUnits?.value ? 1 : 0;
      if (bComplete !== aComplete) return bComplete - aComplete;
      return (b.winning?.winningScore ?? 0) - (a.winning?.winningScore ?? 0);
    });

  const pool = eligible.slice(0, Math.min(12, eligible.length));
  if (pool.length === 0) return null;

  // Deterministic hash of today's date string so the pick stays stable all 24 hours and rotates daily
  let hash = 0;
  for (let i = 0; i < todayStr.length; i++) {
    hash = (hash * 31 + todayStr.charCodeAt(i)) >>> 0;
  }
  const picked = pool[hash % pool.length];

  // Compute remaining time until next midnight UTC rotation
  const now = new Date();
  const nextMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  const msLeft = Math.max(0, nextMidnight.getTime() - now.getTime());
  const hoursLeft = Math.floor(msLeft / 3600000);
  const minsLeft = Math.floor((msLeft % 3600000) / 60000);

  return {
    date: todayStr,
    refreshesIn: `${hoursLeft}h ${minsLeft}m`,
    product: picked,
  };
}
