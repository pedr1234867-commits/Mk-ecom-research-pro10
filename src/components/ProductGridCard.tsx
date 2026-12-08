import React, { useState, useRef, useEffect } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  GitCompareArrows,
  ShoppingCart,
  TrendingUp,
  Percent,
  ChevronDown,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  Check,
  Loader2,
  Download,
  Info,
  Flame,
} from 'lucide-react';
import { EnrichedProduct } from '../types';
import { BrandMark } from './BrandLogos';
import { formatMoney } from '../utils/format';
import { useProductImage } from '../utils/productImage';
import { alibabaSearchUrl } from '../utils/supplierLinks';

interface Props {
  product: EnrichedProduct;
  currency: string;
  rates: Record<string, number>;
  isSaved?: boolean;
  isCompared?: boolean;
  onSave: (p: EnrichedProduct) => void;
  /** Instant optimistic bookmark toggle: saves when unsaved, removes when already saved. */
  onToggleSave?: (p: EnrichedProduct) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
  /** Opens the full profit calculator (pre-filled with this product's price & cost). */
  onCalculateProfit: (p: EnrichedProduct) => void;
  /** Opens the full product detail / analyzer view. */
  onOpenDetail?: (p: EnrichedProduct) => void;
  /** Fetches REAL /dp/{asin} page data (BSR, seller, FBA, ratings) and saves it permanently. */
  onFetchAsinData?: (p: EnrichedProduct) => void;
  /** True while this card's real-ASIN fetch is running. */
  asinFetching?: boolean;
  /** Exact failure reason for THIS card (shown in amber so nothing fails silently). */
  fetchError?: string | null;
}

const CX = '121A22';

function gatingBadge(product: EnrichedProduct) {
  const level = product.authenticity?.level || 'LOW';
  if (level === 'CRITICAL')
    return { label: 'Counterfeit Risk', cls: 'text-rose-300 bg-rose-500/10 border-rose-500/30', Icon: ShieldAlert };
  if (level === 'HIGH')
    return { label: 'Gated / IP Risk', cls: 'text-orange-300 bg-orange-500/10 border-orange-500/30', Icon: ShieldAlert };
  if (level === 'MODERATE')
    return { label: 'IP Check', cls: 'text-amber-300 bg-amber-500/10 border-amber-500/30', Icon: ShieldQuestion };
  return { label: 'Ungated', cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30', Icon: ShieldCheck };
}

export const ProductGridCard: React.FC<Props> = ({
  product,
  currency,
  rates,
  isSaved,
  isCompared,
  onSave,
  onToggleSave,
  onToggleCompare,
  onCalculateProfit,
  onOpenDetail,
  onFetchAsinData,
  asinFetching = false,
  fetchError = null,
}) => {
  const [supplierOpen, setSupplierOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const f = product.financials.active;
  const price = product.financials.inputs.sellingPrice.value;
  const realBsr = product.bsrDemand?.bsr?.value ?? product.bsr ?? null;
  const supplierCostValue = product.financials?.inputs?.supplierCost?.value ?? null;
  const supplierCostStatus = product.financials?.inputs?.supplierCost?.status ?? 'missing';
  const supplierCostIsEstimate = supplierCostStatus === 'estimated';
  const netProfitValue = product.financials?.active?.netProfit?.value ?? null;
  const landedDeps: string[] = product.financials?.inputs?.landedUnitCost?.missingDependencies || [];
  const monthlyUnits = product.bsrDemand?.monthlyUnits?.value ?? null;
  // Shopify has NO Amazon BSR — its demand figure is a labelled store estimate, never a BSR.
  const isShopify = product.platform === 'shopify';
  const platformLabel =
    product.platform === 'shopify'
      ? 'Shopify'
      : product.platform === 'tiktok'
        ? 'TikTok Shop'
        : product.platform === 'ebay'
          ? 'eBay'
          : 'Amazon FBA';
  const platformChipClass =
    product.platform === 'tiktok'
      ? 'border-fuchsia-400/50 text-fuchsia-200'
      : product.platform === 'ebay'
        ? 'border-sky-400/50 text-sky-200'
        : 'border-white/10 text-slate-100';
  const netProfit = f.netProfit?.value ?? null;
  const marginPct =
    price != null && price > 0 && netProfit != null ? (netProfit / price) * 100 : f.roiPct?.value ?? null;
  const gating = gatingBadge(product);

  // close the supplier dropdown on outside click / Escape
  useEffect(() => {
    if (!supplierOpen) return;
    const onDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setSupplierOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSupplierOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [supplierOpen]);

  const keywords = encodeURIComponent(
    `${product.brand && product.brand !== '—' ? product.brand : ''} ${product.title || ''}`
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 5)
      .join(' ')
      .trim()
  );

  const supplierLinks = [
    { label: 'Alibaba', hint: 'Bulk factory quotes', url: `https://www.alibaba.com/trade/search?SearchText=${keywords}` },
    { label: 'AliExpress', hint: 'Small MOQ / samples', url: `https://www.aliexpress.com/wholesale?SearchText=${keywords}` },
    { label: '1688', hint: 'China domestic pricing', url: `https://s.1688.com/selloffer/offer_search.htm?keywords=${keywords}` },
  ];

  // Real HD product photo with a resilient fallback chain — a marketplace card never falls back to
  // a placeholder tile any more, even if a CDN URL 404s or hotlink-blocks us.
  const { src: imgSrc, onError: onImgError } = useProductImage(product);
  const img = imgSrc;

  return (
    <div data-product-card="true" className="group flex flex-col rounded-2xl bg-[#131A22] border border-[#1E293B] hover:border-[#2A3A4D] transition-colors overflow-visible">
      {/* ---------- Image ---------- */}
      <div className={`relative rounded-t-2xl overflow-hidden ${img ? 'bg-white' : 'bg-[#0E141B]'}`}>
        <button
          type="button"
          onClick={() => (onOpenDetail ? onOpenDetail(product) : onCalculateProfit(product))}
          className={`block w-full aspect-[16/10] overflow-hidden p-4 ${img ? 'bg-white' : 'bg-[#0E141B]'}`}
          aria-label={`Open ${product.title}`}
        >
          {img ? (
            <img
              src={img}
              alt={product.title}
              title={product.imageSource ? `${product.title} — ${product.imageSource}` : product.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={onImgError}
              className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-300"
            />
          ) : (
            /* Seeded / scraped rows without a photo still get a branded, deliberate tile —
               never an empty white block. */
            <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 rounded-xl bg-gradient-to-br from-[#111A23] via-[#0E141B] to-[#0B1117] border border-[#1E293B]">
              {product.platform === 'tiktok' || product.platform === 'ebay' || product.platform === 'shopify' || product.platform === 'amazon' ? (
                <BrandMark
                  kind={product.platform as 'amazon' | 'shopify' | 'tiktok' | 'ebay'}
                  className="w-16 h-10 sm:w-20 sm:h-12"
                  pad={2}
                />
              ) : (
                <ShoppingCart className="w-8 h-8 text-slate-300" />
              )}
              {/* Absolute last resort (no CDN, no proxy, no seeded photo): the product title on a
                  clean branded tile — never a placeholder caption. */}
              <span className="px-3 text-[9.5px] font-semibold leading-snug text-slate-400 text-center line-clamp-3">
                {product.title}
              </span>
            </div>
          )}
        </button>

        {/* Save / Compare icon buttons */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              // Instant: the icon + Saved count flip in 0ms, the API syncs in the background.
              (onToggleSave || onSave)(product);
            }}
            title={isSaved ? 'Remove from Saved' : 'Save product'}
            aria-label={isSaved ? 'Remove from Saved' : 'Save product'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors ${
              isSaved
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-950/70 text-slate-200 border-white/10 hover:bg-slate-900/90 hover:text-emerald-300'
            }`}
          >
            {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(product);
            }}
            title={isCompared ? 'Remove from Compare' : 'Add to Compare'}
            aria-label={isCompared ? 'Remove from Compare' : 'Add to Compare'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors ${
              isCompared
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-950/70 text-slate-200 border-white/10 hover:bg-slate-900/90 hover:text-emerald-300'
            }`}
          >
            <GitCompareArrows className="w-4 h-4" />
          </button>
        </div>

        {/* Platform chip + 🔥 Fresh Weekly Drop */}
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 max-w-[calc(100%-6rem)]">
          <div
            className={`inline-flex items-center gap-1 rounded-md bg-slate-950/75 backdrop-blur-md border px-2 py-0.5 text-[10px] font-bold ${platformChipClass}`}
          >
            {platformLabel}
          </div>
          {/* Marketplace-native signal: TikTok creator commission / viral velocity, eBay sell-through / sold */}
          {product.platform === 'tiktok' && (product.creatorCommissionPct != null || product.viralVelocity) && (
            <div className="inline-flex items-center gap-1 rounded-md bg-fuchsia-950/80 backdrop-blur-md border border-fuchsia-400/50 px-2 py-0.5 text-[9.5px] font-bold text-fuchsia-200 whitespace-nowrap">
              {product.creatorCommissionPct != null && <span>{Math.round(product.creatorCommissionPct)}% creator</span>}
              {product.creatorCommissionPct != null && product.viralVelocity && <span className="opacity-60">·</span>}
              {product.viralVelocity && <span>{product.viralVelocity}</span>}
            </div>
          )}
          {product.platform === 'ebay' && (product.sellThroughRatePct != null || product.soldCount != null) && (
            <div className="inline-flex items-center gap-1 rounded-md bg-sky-950/80 backdrop-blur-md border border-sky-400/50 px-2 py-0.5 text-[9.5px] font-bold text-sky-200 whitespace-nowrap">
              {product.sellThroughRatePct != null && <span>{Math.round(product.sellThroughRatePct)}% sell-through</span>}
              {product.sellThroughRatePct != null && product.soldCount != null && <span className="opacity-60">·</span>}
              {product.soldCount != null && <span>{product.soldCount.toLocaleString()} sold</span>}
            </div>
          )}
          {product.isFreshDrop && (
            <div
              className="inline-flex items-center gap-1 rounded-md bg-slate-950/85 backdrop-blur-md border border-orange-400/55 px-2 py-0.5 text-[9.5px] font-bold text-orange-300 whitespace-nowrap shadow-lg shadow-black/30"
              title={`Fresh Weekly Drop${product.freshDropWeekStart ? ` — week of ${product.freshDropWeekStart}` : ''}\n${product.freshDropReason || 'Renewed every week so returning subscribers see fresh inventory'}`}
            >
              <Flame className="w-2.5 h-2.5" aria-hidden="true" /> Fresh Weekly Drop
            </div>
          )}
        </div>
      </div>

      {/* ---------- Body ---------- */}
      <div className="flex flex-col flex-1 px-3.5 pt-3 pb-3.5">
        <button
          type="button"
          onClick={() => (onOpenDetail ? onOpenDetail(product) : onCalculateProfit(product))}
          className="text-left"
        >
          <h3 className="text-[13.5px] font-bold text-white leading-snug line-clamp-2 min-h-[2.5rem]">
            {product.title}
          </h3>
        </button>

        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${gating.cls}`}>
            <gating.Icon className="w-2.5 h-2.5" />
            {gating.label}
          </span>
          {product.brand && product.brand !== '—' && (
            <span className="rounded-md bg-[#0E141B] border border-[#1E293B] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400 truncate max-w-[110px]">
              {product.brand}
            </span>
          )}
          {product.winning?.winningScore != null && (
            <span className="rounded-md bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
              {product.winning.winningScore}/100
            </span>
          )}
        </div>

        {/* ---------- 3 metric rows ---------- */}
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-400">
              <span className="w-4 h-4 rounded-full bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center">
                <span className="text-[9px] font-bold text-emerald-400">$</span>
              </span>
              Selling Price:
            </span>
            <span className="text-[12.5px] font-bold text-white tabular-nums">
              {price != null ? formatMoney(price, currency, rates) : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-400">
              <span className="w-4 h-4 rounded-full bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center">
                <Percent className="w-2.5 h-2.5 text-emerald-400" />
              </span>
              Profit Margin:
            </span>
            {marginPct != null ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[12.5px] font-bold text-emerald-400 tabular-nums">{Math.round(marginPct)}%</span>
                {supplierCostIsEstimate && (
                  <span
                    className="text-[8.5px] font-bold uppercase tracking-wide px-1 py-[1px] rounded border border-amber-500/35 bg-amber-500/10 text-amber-300/90"
                    title={`Estimate only — supplier cost pre-filled at 25% of the selling price ($${supplierCostValue?.toFixed(2)}). Type your real Alibaba quote in the calculator to switch this to VER.`}
                  >
                    Est.
                  </span>
                )}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onCalculateProfit(product)}
                className="text-[10.5px] font-bold text-emerald-300/90 hover:text-emerald-200 underline decoration-dotted underline-offset-2"
                title="Profit margin is only calculated from YOUR real supplier cost — no fake estimates"
              >
                {supplierCostValue == null
                  ? 'Enter supplier cost'
                  : landedDeps.length
                  ? 'Add inbound shipping'
                  : 'Complete margin inputs'}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-400">
              <span className="w-4 h-4 rounded-full bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center">
                <TrendingUp className="w-2.5 h-2.5 text-emerald-400" />
              </span>
              Monthly Sales:
            </span>
            {monthlyUnits != null ? (
              <span className="inline-flex items-center gap-1">
                <span className="text-[12.5px] font-bold text-white tabular-nums">
                  {Math.round(monthlyUnits).toLocaleString()}
                </span>
                {isShopify ? (
                  <span
                    className="rounded border border-sky-500/25 bg-sky-500/10 px-1 py-[1px] text-[8.5px] font-bold uppercase tracking-wide text-sky-300 cursor-help"
                    title={`Shopify Store Est. — no Amazon BSR exists on Shopify.\n${product.bsrDemand?.monthlyUnits?.source || 'Estimated from store best-seller rank, reviews, rating & price velocity'}`}
                  >
                    Est.
                  </span>
                ) : null}
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onFetchAsinData?.(product);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                disabled={asinFetching}
                aria-label={`Fetch real Amazon BSR for ${product.title}`}
                className="relative z-30 pointer-events-auto cursor-pointer inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-300 hover:text-emerald-200 underline decoration-dotted underline-offset-2 disabled:opacity-60 disabled:cursor-wait"
                title="Fetches the real Amazon /dp page for its true BSR, seller, FBA & ratings — saved permanently"
              >
                {asinFetching ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                {asinFetching ? 'Fetching…' : 'Fetch Real BSR →'}
              </button>
            )}
          </div>
        </div>

        {/* ---------- Action buttons ---------- */}
        <div className="mt-3.5 grid grid-cols-2 gap-2" ref={dropdownRef}>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSupplierOpen((v) => !v)}
              aria-expanded={supplierOpen}
              className="w-full h-9 inline-flex items-center justify-center gap-1 rounded-lg border border-[#2A3A4D] bg-transparent hover:bg-[#182430] text-[11.5px] font-bold text-slate-100 transition-colors"
            >
              View Suppliers
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${supplierOpen ? 'rotate-180' : ''}`} />
            </button>

            {supplierOpen && (
              <div className="absolute z-30 left-0 right-0 bottom-full mb-1.5 rounded-xl border border-[#1E293B] bg-[#0F1720] shadow-2xl shadow-black/60 overflow-hidden">
                <div className="px-2.5 py-1.5 text-[9.5px] uppercase tracking-wider font-bold text-slate-500 border-b border-[#1E293B]">
                  Source this product
                </div>
                {supplierLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#182430] transition-colors"
                  >
                    <span className="min-w-0">
                      <span className="block text-[11.5px] font-bold text-white">{s.label}</span>
                      <span className="block text-[9.5px] text-slate-500">{s.hint}</span>
                    </span>
                    <ExternalLink className="w-3 h-3 text-emerald-400 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onCalculateProfit(product)}
            className="w-full h-9 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11.5px] font-extrabold transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Calculate Profit
          </button>
        </div>

        {/* ---------- Real /dp data row: fetch real BSR / sales / seller ---------- */}
        {product.platform === 'amazon' && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {realBsr !== null ? (
              <span
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300"
                title={product.bsrDemand?.bsr?.source || 'Real Amazon Best Sellers Rank'}
              >
                <Check className="w-2.5 h-2.5" /> BSR #{Number(realBsr).toLocaleString()}
                {monthlyUnits != null ? <span className="text-emerald-200/80">• {Math.round(monthlyUnits).toLocaleString()}/mo</span> : null}
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onFetchAsinData?.(product);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                disabled={asinFetching}
                className="relative z-30 pointer-events-auto cursor-pointer inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#0E141B] hover:border-emerald-500/40 hover:text-emerald-300 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400 transition-colors disabled:cursor-wait"
                title="Click to fetch the real Amazon /dp page (BSR, seller, FBA, ratings)"
              >
                {asinFetching ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Info className="w-2.5 h-2.5" />}
                {asinFetching ? 'Fetching…' : 'No real BSR yet'}
              </button>
            )}
            {product.isFba === true && (
              <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-300">
                FBA
              </span>
            )}
            {product.sellerName && (
              <span
                className="rounded-md border border-[#1E293B] bg-[#0E141B] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400 truncate max-w-[120px]"
                title={`Real seller: ${product.sellerName}`}
              >
                {product.sellerName}
              </span>
            )}
          </div>
        )}

        {/* ---------- Per-card failure reason: never fail silently ---------- */}
        {fetchError && (
          <div
            className="mt-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[9.5px] font-semibold text-amber-200 leading-snug"
            title={fetchError}
          >
            ⚠ {fetchError.length > 130 ? `${fetchError.slice(0, 130)}…` : fetchError}
          </div>
        )}

        {/* ---------- Verify live (independent fact-check) ---------- */}
        <div className="mt-2 flex items-center justify-between gap-1 text-[9.5px]">
          <span className="text-slate-600 font-semibold uppercase tracking-wider">Verify</span>
          <div className="flex items-center gap-2">
            <a
              href={
                product.asin
                  ? `https://www.amazon.com/dp/${encodeURIComponent(product.asin)}`
                  : `https://www.amazon.com/s?k=${keywords}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-slate-400 hover:text-emerald-300 font-semibold"
              title="Open this product live on Amazon"
            >
              Amazon <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <span className="text-slate-700">·</span>
            <a
              href={`https://trends.google.com/trends/explore?q=${keywords}&geo=US`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-slate-400 hover:text-emerald-300 font-semibold"
              title="Check real search demand on Google Trends"
            >
              Google Trends <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <span className="text-slate-700">·</span>
            <a
              href={alibabaSearchUrl(product.title || product.asin || 'product')}
              target="_blank"
              rel="noopener noreferrer"
              data-alibaba-link="true"
              className="inline-flex items-center gap-0.5 text-slate-400 hover:text-orange-300 font-semibold"
              title="Search live Alibaba supplier quotes for this exact title"
            >
              Alibaba <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
