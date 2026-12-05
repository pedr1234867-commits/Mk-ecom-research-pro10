import type { AuthenticityResult } from '../types';

export interface BrandHit {
  name: string;
  category: string;
  matchedKeyword: string;
}

export const CLIENT_REGISTERED_BRANDS: Array<{ name: string; category: string; keywords: string[] }>;

export function detectRegisteredBrand(input: {
  title?: string;
  brand?: string;
  description?: string;
}): BrandHit | null;

export function applyBrandGuard(
  authenticity: AuthenticityResult | undefined,
  product: { title?: string; brand?: string; description?: string },
): AuthenticityResult;
