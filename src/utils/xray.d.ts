import type { EnrichedProduct } from '../types';
/**
 * Xray market maths — Helium 10 Xray-style instant market analysis.
 *
 * Pure functions so the same numbers drive the UI, the CSV and the unit tests.
 * Everything is derived from fields we already have: real price, real BSR → modelled
 * units, review counts and the profit engine's margin. Nothing is invented here.
 */
export interface XrayRow {
    /** True when BSR or sales had to be modelled for this listing. */
    modelled: boolean;
    bsrModelled: boolean;
    salesModelled: boolean;
    id: string;
    title: string;
    asin: string;
    imageUrl: string;
    platform: 'amazon' | 'shopify';
    price: number | null;
    monthlySales: number | null;
    monthlyRevenue: number | null;
    bsr: number | null;
    rating: number | null;
    reviews: number | null;
    marginPct: number | null;
    riskLevel: string;
}
export interface XraySummary {
    /** How many rows carry modelled numbers, and what share of the scan that is. */
    modelledRows: number;
    modelledShare: number;
    count: number;
    totalMonthlyRevenue: number;
    avgPrice: number | null;
    avgBsr: number | null;
    avgReviews: number | null;
    totalMonthlyUnits: number;
    avgMarginPct: number | null;
    medianPrice: number | null;
    verdict: {
        label: 'High Opportunity' | 'Competitive' | 'Saturated';
        tone: 'emerald' | 'amber' | 'rose';
        why: string;
    };
}
export declare function xrayRow(product: EnrichedProduct): XrayRow;
export declare function xrayRows(products: EnrichedProduct[]): XrayRow[];
/** 4 headline KPIs + a plain-English market verdict. */
export declare function buildXraySummary(products: EnrichedProduct[]): XraySummary;
export type XraySortKey = 'title' | 'asin' | 'price' | 'monthlySales' | 'monthlyRevenue' | 'bsr' | 'rating' | 'marginPct';
/** Sort helper — nulls always sink to the bottom regardless of direction. */
export declare function sortXrayRows(rows: XrayRow[], key: XraySortKey, dir: 'asc' | 'desc'): XrayRow[];
/** 1-click Export Xray CSV — same columns the table shows, no hidden extras. */
export declare function xrayCsv(products: EnrichedProduct[], keyword?: string): string;
