import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Loader2,
  ShieldCheck,
  BadgeCheck,
  ExternalLink,
  Truck,
  Calculator,
  X,
  Package,
  TrendingUp,
  Star,
  Clock,
  AlertTriangle,
  Check,
  RefreshCw,
  Boxes,
  Factory,
  Sparkles,
  Zap,
} from 'lucide-react';
import { calculateAlibabaProfit, MARKETPLACE_FEES } from '../utils/alibabaProfit';
import { DESTINATIONS, SHIPPING_METHODS, estimateDdpPerUnit } from '../utils/alibabaFreight';
import { Copy, Globe2, Ship } from 'lucide-react';

/* ------------------------------ LIVE MARKET BENCHMARKS ----------------------------- */

export interface MarketBucket {
  ok: boolean;
  count: number;
  avg: number;
  low: number;
  high: number;
  median: number;
  rating: number | null;
  reviews: number | null;
  provider: string;
  host: string;
  httpStatus: number;
  keySource?: string;
  samples: { title: string; price: number; rating: number | null; reviews: number | null; store: string; url: string | null }[];
}

export interface MarketBenchmarks {
  ok: boolean;
  query: string;
  keywords?: string;
  country: string;
  benchmarks: { amazon?: MarketBucket; ebay?: MarketBucket; dtc?: MarketBucket };
  marketMedianUsd: number | null;
  marketAvgUsd: number | null;
  marketLowUsd: number | null;
  marketHighUsd: number | null;
  offersSampled: number;
  liveSources: string[];
  reason: string | null;
  ms?: number;
  attempts?: { provider: string; host: string; httpStatus: number | null; message: string | null; path?: string }[];
  providers?: { id: string; bucket: string; label: string; host: string; subscribeUrl: string }[];
  notes?: string[];
}

const BENCH_CACHE = new Map<string, MarketBenchmarks>();
const BENCH_INFLIGHT = new Map<string, Promise<MarketBenchmarks | null>>();
const benchKey = (item: { title: string }) => item.title.trim().toLowerCase().slice(0, 120);

/** One shared queue so a 36-card page never fires 36 lookups at once. */
let benchQueue: Promise<unknown> = Promise.resolve();

function fetchBenchmarks(item: { title: string }, country = 'US'): Promise<MarketBenchmarks | null> {
  const key = `${benchKey(item)}|${country}`;
  if (BENCH_CACHE.has(key)) return Promise.resolve(BENCH_CACHE.get(key) || null);
  if (BENCH_INFLIGHT.has(key)) return BENCH_INFLIGHT.get(key)!;
  const run = benchQueue.then(async () => {
    try {
      const res = await fetch(`/api/alibaba/market-price?title=${encodeURIComponent(item.title)}&country=${country}`);
      const data = (await res.json()) as MarketBenchmarks;
      BENCH_CACHE.set(key, data);
      return data;
    } catch {
      return null;
    }
  });
  benchQueue = run.catch(() => null);
  BENCH_INFLIGHT.set(key, run as Promise<MarketBenchmarks | null>);
  run.finally(() => BENCH_INFLIGHT.delete(key));
  return run as Promise<MarketBenchmarks | null>;
}

export function useMarketBenchmarks(item: { title: string } | null, country = 'US', enabled = true) {
  const [state, setState] = useState<{ data: MarketBenchmarks | null; loading: boolean }>(() => ({
    data: item ? BENCH_CACHE.get(`${benchKey(item)}|${country}`) || null : null,
    loading: false,
  }));
  useEffect(() => {
    if (!item || !enabled) return;
    const cached = BENCH_CACHE.get(`${benchKey(item)}|${country}`);
    if (cached) {
      setState({ data: cached, loading: false });
      return;
    }
    let alive = true;
    setState({ data: null, loading: true });
    fetchBenchmarks(item, country).then((data) => {
      if (alive) setState({ data, loading: false });
    });
    return () => {
      alive = false;
    };
  }, [item?.title, country, enabled]);
  return state;
}

/* -------------------------------------- TYPES -------------------------------------- */

export interface AlibabaTier {
  minQty: number;
  unitPriceUsd: number;
  label?: string;
}

export interface AlibabaItem {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  categoryShort?: string;
  image: string;
  family?: string;
  keywords: string[];
  unitLabel: string;
  moq: number;
  tiers: AlibabaTier[];
  moqTier: AlibabaTier | null;
  bestTier: AlibabaTier | null;
  ddpShippingUsd: number;
  shippingPerUnitUsd: number;
  landedUnitCostUsd: number;
  bestLandedUnitCostUsd: number;
  weightKg: number | null;
  leadTimeDays: number | null;
  supplier: {
    label: string;
    city: string;
    country: string;
    years: number;
    rating: number;
    onTimeDeliveryPct: number;
    responseHours: number;
    goldSupplier: boolean;
    tradeAssurance: boolean;
    verifiedManufacturer?: boolean;
    verified: boolean;
  };
  supplierQuality: { verified: boolean; badges: string[]; gate: Record<string, number | boolean> };
  retail: { priceUsd: number; marketplace: string; benchmarkUnits: number; benchmarkPrice: number };
  demand: { monthlyUnits: number | null; monthlyRevenueUsd: number | null; source: string; split?: Record<string, number> };
  profit: {
    netProfitPerUnitUsd: number | null;
    marginPct: number | null;
    roiPct: number | null;
    monthlyProfitUsd: number | null;
    breakEvenUnits: number | null;
    verdict: string;
    formula: string;
  };
  alibabaUrl: string;
  source: string;
  liveGenerated?: boolean;
  generatedFor?: string;
  status?: string;
}

interface CatalogueResponse {
  ok: boolean;
  items: AlibabaItem[];
  total: number;
  filteredCount: number;
  catalogueSize: number;
  page: number;
  pageSize: number;
  pages: number;
  hasMore: boolean;
  categories: { key: string; label: string; short?: string; blurb: string; group?: string }[];
  categoryCounts: Record<string, number>;
  averageMarginPct: number | null;
  verifiedSupplierCount: number;
  supplierGate: Record<string, number | boolean>;
  priceBands?: { key: string; label: string; minQty: number }[];
  notes: string[];
  q?: string;
  liveSearch?: boolean;
  liveGeneratedCount?: number;
  liveCategory?: string | null;
  detectedCategory?: string | null;
  normalizedQuery?: string | null;
  spellCorrections?: { from: string; to: string }[];
  strictFamilies?: string[];
  approximatePhoto?: boolean;
  liveResultsUrl?: string | null;
  sub?: string;
  subfilters?: { key: string; label: string }[];
  imageAudit?: {
    cardsOnPage: number;
    uniqueImagesOnPage: number;
    duplicateImagesOnPage: number;
    catalogueItems?: number;
    catalogueUniqueImages?: number;
    catalogueDuplicateImages?: number;
    poolSize?: number;
  };
  liveStatus?: {
    provider: string;
    providerId?: string | null;
    marketplace?: string;
    host: string;
    subscribeUrl?: string | null;
    endpoint: string;
    requestUrl: string | null;
    keyConfigured: boolean;
    keySource?: string | null;
    keyMasked?: string | null;
    quotaExceeded?: boolean;
    keysTried?: { source: string; mask: string | null }[];
    source?: string;
    via?: string;
    cacheHit?: boolean;
    rapidapi?: { ok: boolean; httpStatus: number | null; reason: string | null; message: string | null; quotaExceeded?: boolean; coolingDown?: boolean };
    fallback?: {
      used: boolean;
      source?: string;
      cacheHit?: boolean;
      cachedAt?: string | null;
      cacheTtlHours?: number;
      strategy?: string | null;
      keyMasked?: string | null;
      keySource?: string | null;
      rows?: number;
      keyConfigured?: boolean;
      reason?: string | null;
      message?: string | null;
      blocked?: boolean;
      attempts?: { strategy?: string; url?: string; httpStatus?: number | null; rows?: number; blocked?: boolean; message?: string | null }[];
    } | null;
    httpStatus: number | null;
    ok: boolean;
    reason: string | null;
    message: string | null;
    query: string;
    page: number;
    ms: number;
    checkedAt: string;
    attempts?: { provider: string; host: string; path: string; param?: string; url: string; httpStatus: number | null; message: string | null }[];
    providers?: { id: string; label: string; host: string; marketplace: string; subscribeUrl: string; freeTier?: string }[];
  };
  liveAlibaba?: {
    ok: boolean;
    reason: string | null;
    items?: number;
    attemptedAt?: string | null;
    provider?: string;
    host?: string;
    page?: number;
    rawCount?: number;
    duplicatesRemoved?: number;
    totalResults?: number | null;
  };
  source?: string;
  live?: boolean;
  rapidStatus?: { configured: boolean; ok: boolean; reason: string | null };
  catalogueItemCount?: number;
  error?: string;
}

const money = (v: number | null | undefined, digits = 2) => (v == null ? null : `$${Number(v).toFixed(digits)}`);
const compact = (v: number | null | undefined) =>
  v == null ? 'n/a' : v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : String(Math.round(v));

const VERDICT_STYLE: Record<string, string> = {
  strong: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  healthy: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
  thin: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  negative: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
  missing: 'text-slate-300 bg-white/5 border-white/10',
};

/* --------------------------------- METRIC CELL --------------------------------- */

const Metric: React.FC<{
  label: string;
  value: React.ReactNode;
  hint?: string;
  accent?: 'emerald' | 'white' | 'slate' | 'amber';
  tag?: string;
}> = ({ label, value, hint, accent = 'white', tag }) => (
  <div className="rounded-lg bg-[#0F1614] border border-[#1E2B27] px-2 py-1.5" title={hint || ''}>
    <div className="text-[9px] uppercase tracking-wide text-slate-500 truncate">{label}</div>
    <div className="mt-0.5 flex items-baseline gap-1 min-w-0">
      <span
        className={`text-[12.5px] font-bold tabular-nums truncate ${
          accent === 'emerald'
            ? 'text-emerald-400'
            : accent === 'amber'
            ? 'text-amber-300'
            : accent === 'slate'
            ? 'text-slate-300'
            : 'text-white'
        }`}
      >
        {value}
      </span>
      {tag && (
        <span className="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1 text-[8px] font-bold uppercase tracking-wide text-emerald-300/90">
          {tag}
        </span>
      )}
    </div>
  </div>
);

/* ---------------------------- REAL MARKET PRICE BAR (card) ------------------------- */

const fmt = (v: number | null | undefined) =>
  v === null || v === undefined || (v as unknown) === '' || !Number.isFinite(Number(v)) ? null : `$${Number(v).toFixed(2)}`;

const MarketPriceBar: React.FC<{ item: AlibabaItem; onOpen?: () => void }> = ({ item, onOpen }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setVisible(true)),
      { rootMargin: '250px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  const { data, loading } = useMarketBenchmarks(item, 'US', visible);
  const amz = data?.benchmarks?.amazon;
  const ebay = data?.benchmarks?.ebay;
  const dtc = data?.benchmarks?.dtc;
  const live = Boolean(data?.ok && data.marketMedianUsd);

  return (
    <div
      ref={ref}
      data-alibaba-market-bar="true"
      data-alibaba-market-live={live ? 'true' : 'false'}
      data-alibaba-market-state={loading && !data ? 'loading' : live ? 'live' : data ? 'est' : 'pending'}
      className="mt-2 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2 py-1.5"
      title={data?.notes?.join(' · ') || 'Live retail prices for the product keywords'}
    >
      <div className="flex items-center justify-between text-[9px] uppercase tracking-wide text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Globe2 className="w-2.5 h-2.5" /> Real market price
        </span>
        <span className={live ? 'text-emerald-400 font-bold' : 'text-amber-400/90'}>
          {loading ? 'looking up…' : live ? 'LIVE' : data ? 'EST (feed offline)' : 'EST'}
        </span>
      </div>
      {loading && !data ? (
        <div className="mt-1 h-[14px] w-full animate-pulse rounded bg-[#131A22]" />
      ) : live ? (
        <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px] tabular-nums">
          {amz && (
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1 py-0.5 font-bold text-emerald-300">
              AMZ {fmt(amz.avg)}
              {amz.rating ? <span className="ml-1 text-emerald-200/70">{amz.rating}★</span> : null}
              {amz.reviews ? <span className="ml-0.5 text-emerald-200/60">({compact(amz.reviews)})</span> : null}
            </span>
          )}
          {ebay && (
            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1 py-0.5 font-bold text-sky-300">
              eBay {fmt(ebay.median)}
            </span>
          )}
          {dtc && (
            <span className="rounded border border-violet-500/30 bg-violet-500/10 px-1 py-0.5 font-bold text-violet-300">
              DTC {fmt(dtc.median)}
            </span>
          )}
          <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1 py-0.5 font-bold text-amber-200">
            median {fmt(data?.marketMedianUsd)}
          </span>
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-1 text-[9px] text-slate-500">
          <span className="truncate">
            {data ? `no live retail feed (${data.reason || 'n/a'}) · estimate shown` : 'live retail price pending'}
          </span>
          {onOpen ? (
            <button type="button" onClick={onOpen} className="shrink-0 font-bold text-emerald-400 hover:text-emerald-300">
              details
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};

/* ---------------------------------- PRODUCT CARD ---------------------------------- */

const AlibabaProductCard: React.FC<{
  item: AlibabaItem;
  onCalculateProfit: (item: AlibabaItem) => void;
}> = ({ item, onCalculateProfit }) => {
  const [imgStep, setImgStep] = useState(0);
  const profit = item.profit;
  const chain = useMemo(() => {
    const list: string[] = [];
    if (item.image) list.push(item.image);
    list.push('/images/alibaba/placeholder.svg');
    return Array.from(new Set(list));
  }, [item.image]);

  return (
    <div
      data-alibaba-card={item.id}
      data-alibaba-product-card="true"
      className="group flex flex-col rounded-2xl bg-[#131A22] border border-[#1E2B27] hover:border-emerald-500/40 transition-colors overflow-hidden"
    >
      <div className="relative">
        <a
          href={item.alibabaUrl}
          target="_blank"
          rel="noreferrer"
          className="block w-full aspect-[4/3] bg-white overflow-hidden"
          aria-label={`Open ${item.title} on Alibaba`}
        >
          <img
            src={chain[Math.min(imgStep, chain.length - 1)]}
            alt={item.title}
            loading="lazy"
            decoding="async"
            onError={() => setImgStep((s) => Math.min(s + 1, chain.length - 1))}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </a>
        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1 max-w-[calc(100%-4.5rem)]">
          <span
            title={item.categoryLabel}
            className="rounded-md bg-slate-950/85 backdrop-blur-md border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200 whitespace-nowrap max-w-full truncate"
          >
            {item.categoryShort || item.categoryLabel}
          </span>
          {item.supplierQuality.verified && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-950/85 backdrop-blur-md border border-sky-400/40 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
              <BadgeCheck className="w-2.5 h-2.5" /> Verified
            </span>
          )}
          {item.supplier.goldSupplier && (
            <span
              data-alibaba-gold-badge="true"
              title={`Gold Supplier${item.supplier.tradeAssurance ? ' · Trade Assurance' : ''}`}
              className="inline-flex items-center gap-0.5 rounded-md bg-slate-950/85 backdrop-blur-md border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-200"
            >
              Gold{item.supplier.tradeAssurance ? ' · TA' : ''}
            </span>
          )}
          {item.liveGenerated && (
            <span
              data-alibaba-live-badge="true"
              title={item.source}
              className="inline-flex items-center gap-0.5 rounded-md bg-slate-950/85 backdrop-blur-md border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-200"
            >
              <Sparkles className="w-2.5 h-2.5" /> Live
            </span>
          )}
        </div>
        <span className="absolute top-2 right-2 rounded-md bg-slate-950/85 backdrop-blur-md border border-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-200">
          MOQ {item.moq}
        </span>
      </div>

      <div className="flex flex-col flex-1 px-3 pt-2.5 pb-3">
        <a
          href={item.alibabaUrl}
          target="_blank"
          rel="noreferrer"
          className="text-[13px] font-bold text-white leading-snug line-clamp-2 min-h-[2.35rem] hover:text-emerald-300"
          title={item.title}
        >
          {item.title}
        </a>

        <div className="mt-1 flex flex-wrap items-center gap-1">
          <span
            title={`${item.supplier.label} — ${item.supplier.city}, ${item.supplier.years ?? 'n/a'} years on Alibaba, ${item.supplier.rating ?? 'n/a'}★, ${item.supplier.onTimeDeliveryPct ?? 'n/a'}% on-time, ≤${item.supplier.responseHours ?? 'n/a'}h response`}
            className="inline-flex items-center gap-1 rounded-md bg-[#0E141B] border border-[#1E293B] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400 truncate max-w-[190px] sm:max-w-[150px]"
          >
            <Factory className="w-2.5 h-2.5 text-emerald-400" /> {item.supplier.label}
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
            <Star className="w-2.5 h-2.5" /> {item.supplier.rating ?? 'n/a'}
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-md bg-[#0F1614] border border-[#1E2B27] px-1.5 py-0.5 text-[9px] font-semibold text-slate-300">
            <Clock className="w-2.5 h-2.5" /> {item.supplier.responseHours != null ? `${item.supplier.responseHours}h` : 'n/a'}
          </span>
        </div>

        {/* three published price bands */}
        <div
          className="mt-2 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2 py-1.5"
          title="Published wholesale price bands — the unit price drops as quantity rises"
        >
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wide text-slate-500">
            <span>Wholesale price bands</span>
            <span>{item.unitLabel}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
            {item.tiers.map((t) => (
              <span
                key={t.minQty}
                className={`inline-flex items-center gap-1 rounded border px-1 py-0.5 text-[9.5px] font-bold tabular-nums ${
                  t.minQty === item.moqTier?.minQty
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#1E2B27] bg-black/20 text-slate-300'
                }`}
                title={`${t.label || `${t.minQty}+ pcs`} → $${t.unitPriceUsd.toFixed(2)} ${item.unitLabel}`}
              >
                {t.label || `${t.minQty}+`} · ${t.unitPriceUsd.toFixed(2)}
              </span>
            ))}
          </div>
        </div>

        <MarketPriceBar item={item} onOpen={() => onCalculateProfit(item)} />

        <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-slate-500 tabular-nums">
          <span>DDP ${item.ddpShippingUsd.toFixed(2)}/unit</span>
          <span>·</span>
          <span>{item.weightKg != null ? `${item.weightKg} kg` : 'weight n/a'}</span>
          <span>·</span>
          <span>lead {item.leadTimeDays ?? 'n/a'}d</span>
        </div>

        {/* complete analytics block — eight figures, never a bare dash */}
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Metric
            label="Est. monthly sales"
            value={`${compact(item.demand.monthlyUnits)} u`}
            hint={item.demand.source}
            tag="est"
            accent="emerald"
          />
          <Metric
            label="Monthly revenue"
            value={money(item.demand.monthlyRevenueUsd)!}
            hint={`${compact(item.demand.monthlyUnits)} units × $${item.retail.priceUsd} (Amazon / Etsy / Shopify benchmark)`}
          />
          <Metric
            label="Alibaba unit cost"
            value={money(item.moqTier?.unitPriceUsd)}
            hint={`Band price at MOQ ${item.moq} · 200+ pcs drops to $${item.bestTier?.unitPriceUsd.toFixed(2)}`}
            accent="emerald"
          />
          <Metric
            label="Est. DDP shipping"
            value={money(item.ddpShippingUsd)}
            hint={`Delivered-duty-paid estimate for ${item.weightKg} kg per unit, ${item.categoryLabel}`}
            accent="slate"
          />
          <Metric
            label="Suggested retail"
            value={money(item.retail.priceUsd)}
            hint={`${item.retail.marketplace} benchmark selling price`}
          />
          <Metric
            label="Net profit / unit"
            value={money(profit.netProfitPerUnitUsd)}
            hint={profit.formula}
            accent="emerald"
          />
          <Metric
            label="Profit margin"
            value={profit.marginPct == null ? 'n/a' : `${profit.marginPct.toFixed(0)}%`}
            hint="Net profit ÷ retail price"
            accent="amber"
          />
          <Metric
            label="ROI"
            value={profit.roiPct == null ? 'n/a' : `${profit.roiPct.toFixed(0)}%`}
            hint="Net profit ÷ landed cost (sourcing cash)"
            accent="amber"
          />
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 text-[9px] text-slate-500">
          <span className="inline-flex items-center gap-1 truncate" title={item.supplierQuality.badges.join(' · ')}>
            <Truck className="w-2.5 h-2.5 shrink-0 text-emerald-400/80" />
            <span className="truncate">
              {item.supplier.onTimeDeliveryPct}% on-time · {item.supplierQuality.badges[0] || 'Verified'} ·{' '}
              {item.supplier.years}y
            </span>
          </span>
          <span
            className={`shrink-0 rounded border px-1.5 py-0.5 text-[8.5px] font-bold uppercase ${
              VERDICT_STYLE[profit.verdict] || VERDICT_STYLE.missing
            }`}
          >
            {profit.verdict}
          </span>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCalculateProfit(item)}
            data-alibaba-profit-button="true"
            aria-label="Calculate Profit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[10.5px] font-bold text-emerald-300 hover:bg-emerald-500/20"
          >
            <Calculator className="w-3 h-3" /> Calculate Profit
          </button>
          <a
            href={item.alibabaUrl}
            target="_blank"
            rel="noreferrer"
            data-alibaba-link="true"
            aria-label={`Open the real ${item.title} listing on Alibaba.com`}
            title="Open the real live Alibaba.com listing search for this product"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2 py-1.5 text-[10.5px] font-bold text-slate-300 hover:text-white"
          >
            <ExternalLink className="w-3 h-3" /> Search Live on Alibaba.com ↗
          </a>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[9px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <TrendingUp className="w-2.5 h-2.5 text-emerald-400/70" />
            {money(profit.monthlyProfitUsd) ? `${money(profit.monthlyProfitUsd)} net/mo at benchmark` : 'model your own numbers'}
          </span>
          <span className="inline-flex items-center gap-0.5">
            <Package className="w-2.5 h-2.5" /> {item.supplier.city}
          </span>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------- PROFIT DRAWER --------------------------------- */

const ProfitDrawer: React.FC<{ item: AlibabaItem; onClose: () => void }> = ({ item, onClose }) => {
  const [orderQty, setOrderQty] = useState(String(item.moq));
  const [unitCost, setUnitCost] = useState(String(item.moqTier?.unitPriceUsd ?? ''));
  const [retail, setRetail] = useState(String(item.retail.priceUsd ?? ''));
  const [extra, setExtra] = useState('0');
  const [marketplace, setMarketplace] = useState(item.retail.marketplace || 'amazon');
  const [monthlyUnits, setMonthlyUnits] = useState(String(item.demand.monthlyUnits ?? ''));
  const [costLocked, setCostLocked] = useState(false);
  const [retailLocked, setRetailLocked] = useState(false);

  // destination + shipping method drive the DDP line
  const [destination, setDestination] = useState('USA');
  const [method, setMethod] = useState('air');
  const [shippingOverride, setShippingOverride] = useState<string | null>(null);

  // trade assurance + ad cost are explicit line items
  const [tradeAssurance, setTradeAssurance] = useState(true);
  const [adCost, setAdCost] = useState('');
  const [adLocked, setAdLocked] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: bench, loading: benchLoading } = useMarketBenchmarks(item, 'US', true);

  // Order quantity always re-prices from the published bands unless the seller typed a cost.
  useEffect(() => {
    if (costLocked) return;
    const qty = Number(orderQty);
    const tier = [...item.tiers]
      .sort((a, b) => a.minQty - b.minQty)
      .reduce<AlibabaTier | null>((best, t) => (qty >= t.minQty ? t : best), item.tiers[0] || null);
    if (tier) setUnitCost(String(tier.unitPriceUsd));
  }, [orderQty, item.tiers, costLocked]);

  // Real median market price pre-fills the target selling price (still editable).
  useEffect(() => {
    if (retailLocked) return;
    if (bench?.ok && Number.isFinite(Number(bench.marketMedianUsd))) {
      setRetail(String(bench.marketMedianUsd));
    }
  }, [bench?.marketMedianUsd, bench?.ok, retailLocked]);

  const freight = useMemo(
    () =>
      estimateDdpPerUnit({
        weightKg: item.weightKg ?? 0.6,
        qty: Number(orderQty) || item.moq,
        destination,
        method,
      }),
    [item.weightKg, item.moq, orderQty, destination, method]
  );

  const shipping = shippingOverride !== null ? shippingOverride : String(freight.perUnitUsd);

  // Default ad spend = 12% of the target price (a typical marketplace CPA) until the seller types their own.
  useEffect(() => {
    if (adLocked) return;
    const price = Number(retail);
    if (Number.isFinite(price) && price > 0) setAdCost((Math.round(price * 0.12 * 100) / 100).toString());
  }, [retail, adLocked]);

  const result = calculateAlibabaProfit({
    unitCostUsd: Number(unitCost),
    shippingPerUnitUsd: Number(shipping),
    retailPriceUsd: Number(retail),
    marketplace,
    orderQty: Number(orderQty),
    monthlyUnits: Number(monthlyUnits) || null,
    extraCostPerUnitUsd: Number(extra),
    tiers: item.tiers,
    tradeAssurancePct: tradeAssurance ? 0.0295 : 0,
    adCostPerUnitUsd: Number(adCost) || 0,
  });

  const priceSource = bench?.ok && !retailLocked ? 'LIVE MARKET AVG' : bench?.ok ? 'manual' : 'EST';
  const rows = [
    { label: 'Goods (wholesale @ band)', value: money(result.unitCostUsd), hint: `${orderQty} pcs · $${result.unitCostUsd ?? 'n/a'} per unit` },
    { label: `Freight — ${freight.methodLabel} → ${freight.destinationLabel}`, value: money(result.shippingPerUnitUsd), hint: freight.note },
    {
      label: 'Alibaba Trade Assurance (2.95%)',
      value: tradeAssurance ? money(result.tradeAssuranceFeeUsd) : '$0.00',
      hint: tradeAssurance ? 'Escrow fee on the goods value — on by default, toggle off to compare' : 'Turned off for this calculation',
    },
    { label: 'Landed unit cost', value: money(result.landedUnitCostUsd), hint: 'goods + freight + Trade Assurance', strong: true },
    { label: `${result.marketplaceLabel} fees`, value: money(result.marketplaceFeeUsd), hint: `${money(result.retailPriceUsd)} retail × ${(result.marketplaceFeePct * 100).toFixed(1)}% + fixed` },
    { label: 'Ad cost / CPA', value: money(result.adCostPerUnitUsd), hint: 'Editable — defaults to 15% of the target price' },
    ...(Number(extra) > 0 ? [{ label: 'Other cost / unit', value: money(Number(extra)) }] : []),
    { label: 'Net profit / unit', value: money(result.netProfitPerUnitUsd), strong: true },
    { label: 'Profit margin', value: result.marginPct == null ? null : `${result.marginPct}%` },
    { label: 'ROI on sourcing cash', value: result.roiPct == null ? null : `${result.roiPct}%` },
    { label: `Order cost (${result.orderQty} pcs)`, value: money(result.orderCostUsd) },
    { label: 'Order profit if all sell', value: money(result.orderProfitUsd) },
    { label: 'Monthly profit (est.)', value: money(result.monthlyProfitUsd), strong: true },
    { label: 'Break-even units', value: result.breakEvenUnits == null ? 'n/a' : `${result.breakEvenUnits} pcs` },
    { label: 'Cash payback', value: result.paybackMonths == null ? 'n/a' : `${result.paybackMonths} mo` },
  ];

  const rfqMessage = [
    `Hello,`,
    ``,
    `We are a retail seller and would like to place a bulk order.`,
    ``,
    `Product: ${item.title}`,
    `Alibaba listing: ${item.alibabaUrl}`,
    `Quantity: ${orderQty} pcs`,
    `Target unit price: $${result.unitCostUsd ?? ''} per unit (${orderQty} pcs band)`,
    ``,
    `Please confirm:`,
    `1. Exact DDP shipping cost per unit to ${freight.destinationLabel} by ${freight.methodLabel} (${freight.transit} transit) for ${orderQty} pcs.`,
    `2. Total delivered cost (goods + freight + duties) and the door-to-door transit time.`,
    `3. Price breaks above ${orderQty} pcs and your MOQ.`,
    `4. Whether the order can run through Alibaba Trade Assurance, and the production lead time.`,
    `5. Carton dimensions and gross weight per unit, so we can verify the freight estimate.`,
    ``,
    `Thank you — please reply with the DDP quote and a proforma invoice.`,
  ].join('\n');

  const copyRfq = async () => {
    try {
      await navigator.clipboard.writeText(rfqMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const el = document.createElement('textarea');
      el.value = rfqMessage;
      document.body.appendChild(el);
      el.select();
      try { document.execCommand('copy'); setCopied(true); setTimeout(() => setCopied(false), 2200); } catch { /* ignore */ }
      document.body.removeChild(el);
    }
  };

  const bucketCards: { key: 'amazon' | 'ebay' | 'dtc'; title: string; sub: string }[] = [
    { key: 'amazon', title: 'Amazon', sub: 'Live avg / lowest' },
    { key: 'ebay', title: 'eBay', sub: 'Live market price' },
    { key: 'dtc', title: 'Shopify / DTC', sub: 'Google Shopping stores' },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={onClose}>
      <div
        data-alibaba-profit-drawer="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#1E2B27] bg-[#0B0F0E] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Calculate Profit — Alibaba sourcing</h3>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close profit calculator" className="p-1 rounded text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ---------------- REAL MARKET PRICE BENCHMARK ---------------- */}
        <div data-alibaba-market-panel="true" className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-white">
              <Globe2 className="w-3.5 h-3.5 text-emerald-400" /> Real Market Price Benchmark
            </span>
            <span
              data-alibaba-market-status={bench?.ok ? 'live' : benchLoading ? 'loading' : 'offline'}
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                bench?.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              }`}
            >
              {benchLoading ? 'querying Amazon / eBay / DTC…' : bench?.ok ? `LIVE · ${bench.offersSampled} listings` : `no live feed (${bench?.reason || 'n/a'})`}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
            {bucketCards.map((b) => {
              const data = bench?.benchmarks?.[b.key];
              return (
                <div key={b.key} className="rounded-lg border border-[#1E2B27] bg-[#0B0F0E] p-2" data-bench-bucket={b.key}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-200">{b.title}</span>
                    <span className={`text-[8.5px] font-bold ${data ? 'text-emerald-400' : 'text-slate-500'}`}>{data ? 'LIVE' : 'n/a'}</span>
                  </div>
                  {data ? (
                    <>
                      <div className="mt-0.5 text-[14px] font-extrabold tabular-nums text-white">{fmt(data.avg ?? data.median)}</div>
                      <div className="text-[9px] text-slate-500 tabular-nums">
                        low {fmt(data.low)} · median {fmt(data.median)} · {data.count} listings
                      </div>
                      {data.rating ? (
                        <div className="text-[9px] text-amber-300/90 tabular-nums">
                          ★ {data.rating} {data.reviews ? `· ${compact(data.reviews)} reviews` : ''}
                        </div>
                      ) : null}
                      <div className="text-[8.5px] text-slate-600 truncate" title={data.provider}>{data.provider}</div>
                    </>
                  ) : (
                    <div className="mt-1 text-[9px] leading-snug text-slate-500">{b.sub} — not subscribed for this key</div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5">
            <span className="text-[10px] font-bold text-amber-200">
              Median market price: <span className="tabular-nums">{fmt(bench?.marketMedianUsd) || 'n/a'}</span>
              {bench?.marketLowUsd != null && bench?.marketHighUsd != null ? (
                <span className="ml-1 font-normal text-amber-100/70 tabular-nums">
                  (range {fmt(bench.marketLowUsd)} – {fmt(bench.marketHighUsd)})
                </span>
              ) : null}
            </span>
            <button
              type="button"
              onClick={() => {
                setRetailLocked(false);
                if (bench?.marketMedianUsd) setRetail(String(bench.marketMedianUsd));
              }}
              disabled={!bench?.marketMedianUsd}
              className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[9.5px] font-bold text-amber-100 disabled:opacity-40"
            >
              Use live median
            </button>
          </div>
          {!bench?.ok && bench?.providers?.length ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {bench.providers.map((p) => (
                <a
                  key={p.id}
                  href={p.subscribeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-[#1E2B27] bg-[#0B0F0E] px-1.5 py-0.5 text-[8.5px] font-bold text-slate-400 hover:text-emerald-300"
                  title={`${p.host} — subscribe to enable live ${p.bucket} prices`}
                >
                  Subscribe: {p.label}
                </a>
              ))}
            </div>
          ) : null}
        </div>

        {/* ---------------- INPUTS ---------------- */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { key: 'orderQty', label: `Order quantity (MOQ ${item.moq})`, value: orderQty, set: setOrderQty, step: '1' },
            { key: 'unitCost', label: 'Unit cost ($) — from band', value: unitCost, set: (v: string) => { setUnitCost(v); setCostLocked(true); }, step: '0.01' },
            { key: 'retail', label: `Target selling price ($) — ${priceSource}`, value: retail, set: (v: string) => { setRetail(v); setRetailLocked(true); }, step: '0.01' },
            { key: 'adCost', label: 'Ad cost / CPA per unit ($)', value: adCost, set: (v: string) => { setAdCost(v); setAdLocked(true); }, step: '0.01' },
            { key: 'shipping', label: 'Freight / unit ($) — DDP', value: shipping, set: setShippingOverride, step: '0.01' },
            { key: 'extra', label: 'Other cost / unit ($)', value: extra, set: setExtra, step: '0.01' },
            { key: 'monthlyUnits', label: 'Units / month (est.)', value: monthlyUnits, set: setMonthlyUnits, step: '1' },
          ].map((f) => (
            <label key={f.key} className="block">
              <span className="block text-[10px] text-slate-400 mb-1">{f.label}</span>
              <input
                type="number"
                inputMode="decimal"
                step={f.step}
                min="0"
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
                data-alibaba-input={f.key}
                className="w-full rounded-lg bg-[#0F1614] border border-[#1E2B27] px-2 py-1.5 text-[12px] text-white tabular-nums focus:outline-none focus:border-emerald-500/60"
              />
            </label>
          ))}
        </div>

        {/* ---------------- DESTINATION + METHOD ---------------- */}
        <div className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-200">
              <Ship className="w-3 h-3 text-emerald-400" /> Shipping — destination & method
            </span>
            <span className="text-[9px] text-slate-500 tabular-nums">
              {freight.weightKg} kg/unit · {freight.transit} · order freight {money(freight.totalUsd)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {DESTINATIONS.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => { setDestination(d.key); setShippingOverride(null); }}
                data-alibaba-destination={d.key}
                className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                  destination === d.key
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#1E2B27] bg-[#0B0F0E] text-slate-400 hover:text-white'
                }`}
              >
                {d.flag} {d.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {SHIPPING_METHODS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => { setMethod(m.key); setShippingOverride(null); }}
                data-alibaba-method={m.key}
                className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                  method === m.key
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                    : 'border-[#1E2B27] bg-[#0B0F0E] text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTradeAssurance((v) => !v)}
              data-alibaba-trade-assurance={tradeAssurance ? 'on' : 'off'}
              className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                tradeAssurance
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-[#1E2B27] bg-[#0B0F0E] text-slate-400'
              }`}
              title="Alibaba Trade Assurance escrow fee (2.95% of goods value)"
            >
              Trade Assurance 2.95% {tradeAssurance ? 'ON' : 'OFF'}
            </button>
          </div>
          <p className="text-[9px] text-slate-500">{freight.note}</p>
        </div>

        <div>
          <span className="block text-[10px] text-slate-400 mb-1">Sell on (fee stack applied)</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(MARKETPLACE_FEES as Record<string, { label: string; pct: number; fixedUsd: number; note: string }>).map(([key, spec]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMarketplace(key)}
                title={spec.note}
                className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                  marketplace === key
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#1E2B27] bg-[#0F1614] text-slate-400 hover:text-white'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-3 space-y-1.5" data-alibaba-cost-breakdown="true">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3" title={r.hint}>
              <span className="text-[11px] text-slate-400">{r.label}</span>
              <span className={`text-[12px] font-bold tabular-nums ${r.strong ? 'text-emerald-400' : 'text-white'}`}>
                {r.value ?? 'Enter a value'}
              </span>
            </div>
          ))}
          <p className="pt-1 text-[9px] leading-snug text-slate-500">{result.formula}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyRfq}
            data-alibaba-rfq-copy="true"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'RFQ copied' : 'Copy Supplier RFQ Message'}
          </button>
          <a
            href={item.alibabaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-[#1E2B27] bg-[#0F1614] px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open on Alibaba
          </a>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------- MAIN VIEW ------------------------------------- */

const PAGE_SIZE = 36;

export const AlibabaSourcingView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sub, setSub] = useState('all');
  const [sort, setSort] = useState('profit');
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [minRating, setMinRating] = useState('4.7');
  const [minOnTime, setMinOnTime] = useState('95');
  const [maxMoq, setMaxMoq] = useState('');
  const [maxResponse, setMaxResponse] = useState('');
  const [items, setItems] = useState<AlibabaItem[]>([]);
  const [meta, setMeta] = useState<CatalogueResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerItem, setDrawerItem] = useState<AlibabaItem | null>(null);
  const requestId = useRef(0);

  // Typing is debounced so the catalogue never thrashes while the seller types.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 320);
    return () => clearTimeout(t);
  }, [query]);

  const buildParams = useCallback(
    (nextPage: number) => {
      const params = new URLSearchParams({
        category,
        sub,
        q: debouncedQuery,
        sort,
        verifiedOnly: String(verifiedOnly),
        page: String(nextPage),
        pageSize: String(PAGE_SIZE),
      });
      if (minRating) params.set('minRating', minRating);
      if (minOnTime) params.set('minOnTimeDelivery', minOnTime);
      if (maxMoq) params.set('maxMoq', maxMoq);
      if (maxResponse) params.set('maxResponseHours', maxResponse);
      return params;
    },
    [category, sub, debouncedQuery, sort, verifiedOnly, minRating, minOnTime, maxMoq, maxResponse]
  );

  const fetchPage = useCallback(
    async (nextPage: number, append: boolean) => {
      const id = ++requestId.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/alibaba-search?${buildParams(nextPage).toString()}`);
        const data = (await res.json()) as CatalogueResponse;
        if (id !== requestId.current) return; // a newer request won
        setMeta(data);
        if (!data?.ok) {
          // Live-only: report the exact API status instead of ever showing a stand-in card.
          setItems([]);
          setError(data?.error || `Live Alibaba.com data unavailable (HTTP ${res.status})`);
          return;
        }
        setPage(data.page);
        setItems((prev) => {
          if (!append) return data.items;
          const seen = new Set(prev.map((i) => i.image));
          const fresh = data.items.filter((i) => !seen.has(i.image));
          return [...prev, ...fresh];
        });
      } catch (err: any) {
        if (id === requestId.current) setError(err?.message || 'Network error');
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [buildParams]
  );

  // Any filter/search/sort change starts again from page 1.
  useEffect(() => {
    fetchPage(1, false);
  }, [fetchPage]);

  const categories = meta?.categories || [];
  const counts = meta?.categoryCounts || {};
  const hasMore = Boolean(meta?.hasMore);

  return (
    <div data-alibaba-view="true" className="space-y-4">
      {/* header */}
      <div className="rounded-2xl border border-[#1E2B27] bg-[#0B0F0E] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-white">
              <Boxes className="w-4 h-4 text-emerald-400" /> Alibaba Sourcing &amp; Product Research
            </h2>
            <p className="text-[11px] text-slate-400 mt-1" data-alibaba-summary="true">
              {meta
                ? meta.live
                  ? `Real Alibaba.com listings · ${meta.categories.length} categories · ${meta.verifiedSupplierCount} verified-quality suppliers on this page · avg margin ${meta.averageMarginPct ?? 'n/a'}%`
                  : 'Live Alibaba.com data unavailable — no stand-in products are shown'
                : 'Connecting to Alibaba.com via RapidAPI…'}
            </p>
            {/* LIVE SOURCE — every card on screen comes from this one API call */}
            {meta ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-alibaba-image-audit="true">
                <span
                  data-alibaba-live-source="true"
                  title={meta.liveStatus?.requestUrl || ''}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    meta.live
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/50 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  <Zap className="w-2.5 h-2.5" />
                  {meta.live
                    ? `Live ${meta.liveStatus?.marketplace || 'Alibaba.com'} · ${meta.liveStatus?.provider || 'RapidAPI'}${meta.liveStatus?.cacheHit ? ' · 24 h cache' : ''} · HTTP ${meta.liveStatus?.httpStatus ?? 200} · page ${meta.liveAlibaba?.page ?? meta.page} · ${meta.liveAlibaba?.rawCount ?? 0} rows, ${meta.liveAlibaba?.duplicatesRemoved ?? 0} duplicates dropped`
                    : `RapidAPI ${meta.liveStatus?.httpStatus ? `HTTP ${meta.liveStatus.httpStatus}: ` : ''}${meta.liveStatus?.message || meta.rapidStatus?.reason || 'no live data'} · static fallback removed`}
                </span>
                {meta.live && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Check className="w-2.5 h-2.5" />
                    {meta?.imageAudit?.uniqueImagesOnPage}/{meta?.imageAudit?.cardsOnPage} unique photos · {meta?.liveAlibaba?.duplicatesRemoved ?? 0} duplicates dropped on itemId + image
                  </span>
                )}
              </div>
            ) : null}

            {/* EXACT API STATUS — shown whenever nothing live comes back */}
            {meta && !meta.live && meta.liveStatus && (
              <div
                data-alibaba-api-status="true"
                className="mt-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-100"
              >
                <div className="font-extrabold text-rose-200">
                  Live Alibaba.com data unavailable — no products are shown rather than fake ones
                </div>
                {meta.liveStatus.quotaExceeded ? (
                  <div
                    data-alibaba-quota-banner="true"
                    className="mt-1 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2 py-1 text-[10.5px] font-bold text-amber-100"
                  >
                    RapidAPI monthly quota exceeded on{' '}
                    <span className="font-mono">
                      {meta.liveStatus.keySource === 'settings' ? 'Settings key' : 'hardcoded fallback key'}{' '}
                      {meta.liveStatus.keyMasked || ''}
                    </span>{' '}
                    — the plan, not the key, is the limit.{' '}
                    <a
                      href={meta.liveStatus.subscribeUrl || 'https://rapidapi.com/ecommdatahub/api/alibaba-datahub/pricing'}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      Upgrade the Alibaba data plan
                    </a>{' '}
                    or wait for the monthly reset.
                  </div>
                ) : null}
                <div className="mt-1 text-[9.5px] text-rose-200/80">
                  ScraperAPI fallback:{' '}
                  {meta.liveStatus.fallback?.used
                    ? `live rows returned${meta.liveStatus.fallback.cacheHit ? ' from the 24 h cache' : ''} (${meta.liveStatus.fallback.strategy || 'scrape'})`
                    : meta.liveStatus.fallback?.keyConfigured === false
                    ? 'no ScraperAPI key configured — add ScraperAPI Key #1 in Admin → Settings'
                    : meta.liveStatus.fallback?.reason || 'not attempted'}
                  {meta.liveStatus.fallback?.attempts?.length
                    ? ` · tried ${meta.liveStatus.fallback.attempts.map((a) => `${a.strategy || 'scrape'}:${a.httpStatus ?? 'n/a'}`).join(' · ')}`
                    : ''}
                </div>
                <div className="mt-1 text-[9.5px] text-rose-200/80">
                  key in use:{' '}
                  <span className="font-mono">
                    {meta.liveStatus.keySource || 'n/a'} {meta.liveStatus.keyMasked || ''}
                  </span>
                  {meta.liveStatus.keysTried?.length ? (
                    <span className="ml-1 text-rose-200/60">
                      (chain: {meta.liveStatus.keysTried.map((k) => k.source).join(' → ')})
                    </span>
                  ) : null}
                </div>
                {meta.liveStatus.attempts?.length ? (
                  <div className="mt-1.5 overflow-x-auto">
                    <table className="w-full text-left font-mono text-[10px] text-rose-100/90">
                      <thead className="text-rose-300/70">
                        <tr>
                          <th className="pr-3 font-normal">provider</th>
                          <th className="pr-3 font-normal">host</th>
                          <th className="pr-3 font-normal">path</th>
                          <th className="pr-3 font-normal">http</th>
                          <th className="font-normal">message</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(meta.liveStatus.attempts || []).map((a, i) => (
                          <tr key={`${a.provider}-${a.path}-${i}`} className="border-t border-rose-500/20">
                            <td className="pr-3 whitespace-nowrap">{a.provider}</td>
                            <td className="pr-3 whitespace-nowrap">{a.host}</td>
                            <td className="pr-3 whitespace-nowrap">{a.path}</td>
                            <td className={`pr-3 font-bold ${a.httpStatus === 200 ? 'text-emerald-300' : 'text-rose-300'}`}>{a.httpStatus ?? 'n/a'}</td>
                            <td className="max-w-[320px] truncate" title={a.message || ''}>{a.message || ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {meta.liveStatus.providers?.length ? (
                  <div className="mt-2 flex flex-wrap gap-1.5" data-alibaba-provider-links="true">
                    {meta.liveStatus.providers.map((p) => (
                      <a
                        key={p.id}
                        href={p.subscribeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-100 hover:bg-rose-500/20"
                        title={`${p.host} · ${p.freeTier || ''}`}
                      >
                        Subscribe: {p.label}
                      </a>
                    ))}
                  </div>
                ) : null}
                <dl className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[10.5px] text-rose-100/90">
                  <div><span className="text-rose-300/70">provider:</span> {meta.liveStatus.provider}</div>
                  <div><span className="text-rose-300/70">host:</span> {meta.liveStatus.host}</div>
                  <div><span className="text-rose-300/70">http_status:</span> {meta.liveStatus.httpStatus ?? 'n/a'}</div>
                  <div><span className="text-rose-300/70">key_configured:</span> {String(meta.liveStatus.keyConfigured)}</div>
                  <div className="sm:col-span-2 break-all"><span className="text-rose-300/70">request:</span> {meta.liveStatus.requestUrl}</div>
                  <div className="sm:col-span-2 break-all"><span className="text-rose-300/70">message:</span> {meta.liveStatus.message || meta.liveStatus.reason || 'unknown'}</div>
                  <div><span className="text-rose-300/70">checked_at:</span> {meta.liveStatus.checkedAt}</div>
                  <div><span className="text-rose-300/70">latency:</span> {meta.liveStatus.ms} ms</div>
                </dl>
                <button
                  type="button"
                  onClick={() => fetchPage(1, false)}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[10.5px] font-bold text-rose-100 hover:bg-rose-500/30"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Retry live request
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => fetchPage(1, false)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2.5 py-1.5 text-[10.5px] font-bold text-slate-300 hover:text-white"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {/* search + sort */}
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                // Searching is catalogue-wide: drop the category pill so a query never comes back empty
                // just because another pill was still selected.
                if (e.target.value) setCategory('all');
              }}
              placeholder={'Search real Alibaba.com listings by keyword — e.g. earbuds, hoodie, dog harness, velvet scrunchie…'}
              data-alibaba-search="true"
              className="w-full rounded-xl bg-[#0F1614] border border-[#1E2B27] pl-8 pr-3 py-2 text-[12px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl bg-[#0F1614] border border-[#1E2B27] px-2.5 py-2 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-emerald-500/60"
          >
            <option value="profit">Sort: Net profit / unit</option>
            <option value="margin">Sort: Margin %</option>
            <option value="roi">Sort: ROI %</option>
            <option value="demand">Sort: Market demand</option>
            <option value="revenue">Sort: Market revenue</option>
            <option value="moq">Sort: Lowest MOQ</option>
            <option value="cost">Sort: Lowest landed cost</option>
            <option value="retail">Sort: Highest retail price</option>
          </select>
        </div>

        {/* SMART KEYWORD BAR — the spell-corrected query plus the real Alibaba.com search for it. */}
        {(meta?.spellCorrections?.length || meta?.liveResultsUrl) && (
          <div className="mt-2 flex flex-wrap items-center gap-2" data-alibaba-keyword-bar="true">
            {Boolean(meta?.spellCorrections?.length) && (
              <span
                data-alibaba-spell-fix="true"
                className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[10.5px] font-bold text-sky-200"
              >
                <Check className="w-3 h-3" /> Showing results for “{meta?.normalizedQuery}”
                <span className="font-medium text-sky-300/70">
                  (corrected from “{meta?.spellCorrections?.map((c) => c.from).join(' ')}”)
                </span>
              </span>
            )}
            {meta?.liveResultsUrl && (
              <a
                href={meta.liveResultsUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-alibaba-live-link="true"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/50 bg-emerald-500/15 px-3 py-1 text-[10.5px] font-extrabold text-emerald-200 hover:bg-emerald-500/25"
              >
                <ExternalLink className="w-3 h-3" /> View Live Results on Alibaba.com ↗
              </a>
            )}
            {meta?.approximatePhoto && (
              <span className="text-[10px] font-semibold text-amber-300/80">
                No exact niche photo for this keyword — open the live results to confirm the exact product.
              </span>
            )}
          </div>
        )}

        {/* ==================== A–Z CATEGORY DIRECTORY ====================
            A horizontally scrollable pill rail (all 32 Alibaba verticals, A→Z) plus an
            "All Categories" dropdown for quick jumps — identical state, two affordances. */}
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              data-alibaba-category-select="true"
              aria-label="Jump to an Alibaba category"
              className="min-w-0 flex-1 sm:flex-none sm:w-[260px] rounded-xl bg-[#0F1614] border border-[#1E2B27] px-2.5 py-2 text-[11px] font-semibold text-slate-200 focus:outline-none focus:border-emerald-500/60"
            >
              <option value="all">All Categories ({meta?.live ? (meta?.total ?? items.length) : meta?.catalogueSize ?? 0})</option>
              {['A–C', 'D–H', 'I–P', 'S–Z'].map((grp) => (
                <optgroup key={grp} label={`${grp} verticals`}>
                  {categories
                    .filter((c) => (c.group || 'A–C') === grp)
                    .map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label} ({counts[c.key] ?? 0})
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <span className="hidden sm:inline text-[10px] font-semibold text-slate-500 whitespace-nowrap">
              {categories.length} verticals · {meta?.live ? `${meta?.total ?? items.length} live products` : `${meta?.catalogueSize ?? 0} products`}
            </span>
          </div>

          {/* SUB FILTERS — All · Men's · Women's · Kids' · Luxury/Leather · Sports/Casual · Low MOQ */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1" data-alibaba-sub-rail="true">
            {(meta?.subfilters || [
              { key: 'all', label: 'All' }, { key: 'men', label: "Men's" }, { key: 'women', label: "Women's" },
              { key: 'kids', label: "Kids'" }, { key: 'luxury', label: 'Luxury / Leather' },
              { key: 'sports', label: 'Sports / Casual' }, { key: 'lowmoq', label: 'Low MOQ (1–10 pcs)' },
            ]).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setSub(f.key)}
                data-alibaba-sub={f.key}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${
                  sub === f.key
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                    : 'border-[#1E2B27] bg-[#0F1614] text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
            data-alibaba-pill-rail="true"
          >
            <button
              type="button"
              onClick={() => setCategory('all')}
              data-alibaba-pill="all"
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${
                category === 'all'
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#1E2B27] bg-[#0F1614] text-slate-400 hover:text-white'
              }`}
            >
              All ({meta?.catalogueSize ?? '…'})
            </button>
            {categories.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                title={`${c.label} — ${c.blurb}`}
                data-alibaba-pill={c.key}
                className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${
                  category === c.key
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#1E2B27] bg-[#0F1614] text-slate-400 hover:text-white'
                }`}
              >
                {c.short || c.label} ({counts[c.key] ?? 0})
              </button>
            ))}
          </div>
        </div>

        {/* verified supplier gates */}
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#1E2B27] bg-[#0F1614] px-2.5 py-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
            <ShieldCheck className="w-3 h-3" /> Supplier quality gate
          </span>
          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              data-alibaba-verified-only="true"
              className="accent-emerald-500"
            />
            Gold + Trade Assurance
          </label>
          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
            Min rating
            <input
              type="number"
              step="0.1"
              min="0"
              max="5"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="w-14 rounded bg-black/30 border border-[#1E2B27] px-1 py-0.5 text-[10.5px] text-white tabular-nums"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
            On-time ≥
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              value={minOnTime}
              onChange={(e) => setMinOnTime(e.target.value)}
              className="w-14 rounded bg-black/30 border border-[#1E2B27] px-1 py-0.5 text-[10.5px] text-white tabular-nums"
            />
            %
          </label>
          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
            Max MOQ
            <input
              type="number"
              step="1"
              min="0"
              value={maxMoq}
              onChange={(e) => setMaxMoq(e.target.value)}
              placeholder="any"
              className="w-16 rounded bg-black/30 border border-[#1E2B27] px-1 py-0.5 text-[10.5px] text-white tabular-nums"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
            Response ≤
            <input
              type="number"
              step="1"
              min="0"
              value={maxResponse}
              onChange={(e) => setMaxResponse(e.target.value)}
              placeholder="any"
              className="w-14 rounded bg-black/30 border border-[#1E2B27] px-1 py-0.5 text-[10.5px] text-white tabular-nums"
            />
            h
          </label>
        </div>
      </div>

      {loading && !items.length && (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" /> Loading verified wholesale catalogue…
        </div>
      )}

      {error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-4 text-xs text-slate-300">
          {meta?.live ? (
            <div className="flex flex-col items-start gap-2">
              <span data-alibaba-live-empty="true">
                No live Alibaba.com listing on page {meta?.page ?? 1} matched that filter. Page forward through the real
                results, widen the keyword, or clear the sub filter.
              </span>
              {hasMore && (
                <button
                  type="button"
                  onClick={() => fetchPage(page + 1, true)}
                  disabled={loadingMore}
                  data-alibaba-load-more="true"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-[11.5px] font-bold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  {loadingMore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Boxes className="w-3.5 h-3.5" />}
                  {loadingMore ? 'Loading…' : `Load More Products (+${PAGE_SIZE})`}
                </button>
              )}
            </div>
          ) : (
            <span data-alibaba-live-empty="true">
              Live Alibaba.com returned no listings for this request. The static fallback is switched off, so nothing is
              shown — check the API status panel above and press Retry.
            </span>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div data-alibaba-grid="true" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {items.map((item) => (
            <AlibabaProductCard key={item.id} item={item} onCalculateProfit={setDrawerItem} />
          ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <div className="text-[10.5px] text-slate-500" data-alibaba-count="true">
            Showing {items.length} of {meta?.total ?? items.length} products
            {meta ? ` · page ${meta.page} of ${meta.pages}` : ''}
          </div>
          {hasMore && (
            <button
              type="button"
              onClick={() => fetchPage(page + 1, true)}
              disabled={loadingMore}
              data-alibaba-load-more="true"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-[11.5px] font-bold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
            >
              {loadingMore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Boxes className="w-3.5 h-3.5" />}
              {loadingMore ? 'Loading…' : `Load More Products (+${PAGE_SIZE})`}
            </button>
          )}
        </div>
      )}

      {meta?.notes?.length ? (
        <div className="rounded-xl border border-[#1E2B27] bg-[#0B0F0E] p-3 space-y-1">
          {meta.notes.map((note, i) => (
            <p key={i} className="text-[10px] text-slate-500">
              • {note}
            </p>
          ))}
        </div>
      ) : null}

      {drawerItem && <ProfitDrawer item={drawerItem} onClose={() => setDrawerItem(null)} />}
    </div>
  );
};

export default AlibabaSourcingView;
