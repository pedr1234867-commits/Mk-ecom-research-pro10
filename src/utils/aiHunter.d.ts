import type { EnrichedProduct } from '../types';
/**
 * Ask AI Hunter — a deterministic natural-language product finder.
 *
 * It reads the prompt like a person would (price ceiling, margin floor, review ceiling,
 * "ungated", "private label", "bundle", category words), scores every product in the live
 * + cached catalogue against those constraints, and explains each pick in plain language.
 * No network call, no hallucinated numbers — every reason cites the product's own data.
 */
export interface HunterConstraints {
    maxPrice: number | null;
    minPrice: number | null;
    minMarginPct: number | null;
    maxReviews: number | null;
    minMonthlySales: number | null;
    wantsUngated: boolean;
    wantsPrivateLabel: boolean;
    wantsBundle: boolean;
    wantsLowCompetition: boolean;
    keywords: string[];
    interpreted: string;
}
export interface HunterMatch {
    product: EnrichedProduct;
    score: number;
    reasons: string[];
}
export interface HunterLaunchPlan {
    targetUnitCost: number | null;
    currentCost: number | null;
    dailyPpcBudget: number;
    launchDays: number;
    totalAdBudget: number;
    improvements: string[];
    positioning: string;
}
export interface HunterResult {
    prompt: string;
    constraints: HunterConstraints;
    matches: HunterMatch[];
    launchPlan: HunterLaunchPlan | null;
    scanned: number;
    relaxed: string | null;
}
/** Turns "ungated product under $30 with 45%+ margin" into hard constraints. */
export declare function parseHunterPrompt(prompt: string): HunterConstraints;
/**
 * Rank the catalogue against the prompt. When nothing satisfies every constraint the
 * tightest constraint is relaxed once and the result says so — never an empty screen.
 */
export declare function runHunter(prompt: string, products: EnrichedProduct[], limit?: number): HunterResult;
export declare const HUNTER_CHIPS: string[];
