import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  GitCompare,
  Search,
  ExternalLink,
  Calculator,
  Package,
  Truck,
  DollarSign,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Flame,
  LineChart,
  Download,
  Check,
  Info,
  Factory,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  EnrichedProduct,
  KeepaHistoryResult,
  MetaResponse,
  ProvenanceStatus,
  SupplierLookupResult,
} from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';
import { RiskReportCard } from './RiskReportCard';
import { ProductReviewCard } from './ProductReviewCard';
import { OpportunityPanel } from './OpportunityPanel';
import { TrendCharts } from './TrendCharts';
import { PrivateLabelPanel } from './PrivateLabelPanel';
import { AskAIHunter } from './AskAIHunter';
import { buildTrends, buildOpportunity } from '../utils/opportunity';
import { applyBrandGuard } from '../utils/brandGuard';
import { formatMoney, formatCompactMoney } from '../utils/format';
import { alibabaSearchUrl } from '../utils/supplierLinks';
import { getAuthToken, getByokKey, getOrCreateClientId, getOwnerPin } from '../utils/storage';

const LockIcon = () => (
  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="4" y="11" width="16" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

const requestHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = { 'x-client-id': getOrCreateClientId() };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const byok = getByokKey();
  if (byok) headers['x-user-scraperapi-key'] = byok;
  const pin = getOwnerPin();
  if (pin) headers['x-admin-pin'] = pin;
  return headers;
};

interface Props {
  product: EnrichedProduct;
  meta: MetaResponse;
  currency: string;
  onSave: (p: EnrichedProduct) => Promise<void>;
  onToggleCompare: (p: EnrichedProduct) => Promise<void>;
  onProductUpdated: (p: EnrichedProduct) => void;
  /** THE SAME function the outer product cards call — one code path, no duplication. */
  onFetchRealBsr?: (p: EnrichedProduct) => Promise<{
    ok: boolean;
    product?: EnrichedProduct | null;
    verified?: Record<string, any> | null;
    note?: string | null;
    errorMessage?: string;
  }>;
  /** Automatic profit (25% cost / 0.45 lb baselines + monthly projection) = Pro Plus, Friend VIP, Owner. */
  autoProfit?: boolean;
  tier?: 'owner' | 'elite' | 'friend' | 'pro_plus' | 'pro' | 'free';
  /** Full catalogue so Ask AI Hunter can search beyond this one product. */
  catalog?: EnrichedProduct[];
  aiHunterUnlocked?: boolean;
  onRequireUpgrade?: (reason?: string) => void;
  /** Called after a REAL /dp fetch so every card in the app gets the same BSR & sales. */
  onRealDataFetched?: (payload: {
    productId?: string | null;
    asin?: string | null;
    product?: EnrichedProduct | null;
    verified?: Record<string, any> | null;
    provider?: string | null;
  }) => void;
}

export const AnalyzerView: React.FC<Props> = ({
  product,
  meta,
  currency,
  onSave,
  onToggleCompare,
  onProductUpdated,
  onRealDataFetched,
  onFetchRealBsr,
  autoProfit = true,
  tier = 'owner',
  catalog,
  aiHunterUnlocked = false,
  onRequireUpgrade,
}) => {
  const [draft, setDraft] = useState<EnrichedProduct>(product);
  const [imgError, setImgError] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [supplierLookup, setSupplierLookup] = useState<SupplierLookupResult | null>(null);
  const [keepaLoading, setKeepaLoading] = useState(false);
  const [dpLoading, setDpLoading] = useState(false);
  const [dpNotice, setDpNotice] = useState<string | null>(null);
  const [keepaData, setKeepaData] = useState<KeepaHistoryResult | null>(null);

  const realBsr = draft.bsrDemand?.bsr?.value ?? draft.bsr ?? null;
  const netProfitValue = draft.financials?.active?.netProfit?.value ?? null;

  /** Fetch the REAL Amazon /dp page for this ASIN — BSR, seller, FBA, ratings. No guessing. */
  const handleFetchDpData = async () => {
    if (!draft.asin) {
      setDpNotice('No ASIN on this product — open a real Amazon product to fetch /dp data.');
      return;
    }
    setDpLoading(true);
    setDpNotice(null);

    // 1) Preferred: call the EXACT same function the outer cards call (same state updates,
    //    same catalogue refresh, same device cache).
    if (onFetchRealBsr) {
      try {
        const out = await onFetchRealBsr(draft);
        if (out?.ok && out.product) {
          setDraft(out.product);
          onProductUpdated(out.product);
        }
        const v = out?.verified || {};
        // One click refreshes the whole card: BSR, reviews, rating, price, main image, sales badge,
        // seller count — spell out exactly what came back so nothing looks silently stale.
        const synced = [
          v.bsr ? `BSR #${Number(v.bsr).toLocaleString()}` : null,
          v.monthlyUnits ? `${Number(v.monthlyUnits).toLocaleString()}/mo` : null,
          v.soldBadge ? `“${v.soldBadge}”` : null,
          v.ratingsTotal ? `★ ${v.rating ?? '—'} · ${Number(v.ratingsTotal).toLocaleString()} reviews` : null,
          v.sellersCount != null ? `${v.sellersCount} sellers` : null,
          v.imageUrl ? 'main image' : null,
        ].filter(Boolean);
        setDpNotice(
          out?.ok
            ? v.bsr || synced.length
              ? `Live sync complete — ${synced.join(' · ')} (saved)`
              : out.note || 'Live page saved — Amazon publishes no BSR for this ASIN, so sales stay blank (no fake numbers).'
            : out?.errorMessage || 'Real /dp fetch failed — nothing was invented.'
        );
      } catch {
        setDpNotice('Network error while fetching the real Amazon page.');
      } finally {
        setDpLoading(false);
      }
      return;
    }

    try {
      const res = await fetch('/api/amazon/product-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...requestHeaders() },
        body: JSON.stringify({ asin: draft.asin, productId: draft.id, persist: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.product) {
        setDpNotice(
          `${data.reason || data.error || 'Amazon did not return a real page for this ASIN — nothing was invented.'} Check Settings → "Test live key" for the real key status.`
        );
        return;
      }
      setDraft(data.product);
      onProductUpdated(data.product);
      // Push the real BSR & monthly sales into the global products state so the outer
      // product cards update instantly (✓ BSR #N • X/mo) without a reload.
      onRealDataFetched?.({
        productId: draft.id,
        asin: data.asin || draft.asin,
        product: data.product,
        verified: data.verified || null,
        provider: data.provider || null,
      });
      const v = data.verified || {};
      setDpNotice(
        v.bsr
          ? `Verified from the live Amazon page and saved to the database · BSR #${Number(v.bsr).toLocaleString()}${
              v.category ? ` in ${v.category}` : ''
            }${v.isFba ? ' · FBA' : ''}`
          : data.note || 'Live page saved — Amazon publishes no BSR for this ASIN, so sales stay blank (no fake numbers).'
      );
    } catch {
      setDpNotice('Network error while fetching the real Amazon page.');
    } finally {
      setDpLoading(false);
    }
  };

  useEffect(() => {
    setDraft(product);
    setImgError(false);
    setSupplierLookup(null);
    setKeepaData(null);
  }, [product.id]);

  // Fetch Keepa info automatically when an ASIN is present
  useEffect(() => {
    const asin = draft.asin?.trim();
    if (!asin) {
      setKeepaData(null);
      return;
    }
    let cancelled = false;
    setKeepaLoading(true);
    fetch(`/api/keepa/${encodeURIComponent(asin)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d) setKeepaData(d);
      })
      .finally(() => {
        if (!cancelled) setKeepaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [draft.asin]);

  const recalc = useCallback(
    async (nextPayload: Partial<EnrichedProduct>) => {
      const merged = { ...draft, ...nextPayload };
      setDraft(merged as EnrichedProduct);
      setRecalculating(true);
      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(merged),
        });
        if (res.ok) {
          const enriched: EnrichedProduct = await res.json();
          enriched.isSaved = draft.isSaved;
          enriched.isCompared = draft.isCompared;
          setDraft(enriched);
          onProductUpdated(enriched);
          return enriched;
        }
        return null;
      } finally {
        setRecalculating(false);
      }
    },
    [draft, onProductUpdated]
  );

  const handleMetricChange = (
    field:
      | 'sellingPrice'
      | 'supplierCost'
      | 'weightLb'
      | 'inboundShipping'
      | 'shopifyOutboundShipping'
      | 'shopifyCpa',
    rawVal: string,
    status: ProvenanceStatus,
    source: string
  ) => {
    const parsed = rawVal.trim() === '' ? null : Number(rawVal);
    const nextMetric =
      parsed === null || Number.isNaN(parsed)
        ? { value: null, status: 'missing' as ProvenanceStatus, source: 'Not entered — never invented' }
        : { value: parsed, status, source };
    recalc({ [field]: nextMetric } as Partial<EnrichedProduct>).then((updated) => {
      if (!updated) return;
      // REAL data only: persist ONLY numbers the user actually verified (typed). Automatic
      // 25% / 0.45 lb baselines are labelled estimates and are never written to the database.
      const inputs = updated.financials?.inputs;
      const verifiedCost = inputs?.supplierCost?.status === 'verified' ? inputs.supplierCost : null;
      const verifiedWeight = inputs?.weightLb?.status === 'verified' ? inputs.weightLb : null;
      if (verifiedCost || verifiedWeight) {
        fetch('/api/products/save-real-inputs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...requestHeaders() },
          body: JSON.stringify({
            product: {
              ...updated,
              supplierCost: verifiedCost
                ? { value: verifiedCost.value, status: 'verified', source: verifiedCost.source }
                : null,
              weightLb: verifiedWeight
                ? { value: verifiedWeight.value, status: 'verified', source: verifiedWeight.source }
                : null,
            },
          }),
        }).catch(() => {});
      }
    });
  };

  const handleRunSupplierLookup = async () => {
    setLookupLoading(true);
    try {
      const res = await fetch('/api/supplier-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: draft.title,
          category: draft.category,
          sellingPrice: draft.sellingPrice?.value ?? null,
        }),
      });
      if (res.ok) {
        const data: SupplierLookupResult = await res.json();
        setSupplierLookup(data);
      }
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSaveClick = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      setDraft((d) => ({ ...d, isSaved: true }));
    } finally {
      setSaving(false);
    }
  };

  const f = draft.financials;
  const active = f.active;
  // ---- Automatic Est. Monthly Net Profit (unit profit × monthly units, plus 15% conservative) ----
  const monthlyUnitsValue = draft.bsrDemand?.monthlyUnits?.value ?? null;
  const unitProfitValue = active.netProfit.value;
  const monthlyProfit = {
    unitProfit: unitProfitValue,
    units: monthlyUnitsValue,
    value:
      unitProfitValue !== null && monthlyUnitsValue !== null
        ? Math.round(unitProfitValue * monthlyUnitsValue * 100) / 100
        : null,
    conservative:
      unitProfitValue !== null && monthlyUnitsValue !== null
        ? Math.round(unitProfitValue * monthlyUnitsValue * 0.15 * 100) / 100
        : null,
  };
  const bsr = draft.bsrDemand;
  const rates = meta.fx.rates;

  // Opportunity Score + 90-day trends. Real Keepa points win; anything modelled is labelled.
  const keepaPoints = keepaData && keepaData.status === 'verified' && Array.isArray(keepaData.points) ? keepaData.points : null;
  const trends = useMemo(() => buildTrends(draft, keepaPoints), [draft, keepaPoints]);
  // A registered trademark can never be shown as "low IP risk", even on rows analysed earlier.
  const authenticity = useMemo(
    () => applyBrandGuard(draft.authenticity, { title: draft.title, brand: draft.brand, description: draft.description }),
    [draft.authenticity, draft.title, draft.brand, draft.description],
  );
  const scoredDraft = useMemo(() => ({ ...draft, authenticity }), [draft, authenticity]);
  const opportunity = useMemo(() => buildOpportunity(scoredDraft, trends), [scoredDraft, trends]);
  const opportunityContext = trends.price.source === 'keepa'
    ? 'Built from real Keepa price history + live listing data'
    : trends.bsr.hasLiveBsr
      ? 'Built from the live price, BSR, reviews and IP risk'
      : 'Price & BSR anchored, demand modelled from category baselines';

  return (
    <div className="space-y-4 pb-8">
      {/* Top Product Identity Header Card with REAL Product Photo */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1 w-full">
            {/* Real Product Image */}
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
              {draft.imageUrl && !imgError ? (
                <img
                  src={draft.imageUrl}
                  alt={draft.title}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                <div className="w-full h-full bg-slate-950 flex items-center justify-center text-slate-600">
                  <Package className="w-7 h-7" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    draft.platform === 'amazon'
                      ? 'bg-orange-500/15 text-orange-300 border-orange-500/35'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  {draft.platform === 'amazon'
                    ? 'Amazon FBA'
                    : draft.platform === 'shopify'
                      ? 'Shopify DTC'
                      : draft.platform === 'tiktok'
                        ? 'TikTok Shop'
                        : 'eBay'}
                </span>
                {draft.fetchedVia && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    {draft.fetchedVia}
                  </span>
                )}
                {draft.asin && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    ASIN: {draft.asin}
                  </span>
                )}
                {draft.url && (
                  <a
                    href={draft.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-400 hover:text-sky-300"
                  >
                    Open Live Listing <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* Verify independently — real-time accuracy check */}
              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                <span className="text-slate-500 font-semibold uppercase tracking-wider">Verify Live:</span>
                <a
                  href={
                    draft.asin
                      ? `https://www.amazon.com/dp/${encodeURIComponent(draft.asin)}`
                      : `https://www.amazon.com/s?k=${encodeURIComponent(draft.title || '')}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#131A22] border border-[#1E293B] text-emerald-300 hover:text-emerald-200 font-semibold"
                >
                  Amazon <ExternalLink className="w-2.5 h-2.5" />
                </a>
                <a
                  href={`https://trends.google.com/trends/explore?q=${encodeURIComponent(draft.title || '')}&geo=US`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#131A22] border border-[#1E293B] text-cyan-300 hover:text-cyan-200 font-semibold"
                >
                  Google Trends <ExternalLink className="w-2.5 h-2.5" />
                </a>
                <a
                  href={alibabaSearchUrl(draft.title || draft.asin || 'product')}
                  target="_blank"
                  rel="noreferrer"
                  data-alibaba-link="true"
                  title={`Live Alibaba supplier quotes for “${(draft.title || '').slice(0, 60)}”`}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#131A22] border border-[#1E293B] text-orange-300 hover:text-orange-200 font-semibold"
                >
                  <Factory className="w-2.5 h-2.5" /> Find on Alibaba
                </a>
              </div>

              {/* ============ REAL /dp/{asin} DATA — zero fake numbers ============ */}
              <div className="rounded-xl border border-[#1E293B] bg-[#0E141B] px-2.5 py-2 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Real Amazon data</span>
                  {realBsr !== null ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300"
                      title={draft.bsrDemand?.bsr?.source || 'Real Amazon Best Sellers Rank'}
                    >
                      <Check className="w-2.5 h-2.5" /> BSR #{Number(realBsr).toLocaleString()}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#1E293B] bg-[#131A22] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                      <Info className="w-2.5 h-2.5" /> BSR not published yet
                    </span>
                  )}
                  {draft.isFba === true && (
                    <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">FBA</span>
                  )}
                  {draft.sellerName && (
                    <span className="rounded-md border border-[#1E293B] bg-[#131A22] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 truncate max-w-[160px]" title="Real seller on the Amazon page">
                      {draft.sellerName}
                    </span>
                  )}
                  {draft.rating != null && (
                    <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      ★ {draft.rating}
                      {draft.ratingsTotal ? ` · ${Number(draft.ratingsTotal).toLocaleString()} reviews` : ''}
                    </span>
                  )}
                  {draft.soldBadge && (
                    <span
                      data-sold-badge="true"
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200"
                      title="Amazon publishes this number on the live listing — real sales, not a curve"
                    >
                      <Flame className="w-2.5 h-2.5" /> {draft.soldBadge}
                    </span>
                  )}
                  {draft.sellersCount != null && (
                    <span
                      data-sellers-count={draft.sellersCount}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                        draft.sellersCount >= 10
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                          : 'border-[#1E293B] bg-[#131A22] text-slate-300'
                      }`}
                      title={
                        draft.sellersCount >= 10
                          ? '10+ sellers on this ASIN ⇒ wholesale / arbitrage play, not a private label'
                          : 'How many sellers share this ASIN on Amazon'
                      }
                    >
                      <Users className="w-2.5 h-2.5" /> {draft.sellersCount} sellers
                      {draft.sellersCount >= 10 ? ' · wholesale' : ''}
                    </span>
                  )}
                  {draft.amazonIsSeller === true && (
                    <span
                      data-amazon-seller="true"
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-200"
                      title="Amazon itself is the seller — a new private-label seller cannot win the buy box here"
                    >
                      <ShieldAlert className="w-2.5 h-2.5" /> Amazon sells this
                    </span>
                  )}
                  {draft.asin ? (
                    <button
                      type="button"
                      onClick={handleFetchDpData}
                      disabled={dpLoading}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg bg-sky-500/15 border border-sky-500/40 hover:bg-sky-500/25 px-2.5 py-1.5 text-[10.5px] font-extrabold text-sky-300 transition-colors disabled:opacity-60"
                      title="Fetch the real Amazon product page (/dp/ASIN) via ScraperAPI and save it permanently"
                    >
                      {dpLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      {dpLoading ? 'Fetching real page…' : 'Fetch Real BSR / Sales'}
                    </button>
                  ) : (
                    // No dead/disabled buttons: a Shopify product simply has no Amazon /dp page.
                    <span
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#131A22] px-2.5 py-1.5 text-[10px] font-bold text-slate-400"
                      title="Shopify products have no Amazon ASIN, so there is no /dp page to fetch"
                    >
                      <Info className="w-3 h-3" /> No Amazon ASIN
                    </span>
                  )}
                </div>
                {dpNotice && <div className="text-[10px] text-slate-400">{dpNotice}</div>}
                {netProfitValue === null && (
                  <button
                    type="button"
                    onClick={() => document.getElementById('supplier-cost-input')?.focus()}
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-300 hover:text-emerald-200 underline decoration-dotted underline-offset-2"
                  >
                    <Info className="w-3 h-3" /> Enter supplier cost for real margin
                  </button>
                )}
              </div>

              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                onBlur={() => recalc({ title: draft.title })}
                placeholder="Product title..."
                className="w-full bg-transparent text-sm sm:text-lg font-bold text-white focus:outline-none focus:ring-1 focus:ring-sky-500/50 rounded px-1 -mx-1"
              />

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <input
                  type="text"
                  value={draft.brand || ''}
                  onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                  onBlur={() => recalc({ brand: draft.brand })}
                  style={{ maxWidth: '100%' }}
                  placeholder="Brand / Vendor"
                  className="text-xs bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 w-48 max-w-full"
                />
                <input
                  type="text"
                  value={draft.asin || ''}
                  onChange={(e) => setDraft({ ...draft, asin: e.target.value.toUpperCase() })}
                  onBlur={() => recalc({ asin: draft.asin })}
                  placeholder="ASIN (optional)"
                  className="text-xs font-mono bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 w-32"
                />
                <select
                  value={draft.category}
                  onChange={(e) => recalc({ category: e.target.value })}
                  className="text-xs bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-sky-500 max-w-full min-w-0"
                >
                  {meta.categories.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label} ({c.referralRateDisplay})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleCompare(draft)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                draft.isCompared
                  ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                  : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              {draft.isCompared ? 'Comparing' : 'Compare'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveClick}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                draft.isSaved
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : draft.isSaved ? (
                <BookmarkCheck className="w-3.5 h-3.5" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
              {draft.isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        {draft.fetchNotice && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-sky-950/40 border border-sky-500/30 p-2.5 text-xs text-sky-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
            <span>{draft.fetchNotice}</span>
          </div>
        )}

        {/* Platform Switcher + Data Integrity Bar */}
        <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => recalc({ platform: 'amazon' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                draft.platform === 'amazon'
                  ? 'bg-orange-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Amazon FBA ({f.amazon.netProfit.value !== null ? formatMoney(f.amazon.netProfit.value, currency, rates) : 'Incomplete'})
            </button>
            <button
              type="button"
              onClick={() => recalc({ platform: 'shopify' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                draft.platform === 'shopify'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Shopify DTC ({f.shopify.netProfit.value !== null ? formatMoney(f.shopify.netProfit.value, currency, rates) : 'Incomplete'})
            </button>
            <button
              type="button"
              onClick={() => recalc({ platform: 'tiktok' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                draft.platform === 'tiktok'
                  ? 'bg-fuchsia-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              TikTok Shop ({f.tiktok?.netProfit?.value != null ? formatMoney(f.tiktok.netProfit.value, currency, rates) : 'Incomplete'})
            </button>
            <button
              type="button"
              onClick={() => recalc({ platform: 'ebay' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                draft.platform === 'ebay'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              eBay ({f.ebay?.netProfit?.value != null ? formatMoney(f.ebay.netProfit.value, currency, rates) : 'Incomplete'})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {recalculating && <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin" />}
            <span className="text-slate-400">Data Audit:</span>
            <span className="text-emerald-300 font-semibold">{f.dataIntegrity.counts.verified} Verified</span>
            <span className="text-slate-600">·</span>
            <span className="text-amber-300 font-semibold">{f.dataIntegrity.counts.estimated} Est.</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400 font-semibold">{f.dataIntegrity.counts.missing} to add</span>
          </div>
        </div>
      </div>

      {/* Opportunity Score + 90-day interactive trends */}
      <OpportunityPanel opportunity={opportunity} context={opportunityContext} />
      <TrendCharts
        trends={trends}
        formatPrice={(v) => formatMoney(v, currency, rates)}
        keepaConfigured={Boolean(keepaData && keepaData.status === 'verified')}
      />

      {/* KPI Hero Row: Profit, Margin, ROI, Break-Even */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">Net Profit / Unit</span>
            <ProvenanceBadge status={active.netProfit.status} source={active.netProfit.source} compact />
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold mt-1.5 ${
              active.netProfit.value === null
                ? 'text-slate-500'
                : active.netProfit.value > 0
                ? 'text-emerald-400'
                : 'text-rose-400'
            }`}
          >
            {active.netProfit.value !== null
              ? formatMoney(active.netProfit.value, currency, rates)
              : 'Incomplete'}
          </div>
          <div className="text-[10px] text-slate-400 mt-1 truncate" title={active.netProfit.source}>
            {active.netProfit.source}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">Profit Margin</span>
            <ProvenanceBadge status={active.marginPct.status} source={active.marginPct.source} compact />
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold mt-1.5 ${
              active.marginPct.value === null
                ? 'text-slate-500'
                : active.marginPct.value >= 20
                ? 'text-emerald-400'
                : active.marginPct.value >= 10
                ? 'text-amber-300'
                : 'text-rose-400'
            }`}
          >
            {active.marginPct.value !== null ? `${active.marginPct.value}%` : '—'}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Target: ≥20% FBA / ≥25% DTC</div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">Unit ROI</span>
            <ProvenanceBadge status={active.roiPct.status} source={active.roiPct.source} compact />
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold mt-1.5 ${
              active.roiPct.value === null
                ? 'text-slate-500'
                : active.roiPct.value >= 80
                ? 'text-sky-400'
                : active.roiPct.value >= 40
                ? 'text-amber-300'
                : 'text-rose-400'
            }`}
          >
            {active.roiPct.value !== null ? `${active.roiPct.value}%` : '—'}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Return on landed unit cost</div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-400">Break-Even Price</span>
            <ProvenanceBadge status={active.breakEvenPrice.status} source={active.breakEvenPrice.source} compact />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-white mt-1.5">
            {active.breakEvenPrice.value !== null
              ? formatMoney(active.breakEvenPrice.value, currency, rates)
              : '—'}
          </div>
          <div className="text-[10px] text-slate-400 mt-1 truncate">
            {active.breakEvenUnits.value !== null
              ? `Break-even units: ${active.breakEvenUnits.value} units`
              : active.breakEvenUnits.source}
          </div>
        </div>
      </div>

      {/* ==================== EST. MONTHLY NET PROFIT PROJECTION ==================== */}
      <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/25 p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">Est. Monthly Net Profit</h4>
            <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 text-amber-300">
              Est.
            </span>
          </div>
          <span className="text-[10px] text-slate-400">
            Net Profit / Unit × Monthly Sales — recalculates automatically
          </span>
        </div>

        {!autoProfit ? (
          <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/5 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-[12px] font-bold text-amber-200">
              <LockIcon /> Locked on the {tier === 'pro' ? 'Pro ($19/mo)' : 'Free'} plan
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Automatic monthly profit projections (Net Profit × Monthly Sales, plus the 15% conservative
              market-share figure) are a <strong className="text-white">Pro Plus ($39/mo)</strong> feature,
              alongside automatic supplier-cost / weight baselines and unlimited live search.
            </p>
            <button
              type="button"
              onClick={() => onRequireUpgrade?.('Unlock the automatic Est. Monthly Net Profit projection and smart baseline supplier cost/weight with Pro Plus ($39/mo).')}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[11.5px] font-extrabold hover:from-amber-300 hover:to-orange-400"
            >
              Unlock with Pro Plus — $39/mo
            </button>
          </div>
        ) : monthlyProfit.value !== null ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-[10.5px] text-slate-400">Full Market Share</div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums mt-1">
                {formatMoney(monthlyProfit.value, currency, rates)}
                <span className="text-[10px] font-semibold text-slate-400">/mo</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                {formatMoney(monthlyProfit.unitProfit, currency, rates)} × {(monthlyProfit.units ?? 0).toLocaleString()} units
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-[10.5px] text-slate-400">15% Conservative Share</div>
              <div className="text-xl sm:text-2xl font-bold text-sky-300 tabular-nums mt-1">
                {formatMoney(monthlyProfit.conservative, currency, rates)}
                <span className="text-[10px] font-semibold text-slate-400">/mo</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                {Math.round((monthlyProfit.units ?? 0) * 0.15).toLocaleString()} units · realistic new-launch capture
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-[10.5px] text-slate-400">Yearly Run-Rate (conservative)</div>
              <div className="text-xl sm:text-2xl font-bold text-white tabular-nums mt-1">
                {formatMoney((monthlyProfit.conservative ?? 0) * 12, currency, rates)}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {formatMoney(monthlyProfit.value * 12, currency, rates)} at full share
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 mt-3">
            Add a selling price and a monthly sales figure (or a real BSR) to project monthly profit automatically.
          </p>
        )}

        <p className="text-[10px] text-slate-500 mt-2.5">
          {f.inputs.supplierCost.status === 'verified'
            ? `Projection only — based on your VERIFIED supplier cost of ${formatMoney(f.inputs.supplierCost.value ?? 0, currency, rates)} × the monthly units shown above.`
            : 'Projection only — supplier cost is an automatic 25% baseline until you enter your real Alibaba quote, which flips it to VER and refreshes every figure above.'}
        </p>
      </div>

      {/* NEW: Amazon BSR Sales Velocity Estimator + Keepa 90-Day Price History Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* BSR Monthly & Yearly Sales, Revenue & Net Profit Forecast */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400" />
              <h4 className="text-sm font-semibold text-white">Monthly &amp; Yearly Sales &amp; Net Profit Forecast</h4>
            </div>
            {bsr && (
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/35">
                {bsr.demandTier}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Amazon US BSR # (Auto Curve)</label>
              <input
                type="number"
                min="1"
                defaultValue={draft.bsr ?? ''}
                key={`bsr-${draft.id}-${draft.bsr ?? 'empty'}`}
                onBlur={(e) => {
                  const v = e.target.value.trim() === '' ? null : Number(e.target.value);
                  recalc({ bsr: v && v > 0 ? v : null });
                }}
                placeholder="e.g. 850"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Or Est. Monthly Units (Shopify/Custom)</label>
              <input
                type="number"
                min="1"
                defaultValue={draft.monthlyEstSales ?? ''}
                key={`msales-${draft.id}-${draft.monthlyEstSales ?? 'empty'}`}
                onBlur={(e) => {
                  const v = e.target.value.trim() === '' ? null : Number(e.target.value);
                  recalc({ monthlyEstSales: v && v > 0 ? v : null, ...(v && v > 0 ? { bsr: null } : {}) });
                }}
                placeholder="e.g. 300 units/mo"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {bsr && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-400">Monthly Sales</span>
                  <ProvenanceBadge status={bsr.monthlyUnits.status} compact />
                </div>
                <div className="text-sm font-bold text-white mt-1">
                  {bsr.monthlyUnits.value !== null ? `${bsr.monthlyUnits.value.toLocaleString()} units` : '—'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {bsr.dailyUnits.value !== null ? `~${bsr.dailyUnits.value} units/day` : 'Enter BSR/Vol'}
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-400">Yearly Sales</span>
                  <ProvenanceBadge status={bsr.yearlyUnits.status} compact />
                </div>
                <div className="text-sm font-bold text-slate-100 mt-1">
                  {bsr.yearlyUnits.value !== null ? `${bsr.yearlyUnits.value.toLocaleString()} units` : '—'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">12-month volume</div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-400">Monthly Revenue</span>
                  <ProvenanceBadge status={bsr.monthlyRevenue.status} compact />
                </div>
                <div className="text-sm font-bold text-sky-300 mt-1" title={bsr.monthlyRevenue.source}>
                  {bsr.monthlyRevenue.value !== null
                    ? formatCompactMoney(bsr.monthlyRevenue.value, currency, rates)
                    : '—'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Gross monthly</div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-400">Yearly Revenue</span>
                  <ProvenanceBadge status={bsr.yearlyRevenue.status} compact />
                </div>
                <div className="text-sm font-bold text-sky-200 mt-1" title={bsr.yearlyRevenue.source}>
                  {bsr.yearlyRevenue.value !== null
                    ? formatCompactMoney(bsr.yearlyRevenue.value, currency, rates)
                    : '—'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Annual gross</div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-emerald-500/25 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-300">Monthly Net Profit</span>
                  <ProvenanceBadge status={bsr.monthlyProfit.status} compact />
                </div>
                <div
                  className={`text-sm font-extrabold mt-1 ${
                    bsr.monthlyProfit.value === null
                      ? 'text-slate-500'
                      : bsr.monthlyProfit.value > 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                  title={bsr.monthlyProfit.source}
                >
                  {bsr.monthlyProfit.value !== null
                    ? formatCompactMoney(bsr.monthlyProfit.value, currency, rates)
                    : 'Add real cost'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">After FBA/fees</div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-emerald-500/35 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-emerald-300 font-semibold">Yearly Net Profit</span>
                  <ProvenanceBadge status={bsr.yearlyProfit.status} compact />
                </div>
                <div
                  className={`text-sm font-extrabold mt-1 ${
                    bsr.yearlyProfit.value === null
                      ? 'text-slate-500'
                      : bsr.yearlyProfit.value > 0
                      ? 'text-emerald-300'
                      : 'text-rose-400'
                  }`}
                  title={bsr.yearlyProfit.source}
                >
                  {bsr.yearlyProfit.value !== null
                    ? formatCompactMoney(bsr.yearlyProfit.value, currency, rates)
                    : 'Add real cost'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">12-month net</div>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500">{bsr?.curveNote}</p>
        </div>

        {/* Keepa 90-Day Price History & Alibaba/1688 Direct Verification */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LineChart className="w-4 h-4 text-sky-400" />
              <h4 className="text-sm font-semibold text-white">Keepa Price History &amp; Supplier Links</h4>
            </div>
            <ProvenanceBadge status={keepaData?.status || 'missing'} source={keepaData?.source} compact />
          </div>

          {keepaLoading ? (
            <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
              <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
              Checking Keepa API...
            </div>
          ) : keepaData && keepaData.status === 'verified' && keepaData.stats ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">90-Day Avg</div>
                  <div className="font-bold text-white mt-0.5">
                    {formatMoney(keepaData.stats.avg90PriceUsd, currency, rates)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">90-Day Low</div>
                  <div className="font-bold text-emerald-400 mt-0.5">
                    {formatMoney(keepaData.stats.min90PriceUsd, currency, rates)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">90-Day High</div>
                  <div className="font-bold text-amber-300 mt-0.5">
                    {formatMoney(keepaData.stats.max90PriceUsd, currency, rates)}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-emerald-300">{keepaData.source}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-400 leading-relaxed">
              {keepaData?.source ||
                'Enter an Amazon ASIN above (or add your Keepa API key in Settings) to retrieve verified 90-day Amazon price & BSR charts. No fake historical chart is generated.'}
            </p>
          )}

          {/* Direct Verification Links: Keepa, CamelCamelCamel, Alibaba, 1688, CJ */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {keepaData?.externalLinks?.map((l, i) => (
              <a
                key={i}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-semibold text-sky-300 hover:border-sky-500"
              >
                {l.name} <ExternalLink className="w-3 h-3" />
              </a>
            ))}
            <a
              href={`https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(draft.title)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-semibold text-amber-300 hover:border-amber-500"
            >
              Alibaba Suppliers <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={`https://s.1688.com/selloffer/offer_search.htm?keywords=${encodeURIComponent(draft.title)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-semibold text-orange-300 hover:border-orange-500"
            >
              1688 Factory <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Counterfeit & Brand Authenticity Risk Report */}
      {/* ✨ Ask AI Hunter — research tool inside the product analysis */}
      <AskAIHunter
        products={catalog && catalog.length ? catalog : [draft]}
        unlocked={aiHunterUnlocked}
        onUpgrade={(reason) => onRequireUpgrade?.(reason)}
        variant="panel"
        title="Ask AI Hunter — Research Tools"
      />

      <RiskReportCard
        authenticity={authenticity}
        defaultExpanded={authenticity.level === 'CRITICAL' || authenticity.level === 'HIGH'}
      />

      {/* 1-click private-label differentiation ideas + copyable Alibaba OEM inquiry */}
      <PrivateLabelPanel product={draft} />

      {/* Executive Short Review + Expandable Full Analysis */}
      <ProductReviewCard review={draft.review} currency={currency} rates={rates} />

      {/* Interactive Inputs & Full Cost Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* LEFT: Editable Cost, Supplier & Shipping Inputs */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              <h4 className="text-sm font-semibold text-white">Product Cost &amp; Supplier Inputs (USD)</h4>
            </div>
            <button
              type="button"
              onClick={handleRunSupplierLookup}
              disabled={lookupLoading}
              className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/35 hover:bg-sky-500/25 transition-colors"
            >
              {lookupLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              Supplier Cost Lookup
            </button>
          </div>

          {/* Supplier Lookup Drawer */}
          {supplierLookup && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 p-3 space-y-2.5 text-xs">
              <p className="text-sky-200">{supplierLookup.notice}</p>

              {supplierLookup.liveQuotes.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-emerald-300">Live Verified API Quotes</div>
                  {supplierLookup.liveQuotes.map((q, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">{q.title}</div>
                        <div className="text-[11px] text-slate-400">{q.supplierName} · MOQ {q.moq}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          recalc({
                            supplierCost: { value: q.unitCost, status: 'verified', source: q.source },
                            supplierName: q.supplierName,
                            ...(q.weightLb ? { weightLb: { value: q.weightLb, status: 'verified', source: q.source } } : {}),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold shrink-0"
                      >
                        Use ${q.unitCost.toFixed(2)}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {supplierLookup.benchmarkEstimate && (
                <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-200">
                      Category EXW Benchmark Range: ${supplierLookup.benchmarkEstimate.lowUsd} – ${supplierLookup.benchmarkEstimate.highUsd}
                    </span>
                    <ProvenanceBadge status="estimated" compact />
                  </div>
                  <p className="text-[11px] text-amber-200/80">{supplierLookup.benchmarkEstimate.source}</p>
                  <button
                    type="button"
                    onClick={() =>
                      recalc({
                        supplierCost: {
                          value: supplierLookup.benchmarkEstimate!.midUsd,
                          status: 'estimated',
                          source: supplierLookup.benchmarkEstimate!.source,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" />
                    Apply Mid Estimate (${supplierLookup.benchmarkEstimate.midUsd}) — Marked ESTIMATED
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {supplierLookup.verificationLinks.map((link, i) => (
                  <a
                    key={i}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:text-white hover:border-sky-400"
                  >
                    {link.name}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Selling Price & Supplier Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">Selling Price (USD)</label>
                <ProvenanceBadge status={f.inputs.sellingPrice.status} source={f.inputs.sellingPrice.source} compact />
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                defaultValue={f.inputs.sellingPrice.value ?? ''}
                key={`sp-${draft.id}-${f.inputs.sellingPrice.value ?? 'empty'}`}
                onBlur={(e) =>
                  handleMetricChange('sellingPrice', e.target.value, 'verified', 'User-verified selling price')
                }
                placeholder="Enter real selling price"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder-rose-400/70 focus:outline-none focus:border-sky-500"
              />
              <p className="text-[10px] text-slate-500 truncate">{f.inputs.sellingPrice.source}</p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">Supplier Unit Cost (USD)</label>
                <ProvenanceBadge status={f.inputs.supplierCost.status} source={f.inputs.supplierCost.source} compact />
              </div>
              <input
                id="supplier-cost-input"
                type="number"
                step="0.01"
                min="0"
                defaultValue={f.inputs.supplierCost.value ?? ''}
                key={`sc-${draft.id}-${f.inputs.supplierCost.value ?? 'empty'}`}
                onBlur={(e) =>
                  handleMetricChange('supplierCost', e.target.value, 'verified', 'Verified supplier quote (user entered)')
                }
                placeholder="Enter real supplier cost"
                className={`w-full rounded-xl bg-slate-950 border px-3 py-2 text-sm text-white placeholder-rose-400/70 focus:outline-none focus:border-sky-500 ${
                  f.inputs.supplierCost.status === 'estimated' ? 'border-amber-500/35' : 'border-slate-800'
                }`}
              />
              <p className="text-[10px] text-slate-500 truncate">{f.inputs.supplierCost.source}</p>
              {!autoProfit && f.inputs.supplierCost.value === null && (
                <p className="text-[10px] text-slate-400">
                  Manual calculator — type your real Alibaba quote (Pro Plus auto-fills a 25% baseline instead).
                </p>
              )}
              {f.inputs.supplierCost.status === 'estimated' && (
                <p className="text-[10px] text-amber-300/90">
                  Pre-filled automatically at 25% of the selling price — type your real Alibaba quote and it switches to VER instantly.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Supplier / Factory Name (Optional — scanned for IP risk)</label>
            <input
              type="text"
              value={draft.supplierName || ''}
              onChange={(e) => setDraft({ ...draft, supplierName: e.target.value })}
              onBlur={() => recalc({ supplierName: draft.supplierName })}
              placeholder="e.g. Verified Alibaba Gold Factory, CJ Dropshipping, US Distributor..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Weight & Dimensions */}
          <div className="pt-2 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-sky-400" />
              <span className="text-xs font-semibold text-slate-200">Packaging Weight &amp; Dimensions (for FBA &amp; Freight)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">Weight (lb)</label>
                  <ProvenanceBadge status={f.inputs.weightLb.status} compact />
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={f.inputs.weightLb.value ?? ''}
                  key={`wt-${draft.id}-${f.inputs.weightLb.value ?? 'empty'}`}
                  onBlur={(e) => handleMetricChange('weightLb', e.target.value, 'verified', 'User-verified packaged weight')}
                  placeholder="Enter real weight"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              {(['length', 'width', 'height'] as const).map((dim) => (
                <div key={dim}>
                  <label className="block text-[11px] text-slate-400 mb-1 capitalize">{dim} (in)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    defaultValue={draft.dimensionsIn?.[dim] ?? ''}
                    key={`dim-${dim}-${draft.id}`}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      const prev = draft.dimensionsIn || { length: 0, width: 0, height: 0 };
                      recalc({
                        dimensionsIn: { ...prev, [dim]: Number.isNaN(val) ? 0 : val },
                      });
                    }}
                    placeholder="Opt."
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-sky-500"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Shipping, Duties & Ads */}
          <div className="pt-2 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold text-slate-200">Shipping, Duties &amp; Marketing Assumptions</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Inbound Freight Mode</label>
                <select
                  value={draft.shippingMode || 'sea_ddp'}
                  onChange={(e) => recalc({ shippingMode: e.target.value, inboundShipping: null })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                >
                  {meta.shippingModes.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label} (${m.perKgUsd}/kg · {m.transitDays})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-slate-400">Freight Override ($/unit)</label>
                  <ProvenanceBadge status={f.inputs.inboundShipping.status} compact />
                </div>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  defaultValue={draft.inboundShipping?.value ?? ''}
                  key={`inb-${draft.id}-${draft.inboundShipping?.value ?? 'auto'}`}
                  onBlur={(e) => {
                    if (e.target.value.trim() === '') {
                      recalc({ inboundShipping: null });
                    } else {
                      handleMetricChange('inboundShipping', e.target.value, 'verified', 'User-verified freight quote');
                    }
                  }}
                  placeholder={f.inputs.inboundShipping.value !== null ? `Auto: $${f.inputs.inboundShipping.value}` : 'Auto by weight'}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Import Duty (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  defaultValue={Number(((draft.customsDutyRate || 0) * 100).toFixed(1))}
                  key={`duty-${draft.id}`}
                  onBlur={(e) => recalc({ customsDutyRate: Math.max(0, Number(e.target.value) || 0) / 100 })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {draft.platform === 'amazon' ? (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Amazon PPC TACoS (%)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="60"
                    defaultValue={Number(((draft.adTacosRate || 0) * 100).toFixed(1))}
                    key={`tacos-${draft.id}`}
                    onBlur={(e) => recalc({ adTacosRate: Math.max(0, Number(e.target.value) || 0) / 100 })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              ) : draft.platform === 'tiktok' ? (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Creator / Affiliate Commission (%)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="50"
                    defaultValue={Number(draft.creatorCommissionPct ?? 10)}
                    key={`creator-${draft.id}`}
                    onBlur={(e) =>
                      recalc({ creatorCommissionPct: Math.max(0, Number(e.target.value) || 0) } as Partial<EnrichedProduct>)
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                  />
                </div>
              ) : draft.platform === 'ebay' ? (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">eBay Promoted Listings Ad Rate (%)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="30"
                    defaultValue={Number(((draft.adTacosRate || 0) * 100).toFixed(1))}
                    key={`ebay-ads-${draft.id}`}
                    onBlur={(e) => recalc({ adTacosRate: Math.max(0, Number(e.target.value) || 0) / 100 })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Shopify Ad CPA ($/order)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    defaultValue={draft.shopifyCpa?.value ?? 0}
                    key={`cpa-${draft.id}`}
                    onBlur={(e) =>
                      handleMetricChange('shopifyCpa', e.target.value, 'estimated', 'User ad CPA assumption')
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] text-slate-400">Returns / Damage Buffer (%)</label>
                  {f.active.returnBuffer && <ProvenanceBadge status={f.active.returnBuffer.status} compact />}
                </div>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  data-return-buffer="true"
                  defaultValue={Number(((draft.returnBufferPct || 0) * 100).toFixed(1))}
                  key={`buffer-${draft.id}`}
                  onBlur={(e) => recalc({ returnBufferPct: Math.min(50, Math.max(0, Number(e.target.value) || 0)) / 100 })}
                  placeholder="e.g. 6 — refunds, returns & damaged units"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Real Net Profit = price − landed cost − fees − PPC − this buffer.
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">MOQ (Initial Order Units)</label>
                <input
                  type="number"
                  min="0"
                  defaultValue={draft.moq || 0}
                  key={`moq-${draft.id}`}
                  onBlur={(e) => recalc({ moq: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Fixed Launch Budget ($)</label>
                <input
                  type="number"
                  min="0"
                  defaultValue={draft.fixedLaunchCost || 0}
                  key={`launch-${draft.id}`}
                  onBlur={(e) => recalc({ fixedLaunchCost: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Itemized Fee, Profit & Data Provenance Ledger */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-sky-400" />
                <h4 className="text-sm font-semibold text-white">
                  {draft.platform === 'amazon'
                    ? 'Amazon FBA'
                    : draft.platform === 'shopify'
                      ? 'Shopify DTC'
                      : draft.platform === 'tiktok'
                        ? 'TikTok Shop'
                        : 'eBay'}{' '}
                  Fee &amp; Profit Ledger
                </h4>
              </div>
              <span className="text-[11px] text-slate-400">Display: {currency}</span>
            </div>

            <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden text-xs">
              {[
                { label: 'Selling Price', metric: f.inputs.sellingPrice, bold: true },
                { label: 'Supplier Unit Cost', metric: f.inputs.supplierCost, negative: true },
                { label: 'Inbound Shipping / Freight', metric: f.inputs.inboundShipping, negative: true },
                { label: 'Import Customs / Duties', metric: f.inputs.customsDuty, negative: true },
                { label: '= Landed Unit Cost', metric: f.inputs.landedUnitCost, highlight: 'bg-slate-900/90 font-semibold' },
                ...(draft.platform === 'amazon'
                  ? [
                      { label: 'Amazon Referral Fee', metric: f.amazon.referralFee!, negative: true },
                      {
                        label: `FBA Fulfillment (${f.amazon.fbaFulfillmentFee?.sizeTier || 'Tier'})`,
                        metric: f.amazon.fbaFulfillmentFee!,
                        negative: true,
                      },
                      { label: 'Monthly FBA Storage', metric: f.amazon.storageFee!, negative: true },
                      { label: 'Amazon PPC / Ad Spend', metric: f.amazon.adSpend!, negative: true },
                    ]
                  : draft.platform === 'tiktok'
                    ? [
                        { label: 'TikTok Shop Referral Fee (6%)', metric: f.tiktok!.marketplaceFee!, negative: true },
                        { label: 'Creator / Affiliate Commission', metric: f.tiktok!.creatorCommission!, negative: true },
                        { label: 'Payment Processing (2.9% + $0.30)', metric: f.tiktok!.paymentFee!, negative: true },
                        { label: 'Outbound Fulfillment Shipping', metric: f.tiktok!.outboundShipping!, negative: true },
                      ]
                    : draft.platform === 'ebay'
                      ? [
                          { label: 'eBay Final Value Fee (13.25%)', metric: f.ebay!.marketplaceFee!, negative: true },
                          { label: 'eBay Per-Order Fee ($0.30)', metric: f.ebay!.paymentFee!, negative: true },
                          { label: 'Outbound Fulfillment Shipping', metric: f.ebay!.outboundShipping!, negative: true },
                        ]
                      : [
                          { label: 'Shopify Payment Processing', metric: f.shopify.paymentFee!, negative: true },
                          { label: 'Outbound Fulfillment Shipping', metric: f.shopify.outboundShipping!, negative: true },
                          { label: 'Marketing / Ad CPA', metric: f.shopify.adCpa!, negative: true },
                        ]),
                ...(active.returnBuffer && active.returnBuffer.value !== null && active.returnBuffer.value > 0
                  ? [{ label: 'Returns / Damage Buffer', metric: active.returnBuffer, negative: true }]
                  : []),
                { label: '= Total Platform & Fulfillment Fees', metric: active.totalFees, highlight: 'bg-slate-900/90 font-semibold' },
              ].map((row, idx) => (
                <div key={idx} className={`px-3 py-2.5 flex items-center justify-between gap-2 ${row.highlight || ''}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-slate-200">{row.label}</span>
                      <ProvenanceBadge status={row.metric.status} source={row.metric.source} compact />
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">{row.metric.source}</div>
                  </div>
                  <div
                    className={`font-mono text-xs sm:text-sm shrink-0 ${
                      row.metric.value === null
                        ? 'text-slate-500 italic text-[11px]'
                        : row.negative && row.metric.value > 0
                        ? 'text-slate-300'
                        : 'text-white font-semibold'
                    }`}
                  >
                    {row.metric.value === null
                      ? 'Add real data'
                      : `${row.negative && row.metric.value > 0 ? '-' : ''}${formatMoney(row.metric.value, currency, rates)}`}
                  </div>
                </div>
              ))}

              <div className="px-3 py-3 bg-slate-900 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">Net Profit per Unit</span>
                    <ProvenanceBadge status={active.netProfit.status} source={active.netProfit.source} compact />
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {active.breakEvenUnits.source}
                  </div>
                </div>
                <div
                  className={`font-mono text-base sm:text-lg font-bold ${
                    active.netProfit.value === null
                      ? 'text-rose-400'
                      : active.netProfit.value > 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {active.netProfit.value === null
                    ? 'INCOMPLETE'
                    : formatMoney(active.netProfit.value, currency, rates)}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 pt-2">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Research Notes (saved with product)
            </label>
            <textarea
              rows={2}
              value={draft.notes || ''}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              placeholder="Add supplier contact details, differentiator ideas, keyword volume notes..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
