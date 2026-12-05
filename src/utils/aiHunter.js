import { buildPrivateLabelPlan } from "./opportunity.js";
const STOP_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "and",
  "the",
  "with",
  "for",
  "of",
  "to",
  "in",
  "on",
  "under",
  "over",
  "below",
  "above",
  "less",
  "than",
  "more",
  "best",
  "product",
  "products",
  "idea",
  "ideas",
  "find",
  "show",
  "me",
  "give",
  "please",
  "high",
  "low",
  "good",
  "great",
  "want",
  "need",
  "that",
  "is",
  "are",
  "my",
  "our",
  "it",
  "at",
  "least",
  "plus",
  "each",
  "per",
  "sell",
  "selling",
  "sells",
  "item",
  "items",
  "top",
  "new",
  "ungated", "gate", "gated", "margin", "margins", "profit", "profits", "review", "reviews", "rating",
  "ratings", "barrier", "competition", "competitive", "saturated", "saturation", "bundle", "bundles",
  "private", "label", "oem", "white", "safe", "trademark", "sales", "sale", "unit", "units", "monthly",
  "but", "seller", "sellers", "already"
]);
const money = (value2) => Number(value2.toFixed(2));
function parseHunterPrompt(prompt) {
  const text = String(prompt || "").toLowerCase();
  const notes = [];
  let maxPrice = null;
  const under = text.match(/(?:under|below|less than|cheaper than|<|max(?:imum)?|up to)\s*\$?\s*(\d+(?:\.\d+)?)/);
  if (under) {
    maxPrice = Number(under[1]);
    notes.push(`price \u2264 $${maxPrice}`);
  }
  let minPrice = null;
  const over = text.match(/(?:over|above|more than|at least|>|min(?:imum)?)\s*\$?\s*(\d+(?:\.\d+)?)/);
  if (over) {
    minPrice = Number(over[1]);
    notes.push(`price \u2265 $${minPrice}`);
  }
  const range = text.match(/\$?\s*(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*\$?\s*(\d+(?:\.\d+)?)/);
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    if (hi > lo && hi < 1e5) {
      minPrice = lo;
      maxPrice = hi;
      notes.push(`price $${lo}\u2013$${hi}`);
    }
  }
  let minMarginPct = null;
  const margin =
    text.match(/(\d{1,2}(?:\.\d+)?)\s*%\s*\+?[^.%]{0,12}(?:margin|profit)/) ||
    text.match(/(?:margin|profit)[^.%\d]{0,14}(\d{1,2}(?:\.\d+)?)\s*%/);
  if (margin) {
    minMarginPct = Number(margin[1]);
    notes.push(`margin \u2265 ${minMarginPct}%`);
  } else if (/high\s*margin|fat\s*margin/.test(text)) {
    minMarginPct = 35;
    notes.push("margin \u2265 35% (high-margin ask)");
  }
  let maxReviews = null;
  const reviewNum = text.match(/(?:under|below|less than|<|max(?:imum)?|fewer than)\s*([\d,]{1,7})\s*(?:reviews|ratings)/);
  if (reviewNum) {
    maxReviews = Number(reviewNum[1].replace(/,/g, ""));
    notes.push(`reviews < ${maxReviews.toLocaleString()}`);
  } else if (/low\s*review|review\s*barrier|easy\s*to\s*rank/.test(text)) {
    maxReviews = 500;
    notes.push("reviews < 500 (low review barrier)");
  }
  let minMonthlySales = null;
  const sales = text.match(/([\d,]{2,7})\s*(?:\+\s*)?(?:monthly\s*)?(?:sales|units)\b/);
  if (sales) {
    minMonthlySales = Number(sales[1].replace(/,/g, ""));
    notes.push(`\u2265 ${minMonthlySales.toLocaleString()} units/mo`);
  }
  const wantsUngated = /\bungated\b|no\s*gate|not\s*gated|ip\s*safe|no\s*trademark|private\s*label\s*safe/.test(text);
  if (wantsUngated) notes.push("ungated / IP-safe");
  const wantsPrivateLabel = /private\s*label|white\s*label|oem|own\s*brand/.test(text);
  if (wantsPrivateLabel) notes.push("private-label friendly");
  const wantsBundle = /\bbundle\b|multi[-\s]?pack|kit|set\b/.test(text);
  if (wantsBundle) notes.push("bundle / kit angle");
  const wantsLowCompetition = /low\s*competition|low\s*saturation|few\s*sellers|not\s*saturated|blue\s*ocean/.test(text);
  if (wantsLowCompetition) notes.push("low saturation");
  const keywords = text.replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w)).slice(0, 8);
  return {
    maxPrice,
    minPrice,
    minMarginPct,
    maxReviews,
    minMonthlySales,
    wantsUngated,
    wantsPrivateLabel,
    wantsBundle,
    wantsLowCompetition,
    keywords,
    interpreted: notes.length ? notes.join(" \xB7 ") : "best all-round opportunity in the current catalogue"
  };
}
const value = (metric) => {
  const n = metric && typeof metric === "object" ? metric.value : metric;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const fmtMoney = (n) => `$${n.toFixed(2)}`;
const matchScore = (product, c) => {
  const price = value(product.financials?.inputs?.sellingPrice) ?? value(product.sellingPrice);
  const margin = value(product.financials?.active?.marginPct);
  const reviews = typeof product.ratingsTotal === "number" ? product.ratingsTotal : null;
  const units = value(product.bsrDemand?.monthlyUnits);
  const bsr = value(product.bsrDemand?.bsr) ?? (typeof product.bsr === "number" ? product.bsr : null);
  const risk = product.authenticity?.riskScore ?? 0;
  const registered = Boolean(product.authenticity?.registeredBrand?.detected);
  const saturation = product.winning?.saturation?.score ?? null;
  const reasons = [];
  let score = 50;
  if (c.maxPrice !== null) {
    if (price === null) return null;
    if (price > c.maxPrice) return null;
    reasons.push(`${fmtMoney(price)} is inside your ${fmtMoney(c.maxPrice)} ceiling`);
    score += 12;
  }
  if (c.minPrice !== null) {
    if (price === null || price < c.minPrice) return null;
    reasons.push(`${fmtMoney(price)} clears your ${fmtMoney(c.minPrice)} floor`);
  }
  if (c.minMarginPct !== null) {
    if (margin === null || margin < c.minMarginPct) return null;
    reasons.push(`${margin.toFixed(1)}% net margin beats your ${c.minMarginPct}% target`);
    score += 16;
  }
  if (c.maxReviews !== null) {
    if (reviews === null || reviews > c.maxReviews) return null;
    reasons.push(`only ${reviews.toLocaleString()} reviews to out-rank \u2014 under your ${c.maxReviews.toLocaleString()} barrier`);
    score += 14;
  }
  if (c.minMonthlySales !== null) {
    if (units === null || units < c.minMonthlySales) return null;
    reasons.push(`${Math.round(units).toLocaleString()} est. monthly sales clears your ${c.minMonthlySales.toLocaleString()} floor`);
    score += 12;
  }
  if (c.wantsUngated) {
    if (risk >= 45 || registered) return null;
    reasons.push(`IP risk ${risk}/100 \u2014 no registered brand detected, so it is safe to source generically`);
    score += 12;
  }
  if (c.wantsLowCompetition) {
    if (saturation !== null && saturation > 60) return null;
    if (saturation !== null) {
      reasons.push(`saturation index ${Math.round(saturation)}/100 \u2014 the shelf is not crowded yet`);
      score += 10;
    }
  }
  if (c.keywords.length) {
    const hay = `${product.title} ${product.brand || ""} ${product.category} ${(product.tags || []).join(" ")} ${product.financials?.categoryLabel || ""} ${product.description || ""}`.toLowerCase();
    const hits = c.keywords.filter((k) => hay.includes(k));
    if (hits.length) {
      reasons.push(`matches your wording: ${hits.map((h) => `\u201C${h}\u201D`).join(", ")}`);
      score += Math.min(16, hits.length * 6);
    } else if (c.wantsBundle || c.wantsPrivateLabel) {
      score -= 4;
    }
  }
  if (units !== null) score += Math.min(12, units / 250);
  if (bsr !== null && bsr > 0) score += Math.max(0, 10 - Math.log10(bsr) * 2);
  if (!reasons.length) {
    reasons.push(
      `${price !== null ? `${fmtMoney(price)} price point` : "Solid price point"}${margin !== null ? ` with ${margin.toFixed(1)}% net margin` : ""}${units !== null ? ` and ${Math.round(units).toLocaleString()} est. sales/mo` : ""}`
    );
  }
  return { product, score: Math.round(score), reasons };
};
const buildLaunchPlan = (match, c) => {
  if (!match) return null;
  const product = match.product;
  const plan = buildPrivateLabelPlan(product);
  const price = value(product.financials?.inputs?.sellingPrice) ?? value(product.sellingPrice) ?? 25;
  const launchDays = 30;
  const dailyPpcBudget = Math.max(10, Math.min(60, Math.round(price * 0.6)));
  const margin = value(product.financials?.active?.marginPct);
  const target = plan.targetUnitCost;
  const positioning = c.wantsUngated ? "Launch as your own generic brand so you own the listing, the buy box and the reviews from day one." : c.wantsPrivateLabel ? "Run it as a private label with your own logo, packaging and insert card instead of reselling the branded unit." : "Enter with a differentiated private-label version of the same product rather than reselling the original.";
  return {
    targetUnitCost: target,
    currentCost: plan.currentCost,
    dailyPpcBudget,
    launchDays,
    totalAdBudget: dailyPpcBudget * launchDays,
    improvements: plan.ideas,
    positioning: `${positioning} At ${fmtMoney(price)} retail${margin !== null ? ` and a ${margin.toFixed(1)}% margin` : ""}, a ${launchDays}-day launch at about $${dailyPpcBudget}/day (\u2248$${dailyPpcBudget * launchDays} total) buys enough rank movement to start collecting reviews organically.`
  };
};
function runHunter(prompt, products, limit = 3) {
  const constraints = parseHunterPrompt(prompt);
  const pool = (products || []).filter(Boolean);
  let scored = pool.map((p) => matchScore(p, constraints)).filter((m) => m !== null).sort((a, b) => b.score - a.score);
  let relaxed = null;
  const widen = (factor) => ({
    ...constraints,
    maxReviews: constraints.maxReviews !== null ? Math.round(constraints.maxReviews * factor) : null,
    maxPrice: constraints.maxPrice !== null ? Number((constraints.maxPrice * factor).toFixed(2)) : null,
    minMarginPct: constraints.minMarginPct !== null ? Math.max(5, Math.round(constraints.minMarginPct * 0.6)) : null
  });

  // progressively loosen the hard numbers before ever showing an empty answer
  for (const factor of [2.5, 5, 10]) {
    if (scored.length > 0) break; // a real match beats padding the list with worse fits
    const looser = widen(factor);
    const attempt = pool.map((p) => matchScore(p, looser)).filter((m) => m !== null).sort((a, b) => b.score - a.score);
    if (attempt.length) {
      scored = attempt;
      relaxed = `Nothing in the catalogue fit every limit exactly, so I widened the review ceiling${constraints.maxPrice !== null ? ", price ceiling" : ""}${
        constraints.minMarginPct !== null ? " and margin floor" : ""
      } slightly \u2014 these are the closest real products.`;
    }
  }

  // last resort: drop the numeric limits entirely and rank the strongest all-round picks
  if (!scored.length) {
    const open = {
      ...constraints,
      maxPrice: null,
      minPrice: null,
      minMarginPct: null,
      maxReviews: null,
      minMonthlySales: null,
      wantsUngated: false,
      wantsLowCompetition: false
    };
    scored = pool.map((p) => matchScore(p, open)).filter((m) => m !== null).sort((a, b) => b.score - a.score);
    if (scored.length) {
      relaxed = "No product fit those exact limits, so here are the strongest all-round products in the catalogue instead \u2014 worth a closer look.";
    }
  }
  // Prefer three different products: skip near-duplicate titles from the same family.
  const picked = [];
  const families = new Set();
  const familyOf = (p) =>
    String(p.title || "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .join(" ");
  for (const m of scored) {
    const fam = familyOf(m.product);
    if (families.has(fam)) continue;
    families.add(fam);
    picked.push(m);
    if (picked.length >= limit) break;
  }
  for (const m of scored) {
    if (picked.length >= limit) break;
    if (!picked.includes(m)) picked.push(m);
  }
  const matches = picked.slice(0, limit).sort((a, b) => b.score - a.score);
  const launchPlan = buildLaunchPlan(matches[0] || null, constraints);

  return {
    prompt,
    constraints,
    matches,
    launchPlan,
    scanned: pool.length,
    relaxed
  };
}
const HUNTER_CHIPS = [
  "Ungated product under $30 with 45%+ margin",
  "Low review barrier (under 300 reviews) high sales",
  "Best private-label bundle idea",
  "Under $20 kitchen product with low competition",
  "Beauty product under $35, IP-safe, 40%+ margin"
];
export {
  HUNTER_CHIPS,
  parseHunterPrompt,
  runHunter
};
