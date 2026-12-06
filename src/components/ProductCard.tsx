import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Bookmark,
  BookmarkCheck,
  GitCompare,
  Calculator,
  Package,
  Flame,
  ExternalLink,
  Star,
  Factory,
  Store,
  Check,
  Loader2,
  Award,
  Gauge,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { EnrichedProduct, SupplierLookupResult } from '../types';
import { formatMoney, formatCompactMoney } from '../utils/format';
import { useProductImage } from '../utils/productImage';

interface Props {
  product: EnrichedProduct;
  currency: string;
  rates: Record<string, number>;
  onSave: (p: EnrichedProduct) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
  onInspect: (p: EnrichedProduct) => void;
  onQuickCostUpdate?: (p: EnrichedProduct, supplierCost: number, status?: 'verified' | 'estimated', source?: string) => Promise<void>;
}

function cleanSourcingKeywords(title: string): string {
  return (title || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 6)
    .join(' ')
    .trim();
}

function getGatingBadge(product: EnrichedProduct) {
  const level = product.authenticity?.level || 'LOW';
  const score = product.authenticity?.riskScore ?? 0;
  const gating = product.authenticity?.amazonGatingStatus || '';

  if (level === 'CRITICAL') {
    return {
      label: 'Counterfeit Alert',
      tooltip: `CRITICAL (${score}/100) — ${gating || 'High IP / counterfeit risk. Do not source without brand LOA.'}`,
      className: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      Icon: ShieldAlert,
    };
  }
  if (level === 'HIGH') {
    return {
      label: 'Gated / IP Risk',
      tooltip: `HIGH (${score}/100) — ${gating || 'Major brand gating / authorized distributor invoice required.'}`,
      className: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
      Icon: ShieldAlert,
    };
  }
  if (level === 'MODERATE') {
    return {
      label: 'IP Check',
      tooltip: `MODERATE (${score}/100) — ${gating || 'Verify trademark/patent clearance before ordering.'}`,
      className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      Icon: ShieldQuestion,
    };
  }
  return {
    label: 'Ungated',
    tooltip: `LOW (${score}/100) — Open private-label / unbranded risk profile.`,
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    Icon: ShieldCheck,
  };
}

function formatReviewCount(n: number | null | undefined): string {
  if (!n || n <= 0) return '';
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return n.toLocaleString();
}

export const ProductCard: React.FC<Props> = ({
  product: p,
  currency,
  rates,
  onSave,
  onToggleCompare,
  onInspect,
  onQuickCostUpdate,
}) => {
  // Real HD photo, with the shared fallback chain (never an empty tile).
  const { src: fallbackSrc, onError: onFallbackError } = useProductImage(p);
  const [inlineCost, setInlineCost] = useState('');
  const [applyingCost, setApplyingCost] = useState(false);

  // "Check Supplier Price" inline panel state
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierData, setSupplierData] = useState<SupplierLookupResult | null>(null);

  const f = p.financials;
  const active = f.active;
  const bsr = p.bsrDemand;
  const win = p.winning;
  const sat = win?.saturation;
  const isAmazon = p.platform === 'amazon';
  const fbaOrShipFee = isAmazon ? f.amazon.fbaFulfillmentFee : f.shopify.outboundShipping;
  const refOrPayFee = isAmazon ? f.amazon.referralFee : f.shopify.paymentFee;
  const gating = getGatingBadge(p);
  const GatingIcon = gating.Icon;

  const missingSupplierCost = f.inputs.supplierCost.value === null;
  const cleanedKw = cleanSourcingKeywords(p.title);
  const sourcingQuery = encodeURIComponent(cleanedKw);
  const alibabaUrl = `https://www.alibaba.com/trade/search?SearchText=${sourcingQuery}`;
  const aliExpressUrl = `https://www.aliexpress.com/wholesale?SearchText=${sourcingQuery}`;
  const url1688 = `https://s.1688.com/selloffer/offer_search.htm?keywords=${sourcingQuery}`;

  const handleApplyInlineCost = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(inlineCost);
    if (!onQuickCostUpdate || !Number.isFinite(num) || num <= 0) return;
    setApplyingCost(true);
    try {
      await onQuickCostUpdate(p, num, 'verified', 'User-entered supplier quote');
      setInlineCost('');
    } finally {
      setApplyingCost(false);
    }
  };

  const handleToggleSupplierPrice = async () => {
    const nextOpen = !supplierOpen;
    setSupplierOpen(nextOpen);
    if (nextOpen && !supplierData) {
      setSupplierLoading(true);
      try {
        const res = await fetch('/api/supplier-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: cleanedKw,
            category: p.category,
            sellingPrice: f.inputs.sellingPrice.value,
          }),
        });
        if (res.ok) {
          const data: SupplierLookupResult = await res.json();
          setSupplierData(data);
        }
      } finally {
        setSupplierLoading(false);
      }
    }
  };

  const winningBadgeClass =
    win?.scoreTone === 'emerald'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : win?.scoreTone === 'sky'
      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
      : win?.scoreTone === 'amber'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
      : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  const satBarFill =
    sat?.color === 'emerald'
      ? 'bg-emerald-400'
      : sat?.color === 'amber'
      ? 'bg-amber-400'
      : 'bg-rose-500';

  const satTextColor =
    sat?.color === 'emerald'
      ? 'text-emerald-300'
      : sat?.color === 'amber'
      ? 'text-amber-300'
      : 'text-rose-300';

  return (
    <div data-product-card="true" className="w-full max-w-full rounded-2xl border border-slate-800 bg-slate-900/90 hover:border-slate-700/90 transition-all shadow-sm overflow-hidden">
      {/* Main Responsive Layout: Stacks cleanly on Mobile & Split-Screen (< xl); 3-Column Grid on Wide Desktop (xl+) */}
      <div className="p-3.5 sm:p-4 grid grid-cols-1 xl:grid-cols-[120px_minmax(0,1fr)_270px] gap-3.5 xl:gap-4 items-stretch min-w-0">
        {/* LEFT COLUMN: Product Photo (+ Compact Header on Mobile & Split-Screen) */}
        <div className="flex xl:flex-col items-start xl:items-center gap-3 xl:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onInspect(p)}
            className="relative w-20 h-20 sm:w-24 sm:h-24 xl:w-28 xl:h-28 rounded-xl bg-white overflow-hidden shrink-0 border border-slate-800 flex items-center justify-center group"
          >
            {/* Real HD photo with a resilient fallback chain — never an empty placeholder tile. */}
            <img
              src={fallbackSrc}
              alt={p.title}
              title={p.imageSource ? `${p.title} — ${p.imageSource}` : p.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={onFallbackError}
              className="w-full h-full object-contain p-1.5 group-hover:scale-105 transition-transform duration-300"
            />

            <span
              className={`absolute top-1 left-1 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md shadow ${
                isAmazon ? 'bg-orange-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
              }`}
            >
              {isAmazon ? 'Amazon' : 'Shopify'}
            </span>
          </button>

          {/* Mobile & Split-Screen Quick Header (Fully Wrappable — Zero Right Cutoff) */}
          <div className="xl:hidden flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {win && (
                <span
                  title={`Winning Score ${win.winningScore}/100`}
                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border max-w-full ${winningBadgeClass}`}
                >
                  <Award className="w-3 h-3 shrink-0" />
                  <span>Score {win.winningScore}/100</span>
                </span>
              )}
              <span
                title={gating.tooltip}
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${gating.className}`}
              >
                <GatingIcon className="w-3 h-3 shrink-0" />
                <span>{gating.label}</span>
              </span>
              {p.asin && (
                <span className="font-mono text-[10px] text-slate-400 px-1.5 py-0.5 rounded-full bg-slate-950 border border-slate-800">
                  {p.asin}
                </span>
              )}
            </div>
            <h3
              onClick={() => onInspect(p)}
              className="text-sm font-bold text-white leading-snug line-clamp-2 break-words mt-1.5 cursor-pointer hover:text-emerald-300"
            >
              {p.title}
            </h3>
            {p.url && (
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300 mt-1"
              >
                View Listing <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {p.url && (
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="hidden xl:inline-flex items-center justify-center gap-1 w-full text-[11px] font-medium text-slate-400 hover:text-sky-300 py-1 rounded-lg bg-slate-950/60 border border-slate-800/80 transition-colors"
            >
              View Listing <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* CENTER COLUMN: Winning Score + Gating Badge + Title + Rating/Sellers + Verified Price & Fees */}
        <div className="min-w-0 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5 min-w-0">
            {/* Neat Wrappable Badges (Wide Desktop xl+) */}
            <div className="hidden xl:flex items-center gap-1.5 flex-wrap">
              {win && (
                <span
                  title={`Winning Score ${win.winningScore}/100 — Demand: ${win.breakdown.demandPts}/30 · Profit/Headroom: ${win.breakdown.profitPts}/30 · Brand Safety: ${win.breakdown.safetyPts}/25 · Competition: ${win.breakdown.competitionPts}/15`}
                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${winningBadgeClass}`}
                >
                  <Award className="w-3 h-3 shrink-0" />
                  Winning Score: {win.winningScore}/100
                </span>
              )}
              <span
                title={gating.tooltip}
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${gating.className}`}
              >
                <GatingIcon className="w-3 h-3 shrink-0" />
                {gating.label}
              </span>
              <span className="text-[10px] text-slate-300 font-medium px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700/60">
                {f.categoryLabel}
              </span>
              {p.asin && (
                <span className="font-mono text-[10px] text-slate-400 px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800">
                  {p.asin}
                </span>
              )}
            </div>

            {/* Product Title (Wide Desktop xl+) */}
            <h3
              onClick={() => onInspect(p)}
              className="hidden xl:block text-sm font-bold text-white leading-snug line-clamp-2 break-words cursor-pointer hover:text-emerald-300 transition-colors"
            >
              {p.title}
            </h3>

            {/* Brand, Rating & Reviews, Sellers / Channel */}
            <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-xs text-slate-400">
              <span className="font-semibold text-slate-200">{p.brand || 'Unbranded'}</span>

              {p.rating ? (
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {p.rating.toFixed(1)}
                  {p.ratingsTotal ? (
                    <span className="text-slate-400 font-normal">
                      ({formatReviewCount(p.ratingsTotal)} reviews)
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-500 text-[11px]">
                  <Store className="w-3 h-3" />
                  Official DTC Store{p.variantsCount && p.variantsCount > 1 ? ` · ${p.variantsCount} variants` : ''}
                </span>
              )}

              {isAmazon && (
                <span className="text-[11px] text-slate-400">
                  · {p.authenticity.level === 'HIGH' || p.authenticity.level === 'CRITICAL'
                    ? 'Brand / Authorized FBA'
                    : 'FBA / 3P Marketplace'}
                </span>
              )}
            </div>
          </div>

          {/* Price + Exact FBA / Referral Fees Strip */}
          <div className="flex items-center flex-wrap gap-2 pt-1">
            <div className="flex items-baseline gap-1.5 mr-2">
              <span className="text-xl font-extrabold text-white tracking-tight">
                {formatMoney(f.inputs.sellingPrice.value, currency, rates)}
              </span>
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {f.inputs.sellingPrice.status === 'verified' ? 'Verified' : 'Est'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-300">
                {isAmazon ? 'FBA Fee:' : 'Ship Fee:'}{' '}
                <strong className="text-amber-300">
                  {fbaOrShipFee?.value !== null && fbaOrShipFee?.value !== undefined
                    ? formatMoney(fbaOrShipFee.value, currency, rates)
                    : 'Set Wt'}
                </strong>
              </span>
              <span className="px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-300">
                {isAmazon ? 'Referral:' : 'Pay Fee:'}{' '}
                <strong className="text-slate-100">
                  {refOrPayFee?.value !== null && refOrPayFee?.value !== undefined
                    ? formatMoney(refOrPayFee.value, currency, rates)
                    : '—'}
                </strong>
              </span>
              {f.inputs.supplierCost.value !== null && (
                <span className="px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-300">
                  Cost:{' '}
                  <strong className="text-sky-300">
                    {formatMoney(f.inputs.supplierCost.value, currency, rates)}
                  </strong>
                  {f.inputs.supplierCost.status === 'estimated' && (
                    <span className="text-[9px] text-amber-400 ml-1">EST</span>
                  )}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: BSR, Est. Monthly Revenue & Profit OR Inline Add Supplier Cost */}
        <div className="min-w-0 rounded-xl bg-slate-950/85 border border-slate-800/90 p-3 flex flex-col justify-between gap-2.5">
          {/* Top Demand Row */}
          <div className="grid grid-cols-2 gap-2 pb-2 border-b border-slate-800/80 min-w-0">
            <div>
              <div className="text-[10px] text-slate-500 uppercase font-semibold">
                {isAmazon ? 'Amazon BSR' : 'Monthly Vol'}
              </div>
              {bsr?.bsr.value ? (
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-orange-300 mt-0.5">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  #{bsr.bsr.value.toLocaleString()}
                </div>
              ) : bsr?.monthlyUnits.value ? (
                <div className="text-xs font-bold text-white mt-0.5">
                  {bsr.monthlyUnits.value.toLocaleString()} units
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onInspect(p)}
                  className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 mt-0.5 underline decoration-dotted"
                >
                  + Set Est. Vol
                </button>
              )}
            </div>

            <div>
              <div className="text-[10px] text-slate-500 uppercase font-semibold">Est. Monthly Rev</div>
              {bsr?.monthlyUnits.value ? (
                <div className="mt-0.5">
                  <span className="text-xs font-extrabold text-sky-300">
                    {formatCompactMoney(bsr.monthlyRevenue.value, currency, rates)}
                  </span>
                  <span className="text-[10px] text-slate-400 ml-1">
                    ({bsr.monthlyUnits.value.toLocaleString()}/mo)
                  </span>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 mt-0.5">Via Calculator</div>
              )}
            </div>
          </div>

          {/* Bottom Profit Row OR Inline Add Supplier Cost */}
          {missingSupplierCost ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-amber-300">Add Supplier Cost ($)</span>
                <button
                  type="button"
                  onClick={handleToggleSupplierPrice}
                  className="text-sky-400 hover:text-sky-300 font-semibold underline decoration-dotted"
                >
                  Check Price
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span className="absolute left-2.5 top-1.5 text-xs text-slate-500">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={inlineCost}
                    onChange={(e) => setInlineCost(e.target.value)}
                    placeholder="e.g. 6.50"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-6 pr-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button" onClick={(e) => handleApplyInlineCost(e as any)}
                  disabled={applyingCost || !inlineCost}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[11px] font-bold transition-colors shrink-0"
                >
                  {applyingCost ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                  Apply
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-semibold">Unit Profit</div>
                <div
                  className={`text-xs font-extrabold mt-0.5 ${
                    (active.netProfit.value ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatMoney(active.netProfit.value, currency, rates)}
                  {active.marginPct.value !== null && (
                    <span className="text-[10px] font-semibold text-slate-400 ml-1">
                      ({active.marginPct.value}%)
                    </span>
                  )}
                </div>
                {active.roiPct.value !== null && (
                  <div className="text-[10px] text-sky-400 font-semibold">ROI {active.roiPct.value}%</div>
                )}
              </div>

              <div>
                <div className="text-[10px] text-slate-500 uppercase font-semibold">Net Profit / Yr</div>
                {bsr?.yearlyProfit.value !== null && bsr?.yearlyProfit.value !== undefined ? (
                  <>
                    <div
                      className={`text-xs font-extrabold mt-0.5 ${
                        bsr.yearlyProfit.value > 0 ? 'text-emerald-300' : 'text-rose-400'
                      }`}
                    >
                      {formatCompactMoney(bsr.yearlyProfit.value, currency, rates)}/yr
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatCompactMoney(bsr.monthlyProfit.value, currency, rates)}/mo
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-slate-500 mt-0.5">Set monthly vol</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SATURATION CHECKER BAR (Competition Meter: Green / Yellow / Red) */}
      {sat && (
        <div className="px-3.5 sm:px-4 py-2 bg-slate-950/40 border-t border-slate-800/70 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <Gauge className={`w-3.5 h-3.5 ${satTextColor} shrink-0`} />
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500">Saturation:</span>
            <span className={`text-[11px] font-bold ${satTextColor}`}>{sat.label}</span>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="w-24 sm:w-32 h-1.5 rounded-full bg-slate-800 overflow-hidden shrink-0">
              <div
                className={`h-full rounded-full ${satBarFill} transition-all`}
                style={{ width: `${sat.score}%` }}
              />
            </div>
            <span className="text-[11px] text-slate-400 truncate min-w-0" title={sat.tip}>
              {sat.tip}
            </span>
          </div>
        </div>
      )}

      {/* EXPANDABLE "CHECK SUPPLIER PRICE" SHORTCUT DRAWER (Alibaba / AliExpress / 1688) */}
      {supplierOpen && (
        <div className="px-4 py-3 bg-slate-950/90 border-t border-sky-500/25 space-y-2.5">
          {supplierLoading ? (
            <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
              Checking Alibaba / AliExpress factory cost benchmarks &amp; live supplier quotes...
            </div>
          ) : supplierData ? (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-xs font-bold text-white">Supplier Cost Range &amp; Sourcing Links</span>
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Estimated Benchmark — Verify Live
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSupplierOpen(false)}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Close ✕
                </button>
              </div>

              {supplierData.benchmarkEstimate && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 text-xs">
                  <div className="flex items-center gap-4 flex-wrap">
                    <div>
                      <div className="text-[10px] text-slate-500">Cheapest EXW Est.</div>
                      <div className="font-bold text-emerald-400">
                        {formatMoney(supplierData.benchmarkEstimate.lowUsd, currency, rates)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Avg Factory Est.</div>
                      <div className="font-extrabold text-amber-300">
                        {formatMoney(supplierData.benchmarkEstimate.midUsd, currency, rates)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">High Quality Est.</div>
                      <div className="font-bold text-slate-200">
                        {formatMoney(supplierData.benchmarkEstimate.highUsd, currency, rates)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Typical MOQ</div>
                      <div className="font-semibold text-slate-300">
                        {supplierData.benchmarkEstimate.typicalMoq} pcs
                      </div>
                    </div>
                  </div>

                  {onQuickCostUpdate && (
                    <button
                      type="button"
                      disabled={applyingCost}
                      onClick={async () => {
                        setApplyingCost(true);
                        try {
                          await onQuickCostUpdate(
                            p,
                            supplierData.benchmarkEstimate!.midUsd,
                            'estimated',
                            supplierData.benchmarkEstimate!.source
                          );
                        } finally {
                          setApplyingCost(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold transition-colors"
                    >
                      Test Profit with Avg ({formatMoney(supplierData.benchmarkEstimate.midUsd, currency, rates)})
                    </button>
                  )}
                </div>
              )}

              {supplierData.liveQuotes.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-emerald-400">Live Verified API Quotes</div>
                  {supplierData.liveQuotes.slice(0, 3).map((q, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-xs rounded-lg bg-slate-900 border border-emerald-500/30 px-2.5 py-1.5"
                    >
                      <span className="text-slate-200 truncate">{q.title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-emerald-400">
                          {formatMoney(q.unitCost, currency, rates)}
                        </span>
                        {onQuickCostUpdate && (
                          <button
                            type="button"
                            onClick={() => onQuickCostUpdate(p, q.unitCost, 'verified', q.source)}
                            className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-bold"
                          >
                            Apply
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap text-[11px]">
                <span className="text-slate-500">Verify real supplier quotes live:</span>
                {supplierData.verificationLinks.map((link) => (
                  <a
                    key={link.name}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-semibold"
                  >
                    {link.name} <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Action Footer: Check Supplier Price + Direct Alibaba / AliExpress / 1688 + Save + Compare + Calculate Profit */}
      <div className="px-3.5 sm:px-4 py-2.5 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap min-w-0">
        {/* Left: Check Supplier Price + Direct Sourcing Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <button
            type="button"
            onClick={handleToggleSupplierPrice}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
              supplierOpen
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/45'
                : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/30'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            Check Supplier Price
            {supplierOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          <a
            href={alibabaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-amber-300 transition-colors"
          >
            <Factory className="w-3.5 h-3.5" />
            Alibaba
          </a>

          <a
            href={aliExpressUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-orange-300 transition-colors"
          >
            AliExpress
          </a>

          <a
            href={url1688}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors"
          >
            1688
          </a>
        </div>

        {/* Right: Save, Compare, Calculate Profit */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSave(p)}
            className={`p-1.5 rounded-lg border transition-colors ${
              p.isSaved
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
            }`}
            title={p.isSaved ? 'Saved in Watchlist' : 'Save product'}
          >
            {p.isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => onToggleCompare(p)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
              p.isCompared
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            {p.isCompared ? 'Comparing' : 'Compare'}
          </button>

          <button
            type="button"
            onClick={() => onInspect(p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
          >
            <Calculator className="w-3.5 h-3.5" />
            Calculate Profit
          </button>
        </div>
      </div>
    </div>
  );
};
