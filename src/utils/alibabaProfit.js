/**
 * ALIBABA SOURCING — profit math (single source of truth)
 * ------------------------------------------------------------------------------------------
 * Plain JS + a .d.ts twin (same pattern as utils/etsyFees.js) so the server, the React card,
 * the profit drawer and node:test all compute margins with the exact same formula.
 *
 * Every number is either an input the seller typed or a published marketplace fee:
 *   Amazon referral 15% · Etsy transaction 6.5% + payment 3% + $0.25 + $0.20 listing ·
 *   Shopify Payments 2.9% + $0.30 · TikTok Shop 8% + $0.30 · eBay 12.9% + $0.30
 * Nothing is invented: net profit = retail − landed cost − marketplace fees − extra cost/unit.
 */

export const MARKETPLACE_FEES = {
  amazon: { label: 'Amazon (referral)', pct: 0.15, fixedUsd: 0, note: '15% referral fee on the sale price' },
  etsy: {
    label: 'Etsy (transaction + payment + listing)',
    pct: 0.095,
    fixedUsd: 0.45,
    note: '6.5% transaction + 3% payment + $0.25 payment fee + $0.20 listing',
  },
  shopify: { label: 'Shopify (Payments)', pct: 0.029, fixedUsd: 0.3, note: '2.9% + $0.30 per order' },
  tiktok: { label: 'TikTok Shop (commission)', pct: 0.08, fixedUsd: 0.3, note: '8% commission + $0.30' },
  ebay: { label: 'eBay (final value)', pct: 0.129, fixedUsd: 0.3, note: '12.9% final value fee + $0.30' },
  ownstore: { label: 'Own store (Stripe-class rates)', pct: 0.029, fixedUsd: 0.3, note: '2.9% + $0.30' },
};

const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const round2 = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/** Wholesale tier that applies at a given order quantity (tiers are descending by minQty). */
export function priceForQuantity(tiers, qty) {
  const list = Array.isArray(tiers) ? tiers.filter((t) => num(t?.unitPriceUsd) !== null) : [];
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => Number(a.minQty) - Number(b.minQty));
  const target = num(qty);
  let chosen = sorted[0];
  for (const tier of sorted) {
    if (target === null || target >= Number(tier.minQty)) chosen = tier;
  }
  // The best price is the cheapest qualifying tier — pick the lowest unit price among qualifying.
  const qualifying = sorted.filter((t) => target === null || target >= Number(t.minQty));
  if (qualifying.length) chosen = qualifying.reduce((best, t) => (Number(t.unitPriceUsd) < Number(best.unitPriceUsd) ? t : best));
  return {
    minQty: Number(chosen.minQty),
    unitPriceUsd: round2(chosen.unitPriceUsd),
  };
}

/**
 * Full landed-cost → net-profit model.
 * `orderQty` drives the wholesale tier price automatically unless `unitCostUsd` is passed.
 */
export function calculateAlibabaProfit({
  unitCostUsd = null,
  shippingPerUnitUsd = 0,
  retailPriceUsd = null,
  marketplace = 'amazon',
  orderQty = 100,
  monthlyUnits = null,
  extraCostPerUnitUsd = 0,
  tiers = null,
  tradeAssurancePct = 0,
  adCostPerUnitUsd = 0,
} = {}) {
  const qty = Math.max(1, Math.round(num(orderQty) ?? 100));
  const tier = Array.isArray(tiers) ? priceForQuantity(tiers, qty) : null;
  const unitCost = num(unitCostUsd) ?? tier?.unitPriceUsd ?? null;
  const shipping = Math.max(0, num(shippingPerUnitUsd) ?? 0);
  const retail = num(retailPriceUsd);
  const extra = Math.max(0, num(extraCostPerUnitUsd) ?? 0);
  const adCost = Math.max(0, num(adCostPerUnitUsd) ?? 0);
  const taPct = Math.max(0, num(tradeAssurancePct) ?? 0);
  const feeSpec = MARKETPLACE_FEES[marketplace] || MARKETPLACE_FEES.amazon;

  const missing = [];
  if (unitCost === null) missing.push('unit cost');
  if (retail === null) missing.push('retail price');

  // Alibaba Trade Assurance escrow fee (2.95% of the goods value) is a real sourcing cost.
  const tradeAssuranceFeeUsd = unitCost === null || taPct <= 0 ? 0 : round2(unitCost * taPct);
  const landedUnitCost = unitCost === null ? null : round2(unitCost + shipping + tradeAssuranceFeeUsd);
  const feeUsd = retail === null ? null : round2(retail * feeSpec.pct + feeSpec.fixedUsd);
  const netProfitPerUnit =
    landedUnitCost === null || retail === null ? null : round2(retail - landedUnitCost - feeUsd - extra - adCost);
  const marginPct = netProfitPerUnit === null || !retail ? null : round2((netProfitPerUnit / retail) * 100);
  const roiPct = netProfitPerUnit === null || !landedUnitCost ? null : round2((netProfitPerUnit / landedUnitCost) * 100);
  const orderCostUsd = landedUnitCost === null ? null : round2(landedUnitCost * qty);
  const orderProfitUsd = netProfitPerUnit === null ? null : round2(netProfitPerUnit * qty);
  const units = num(monthlyUnits);
  const monthlyProfitUsd = netProfitPerUnit === null || units === null ? null : round2(netProfitPerUnit * units);
  const monthlyRevenueUsd = retail === null || units === null ? null : round2(retail * units);
  const breakEvenUnits =
    netProfitPerUnit === null || orderCostUsd === null || netProfitPerUnit <= 0
      ? null
      : Math.ceil(orderCostUsd / netProfitPerUnit);
  const paybackMonths =
    monthlyProfitUsd !== null && monthlyProfitUsd > 0 && orderCostUsd !== null ? round2(orderCostUsd / monthlyProfitUsd) : null;

  const verdict =
    netProfitPerUnit === null
      ? 'missing'
      : netProfitPerUnit <= 0
      ? 'negative'
      : (marginPct ?? 0) >= 35
      ? 'strong'
      : (marginPct ?? 0) >= 20
      ? 'healthy'
      : 'thin';

  return {
    orderQty: qty,
    tier,
    unitCostUsd: unitCost === null ? null : round2(unitCost),
    shippingPerUnitUsd: round2(shipping),
    landedUnitCostUsd: landedUnitCost,
    tradeAssuranceFeeUsd,
    tradeAssurancePct: taPct,
    adCostPerUnitUsd: round2(adCost),
    retailPriceUsd: retail === null ? null : round2(retail),
    marketplace,
    marketplaceLabel: feeSpec.label,
    marketplaceFeePct: feeSpec.pct,
    marketplaceFeeUsd: feeUsd,
    extraCostPerUnitUsd: round2(extra),
    netProfitPerUnitUsd: netProfitPerUnit,
    marginPct,
    roiPct,
    orderCostUsd,
    orderProfitUsd,
    monthlyUnits: units,
    monthlyProfitUsd,
    monthlyRevenueUsd,
    breakEvenUnits,
    paybackMonths,
    verdict,
    missing,
    formula: `${retail ?? '—'} retail − ${landedUnitCost ?? '—'} landed − ${feeUsd ?? '—'} ${feeSpec.label} fees${
      extra ? ` − ${round2(extra)} other` : ''
    }${adCost ? ` − ${round2(adCost)} ad/CPA` : ''}${tradeAssuranceFeeUsd ? ` (incl. ${round2(tradeAssuranceFeeUsd)} Trade Assurance)` : ''} = ${
      netProfitPerUnit ?? '—'
    } net/unit`,
  };
}
