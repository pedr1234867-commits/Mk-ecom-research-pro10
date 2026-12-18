/**
 * ETSY FEE STACK + NET PROFIT — one implementation shared by the API and the UI.
 * (Plain JS + .d.ts twin so node:test and the browser bundle use the exact same math.)
 *
 * Published Etsy seller fees (US):
 *   • Listing fee     $0.20 per item, charged again when the listing auto-renews on sale
 *   • Transaction fee  6.5% of the order total (item price + shipping charged)
 *   • Payment (Etsy Payments) 3% + $0.25 per order
 *   • Offsite Ads      12% (under $10k/yr, optional) or 15% (over $10k/yr, mandatory)
 */
export const ETSY_FEES = {
  listingFeeUsd: 0.2,
  transactionRate: 0.065,
  paymentRate: 0.03,
  paymentFixedUsd: 0.25,
  offsiteAdsLowRate: 0.12,
  offsiteAdsHighRate: 0.15,
  defaultReviewRate: 0.12,
};

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/**
 * Real Etsy fee stack → Net Profit per unit, Margin %, ROI % and Estimated Monthly Net Profit.
 * Digital downloads never carry production or shipping cost (Etsy has no shipping for them).
 */
export function calculateEtsyProfit({
  price,
  productionCost = 0,
  shippingCost = 0,
  isDigital = false,
  offsiteAdsRate = 0,
  quantity = 1,
  monthlyUnits = null,
} = {}) {
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) {
    const miss = { value: null, status: 'missing', source: 'Enter the listing price to calculate Etsy fees' };
    return {
      ok: false,
      listingFee: miss,
      transactionFee: miss,
      paymentFee: miss,
      offsiteAdsFee: miss,
      totalFees: miss,
      netProfit: miss,
      marginPct: miss,
      roiPct: miss,
      monthlyNetProfit: miss,
      monthlyUnits: monthlyUnits ?? null,
    };
  }
  const qty = Math.max(1, Number(quantity) || 1);
  const production = isDigital ? 0 : Math.max(0, Number(productionCost) || 0);
  const shipping = isDigital ? 0 : Math.max(0, Number(shippingCost) || 0);
  const adsRate = [0, 0.12, 0.15].includes(Number(offsiteAdsRate)) ? Number(offsiteAdsRate) : 0;

  const listingFee = round2(ETSY_FEES.listingFeeUsd * qty);
  const grossForFees = p * qty + shipping;
  const transactionFee = round2(grossForFees * ETSY_FEES.transactionRate);
  const paymentFee = round2(grossForFees * ETSY_FEES.paymentRate + ETSY_FEES.paymentFixedUsd);
  const offsiteAdsFee = round2(grossForFees * adsRate);
  const totalFees = round2(listingFee + transactionFee + paymentFee + offsiteAdsFee);

  const revenue = round2(p * qty + shipping);
  const net = round2(revenue - totalFees - production * qty - shipping);
  const costBasis = production * qty + (isDigital ? 0 : shipping);
  const marginPct = revenue > 0 ? round2((net / revenue) * 100) : null;
  const roiPct = costBasis > 0 ? round2((net / costBasis) * 100) : null;
  const units = Number(monthlyUnits);
  const monthlyNetProfit = Number.isFinite(units) && units > 0 ? round2(net * units) : null;

  const feeSource = [
    `Listing $${ETSY_FEES.listingFeeUsd.toFixed(2)}`,
    `Transaction ${round2(ETSY_FEES.transactionRate * 100)}%`,
    `Payment ${round2(ETSY_FEES.paymentRate * 100)}% + $${ETSY_FEES.paymentFixedUsd.toFixed(2)}`,
    adsRate > 0 ? `Offsite Ads ${round2(adsRate * 100)}%` : 'Offsite Ads off',
  ].join(' · ');

  return {
    ok: true,
    isDigital,
    quantity: qty,
    revenue: { value: revenue, status: 'verified', source: 'Price × quantity + shipping charged' },
    listingFee: { value: listingFee, status: 'verified', source: 'Etsy listing fee $0.20 per item sold' },
    transactionFee: { value: transactionFee, status: 'verified', source: 'Etsy transaction fee 6.5%' },
    paymentFee: { value: paymentFee, status: 'verified', source: 'Etsy Payments 3% + $0.25' },
    offsiteAdsFee: {
      value: offsiteAdsFee,
      status: adsRate > 0 ? 'estimated' : 'verified',
      source: adsRate > 0 ? `Offsite Ads ${round2(adsRate * 100)}% (toggle on)` : 'Offsite Ads off',
    },
    totalFees: { value: totalFees, status: 'verified', source: feeSource },
    netProfit: { value: net, status: 'verified', source: 'Revenue − Etsy fees − production − shipping' },
    marginPct: { value: marginPct, status: 'verified', source: 'Net Profit ÷ Revenue × 100' },
    roiPct: {
      value: roiPct,
      status: roiPct === null ? 'missing' : 'verified',
      source: roiPct === null ? 'Add a production/shipping cost to compute ROI' : 'Net Profit ÷ Cost × 100',
    },
    monthlyNetProfit: {
      value: monthlyNetProfit,
      status: monthlyNetProfit === null ? 'missing' : 'estimated',
      source:
        monthlyNetProfit === null
          ? 'Monthly units required for monthly net profit'
          : `$${net.toFixed(2)} net × ${Math.round(units).toLocaleString()} units/mo`,
    },
    monthlyUnits: Number.isFinite(units) ? units : null,
  };
}
