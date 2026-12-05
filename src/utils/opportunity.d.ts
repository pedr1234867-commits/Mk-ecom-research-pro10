import type { EnrichedProduct } from '../types';

export interface OpportunityFactor {
  key: string;
  label: string;
  weight: number;
  hint: string;
  value: number;
  points: number;
  status: 'good' | 'watch' | 'risk';
  detail: string;
}

export interface OpportunityResult {
  score: number;
  label: 'Strong Opportunity' | 'Moderate Opportunity' | 'High Risk' | string;
  tone: 'emerald' | 'amber' | 'rose';
  factors: OpportunityFactor[];
}

export interface TrendPoint {
  day: number;
  value: number;
}

export interface TrendSeries {
  points: TrendPoint[];
  source: 'keepa' | 'modeled';
  note: string;
}

export interface TrendResult {
  days: number;
  price: TrendSeries & {
    min: number;
    max: number;
    avg: number;
    current: number;
    cv: number;
    hasLivePrice: boolean;
  };
  bsr: TrendSeries & {
    current: number;
    hasLiveBsr: boolean;
    changePct: number;
    improving: boolean;
  };
}

export interface PrivateLabelPlan {
  targetUnitCost: number | null;
  currentCost: number | null;
  ideas: string[];
  alibabaTemplate: string;
  category: string;
}

export const OPPORTUNITY_WEIGHTS: Array<{ key: string; label: string; weight: number; hint: string }>;
export const TREND_DAYS: number;
export function statusFor(value: number): 'good' | 'watch' | 'risk';
export function buildTrends(
  product: Partial<EnrichedProduct> & Record<string, any>,
  keepaPoints?: Array<{ date?: string; priceUsd: number }> | null,
): TrendResult;
export function buildOpportunity(
  product: Partial<EnrichedProduct> & Record<string, any>,
  trends?: TrendResult | null,
): OpportunityResult;
export function buildPrivateLabelPlan(product: Partial<EnrichedProduct> & Record<string, any>): PrivateLabelPlan;
