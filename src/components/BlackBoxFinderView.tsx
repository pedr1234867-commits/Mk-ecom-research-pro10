import React, { useState, useMemo } from 'react';
import {
  Search,
  SlidersHorizontal,
  Award,
  Gauge,
  Star,
  Bookmark,
  BookmarkCheck,
  GitCompare,
  Calculator,
  Factory,
  Package,
  RotateCcw,
  Sparkles,
  LayoutGrid,
  Table2,
  ShoppingBag,
  Store,
  Music2,
  Tag,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
} from 'lucide-react';
import { EnrichedProduct, MetaResponse } from '../types';
import { formatMoney, formatCompactMoney } from '../utils/format';
import { XraySummaryBar } from './XraySummaryBar';
import { ProductTableView } from './ProductTableView';

interface Props {
  allProducts: EnrichedProduct[];
  meta: MetaResponse;
  currency: string;
  rates: Record<string, number>;
  onInspect: (p: EnrichedProduct) => void;
  onSave: (p: EnrichedProduct) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
}

interface FilterCriteria {
  platform: 'all' | 'amazon' | 'shopify' | 'tiktok' | 'ebay';
  category: string;
  minPrice: string;
  maxPrice: string;
  minScore: string;
  maxReviews: string;
  minMonthlyRev: string;
  keyword: string;
}

const DEFAULT_CRITERIA: FilterCriteria = {
  platform: 'all',
  category: 'all',
  minPrice: '',
  maxPrice: '',
  minScore: '70',
  maxReviews: '',
  minMonthlyRev: '',
  keyword: '',
};

function cleanAlibabaKw(title: string) {
  return (title || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 5)
    .join(' ');
}

export const BlackBoxFinderView: React.FC<Props> = ({
  allProducts,
  meta,
  currency,
  rates,
  onInspect,
  onSave,
  onToggleCompare,
}) => {
  // Draft inputs edited by user; applied when clicking "Find Winning Products" (or preset)
  const [draft, setDraft] = useState<FilterCriteria>(DEFAULT_CRITERIA);
  const [applied, setApplied] = useState<FilterCriteria>(DEFAULT_CRITERIA);
  const [sortBy, setSortBy] = useState<
    'winning_score' | 'monthly_rev' | 'lowest_reviews' | 'lowest_saturation' | 'price_asc' | 'price_desc'
  >('winning_score');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [visibleCount, setVisibleCount] = useState<number>(24);
  const [hasSearched, setHasSearched] = useState<boolean>(true);

  const amazonCount = useMemo(() => allProducts.filter((p) => p.platform === 'amazon').length, [allProducts]);
  const shopifyCount = useMemo(() => allProducts.filter((p) => p.platform === 'shopify').length, [allProducts]);
  const tiktokCount = useMemo(() => allProducts.filter((p) => p.platform === 'tiktok').length, [allProducts]);
  const ebayCount = useMemo(() => allProducts.filter((p) => p.platform === 'ebay').length, [allProducts]);

  const applyCriteria = (next: FilterCriteria) => {
    setDraft(next);
    setApplied(next);
    setVisibleCount(24);
    setHasSearched(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setApplied({ ...draft });
    setVisibleCount(24);
    setHasSearched(true);
  };

  const handleReset = () => {
    const empty: FilterCriteria = {
      platform: 'all',
      category: 'all',
      minPrice: '',
      maxPrice: '',
      minScore: '',
      maxReviews: '',
      minMonthlyRev: '',
      keyword: '',
    };
    applyCriteria(empty);
  };

  const results = useMemo(() => {
    const minP = applied.minPrice.trim() !== '' ? Number(applied.minPrice) : null;
    const maxP = applied.maxPrice.trim() !== '' ? Number(applied.maxPrice) : null;
    const minS = applied.minScore.trim() !== '' ? Number(applied.minScore) : null;
    const maxR = applied.maxReviews.trim() !== '' ? Number(applied.maxReviews) : null;
    const minRev = applied.minMonthlyRev.trim() !== '' ? Number(applied.minMonthlyRev) : null;
    const kw = applied.keyword.trim().toLowerCase();

    return allProducts
      .filter((p) => {
        if (applied.platform !== 'all' && p.platform !== applied.platform) return false;
        if (applied.category !== 'all' && p.category !== applied.category) return false;

        const price = p.financials.inputs.sellingPrice.value;
        if (minP !== null && Number.isFinite(minP) && (price === null || price < minP)) return false;
        if (maxP !== null && Number.isFinite(maxP) && (price === null || price > maxP)) return false;

        const score = p.winning?.winningScore ?? 0;
        if (minS !== null && Number.isFinite(minS) && score < minS) return false;

        if (maxR !== null && Number.isFinite(maxR)) {
          const revCount = p.ratingsTotal ?? 0;
          if (revCount > maxR) return false;
        }

        if (minRev !== null && Number.isFinite(minRev) && minRev > 0) {
          const monthlyRev = p.bsrDemand?.monthlyRevenue.value;
          if (monthlyRev === null || monthlyRev === undefined || monthlyRev < minRev) return false;
        }

        if (kw) {
          const hay = `${p.title} ${p.brand || ''} ${p.asin || ''} ${p.financials.categoryLabel} ${(p.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'winning_score') {
          return (b.winning?.winningScore ?? 0) - (a.winning?.winningScore ?? 0);
        }
        if (sortBy === 'monthly_rev') {
          return (b.bsrDemand?.monthlyRevenue.value ?? -1) - (a.bsrDemand?.monthlyRevenue.value ?? -1);
        }
        if (sortBy === 'lowest_reviews') {
          const ar = a.ratingsTotal ?? 9999999;
          const br = b.ratingsTotal ?? 9999999;
          return ar - br;
        }
        if (sortBy === 'lowest_saturation') {
          return (a.winning?.saturation?.score ?? 50) - (b.winning?.saturation?.score ?? 50);
        }
        if (sortBy === 'price_asc') {
          return (a.financials.inputs.sellingPrice.value ?? 999999) - (b.financials.inputs.sellingPrice.value ?? 999999);
        }
        if (sortBy === 'price_desc') {
          return (b.financials.inputs.sellingPrice.value ?? -1) - (a.financials.inputs.sellingPrice.value ?? -1);
        }
        return 0;
      });
  }, [allProducts, applied, sortBy]);

  const displayed = results.slice(0, visibleCount);

  return (
    <div className="space-y-4 pb-8 min-w-0 max-w-full">
      {/* Header + advanced product-finder filter engine */}
      <div
        className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-4 space-y-4 shadow-sm"
      >
        {/* Top Title + Platform Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-emerald-400 flex items-center justify-center shrink-0 shadow-md shadow-sky-500/20">
              <SlidersHorizontal className="w-4 h-4 text-slate-950" strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-white">Black Box Finder</h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/35">
                  Amazon + Shopify + TikTok + eBay Database
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Filter {allProducts.length} real products by price, Winning Score, review count &amp; monthly revenue.
              </p>
            </div>
          </div>

          {/* 5. Platform Toggle (All / Amazon / Shopify) */}
          <div className="inline-flex items-center rounded-xl bg-slate-950 border border-slate-800 p-1 gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => applyCriteria({ ...draft, platform: 'all', minScore: '' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.platform === 'all'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All ({allProducts.length})
            </button>
            <button
              type="button"
              onClick={() => applyCriteria({ ...draft, platform: 'amazon', minScore: '' })}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.platform === 'amazon'
                  ? 'bg-orange-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Amazon ({amazonCount})
            </button>
            <button
              type="button"
              onClick={() => applyCriteria({ ...draft, platform: 'shopify', minScore: '' })}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.platform === 'shopify'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Shopify ({shopifyCount})
            </button>
            <button
              type="button"
              onClick={() => applyCriteria({ ...draft, platform: 'tiktok', minScore: '' })}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.platform === 'tiktok'
                  ? 'bg-fuchsia-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              TikTok ({tiktokCount})
            </button>
            <button
              type="button"
              onClick={() => applyCriteria({ ...draft, platform: 'ebay', minScore: '' })}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                draft.platform === 'ebay'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              eBay ({ebayCount})
            </button>
          </div>
        </div>

        {/* 1-Click Winning Strategy Presets */}
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
            <Sparkles className="w-3 h-3 text-amber-400" /> Quick Presets:
          </span>
          <button
            type="button"
            onClick={() =>
              applyCriteria({
                platform: 'all',
                category: 'all',
                minPrice: '15',
                maxPrice: '60',
                minScore: '70',
                maxReviews: '1500',
                minMonthlyRev: '',
                keyword: '',
              })
            }
            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-emerald-500/15 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-emerald-200 font-semibold transition-colors"
          >
            Low Competition Winners ($15–$60 · 70+)
          </button>
          <button
            type="button"
            onClick={() =>
              applyCriteria({
                platform: 'amazon',
                category: 'all',
                minPrice: '15',
                maxPrice: '150',
                minScore: '75',
                maxReviews: '',
                minMonthlyRev: '5000',
                keyword: '',
              })
            }
            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-orange-500/15 border border-slate-800 hover:border-orange-500/40 text-slate-300 hover:text-orange-200 font-semibold transition-colors"
          >
            Amazon $5k+/Mo Bestsellers (75+)
          </button>
          <button
            type="button"
            onClick={() =>
              applyCriteria({
                platform: 'shopify',
                category: 'all',
                minPrice: '20',
                maxPrice: '85',
                minScore: '65',
                maxReviews: '',
                minMonthlyRev: '',
                keyword: '',
              })
            }
            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-sky-500/15 border border-slate-800 hover:border-sky-500/40 text-slate-300 hover:text-sky-200 font-semibold transition-colors"
          >
            High-Margin Shopify DTC ($20–$85)
          </button>
        </div>

        {/* Clean Responsive Filter Grid (Inputs 1–5) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {/* 1. Price Range (Min & Max $) */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-300">1. Price Range (USD $)</label>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <span className="absolute left-2.5 top-2 text-slate-500">$</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={draft.minPrice}
                  onChange={(e) => setDraft((d) => ({ ...d, minPrice: e.target.value }))}
                  placeholder="Min (e.g. 15)"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/90 pl-6 pr-2 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="relative">
                <span className="absolute left-2.5 top-2 text-slate-500">$</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={draft.maxPrice}
                  onChange={(e) => setDraft((d) => ({ ...d, maxPrice: e.target.value }))}
                  placeholder="Max (e.g. 60)"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/90 pl-6 pr-2 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          {/* 2. Minimum Winning Score */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-300">2. Minimum Winning Score (1–100)</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                max="100"
                value={draft.minScore}
                onChange={(e) => setDraft((d) => ({ ...d, minScore: e.target.value }))}
                placeholder="e.g. 70"
                className="w-20 rounded-lg bg-slate-900 border border-slate-700/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-1 flex-wrap">
                {['60', '70', '80'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, minScore: val }))}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                      draft.minScore === val
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {val}+
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Max Reviews (Low Competition) */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-300">3. Max Reviews (Low Competition)</label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                value={draft.maxReviews}
                onChange={(e) => setDraft((d) => ({ ...d, maxReviews: e.target.value }))}
                placeholder="e.g. 1000"
                className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-700/90 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <div className="flex items-center gap-1 shrink-0">
                {[
                  { val: '500', label: '<500' },
                  { val: '2000', label: '<2k' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, maxReviews: opt.val }))}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors ${
                      draft.maxReviews === opt.val
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/45'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Minimum Monthly Revenue ($) */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-300">4. Minimum Monthly Revenue ($)</label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <span className="absolute left-2.5 top-2 text-slate-500">$</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={draft.minMonthlyRev}
                  onChange={(e) => setDraft((d) => ({ ...d, minMonthlyRev: e.target.value }))}
                  placeholder="e.g. 5000"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700/90 pl-6 pr-2 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {[
                  { val: '3000', label: '$3k+' },
                  { val: '10000', label: '$10k+' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, minMonthlyRev: opt.val }))}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors ${
                      draft.minMonthlyRev === opt.val
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. Category Dropdown */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-300">5. Product Category</label>
            <select
              value={draft.category}
              onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
              className="w-full rounded-lg bg-slate-900 border border-slate-700/90 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Categories</option>
              {meta.categories.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          {/* Optional Keyword Filter */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-300">Keyword / Brand (Optional)</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={draft.keyword}
                onChange={(e) => setDraft((d) => ({ ...d, keyword: e.target.value }))}
                placeholder="e.g. kitchen, serum, pet, charger..."
                className="w-full rounded-lg bg-slate-900 border border-slate-700/90 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </div>

        {/* 6. Primary Action Row: "Find Winning Products" + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button" onClick={(e) => handleSubmit(e as any)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-slate-950 text-xs sm:text-sm font-extrabold shadow-lg shadow-emerald-500/15 transition-all"
            >
              <Search className="w-4 h-4" strokeWidth={2.5} />
              Find Winning Products
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Filters
            </button>
          </div>

          <div className="text-xs text-slate-400">
            Matched <strong className="text-emerald-300 font-extrabold">{results.length}</strong> winning{' '}
            {results.length === 1 ? 'product' : 'products'}
          </div>
        </div>
      </div>

      {/* Xray Market Summary KPIs for Filtered Black Box Niche */}
      {hasSearched && results.length > 0 && (
        <XraySummaryBar products={results} currency={currency} rates={rates} />
      )}

      {/* Results Toolbar: Sort + Responsive Grid / Xray Table Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-0.5">
        <div className="text-slate-400">
          Showing <strong className="text-white">{displayed.length}</strong> of{' '}
          <strong className="text-white">{results.length}</strong> matching products
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="winning_score">Sort: Highest Winning Score</option>
            <option value="monthly_rev">Sort: Highest Monthly Revenue</option>
            <option value="lowest_reviews">Sort: Fewest Reviews (Low Comp)</option>
            <option value="lowest_saturation">Sort: Lowest Saturation (Green)</option>
            <option value="price_asc">Sort: Price Low → High</option>
            <option value="price_desc">Sort: Price High → Low</option>
          </select>

          <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                viewMode === 'grid' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                viewMode === 'table' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Table
            </button>
          </div>
        </div>
      </div>

      {/* Results Area */}
      {results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-3">
          <p className="text-sm font-bold text-slate-200">No products matched those exact Black Box criteria</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Try lowering Minimum Monthly Revenue or Minimum Winning Score, or click Clear Filters to see all {allProducts.length} real products.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Show All Products
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <ProductTableView
          products={displayed}
          currency={currency}
          rates={rates}
          onInspect={onInspect}
          onSave={onSave}
          onToggleCompare={onToggleCompare}
        />
      ) : (
        /* Clean Responsive Grid (1 col Mobile -> 2 col Split-Screen/Tablet -> 3 col Wide Desktop — ZERO Cutoff!) */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 min-w-0">
          {displayed.map((p) => {
            const f = p.financials;
            const bsr = p.bsrDemand;
            const win = p.winning;
            const sat = win?.saturation;
            const isAmazon = p.platform === 'amazon';
            const feeVal = isAmazon ? f.amazon.fbaFulfillmentFee?.value : f.shopify.outboundShipping?.value;
            const alibabaUrl = `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(cleanAlibabaKw(p.title))}`;

            const scoreBadge =
              win?.scoreTone === 'emerald'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : win?.scoreTone === 'sky'
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                : win?.scoreTone === 'amber'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

            const satBadge =
              sat?.color === 'emerald'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : sat?.color === 'amber'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                : 'bg-rose-500/15 text-rose-300 border-rose-500/35';

            const GatingIcon =
              p.authenticity.level === 'LOW'
                ? ShieldCheck
                : p.authenticity.level === 'MODERATE'
                ? ShieldQuestion
                : ShieldAlert;

            const gatingClass =
              p.authenticity.level === 'LOW'
                ? 'text-emerald-300'
                : p.authenticity.level === 'MODERATE'
                ? 'text-amber-300'
                : 'text-rose-300';

            return (
              <div
                key={p.id}
                className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 hover:border-sky-500/40 flex flex-col justify-between transition-all shadow-sm"
              >
                <div className="p-3.5 space-y-3 min-w-0">
                  {/* Top Row: Thumbnail + Wrappable Badges & Title */}
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onInspect(p)}
                      className="relative w-18 h-18 sm:w-20 sm:h-20 rounded-xl bg-white border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center"
                    >
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          loading="lazy"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <Package className="w-6 h-6 text-slate-500" />
                      )}
                      <span
                        className={`absolute top-1 left-1 text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                          isAmazon ? 'bg-orange-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
                        }`}
                      >
                        {isAmazon ? 'AMZ' : 'SHP'}
                      </span>
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1 flex-wrap">
                        {win && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${scoreBadge}`}
                          >
                            <Award className="w-3 h-3 shrink-0" />
                            {win.winningScore}/100
                          </span>
                        )}
                        {sat && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${satBadge}`}
                          >
                            <Gauge className="w-2.5 h-2.5 shrink-0" />
                            {sat.level === 'LOW' ? 'Low Comp' : sat.level === 'MEDIUM' ? 'Medium' : 'Saturated'}
                          </span>
                        )}
                      </div>

                      <h3
                        onClick={() => onInspect(p)}
                        className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-2 break-words cursor-pointer hover:text-emerald-300"
                        title={p.title}
                      >
                        {p.title}
                      </h3>

                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400">
                        <span className="truncate max-w-[120px] font-medium text-slate-300">
                          {p.brand || 'Unbranded'}
                        </span>
                        <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${gatingClass}`}>
                          <GatingIcon className="w-3 h-3 shrink-0" />
                          {p.authenticity.level === 'LOW' ? 'Ungated' : p.authenticity.level}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clean 2x2 Key Metrics Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs min-w-0">
                    <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2 min-w-0">
                      <div className="text-[10px] text-slate-500">Price / {isAmazon ? 'FBA' : 'Ship'}</div>
                      <div className="font-extrabold text-white truncate mt-0.5">
                        {formatMoney(f.inputs.sellingPrice.value, currency, rates)}
                        {feeVal !== null && feeVal !== undefined && (
                          <span className="text-[10px] font-semibold text-amber-300 ml-1">
                            ({formatMoney(feeVal, currency, rates)})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2 min-w-0">
                      <div className="text-[10px] text-slate-500">Est. Rev / Mo</div>
                      <div className="font-extrabold text-sky-300 truncate mt-0.5">
                        {bsr?.monthlyRevenue.value
                          ? formatCompactMoney(bsr.monthlyRevenue.value, currency, rates)
                          : 'Via Xray'}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2 min-w-0">
                      <div className="text-[10px] text-slate-500">Reviews &amp; Rating</div>
                      <div className="font-bold text-slate-200 truncate mt-0.5 flex items-center gap-1">
                        {p.rating ? (
                          <>
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                            <span>{p.rating.toFixed(1)}</span>
                            <span className="text-[10px] text-slate-400 font-normal truncate">
                              ({(p.ratingsTotal ?? 0).toLocaleString()})
                            </span>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">DTC Store</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2 min-w-0">
                      <div className="text-[10px] text-slate-500">Unit Profit</div>
                      <div className="font-extrabold truncate mt-0.5">
                        {f.active.netProfit.value !== null ? (
                          <span className={f.active.netProfit.value > 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            {formatMoney(f.active.netProfit.value, currency, rates)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onInspect(p)}
                            className="text-[11px] text-sky-400 hover:text-sky-300 font-semibold underline decoration-dotted"
                          >
                            + Add Cost
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-3.5 py-2.5 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={alibabaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-amber-300"
                    >
                      <Factory className="w-3 h-3" />
                      Alibaba
                    </a>
                    <button
                      type="button"
                      onClick={() => onSave(p)}
                      className={`p-1.5 rounded-lg border ${
                        p.isSaved
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                      title="Save to Watchlist"
                    >
                      {p.isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(p)}
                      className={`p-1.5 rounded-lg border ${
                        p.isCompared
                          ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                          : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                      title="Compare"
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspect(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold transition-colors"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    Analyze
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Load More Pagination */}
      {displayed.length < results.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((v) => v + 24)}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white transition-colors"
          >
            Load More Winning Products ({results.length - displayed.length} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
