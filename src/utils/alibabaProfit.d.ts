export type MarketplaceKey = 'amazon' | 'etsy' | 'shopify' | 'tiktok' | 'ebay' | 'ownstore';

export declare const MARKETPLACE_FEES: Record<
  string,
  { label: string; pct: number; fixedUsd: number; note: string }
>;

export declare function priceForQuantity(
  tiers: Array<{ minQty: number; unitPriceUsd: number }>,
  qty: number
): { minQty: number; unitPriceUsd: number } | null;

export declare function calculateAlibabaProfit(input: {
  unitCostUsd?: number | null;
  shippingPerUnitUsd?: number | null;
  retailPriceUsd?: number | null;
  marketplace?: string;
  orderQty?: number;
  monthlyUnits?: number | null;
  extraCostPerUnitUsd?: number | null;
  tiers?: Array<{ minQty: number; unitPriceUsd: number }> | null;
  tradeAssurancePct?: number;
  adCostPerUnitUsd?: number;
}): {
  orderQty: number;
  tier: { minQty: number; unitPriceUsd: number } | null;
  unitCostUsd: number | null;
  shippingPerUnitUsd: number;
  landedUnitCostUsd: number | null;
  tradeAssuranceFeeUsd: number;
  tradeAssurancePct: number;
  adCostPerUnitUsd: number;
  retailPriceUsd: number | null;
  marketplace: string;
  marketplaceLabel: string;
  marketplaceFeePct: number;
  marketplaceFeeUsd: number | null;
  extraCostPerUnitUsd: number;
  netProfitPerUnitUsd: number | null;
  marginPct: number | null;
  roiPct: number | null;
  orderCostUsd: number | null;
  orderProfitUsd: number | null;
  monthlyUnits: number | null;
  monthlyProfitUsd: number | null;
  monthlyRevenueUsd: number | null;
  breakEvenUnits: number | null;
  paybackMonths: number | null;
  verdict: 'missing' | 'negative' | 'strong' | 'healthy' | 'thin';
  missing: string[];
  formula: string;
};
