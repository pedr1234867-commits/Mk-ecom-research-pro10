export interface TrackedMetricLike {
  value: number | null;
  status: 'verified' | 'estimated' | 'missing';
  source: string;
}
export declare const ETSY_FEES: {
  listingFeeUsd: number;
  transactionRate: number;
  paymentRate: number;
  paymentFixedUsd: number;
  offsiteAdsLowRate: number;
  offsiteAdsHighRate: number;
  defaultReviewRate: number;
};
export declare function round2(n: number): number;
export declare function calculateEtsyProfit(input: {
  price: number | null;
  productionCost?: number;
  shippingCost?: number;
  isDigital?: boolean;
  offsiteAdsRate?: number;
  quantity?: number;
  monthlyUnits?: number | null;
}): {
  ok: boolean;
  isDigital?: boolean;
  quantity?: number;
  revenue?: TrackedMetricLike;
  listingFee: TrackedMetricLike;
  transactionFee: TrackedMetricLike;
  paymentFee: TrackedMetricLike;
  offsiteAdsFee: TrackedMetricLike;
  totalFees: TrackedMetricLike;
  netProfit: TrackedMetricLike;
  marginPct: TrackedMetricLike;
  roiPct: TrackedMetricLike;
  monthlyNetProfit: TrackedMetricLike;
  monthlyUnits: number | null;
};
