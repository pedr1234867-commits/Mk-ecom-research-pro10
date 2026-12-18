import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Loader2,
  TrendingUp,
  Calculator,
  Truck,
  Star,
  Flame,
  X,
  RefreshCw,
  Info,
  CheckCircle2,
  ExternalLink,
  Download,
  ChevronDown,
  Sparkles,
  ArrowUpRight,
  Package,
  Boxes,
} from 'lucide-react';
import { ProvenanceBadge } from './ProvenanceBadge';
import { formatMoney } from '../utils/format';
import { calculateEtsyProfit, ETSY_FEES } from '../utils/etsyFees';

/* ------------------------------------------------------------------------------------------
 * ETSY RESEARCH — additive module. Dark (#0B0F0E) + emerald (#10B981). No notification pills.
 * Every number on screen is either real (Etsy API / live page) or an explicitly labelled estimate
 * with its formula one hover away. When no live source is configured the module says so — it never
 * renders a hardcoded dummy array.
 * ---------------------------------------------------------------------------------------- */

type Confidence = 'verified-api' | 'live-velocity';

interface EtsyMetric {
  value: number | null;
  status: 'verified' | 'estimated' | 'missing';
  source: string;
}

export interface EtsyListing {
  id: string;
  listingId: number | null;
  title: string;
  shopName: string | null;
  shopUrl?: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  currency?: string;
  reviews: number | null;
  favorites: number | null;
  shopSales?: number | null;
  starSeller?: boolean;
  listingAgeDays: number | null;
  productType: string;
  isDigital: boolean;
  tags?: string[];
  estimate: {
    monthlyUnits: EtsyMetric;
    monthlyRevenue: EtsyMetric;
    competition: { level: string; score: number | null; activeListings: number | null; source: string };
    momentum7d: number;
    momentum30d: number;
    formula: string;
  };
  profit?: any;
  confidence: Confidence;
  confidenceLabel: string;
}

const PRODUCT_TYPES: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'All Products' },
  { key: 'digital_downloads', label: 'Digital Downloads' },
  { key: 'pod', label: 'Print-on-Demand' },
  { key: 'handmade', label: 'Handmade Crafts' },
  { key: 'vintage', label: 'Vintage' },
  { key: 'jewelry', label: 'Jewelry' },
  { key: 'home_living', label: 'Home & Living' },
];

const SORTS: Array<{ key: string; label: string }> = [
  { key: 'sales', label: 'Est. Monthly Sales' },
  { key: 'revenue', label: 'Est. Monthly Revenue' },
  { key: 'reviews', label: 'Review Count' },
  { key: 'favorites', label: 'Favorites' },
  { key: 'price_low', label: 'Price: Low → High' },
  { key: 'price_high', label: 'Price: High → Low' },
  { key: 'momentum', label: '7-Day Momentum' },
  { key: 'competition', label: 'Lowest Competition' },
];

const NUM = (v: string) => (String(v).trim() === '' ? null : Number(v));

const ConfidenceBadge: React.FC<{ kind: Confidence; compact?: boolean }> = ({ kind, compact = false }) => (
  <span
    title={kind === 'verified-api' ? 'Verified Etsy API — official Etsy Open API v3 data' : 'Live Market Velocity — real public Etsy page data'}
    className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide whitespace-nowrap ${
      kind === 'verified-api'
        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
        : 'border-sky-500/40 bg-sky-500/12 text-sky-300'
    }`}
  >
    <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
    {compact ? (kind === 'verified-api' ? 'Verified API' : 'Live Velocity') : kind === 'verified-api' ? 'Verified Etsy API' : 'Live Market Velocity'}
  </span>
);

const CompetitionChip: React.FC<{ level: string; score?: number | null; source?: string }> = ({ level, score, source }) => {
  const cfg =
    level === 'low'
      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
      : level === 'medium'
      ? 'border-amber-500/40 bg-amber-500/12 text-amber-300'
      : level === 'high'
      ? 'border-rose-500/40 bg-rose-500/12 text-rose-300'
      : 'border-[#1E2B27] bg-[#0F1614] text-slate-400';
  return (
    <span
      title={source || 'Niche competition score from active competing listings vs demand'}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold capitalize ${cfg}`}
    >
      {level === 'unknown' ? '—' : level} {score != null ? `· ${score}` : ''}
    </span>
  );
};

const MomentumBar: React.FC<{ value: number; label: string; tone?: 'emerald' | 'sky' }> = ({ value, label, tone = 'emerald' }) => (
  <div className="flex items-center gap-2">
    <span className="text-[10px] text-slate-500 w-7 shrink-0">{label}</span>
    <div className="h-1.5 flex-1 rounded-full bg-[#0F1614] overflow-hidden">
      <div
        className={`h-full rounded-full ${tone === 'emerald' ? 'bg-emerald-500' : 'bg-sky-500'}`}
        style={{ width: `${Math.max(3, Math.min(100, value))}%` }}
      />
    </div>
    <span className="text-[10px] font-semibold text-slate-400 w-6 text-right">{value}</span>
  </div>
);

/* ------------------------------ CALCULATE PROFIT DRAWER ------------------------------ */
const ProfitDrawer: React.FC<{
  listing: EtsyListing;
  onClose: () => void;
  currency: string;
  rates: Record<string, number>;
}> = ({ listing, onClose, currency, rates }) => {
  const isDigital = Boolean(listing.isDigital);
  const [price, setPrice] = useState<number>(listing.price ?? 19.99);
  const [productionCost, setProductionCost] = useState<number>(
    isDigital ? 0 : Number(((listing.price ?? 19.99) * 0.3).toFixed(2))
  );
  const [shippingCost, setShippingCost] = useState<number>(isDigital ? 0 : 4.5);
  const [offsite, setOffsite] = useState<0 | 0.12 | 0.15>(0);
  const [monthlyUnits, setMonthlyUnits] = useState<number>(listing.estimate?.monthlyUnits?.value ?? 0);

  const result = useMemo(
    () =>
      calculateEtsyProfit({
        price,
        productionCost,
        shippingCost,
        isDigital,
        offsiteAdsRate: offsite,
        monthlyUnits: monthlyUnits || null,
      }),
    [price, productionCost, shippingCost, isDigital, offsite, monthlyUnits]
  );

  const money = (v: number | null | undefined) => formatMoney(v ?? null, currency, rates);
  const rows: Array<{ label: string; metric: EtsyMetric | undefined; negative?: boolean }> = [
    { label: 'Sale price', metric: result.revenue },
    { label: `Listing fee ($${ETSY_FEES.listingFeeUsd.toFixed(2)}/item)`, metric: result.listingFee, negative: true },
    { label: 'Transaction fee (6.5%)', metric: result.transactionFee, negative: true },
    { label: 'Payment processing (3% + $0.25)', metric: result.paymentFee, negative: true },
    { label: `Offsite Ads ${offsite ? `${Math.round(offsite * 100)}%` : '(off)'}`, metric: result.offsiteAdsFee, negative: true },
    ...(isDigital
      ? []
      : [
          { label: 'Unit / production cost', metric: { value: productionCost, status: 'estimated' as const, source: 'Your input' }, negative: true },
          { label: 'Shipping cost', metric: { value: shippingCost, status: 'estimated' as const, source: 'Your input' }, negative: true },
        ]),
    { label: '= Total Etsy fees', metric: result.totalFees, negative: true },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={onClose}>
      <div
        data-etsy-profit-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#1E2B27] bg-[#0B0F0E] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Calculate Etsy Profit</h3>
              {isDigital && (
                <span className="rounded-md border border-sky-500/35 bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                  Digital · shipping $0.00
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{listing.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close profit calculator" className="p-1 rounded text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2.5 rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3">
            <label className="block text-[11px] text-slate-400">
              Sale price ($)
              <input
                type="number"
                step="0.01"
                min="0"
                data-etsy-input="price"
                value={price}
                onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg bg-[#0B0F0E] border border-[#1E2B27] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block text-[11px] text-slate-400">
              Unit / production cost ($)
              <input
                type="number"
                step="0.01"
                min="0"
                data-etsy-input="production"
                value={productionCost}
                disabled={isDigital}
                onChange={(e) => setProductionCost(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg bg-[#0B0F0E] border border-[#1E2B27] px-2.5 py-2 text-xs text-white disabled:opacity-50 focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block text-[11px] text-slate-400">
              Shipping cost ($) {isDigital && <span className="text-sky-300">— auto $0.00 for digital</span>}
              <input
                type="number"
                step="0.01"
                min="0"
                data-etsy-input="shipping"
                value={shippingCost}
                disabled={isDigital}
                onChange={(e) => setShippingCost(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg bg-[#0B0F0E] border border-[#1E2B27] px-2.5 py-2 text-xs text-white disabled:opacity-50 focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block text-[11px] text-slate-400">
              Estimated monthly units
              <input
                type="number"
                min="0"
                data-etsy-input="units"
                value={monthlyUnits}
                onChange={(e) => setMonthlyUnits(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg bg-[#0B0F0E] border border-[#1E2B27] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <div>
              <span className="block text-[11px] text-slate-400 mb-1">Offsite Ads fee</span>
              <div className="flex gap-1.5">
                {[
                  { label: 'Off', value: 0 as const },
                  { label: '12% (&lt;$10k/yr)', value: 0.12 as const },
                  { label: '15% (&gt;$10k/yr)', value: 0.15 as const },
                ].map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setOffsite(opt.value)}
                    className={`flex-1 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition-colors ${
                      offsite === opt.value
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-[#1E2B27] bg-[#0B0F0E] text-slate-400 hover:text-slate-200'
                    }`}
                    dangerouslySetInnerHTML={{ __html: opt.label }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3 space-y-1.5">
            {rows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-slate-300">{row.label}</span>
                <span className={`font-mono ${row.negative ? 'text-slate-300' : 'text-white font-semibold'}`}>
                  {row.negative ? '−' : ''}
                  {money(row.metric?.value ?? null)}
                </span>
              </div>
            ))}
            <div className="pt-2 mt-1 border-t border-[#1E2B27] grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#0B0F0E] border border-emerald-500/25 p-2">
                <div className="text-[10px] text-slate-400">Net Profit / Unit</div>
                <div data-etsy-net-profit="true" className={`text-base font-bold ${(result.netProfit.value ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {money(result.netProfit.value)}
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0F0E] border border-[#1E2B27] p-2">
                <div className="text-[10px] text-slate-400">Net Margin</div>
                <div data-etsy-margin="true" className="text-base font-bold text-white">
                  {result.marginPct.value != null ? `${result.marginPct.value}%` : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0F0E] border border-[#1E2B27] p-2">
                <div className="text-[10px] text-slate-400">ROI</div>
                <div
                  data-etsy-roi="true"
                  title={result.roiPct.value == null && (result.netProfit.value ?? 0) > 0 ? 'No production/shipping cost (digital download) — ROI is unlimited' : 'Net Profit ÷ Cost × 100'}
                  className="text-base font-bold text-white"
                >
                  {result.roiPct.value != null
                    ? `${result.roiPct.value}%`
                    : (result.netProfit.value ?? 0) > 0
                    ? '∞'
                    : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#0B0F0E] border border-[#1E2B27] p-2">
                <div className="text-[10px] text-slate-400">Est. Monthly Net</div>
                <div data-etsy-monthly-net="true" className="text-base font-bold text-emerald-400">
                  {money(result.monthlyNetProfit.value)}
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-500 pt-1">
              Etsy fees: listing $0.20 · transaction 6.5% · payments 3% + $0.25 · offsite ads optional.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------- VIEW SUPPLIERS DRAWER -------------------------------- */
const SuppliersDrawer: React.FC<{ listing: EtsyListing; onClose: () => void }> = ({ listing, onClose }) => {
  const [state, setState] = useState<{ loading: boolean; error?: string | null; data?: any }>({ loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/etsy/suppliers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            listing: { title: listing.title, productType: listing.productType, listingId: listing.listingId, tags: listing.tags },
            price: listing.price,
          }),
        });
        const data = await res.json();
        if (alive) setState({ loading: false, data, error: data?.ok ? null : data?.error || 'Supplier lookup failed' });
      } catch (err: any) {
        if (alive) setState({ loading: false, error: err?.message || 'Network error' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [listing]);

  const isPod = listing.productType === 'pod';
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={onClose}>
      <div
        data-etsy-suppliers-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#1E2B27] bg-[#0B0F0E] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isPod ? <Boxes className="w-4 h-4 text-emerald-400" /> : <Truck className="w-4 h-4 text-emerald-400" />}
              <h3 className="text-sm font-bold text-white">
                {isPod ? 'POD Fulfilment Comparison' : listing.isDigital ? 'Digital — no supplier needed' : 'Verified Sourcing Options'}
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{listing.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close suppliers" className="p-1 rounded text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {state.loading && (
          <div className="flex items-center gap-2 text-xs text-slate-400 py-6 justify-center">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" /> Comparing live supplier costs…
          </div>
        )}
        {state.error && <div className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3 text-xs text-slate-300">{state.error}</div>}

        {state.data?.options && (
          <div className="space-y-2">
            {state.data.options.map((opt: any) => (
              <div key={opt.provider} className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white">{opt.provider}</span>
                    <ProvenanceBadge status={opt.status === 'verified' ? 'verified' : 'estimated'} compact source={opt.source} />
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">{opt.source}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-emerald-400">
                    ${Number(opt.unitCostUsd ?? 0).toFixed(2)}
                    <span className="text-[10px] text-slate-500 font-normal"> /unit</span>
                  </div>
                  {opt.netPerUnit != null && (
                    <div className="text-[10px] text-slate-400">net ≈ ${Number(opt.netPerUnit).toFixed(2)}</div>
                  )}
                  {opt.url && (
                    <a
                      href={opt.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-400 hover:text-sky-300"
                    >
                      Open <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {state.data?.notes?.length > 0 && (
          <div className="space-y-1">
            {state.data.notes.map((note: string, i: number) => (
              <p key={i} className="text-[10px] text-slate-500 flex items-start gap-1">
                <Info className="w-3 h-3 shrink-0 mt-0.5" /> {note}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------- MAIN VIEW ------------------------------------- */
export const EtsyResearchView: React.FC<{
  currency?: string;
  rates?: Record<string, number>;
  meta?: any;
}> = ({ currency = 'USD', rates = { USD: 1 }, meta }) => {
  const [query, setQuery] = useState('');
  const [productType, setProductType] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minSales, setMinSales] = useState('');
  const [maxSales, setMaxSales] = useState('');
  const [minRevenue, setMinRevenue] = useState('');
  const [maxRevenue, setMaxRevenue] = useState('');
  const [minReviews, setMinReviews] = useState('');
  const [starOnly, setStarOnly] = useState(false);
  const [competition, setCompetition] = useState('all');
  const [sort, setSort] = useState('sales');
  const [showFilters, setShowFilters] = useState(false);

  const [state, setState] = useState<{
    loading: boolean;
    items: EtsyListing[];
    error: string | null;
    source: string | null;
    confidenceLabel: string | null;
    trending: any;
    keyStatus: any;
    total: number;
    fetchedAt: string | null;
    notes: string[];
    relatedSearches: string[];
  }>({ loading: false, items: [], error: null, source: null, confidenceLabel: null, trending: null, keyStatus: null, total: 0, fetchedAt: null, notes: [], relatedSearches: [] });

  const [profitListing, setProfitListing] = useState<EtsyListing | null>(null);
  const [supplierListing, setSupplierListing] = useState<EtsyListing | null>(null);

  const run = useCallback(
    async (overrideQuery?: string) => {
      const q = String(overrideQuery ?? query).trim();
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const res = await fetch('/api/etsy/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: q,
            filters: {
              productType,
              minPrice: NUM(minPrice),
              maxPrice: NUM(maxPrice),
              minMonthlySales: NUM(minSales),
              maxMonthlySales: NUM(maxSales),
              minMonthlyRevenue: NUM(minRevenue),
              maxMonthlyRevenue: NUM(maxRevenue),
              minReviews: NUM(minReviews),
              starSellerOnly: starOnly,
              competition,
            },
          }),
        });
        const data = await res.json();
        setState({
          loading: false,
          items: Array.isArray(data.items) ? data.items : [],
          error: data.ok ? null : data.error || 'Etsy research failed',
          source: data.source || null,
          confidenceLabel: data.confidenceLabel || null,
          trending: data.trending || null,
          keyStatus: data.keyStatus || data.keyStatus === null ? data.keyStatus : null,
          total: data.total || 0,
          fetchedAt: data.fetchedAt || null,
          notes: Array.isArray(data.notes) ? data.notes : [],
          relatedSearches: Array.isArray(data.relatedSearches) ? data.relatedSearches : [],
        });
      } catch (err: any) {
        setState((s) => ({ ...s, loading: false, items: [], error: err?.message || 'Network error while researching Etsy' }));
      }
    },
    [query, productType, minPrice, maxPrice, minSales, maxSales, minRevenue, maxRevenue, minReviews, starOnly, competition]
  );

  // First paint: load a real research set for the default niche (nothing hardcoded).
  useEffect(() => {
    setQuery((q) => (q ? q : 'printable wall art'));
    run('printable wall art');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sorted = useMemo(() => {
    const items = [...state.items];
    const val = (l: EtsyListing) => ({
      sales: l.estimate?.monthlyUnits?.value ?? -1,
      revenue: l.estimate?.monthlyRevenue?.value ?? -1,
      reviews: l.reviews ?? -1,
      favorites: l.favorites ?? -1,
      price_low: l.price ?? Number.MAX_SAFE_INTEGER,
      price_high: -(l.price ?? 0),
      momentum: l.estimate?.momentum7d ?? -1,
      competition: -(l.estimate?.competition?.score ?? 101),
    }[sort] as number);
    items.sort((a, b) => val(b) - val(a));
    return items;
  }, [state.items, sort]);

  const resetFilters = () => {
    setProductType('all');
    setMinPrice('');
    setMaxPrice('');
    setMinSales('');
    setMaxSales('');
    setMinRevenue('');
    setMaxRevenue('');
    setMinReviews('');
    setStarOnly(false);
    setCompetition('all');
  };

  const money = (v: number | null | undefined) => formatMoney(v ?? null, currency, rates);
  const compact = (v: number | null | undefined) =>
    v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : String(Math.round(v));

  const keyStatus = state.keyStatus || meta?.settings?.apiKeys || {};
  const hasEtsyKey = Boolean(keyStatus.hasEtsyApiKey ?? keyStatus.hasEtsyApi);

  return (
    <div className="space-y-4" data-etsy-module="true">
      {/* ---------- header ---------- */}
      <div className="rounded-2xl border border-[#1E2B27] bg-[#0B0F0E] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" /> Etsy Research
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Real listings, review-velocity sales estimates, digital + POD filters and true Etsy fee math.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {state.confidenceLabel && <ConfidenceBadge kind={state.source === 'Etsy Open API v3' ? 'verified-api' : 'live-velocity'} />}
            {!hasEtsyKey && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1E2B27] bg-[#0F1614] px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                <Info className="w-3 h-3" /> Etsy API key optional
              </span>
            )}
            <button
              type="button"
              onClick={() => run()}
              disabled={state.loading}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1E2B27] bg-[#0F1614] px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white disabled:opacity-60"
            >
              {state.loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} Refresh
            </button>
          </div>
        </div>

        {/* search */}
        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && run()}
              data-etsy-search="true"
              placeholder="Search an Etsy niche — printable wall art, funny t-shirt, personalized necklace…"
              className="w-full rounded-xl bg-[#0F1614] border border-[#1E2B27] pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={() => run()}
            disabled={state.loading}
            data-etsy-search-button="true"
            className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-60"
          >
            {state.loading ? 'Researching…' : 'Research'}
          </button>
        </div>

        {/* product type chips */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {PRODUCT_TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setProductType(t.key)}
              data-etsy-type={t.key}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                productType === t.key
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#1E2B27] bg-[#0F1614] text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* filters */}
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-emerald-300"
            data-etsy-filters-toggle="true"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilters ? 'rotate-180' : ''}`} /> Metric filters
          </button>
          {showFilters && (
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: 'Min price $', value: minPrice, set: setMinPrice, key: 'minPrice' },
                { label: 'Max price $', value: maxPrice, set: setMaxPrice, key: 'maxPrice' },
                { label: 'Min sales/mo', value: minSales, set: setMinSales, key: 'minSales' },
                { label: 'Max sales/mo', value: maxSales, set: setMaxSales, key: 'maxSales' },
                { label: 'Min revenue $', value: minRevenue, set: setMinRevenue, key: 'minRevenue' },
                { label: 'Max revenue $', value: maxRevenue, set: setMaxRevenue, key: 'maxRevenue' },
                { label: 'Min reviews', value: minReviews, set: setMinReviews, key: 'minReviews' },
              ].map((f) => (
                <label key={f.key} className="text-[10px] text-slate-400">
                  {f.label}
                  <input
                    type="number"
                    min="0"
                    value={f.value}
                    data-etsy-filter={f.key}
                    onChange={(e) => f.set(e.target.value)}
                    className="mt-0.5 w-full rounded-lg bg-[#0F1614] border border-[#1E2B27] px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              ))}
              <label className="text-[10px] text-slate-400">
                Niche competition
                <select
                  value={competition}
                  onChange={(e) => setCompetition(e.target.value)}
                  data-etsy-filter="competition"
                  className="mt-0.5 w-full rounded-lg bg-[#0F1614] border border-[#1E2B27] px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">All levels</option>
                  <option value="low">Low competition</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label className="text-[10px] text-slate-400 flex items-end gap-2 pb-1.5">
                <input
                  type="checkbox"
                  checked={starOnly}
                  data-etsy-filter="starSeller"
                  onChange={(e) => setStarOnly(e.target.checked)}
                  className="accent-emerald-500 w-3.5 h-3.5"
                />
                Star Seller only
              </label>
              <div className="flex items-end gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => run()}
                  className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  Apply
                </button>
                <button type="button" onClick={resetFilters} className="text-[11px] font-semibold text-slate-400 hover:text-white">
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ---------- error / empty ---------- */}
      {state.error && (
        <div
          data-etsy-status="retry"
          className="rounded-2xl border border-[#1E2B27] bg-[#0F1614] p-3 text-[11.5px] text-slate-300 flex items-start gap-2"
        >
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
          <div className="min-w-0">
            <div className="font-bold text-white">{state.error}</div>
            {state.notes.length > 0 && (
              <details className="mt-1">
                <summary className="text-[10px] text-slate-500 cursor-pointer">Source diagnostics</summary>
                <ul className="mt-1 space-y-0.5">
                  {state.notes.slice(0, 6).map((note, i) => (
                    <li key={i} className="text-[10px] text-slate-500 font-mono break-all">
                      · {note}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <button
              type="button"
              onClick={() => void run()}
              className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2 py-1 text-[10px] font-bold text-[#06231A] hover:bg-[#34D399]"
            >
              <RefreshCw className="w-2.5 h-2.5" /> Refresh live results
            </button>
          </div>
        </div>
      )}

      {/* ---------- results ---------- */}
      <div className="rounded-2xl border border-[#1E2B27] bg-[#0B0F0E]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-b border-[#1E2B27]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white">Listings</span>
            <span className="text-[10px] text-slate-500">
              {sorted.length} shown{state.total ? ` of ${state.total} live` : ''}
            </span>
            {state.source && (
              <span className="text-[10px] text-slate-500 hidden sm:inline">· {state.source}</span>
            )}
            {state.items.length > 0 && state.items.every((i) => i.reviews == null) && (
              <span
                data-etsy-note="reviews-missing"
                className="hidden lg:inline text-[10px] text-slate-500"
                title="Public search indexes publish titles and prices but not Etsy review counts. A free Etsy Open API v3 key unlocks review-velocity sales and monthly revenue."
              >
                · titles + prices are live; reviews are not published by public indexes
              </span>
            )}
            {state.relatedSearches?.length > 0 && (
              <span className="hidden xl:inline-flex items-center gap-1 text-[10px] text-slate-500">
                · related:
                {state.relatedSearches.slice(0, 3).map((term: string) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      void run(term);
                    }}
                    className="rounded-full border border-[#1E2B27] px-1.5 py-0.5 text-slate-400 hover:border-emerald-500/50 hover:text-emerald-300"
                  >
                    {term}
                  </button>
                ))}
              </span>
            )}
          </div>
          <label className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            Sort
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              data-etsy-sort="true"
              className="rounded-lg bg-[#0F1614] border border-[#1E2B27] px-2 py-1 text-[11px] text-white focus:outline-none focus:border-emerald-500"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {state.loading && !sorted.length && (
          <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" /> Pulling live Etsy listings…
          </div>
        )}

        {!state.loading && !sorted.length && !state.error && (
          <div className="py-12 text-center text-xs text-slate-500">
            No listings matched. Try a broader keyword or reset the metric filters.
          </div>
        )}

        {/* desktop table */}
        {sorted.length > 0 && (
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-[11.5px]" data-etsy-table="true">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-[#1E2B27]">
                <tr>
                  {['Listing', 'Type', 'Price', 'Reviews', 'Favs', 'Age', 'Sales/mo', 'Rev/mo', 'Comp.', 'Actions'].map((h) => (
                    <th key={h} className="text-left font-bold px-2 py-2 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#131C19]">
                {sorted.map((l) => (
                  <tr key={l.id} className="hover:bg-[#0F1614]/70" data-etsy-row={l.id}>
                    <td className="px-2 py-2 max-w-[236px]">
                      <div className="flex items-center gap-2">
                        {l.imageUrl ? (
                          <img src={l.imageUrl} alt="" className="w-8 h-8 rounded object-cover bg-[#0F1614]" loading="lazy" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-[#0F1614] border border-[#1E2B27] flex items-center justify-center">
                            <Package className="w-3.5 h-3.5 text-slate-600" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <a
                            href={l.url || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate font-semibold text-white hover:text-emerald-300"
                            title={l.title}
                          >
                            {l.title}
                          </a>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 whitespace-nowrap">
                            <span className="truncate max-w-[90px]">{l.shopName || 'Etsy shop'}</span>
                            {l.starSeller && (
                              <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold shrink-0" title="Etsy Star Seller">
                                <Star className="w-2.5 h-2.5" />
                              </span>
                            )}
                            <ConfidenceBadge kind={l.confidence} compact />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className="rounded-md border border-[#1E2B27] bg-[#0F1614] px-1.5 py-0.5 text-[10px] font-semibold capitalize text-slate-300">
                        {l.productType.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap font-mono text-white">{money(l.price)}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-slate-300">{l.reviews != null ? l.reviews.toLocaleString() : '—'}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-slate-300">{compact(l.favorites)}</td>
                    <td className="px-2 py-2 whitespace-nowrap text-slate-400">
                      {l.listingAgeDays != null ? `${Math.round(l.listingAgeDays / 30)} mo` : '—'}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className="font-bold text-emerald-300" title={l.estimate?.monthlyUnits?.source}>
                        {compact(l.estimate?.monthlyUnits?.value)}
                      </span>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className="font-semibold text-white" title={l.estimate?.monthlyRevenue?.source}>
                        {money(l.estimate?.monthlyRevenue?.value)}
                      </span>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <CompetitionChip level={l.estimate?.competition?.level || 'unknown'} score={l.estimate?.competition?.score} source={l.estimate?.competition?.source} />
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setProfitListing(l)}
                          data-etsy-profit-button="true"
                          title="Calculate Profit — real Etsy fee stack"
                          aria-label="Calculate Profit"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <Calculator className="w-3 h-3" />
                          <span className="hidden 2xl:inline">Calculate Profit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSupplierListing(l)}
                          data-etsy-suppliers-button="true"
                          title="View Suppliers — POD fulfilment & wholesale sourcing"
                          aria-label="View Suppliers"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-white"
                        >
                          <Truck className="w-3 h-3" />
                          <span className="hidden 2xl:inline">View Suppliers</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* mobile cards */}
        {sorted.length > 0 && (
          <div className="lg:hidden divide-y divide-[#131C19]">
            {sorted.map((l) => (
              <div key={l.id} className="p-3 space-y-2" data-etsy-card={l.id}>
                <div className="flex gap-2">
                  {l.imageUrl ? (
                    <img src={l.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover bg-[#0F1614]" loading="lazy" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-[#0F1614] border border-[#1E2B27] flex items-center justify-center">
                      <Package className="w-4 h-4 text-slate-600" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <a href={l.url || '#'} target="_blank" rel="noreferrer" className="block text-xs font-bold text-white leading-snug line-clamp-2">
                      {l.title}
                    </a>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-500">
                      <span>{l.shopName || 'Etsy shop'}</span>
                      {l.starSeller && <Star className="w-2.5 h-2.5 text-amber-300" />}
                      <ConfidenceBadge kind={l.confidence} />
                      <CompetitionChip level={l.estimate?.competition?.level || 'unknown'} score={l.estimate?.competition?.score} />
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-white">{money(l.price)}</div>
                    <div className="text-[10px] text-slate-500 capitalize">{l.productType.replace(/_/g, ' ')}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-[#0F1614] border border-[#1E2B27] py-1">
                    <div className="text-[9px] text-slate-500 uppercase">Sales/mo</div>
                    <div className="text-[11px] font-bold text-emerald-300">{compact(l.estimate?.monthlyUnits?.value)}</div>
                  </div>
                  <div className="rounded-lg bg-[#0F1614] border border-[#1E2B27] py-1">
                    <div className="text-[9px] text-slate-500 uppercase">Revenue/mo</div>
                    <div className="text-[11px] font-bold text-white">{money(l.estimate?.monthlyRevenue?.value)}</div>
                  </div>
                  <div className="rounded-lg bg-[#0F1614] border border-[#1E2B27] py-1">
                    <div className="text-[9px] text-slate-500 uppercase">Reviews</div>
                    <div className="text-[11px] font-bold text-slate-300">{l.reviews != null ? l.reviews.toLocaleString() : '—'}</div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProfitListing(l)}
                    data-etsy-profit-button="true"
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[10.5px] font-bold text-emerald-300"
                  >
                    <Calculator className="w-3 h-3" /> Calculate Profit
                  </button>
                  <button
                    type="button"
                    onClick={() => setSupplierListing(l)}
                    data-etsy-suppliers-button="true"
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2 py-1.5 text-[10.5px] font-bold text-slate-300"
                  >
                    <Truck className="w-3 h-3" /> View Suppliers
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ---------- trending niches ---------- */}
      <div className="rounded-2xl border border-[#1E2B27] bg-[#0B0F0E] p-3" data-etsy-trending="true">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Trending Etsy Niches
          </h3>
          <span className="text-[10px] text-slate-500">7-day & 30-day momentum</span>
        </div>
        {state.trending?.niches?.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {state.trending.niches.slice(0, 6).map((n: any) => (
              <div key={n.key} className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-white">{n.label}</span>
                  <span className="text-[10px] text-slate-500">{n.listings} listings</span>
                </div>
                <div className="mt-1.5 space-y-1">
                  <MomentumBar label="7d" value={n.momentum7d} />
                  <MomentumBar label="30d" value={n.momentum30d} tone="sky" />
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-500">
                  <span>{compact(n.monthlyUnits)} units/mo</span>
                  <span>·</span>
                  <span>{money(n.monthlyRevenue)}/mo</span>
                  {n.avgPrice != null && (
                    <>
                      <span>·</span>
                      <span>avg {money(n.avgPrice)}</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 py-3">
            {state.loading ? 'Building momentum from live listings…' : 'Run a research query to build live 7-day / 30-day niche momentum.'}
          </p>
        )}

        {state.trending?.fastGrowing?.length > 0 && (
          <div className="mt-3">
            <h4 className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5 mb-1.5">
              <Flame className="w-3 h-3 text-amber-400" /> Fast-Growing Listings
            </h4>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {state.trending.fastGrowing.slice(0, 8).map((l: EtsyListing) => (
                <a
                  key={`fg-${l.id}`}
                  href={l.url || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 w-40 rounded-xl border border-[#1E2B27] bg-[#0F1614] p-2 hover:border-emerald-500/40"
                >
                  <div className="text-[10.5px] font-semibold text-white line-clamp-2 leading-snug">{l.title}</div>
                  <div className="flex items-center justify-between mt-1 text-[10px]">
                    <span className="text-emerald-300 font-bold">{compact(l.estimate?.monthlyUnits?.value)}/mo</span>
                    <span className="text-slate-500 inline-flex items-center gap-0.5">
                      <ArrowUpRight className="w-2.5 h-2.5" /> {l.estimate?.momentum7d ?? 0}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {profitListing && (
        <ProfitDrawer listing={profitListing} onClose={() => setProfitListing(null)} currency={currency} rates={rates} />
      )}
      {supplierListing && <SuppliersDrawer listing={supplierListing} onClose={() => setSupplierListing(null)} />}
    </div>
  );
};

export default EtsyResearchView;
