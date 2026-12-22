import React from 'react';
import { BrandBadge, type BrandKind } from './BrandLogos';
import {
  ArrowRight,
  ShoppingBag,
  Store,
  Boxes,
  RefreshCcw,
  Calculator,
  TrendingUp,
  Percent,
  DollarSign,
  Layers,
  Sparkles,
  Flame,
  Crown,
  LayoutGrid,
} from 'lucide-react';
import { EnrichedProduct } from '../types';
import { ProductGridCard } from './ProductGridCard';
import { ProUpgradeBanner } from './ProUpgradeBanner';
import { CategoryStrip } from './CategoryStrip';

// Marketplace tabs (etsy / tiktok / ebay / alibaba) are real tabs in App.tsx — the Quick Tools and the
// hero marketplace badges navigate straight to them, so every one of them must be a valid Target here.
type Tab =
  | 'dashboard'
  | 'amazon'
  | 'shopify'
  | 'etsy'
  | 'tiktok'
  | 'ebay'
  | 'alibaba'
  | 'blackbox'
  | 'stores'
  | 'calculator'
  | 'compare'
  | 'saved'
  | 'settings';

interface DashboardStats {
  avgMarginPct: number;
  profitSampleSize: number;
  monthlyRevenue: number;
  categories: number;
  brands: number;
}

interface Props {
  products: EnrichedProduct[];
  /** Aggregates computed by the server over the FULL catalogue (the grid may only hold page 1). */
  stats?: DashboardStats | null;
  currency: string;
  rates: Record<string, number>;
  isPro: boolean;
  freeLimit: number;
  lockedCount: number;
  totalProducts: number;
  amazonTotal?: number;
  shopifyTotal?: number;
  /** TikTok Shop + eBay live catalogue sizes (first-class marketplaces). */
  tiktokTotal?: number;
  ebayTotal?: number;
  savedItems: EnrichedProduct[];
  compareItems: EnrichedProduct[];
  onNavigate: (tab: Tab) => void;
  onSave: (p: EnrichedProduct) => void;
  /** Instant optimistic bookmark toggle (saved → remove, unsaved → save). */
  onToggleSave?: (p: EnrichedProduct) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
  onCalculateProfit: (p: EnrichedProduct) => void;
  /** SAME handler the Product/Calculator view and the Amazon grid use. */
  onFetchAsinData?: (p: EnrichedProduct) => void;
  /** ids currently fetching real /dp data (drives the spinner on the card). */
  asinFetchingIds?: string[];
  /** per-product failure reasons, shown in amber on the card. */
  asinFetchErrors?: Record<string, string>;
  onUpgrade: () => void;
  onRedeem: () => void;
  /** Category pills (single slim row) — filter the Trending Winning Products below. */
  categoryCounts?: Record<string, number>;
  selectedCategory?: string;
  onSelectCategory?: (key: string) => void;
}

const fmtMoney = (n: number, currency: string) => {
  const abs = Math.abs(n);
  const sign = currency === 'USD' ? '$' : `${currency} `;
  if (abs >= 1_000_000) return `${sign}${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(n / 1_000).toFixed(1)}K`;
  return `${sign}${n.toFixed(0)}`;
};

/** Marketplace chips — official brand logos framed in clean glass badges. */
const MarketplaceIcon: React.FC<{ kind: BrandKind }> = ({ kind }) => (
  <BrandBadge
    kind={kind}
    w={86}
    h={48}
    sizeClass="w-[62px] h-[36px] sm:w-[86px] sm:h-[48px]"
    surface="bg-white"
    rounded="rounded-xl"
    className="ring-1 ring-white/40 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.9)]"
  />
);

export const DashboardView: React.FC<Props> = ({
  products,
  stats,
  currency,
  rates,
  isPro,
  freeLimit,
  lockedCount,
  totalProducts,
  amazonTotal,
  shopifyTotal,
  tiktokTotal,
  ebayTotal,
  savedItems,
  compareItems,
  onNavigate,
  onSave,
  onToggleSave,
  onToggleCompare,
  onCalculateProfit,
  onFetchAsinData,
  asinFetchingIds,
  asinFetchErrors,
  onUpgrade,
  onRedeem,
  categoryCounts,
  selectedCategory = 'all',
  onSelectCategory,
}) => {
  // ---------- live KPIs from the real catalogue ----------
  const total = totalProducts || products.length;
  // Only products with a REAL selling price AND a REAL net profit feed this average —
  // null / zero margins used to drag the whole KPI down to ~1%.
  const margins = products
    .map((p) => {
      const price = p.financials?.inputs?.sellingPrice?.value ?? null;
      const profit = p.financials?.active?.netProfit?.value ?? null;
      if (price === null || price <= 0 || profit === null) return null;
      const m = (profit / price) * 100;
      return Number.isFinite(m) && m > 0 ? m : null;
    })
    .filter((m): m is number => m !== null);
  const localAvgMargin = margins.length ? margins.reduce((a, b) => a + b, 0) / margins.length : 0;
  const localMonthlyRevenue = products.reduce((sum, p) => sum + (p.bsrDemand?.monthlyRevenue?.value ?? 0), 0);
  const localCategories = new Set(
    products.map((p) => p.category || p.financials?.categoryLabel).filter((c): c is string => Boolean(c))
  );
  // The grid can hold just the first page (limit=12), so prefer the server's full-catalogue
  // aggregates — the KPIs are then correct on the very first paint instead of jumping later.
  const avgMargin = stats ? stats.avgMarginPct : localAvgMargin;
  const monthlyRevenue = stats ? stats.monthlyRevenue : localMonthlyRevenue;
  const categories = stats ? { size: stats.categories } : localCategories;
  const marginSampleSize = stats ? stats.profitSampleSize : margins.length;
  const brandCount = stats ? stats.brands : new Set(products.map((p) => p.brand).filter(Boolean)).size;

  const kpis = [
    {
      label: 'Total Products Analyzed',
      value: total.toLocaleString(),
      hint: `${amazonTotal ?? products.filter((p) => p.platform === 'amazon').length} AMZ · ${
        shopifyTotal ?? products.filter((p) => p.platform === 'shopify').length
      } SHP · ${tiktokTotal ?? products.filter((p) => p.platform === 'tiktok').length} TT · ${
        ebayTotal ?? products.filter((p) => p.platform === 'ebay').length
      } EB`,
      Icon: Boxes,
    },
    {
      label: 'Avg Profit Margin',
      value: `${avgMargin.toFixed(1)}%`,
      hint: marginSampleSize
        ? `Across ${marginSampleSize} product${marginSampleSize === 1 ? '' : 's'} with verified profit`
        : 'No verified profit yet',
      Icon: Percent,
    },
    {
      label: 'Potential Monthly Revenue',
      value: fmtMoney(monthlyRevenue, currency),
      hint: 'Sum of estimated monthly revenue',
      Icon: DollarSign,
    },
    {
      label: 'Active Categories',
      value: String(categories.size),
      hint: `${brandCount} brands tracked`,
      Icon: Layers,
    },
  ];

  const quickTools: {
    label: string;
    sub: string;
    Icon?: React.ElementType;
    brand?: BrandKind;
    tab: Tab;
    tone: string;
  }[] = [
    { label: 'Amazon FBA', sub: 'Research', brand: 'amazon', tab: 'amazon' as Tab, tone: 'text-orange-400' },
    { label: 'Shopify Live', sub: 'Products', brand: 'shopify', tab: 'shopify' as Tab, tone: 'text-emerald-400' },
    { label: 'TikTok Shop', sub: 'Viral Picks', brand: 'tiktok', tab: 'tiktok' as Tab, tone: 'text-fuchsia-400' },
    { label: 'eBay Live', sub: 'High Margin', brand: 'ebay', tab: 'ebay' as Tab, tone: 'text-sky-400' },
    { label: 'AliExpress', sub: 'Research', brand: 'aliexpress', tab: 'calculator' as Tab, tone: 'text-rose-400' },
    { label: 'Alibaba', sub: 'Sourcing', brand: 'alibaba', tab: 'alibaba' as Tab, tone: 'text-amber-400' },
    { label: 'Black Box', sub: 'Finder', Icon: Sparkles, tab: 'blackbox' as Tab, tone: 'text-sky-400' },
    { label: 'Profit', sub: 'Calculator', Icon: Calculator, tab: 'calculator' as Tab, tone: 'text-emerald-300' },
  ];

  // ---------- trending winning products (highest winning score first) ----------
  // The slim category pill row filters THIS list, so the owner never has to scroll a wall of cards.
  const trendingPool = selectedCategory === 'all' ? products : products.filter((p) => p.category === selectedCategory);
  const trending = [...trendingPool]
    .filter((p) => p.financials?.inputs?.sellingPrice?.value != null)
    .sort((a, b) => (b.winning?.winningScore ?? 0) - (a.winning?.winningScore ?? 0))
    .slice(0, isPro ? 9 : Math.max(3, Math.min(freeLimit, 6)));

  return (
    <div className="space-y-2.5 sm:space-y-4">
      {/* ==================== HERO ==================== */}
      <section className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-[#08150F] via-[#0C2118] to-[#0B0F14] px-3.5 py-2.5 sm:px-8 sm:py-5">
        {/* emerald wave */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-70"
        >
          <defs>
            <linearGradient id="wave" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.30" />
              <stop offset="60%" stopColor="#10B981" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0,150 C160,60 320,200 480,110 C620,30 720,90 800,40 L800,220 L0,220 Z" fill="url(#wave)" />
          <path d="M0,185 C180,120 340,215 520,150 C650,105 740,140 800,110 L800,220 L0,220 Z" fill="#10B981" fillOpacity="0.07" />
        </svg>

        <div className="relative flex flex-col lg:flex-row lg:items-center gap-6">
          <div className="flex-1 min-w-0">
            <h1 className="text-[18px] sm:text-[26px] font-extrabold tracking-tight text-white leading-tight">
              Welcome to MkEcomResearch <span className="text-emerald-400">Pro</span>
            </h1>
            <p className="mt-1 text-[11px] sm:text-[13px] text-slate-300 max-w-xl leading-snug">
              Discover winning products, analyze profits and find trusted suppliers — all in one powerful platform.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('amazon')}
              className="mt-2 sm:mt-4 inline-flex items-center gap-2 px-3.5 sm:px-5 py-1.5 sm:py-2.5 rounded-xl border border-emerald-400/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-[12px] sm:text-[12.5px] font-extrabold transition-colors"
            >
              Start Research
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Marketplace badges double as real shortcuts. "Alibaba" (and the AliExpress badge, which
              has no module of its own) must always open the Alibaba Wholesale Sourcing module —
              never the Amazon FBA product screen / AI Hunter panel. */}
          <div className="hidden lg:flex flex-wrap items-center gap-4 lg:pr-2 shrink-0" data-hero-marketplaces="true">
            <button type="button" onClick={() => onNavigate('amazon')} data-hero-marketplace="amazon" title="Open Amazon FBA" aria-label="Open Amazon FBA" className="rounded-xl transition-opacity hover:opacity-80">
              <MarketplaceIcon kind="amazon" />
            </button>
            <span className="hidden sm:inline text-slate-600">|</span>
            <button type="button" onClick={() => onNavigate('shopify')} data-hero-marketplace="shopify" title="Open Shopify Live" aria-label="Open Shopify Live" className="rounded-xl transition-opacity hover:opacity-80">
              <MarketplaceIcon kind="shopify" />
            </button>
            <span className="hidden sm:inline text-slate-600">|</span>
            <button type="button" onClick={() => onNavigate('tiktok')} data-hero-marketplace="tiktok" title="Open TikTok Shop" aria-label="Open TikTok Shop" className="rounded-xl transition-opacity hover:opacity-80">
              <MarketplaceIcon kind="tiktok" />
            </button>
            <span className="hidden sm:inline text-slate-600">|</span>
            <button type="button" onClick={() => onNavigate('ebay')} data-hero-marketplace="ebay" title="Open eBay Live" aria-label="Open eBay Live" className="rounded-xl transition-opacity hover:opacity-80">
              <MarketplaceIcon kind="ebay" />
            </button>
            <span className="hidden sm:inline text-slate-600">|</span>
            <button type="button" onClick={() => onNavigate('alibaba')} data-hero-marketplace="aliexpress" title="Open Alibaba wholesale sourcing" aria-label="Open Alibaba wholesale sourcing" className="rounded-xl transition-opacity hover:opacity-80">
              <MarketplaceIcon kind="aliexpress" />
            </button>
            <span className="hidden sm:inline text-slate-600">|</span>
            <button type="button" onClick={() => onNavigate('alibaba')} data-hero-marketplace="alibaba" title="Open Alibaba Wholesale Sourcing &amp; Suppliers" aria-label="Open Alibaba Wholesale Sourcing and Suppliers" className="rounded-xl transition-opacity hover:opacity-80">
              <MarketplaceIcon kind="alibaba" />
            </button>
          </div>
        </div>
      </section>

      {/* ==================== KPI CARDS ==================== */}
      {/* 2x2 on phones — same compact card language as the laptop layout */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 sm:gap-3.5">
        {kpis.map(({ label, value, hint, Icon }) => (
          <div key={label} data-kpi-card="true" className="rounded-2xl border border-[#1E293B] bg-[#131A22] p-2 sm:p-3.5 min-w-0">
            <div className="flex items-start gap-2 sm:gap-3">
              <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-400 leading-tight">{label}</div>
                <div className="mt-0.5 sm:mt-1 text-[17px] sm:text-[22px] font-extrabold text-white leading-none tabular-nums truncate">{value}</div>
                <div
                  className="mt-0.5 sm:mt-1 text-[9px] sm:text-[10px] text-slate-500 truncate"
                  title={label === 'Total Products Analyzed' ? 'Amazon · Shopify · TikTok Shop · eBay' : hint}
                >
                  {hint}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ==================== QUICK TOOLS ==================== */}
      <section>
        <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2.5">
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-white">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Quick Tools
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('blackbox')}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-400 hover:text-emerald-300"
          >
            View All Tools <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-2.5">
          {quickTools.map(({ label, sub, Icon, brand, tab, tone }) => (
            <button
              key={`${label}-${sub}`}
              type="button"
              onClick={() => onNavigate(tab)}
              className="flex items-center gap-1.5 sm:gap-2.5 rounded-xl border border-[#1E293B] bg-[#131A22] hover:border-[#2A3A4D] hover:bg-[#182430] px-2 py-1.5 sm:px-3 sm:py-3 text-left transition-colors"
            >
              {brand ? (
                <BrandBadge kind={brand} w={46} h={28} rounded="rounded-md" />
              ) : Icon ? (
                <Icon className={`w-[18px] h-[18px] shrink-0 ${tone}`} />
              ) : null}
              <span className="min-w-0">
                <span className="block text-[11px] sm:text-[11.5px] font-bold text-white leading-tight truncate">{label}</span>
                <span className="hidden sm:block text-[10px] text-slate-500 leading-tight truncate">{sub}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* ==================== SINGLE SLIM CATEGORY PILL ROW ====================
          The old duplicate "Browse by Category" marketplace cards (Amazon FBA / Shopify / TikTok /
          eBay) lived here and pushed Trending Winning Products below the fold. Marketplace switching
          now happens only in Quick Tools + the tab nav, so this is one 36px pill row instead of a
          190px card grid. */}
      {onSelectCategory && (
        <CategoryStrip
          selected={selectedCategory}
          counts={categoryCounts || {}}
          totalCount={total}
          onSelect={onSelectCategory}
          label="Browse"
        />
      )}

      {/* ==================== TRENDING WINNING PRODUCTS ==================== */}
      <section>
        <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2.5">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-white">
              <Flame className="w-4 h-4 text-orange-400" />
              Trending Winning Products
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Handpicked products with high demand and profit potential.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('amazon')}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-400 hover:text-emerald-300 shrink-0"
          >
            View All <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trending.map((p) => (
            <ProductGridCard
              key={p.id}
              product={p}
              currency={currency}
              rates={rates}
              isSaved={savedItems.some((s) => s.id === p.id)}
              isCompared={compareItems.some((c) => c.id === p.id)}
              onSave={onSave}
              onToggleSave={onToggleSave}
              onToggleCompare={onToggleCompare}
              onCalculateProfit={onCalculateProfit}
              onOpenDetail={onCalculateProfit}
              onFetchAsinData={onFetchAsinData}
              asinFetching={(asinFetchingIds || []).includes(p.id)}
              fetchError={(asinFetchErrors || {})[p.id] || null}
            />
          ))}
        </div>

        {!isPro && (
          <div className="mt-4">
            <ProUpgradeBanner
              freeLimit={freeLimit}
              totalLocked={(() => {
                const n = Math.max(total, 0);
                return n > 20 ? Math.floor(n / 10) * 10 : n || 340;
              })()}
              onUpgrade={onUpgrade}
              onRedeem={onRedeem}
            />
          </div>
        )}

        {!isPro && lockedCount > 0 && (
          <p className="mt-2 text-center text-[11px] text-slate-500 inline-flex items-center justify-center gap-1 w-full">
            <Crown className="w-3 h-3 text-amber-400" />
            {lockedCount.toLocaleString()} more verified products are locked on the Free plan.
          </p>
        )}
      </section>
    </div>
  );
};
