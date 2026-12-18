export type ProvenanceStatus = 'verified' | 'estimated' | 'missing';

/** Every first-class marketplace the app researches. */
export type MarketplacePlatform = 'amazon' | 'shopify' | 'tiktok' | 'ebay';

export interface TrackedMetric {
  value: number | null;
  status: ProvenanceStatus;
  source: string;
  missingDependencies?: string[];
  sizeTier?: string;
  billableWeightLb?: number | null;
  cubicFeet?: number | null;
  lowPriceDiscountApplied?: boolean;
}

export interface ChannelSummary {
  referralFee?: TrackedMetric;
  /** Returns / refunds / damaged-goods buffer (user-set % of the selling price). */
  returnBuffer?: TrackedMetric;
  /** TikTok / eBay marketplace commission line. */
  marketplaceFee?: TrackedMetric;
  /** TikTok creator / affiliate commission line. */
  creatorCommission?: TrackedMetric;
  fbaFulfillmentFee?: TrackedMetric;
  storageFee?: TrackedMetric;
  adSpend?: TrackedMetric;
  paymentFee?: TrackedMetric;
  outboundShipping?: TrackedMetric;
  adCpa?: TrackedMetric;
  totalFees: TrackedMetric;
  netProfit: TrackedMetric;
  marginPct: TrackedMetric;
  roiPct: TrackedMetric;
  breakEvenPrice: TrackedMetric;
  breakEvenUnits: TrackedMetric;
}

export interface SensitivityRow {
  scenario: string;
  price: number;
  netProfit: number;
  marginPct: number | null;
  roiPct: number | null;
}

export interface FinancialsResult {
  platform: MarketplacePlatform;
  category: string;
  categoryLabel: string;
  shopifyPlan: string;
  shippingMode: string;
  inputs: {
    sellingPrice: TrackedMetric;
    supplierCost: TrackedMetric;
    weightLb: TrackedMetric;
    inboundShipping: TrackedMetric;
    customsDuty: TrackedMetric;
    landedUnitCost: TrackedMetric;
  };
  amazon: ChannelSummary;
  shopify: ChannelSummary;
  /** TikTok Shop: 6% referral + creator commission + payment processing. */
  tiktok?: ChannelSummary;
  /** eBay: 13.25% final value fee + $0.30 order fee. */
  ebay?: ChannelSummary;
  active: ChannelSummary;
  /** Returns / damage buffer % applied to every channel. */
  returnBufferPct?: number;
  returnBuffer?: TrackedMetric;
  sensitivity: SensitivityRow[];
  dataIntegrity: {
    counts: { verified: number; estimated: number; missing: number };
    total: number;
    scorePct: number;
    fields: Array<TrackedMetric & { key: string; label: string }>;
  };
}

export interface BsrDemandResult {
  bsr: TrackedMetric;
  dailyUnits: TrackedMetric;
  monthlyUnits: TrackedMetric;
  yearlyUnits: TrackedMetric;
  monthlyRevenue: TrackedMetric;
  yearlyRevenue: TrackedMetric;
  monthlyProfit: TrackedMetric;
  yearlyProfit: TrackedMetric;
  demandTier: string;
  curveNote: string;
}

export interface KeepaHistoryResult {
  status: ProvenanceStatus;
  connected: boolean;
  source: string;
  points: Array<{ date: string; priceUsd: number }>;
  stats: {
    avg90PriceUsd: number | null;
    min90PriceUsd: number | null;
    max90PriceUsd: number | null;
    currentBsr: number | null;
  } | null;
  externalLinks: Array<{ name: string; url: string }>;
}

export interface AuthenticitySignal {
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'INFO';
  code: string;
  message: string;
}

export interface MatchedBrand {
  brand: string;
  matchedKeyword: string;
  tier: string;
  amazonGated: boolean;
  requiresLOA: boolean;
  enforcementNotes: string;
  shopifyRisk: string;
}

export interface RegisteredBrandInfo {
  detected: boolean;
  name: string | null;
  category?: string | null;
  matchedKeyword: string | null;
  /** True when reselling the branded item is IP-restricted (compatible accessories stay false). */
  ipProtected?: boolean;
}

export interface AuthenticityResult {
  riskScore: number;
  level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  isCounterfeitLikely: boolean;
  isCompatibleAccessory: boolean;
  /** Amber "Registered Brand (IP Protected)" warning — optional on rows analysed before this shipped. */
  registeredBrand?: RegisteredBrandInfo;
  matchedBrands: MatchedBrand[];
  signals: AuthenticitySignal[];
  amazonGatingStatus: string;
  shopifyPolicyStatus: string;
  checklist: string[];
}

export interface ProductReview {
  verdict: string;
  verdictTone: 'emerald' | 'amber' | 'rose' | 'slate';
  shortReview: {
    summary: string;
    highlights: string[];
  };
  fullAnalysis: {
    financialBullets: string[];
    channelRecommendation: string;
    authenticitySummary: {
      level: string;
      score: number;
      amazonGatingStatus: string;
      shopifyPolicyStatus: string;
      topSignals: AuthenticitySignal[];
    };
    dataAuditNote: string;
    sensitivity: SensitivityRow[];
    nextSteps: string[];
  };
}

export interface WinningAnalysis {
  winningScore: number;
  scoreLabel: string;
  scoreTone: 'emerald' | 'sky' | 'amber' | 'rose';
  breakdown: {
    demandPts: number;
    profitPts: number;
    safetyPts: number;
    competitionPts: number;
  };
  saturation: {
    level: 'LOW' | 'MEDIUM' | 'HIGH';
    score: number;
    color: 'emerald' | 'amber' | 'rose';
    label: string;
    tip: string;
  };
}

export interface DailyWinningPick {
  date: string;
  refreshesIn: string;
  product: EnrichedProduct;
}

export interface TrendingStoreSummary {
  domain: string;
  label: string;
  category: string;
  categoryLabel: string;
  isCustom: boolean;
  productsCount: number;
  avgPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  thumbnails: string[];
  topProductTitle: string;
}

export interface EnrichedProduct {
  id: string;
  isReferenceSample?: boolean;
  isLiveStoreFeed?: boolean;
  fetchedVia?: string;
  fetchNotice?: string;
  platform: MarketplacePlatform;
  /** TikTok Shop — creator/affiliate commission % offered on the listing. */
  creatorCommissionPct?: number;
  /** TikTok Shop — viral velocity label (Explosive / Rising / Steady) + creator view count. */
  viralVelocity?: string;
  viralViews?: number;
  /** eBay — sell-through rate % and lifetime sold count. */
  sellThroughRatePct?: number;
  soldCount?: number;
  asin?: string;
  sku?: string;
  bsr?: number | null;
  /** Real seller shown on the Amazon /dp page (verified fetch only). */
  sellerName?: string | null;
  /** Real fulfilment: true = sold & shipped via Amazon FBA. */
  isFba?: boolean | null;
  /** Real category from the Amazon Best Sellers Rank line. */
  bsrCategory?: string | null;
  /** Amazon's own social proof, verbatim: “3K+ bought in past month”. */
  soldBadge?: string | null;
  /** That badge as a number (3000) — real published volume, preferred over the BSR curve. */
  soldUnits?: number | null;
  /** How many sellers share this ASIN (10+ ⇒ wholesale/arbitrage, not private label). */
  sellersCount?: number | null;
  /** True when Amazon itself is the seller — a red flag for a new private-label seller. */
  amazonIsSeller?: boolean | null;
  bsrSource?: string | null;
  /** Which fields this product's real /dp page actually returned. */
  verifiedFields?: string[];
  /** True when bsr came from a real Amazon /dp page fetch (never a seeded placeholder). */
  bsrVerifiedFromDp?: boolean;
  dpVerifiedAt?: string | null;
  /** 🔥 Fresh Weekly Drop — pulled in the last 7 days, or part of this week's rotated catalog slice. */
  isFreshDrop?: boolean;
  freshDropWeekStart?: string | null;
  freshDropReason?: string | null;
  url?: string;
  imageUrl?: string;
  /** Provenance of the photo shown on the card (e.g. "Amazon CDN product photo (matched retail listing)"). */
  imageSource?: string | null;
  /** ASIN of the retail listing the photo was matched from, when applicable. */
  imageAsin?: string | null;
  imageMatchedTitle?: string | null;
  title: string;
  brand?: string;
  category: string;
  description?: string;
  supplierName?: string;
  sellingPrice: TrackedMetric;
  supplierCost: TrackedMetric;
  weightLb: TrackedMetric;
  dimensionsIn?: { length: number; width: number; height: number } | null;
  inboundShipping?: TrackedMetric | null;
  shopifyOutboundShipping?: TrackedMetric | null;
  shopifyCpa?: TrackedMetric | null;
  shippingMode?: string;
  customsDutyRate?: number;
  adTacosRate?: number;
  /** Returns / refunds / damage buffer as a fraction (0.06 = 6% of the selling price). */
  returnBufferPct?: number;
  shopifyPlan?: string;
  useThirdPartyGateway?: boolean;
  isQ4Peak?: boolean;
  moq?: number;
  fixedLaunchCost?: number;
  monthlyEstSales?: number | null;
  rating?: number | null;
  ratingsTotal?: number | null;
  variantsCount?: number;
  sellerSummary?: string;
  tags?: string[];
  notes?: string;
  savedAt?: string;
  isSaved?: boolean;
  isCompared?: boolean;
  financials: FinancialsResult;
  authenticity: AuthenticityResult;
  review: ProductReview;
  bsrDemand?: BsrDemandResult;
  winning?: WinningAnalysis;
}

export interface SupplierLookupResult {
  liveQuotes: Array<{
    supplierName: string;
    title: string;
    unitCost: number;
    moq: number;
    weightLb: number | null;
    status: ProvenanceStatus;
    source: string;
    url: string;
  }>;
  hasLiveApiQuotes: boolean;
  benchmarkEstimate: {
    lowUsd: number;
    midUsd: number;
    highUsd: number;
    typicalMoq: number;
    status: 'estimated';
    source: string;
  } | null;
  verificationLinks: Array<{ name: string; url: string }>;
  notice: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  provider: string;
  plan: 'free' | 'pro';
  createdAt: string;
  upgradedAt?: string | null;
}

export interface SecurityInfo {
  ownerPasswordConfigured?: boolean;
  freeCardsLimit?: number;
  rateLimit?: { apiPerMinute: number; liveFetchPerMinute: number; secretAttemptsPerMinute: number };
  serverKeysOnly?: boolean;
}

export interface MetaResponse {
  security?: SecurityInfo;
  categories: Array<{ key: string; label: string; referralRateDisplay: string }>;
  shopifyPlans: Array<{ key: string; label: string; ratePct: number; fixed: number }>;
  shippingModes: Array<{ key: string; label: string; perKgUsd: number; transitDays: string }>;
  liveStores?: Array<{ domain: string; label: string; category: string }>;
  /** The four first-class marketplaces with their headline fee labels. */
  marketplaces?: Array<{ key: MarketplacePlatform; label: string; referralRateDisplay: string; feeSummary: string }>;
  /** Which live data source each marketplace actually has configured right now. */
  marketplaceLive?: Record<string, string>;
  fx: {
    status: ProvenanceStatus;
    source: string;
    updatedAt?: string;
    rates: Record<string, number>;
  };
  dailyQuota?: {
    date: string;
    used: number;
    limit: number;
    remaining: number;
    exhausted: boolean;
  };
  cacheStats?: {
    cachedAsinsCount: number;
    cachedAsins: Array<{ asin: string; provider: string; cachedAt: string }>;
    hits: number;
    savedCredits: number;
    ttlHours: number;
  };
  customShopifyStores?: Array<{
    domain: string;
    label: string;
    productsCount: number;
    addedAt: string;
  }>;
  settings: {
    defaultPlatform: 'amazon' | 'shopify';
    defaultShippingMode: string;
    defaultShopifyPlan: string;
    defaultCurrency: string;
    isQ4Peak: boolean;
    dailyLiveLimitPerUser?: number;
    hasCustomAdminPin?: boolean;
    saas?: {
      lemonSqueezyCheckoutUrl: string;
      /** $39 Pro Plus checkout (optional — falls back to the Pro URL). */
      lemonSqueezyProPlusCheckoutUrl?: string;
      /** $59 Pro Plus Elite checkout (optional — falls back to Pro Plus / Pro). */
      lemonSqueezyEliteCheckoutUrl?: string;
      hasLemonSqueezyWebhook: boolean;
      supabaseUrl: string;
      supabaseAnonKey: string;
      hasGoogleAuth: boolean;
      proPriceMonthly: number;
      freeTopPerCategory: number;
      /** Free-plan saved watchlist cap (Pro/Owner/VIP = unlimited). */
      freeSavedLimit?: number;
    };
    apiKeys: {
      hasRapidApi: boolean;
      hasScraperApi: boolean;
      hasScraperApi2?: boolean;
      hasScraperApi3?: boolean;
      /** Etsy Open API v3 keystring configured (server env or Settings). */
      hasEtsyApi?: boolean;
      etsyApiKey?: string;
      scraperKeyCount?: number;
      hasBrightData: boolean;
      hasRainforest: boolean;
      hasCj: boolean;
      hasKeepa: boolean;
    };
  };
}
