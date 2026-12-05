const val = (metric) => {
  const n = metric && typeof metric === "object" ? metric.value : metric;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const avg = (nums) => nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
const median = (nums) => {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
/**
 * When Amazon has not published a rank for a listing we model one from its review base
 * (a lifetime social-proof proxy) and then units from that rank. Rows carry `modelled`
 * so the table and the KPI cards can label every estimated figure with a "≈".
 */
const estimateBsrFromReviews = (reviews) =>
  Math.max(150, Math.min(400000, Math.round(12000000 / Math.pow(Math.max(1, reviews), 0.95))));
const unitsFromBsr = (bsr) => Math.max(5, Math.round(300000 / Math.pow(Math.max(150, bsr), 0.85)));

function xrayRow(product) {
  const price = val(product.financials?.inputs?.sellingPrice) ?? val(product.sellingPrice);
  const realBsr = val(product.bsrDemand?.bsr) ?? (typeof product.bsr === "number" ? product.bsr : null);
  const realUnits = val(product.bsrDemand?.monthlyUnits) ?? product.monthlyEstSales ?? null;
  const reviews = typeof product.ratingsTotal === "number" ? product.ratingsTotal : null;

  const bsrModelled = realBsr === null;
  const bsr = realBsr !== null ? realBsr : reviews !== null ? estimateBsrFromReviews(reviews) : null;
  const salesModelled = realUnits === null && bsr !== null;
  const monthlySales = realUnits !== null ? realUnits : bsr !== null ? unitsFromBsr(bsr) : null;

  const revenueField = val(product.bsrDemand?.monthlyRevenue);
  const monthlyRevenue =
    revenueField !== null ? revenueField : price !== null && monthlySales !== null ? price * monthlySales : null;
  const modelled = bsrModelled || salesModelled;
  return {
    modelled,
    bsrModelled,
    salesModelled,
    id: product.id,
    title: product.title || "Untitled product",
    asin: product.asin || product.sku || "\u2014",
    imageUrl: product.imageUrl || "",
    platform: product.platform,
    price,
    monthlySales,
    monthlyRevenue,
    bsr,
    rating: typeof product.rating === "number" ? product.rating : null,
    reviews: typeof product.ratingsTotal === "number" ? product.ratingsTotal : null,
    marginPct: val(product.financials?.active?.marginPct),
    riskLevel: product.authenticity?.level || "LOW"
  };
}
function xrayRows(products) {
  return (products || []).map(xrayRow);
}
function buildXraySummary(products) {
  const rows = xrayRows(products);
  const prices = rows.map((r) => r.price).filter((v) => v !== null && v > 0);
  const bsrs = rows.map((r) => r.bsr).filter((v) => v !== null && v > 0);
  const reviews = rows.map((r) => r.reviews).filter((v) => v !== null);
  const margins = rows.map((r) => r.marginPct).filter((v) => v !== null);
  const totalMonthlyRevenue = rows.reduce((sum, r) => sum + (r.monthlyRevenue || 0), 0);
  const totalMonthlyUnits = rows.reduce((sum, r) => sum + (r.monthlySales || 0), 0);
  const avgPrice = avg(prices);
  const avgBsr = avg(bsrs);
  const avgReviews = avg(reviews);
  const avgMarginPct = avg(margins);
  const modelledRows = rows.filter((r) => r.modelled).length;
  const modelledShare = rows.length ? modelledRows / rows.length : 0;
  let label = "Competitive";
  let tone = "amber";
  let why = "Healthy demand with an average amount of competition.";
  if (rows.length === 0) {
    return {
      count: 0,
      totalMonthlyRevenue: 0,
      avgPrice: null,
      avgBsr: null,
      avgReviews: null,
      totalMonthlyUnits: 0,
      avgMarginPct: null,
      medianPrice: null,
      verdict: { label: "Competitive", tone: "amber", why: "No products to scan yet \u2014 run a search first." },
      modelledRows: 0,
      modelledShare: 0
    };
  }
  const lowAvgReviews = avgReviews !== null && avgReviews < 500;
  const strongBsr = avgBsr !== null && avgBsr < 25e3;
  const heavyReviews = avgReviews !== null && avgReviews >= 2500;
  const weakBsr = avgBsr !== null && avgBsr > 6e4;
  if (lowAvgReviews && strongBsr) {
    label = "High Opportunity";
    tone = "emerald";
    why = `Average rank #${Math.round(avgBsr).toLocaleString()} with only ${Math.round(
      avgReviews
    ).toLocaleString()} reviews \u2014 demand is proven while the review wall stays low.`;
  } else if (heavyReviews || weakBsr) {
    label = "Saturated";
    tone = "rose";
    why = `${avgReviews !== null ? `${Math.round(avgReviews).toLocaleString()} average reviews` : "Heavy review counts"}${avgBsr !== null ? ` and an average rank of #${Math.round(avgBsr).toLocaleString()}` : ""} \u2014 expect a long, expensive climb.`;
  } else {
    why = `${avgReviews !== null ? `${Math.round(avgReviews).toLocaleString()} average reviews` : "Review counts unavailable"}${avgBsr !== null ? ` \xB7 average rank #${Math.round(avgBsr).toLocaleString()}` : ""} \u2014 win with a sharper angle, not brute force.`;
  }
  return {
    modelledRows,
    modelledShare,
    count: rows.length,
    totalMonthlyRevenue,
    avgPrice,
    avgBsr,
    avgReviews,
    totalMonthlyUnits,
    avgMarginPct,
    medianPrice: median(prices),
    verdict: { label, tone, why }
  };
}
function sortXrayRows(rows, key, dir) {
  const copy = [...rows];
  copy.sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av === null || av === void 0) return bv === null || bv === void 0 ? 0 : 1;
    if (bv === null || bv === void 0) return -1;
    if (typeof av === "string" || typeof bv === "string") {
      return dir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    }
    return dir === "asc" ? av - bv : bv - av;
  });
  return copy;
}
const csvCell = (value) => {
  const s = value === null || value === void 0 ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function xrayCsv(products, keyword = "") {
  const rows = xrayRows(products);
  const header = [
    "Title",
    "ASIN/SKU",
    "Platform",
    "Price (USD)",
    "Est. Monthly Sales",
    "Est. Monthly Revenue",
    "BSR",
    "Rating",
    "Reviews",
    "Profit Margin %",
    "IP Risk",
    "Data Type"
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        csvCell(r.title),
        csvCell(r.asin),
        csvCell(r.platform),
        csvCell(r.price !== null ? r.price.toFixed(2) : ""),
        csvCell(r.monthlySales !== null ? Math.round(r.monthlySales) : ""),
        csvCell(r.monthlyRevenue !== null ? Math.round(r.monthlyRevenue) : ""),
        csvCell(r.bsr !== null ? Math.round(r.bsr) : ""),
        csvCell(r.rating !== null ? r.rating.toFixed(1) : ""),
        csvCell(r.reviews !== null ? r.reviews : ""),
        csvCell(r.marginPct !== null ? r.marginPct.toFixed(1) : ""),
        csvCell(r.riskLevel)
      ].join(",")
    );
  }
  lines.push("");
  lines.push(csvCell(`Xray Market Scan${keyword ? ` \u2014 keyword: ${keyword}` : ""} (${rows.length} products). Sales & revenue are modelled from BSR where Amazon does not publish them.`));
  return lines.join("\n");
}
export {
  buildXraySummary,
  sortXrayRows,
  xrayCsv,
  xrayRow,
  xrayRows
};
