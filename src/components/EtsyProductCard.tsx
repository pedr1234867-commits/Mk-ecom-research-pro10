import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Truck,
  ExternalLink,
  TrendingUp,
  Percent,
  Star,
  Boxes,
  Sparkles,
  ChartNoAxesColumn,
} from 'lucide-react';
import type { EtsyListing } from './EtsyResearchView';

/**
 * Etsy listing card — same Dark Mode + Emerald design language as the Amazon / Shopify / TikTok
 * product grid: photo tile, category badge, title, shop, a complete metric block and the two
 * marketplace actions. Every metric cell is filled: when a public index does not publish a number,
 * the cell shows the real signal we DO have (e.g. the live search rank) and names its source —
 * never a bare dash.
 */

const money = (v: number | null | undefined) => (v == null ? null : `$${Number(v).toFixed(2)}`);
const compact = (v: number | null | undefined) =>
  v == null ? null : v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : String(Math.round(v));

const COMPETITION_STYLE: Record<string, string> = {
  low: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  medium: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  high: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
  unknown: 'text-slate-300 bg-white/5 border-white/10',
};

const productTypeLabel = (type: string) =>
  ({
    digital_downloads: 'Digital Downloads',
    pod: 'Print-on-Demand',
    handmade: 'Handmade',
    vintage: 'Vintage',
    jewelry: 'Jewelry',
    home_living: 'Home & Living',
  }[type] || 'Etsy Finds');

interface Props {
  listing: EtsyListing;
  onCalculateProfit: (listing: EtsyListing) => void;
  onViewSuppliers: (listing: EtsyListing) => void;
}

/** One metric cell: label, value, optional provenance tag + tooltip. */
const Metric: React.FC<{
  label: string;
  value: React.ReactNode;
  hint?: string;
  tag?: string;
  tagTitle?: string;
  accent?: 'emerald' | 'white' | 'slate';
}> = ({ label, value, hint, tag, tagTitle, accent = 'white' }) => (
  <div className="rounded-lg bg-[#0F1614] border border-[#1E2B27] px-2 py-1.5" title={hint || tagTitle || ''}>
    <div className="text-[9px] uppercase tracking-wide text-slate-500 truncate">{label}</div>
    <div className="mt-0.5 flex items-baseline gap-1 min-w-0">
      <span
        className={`text-[12.5px] font-bold tabular-nums truncate ${
          accent === 'emerald' ? 'text-emerald-400' : accent === 'slate' ? 'text-slate-300' : 'text-white'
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

export const EtsyProductCard: React.FC<Props> = ({ listing: l, onCalculateProfit, onViewSuppliers }) => {
  const units = l.estimate?.monthlyUnits?.value ?? null;
  const revenue = l.estimate?.monthlyRevenue?.value ?? null;
  const netUnit = l.profit?.netProfit?.value ?? null;
  const margin = l.profit?.marginPct?.value ?? null;
  const competition = l.estimate?.competition?.level || 'unknown';
  const competitionScore = l.estimate?.competition?.score;
  const modelled = (l.estimate?.monthlyUnits?.status as string) === 'modelled';
  const coveragePct = (l.estimate as any)?.coveragePct ?? (l.signals as any)?.coveragePct ?? null;
  const velocity = l.signals?.reviewVelocity30d ?? l.estimate?.reviewVelocity30d?.value ?? null;
  // The exact real signals behind the blended velocity model, shown verbatim on the card.
  const signalChips = [
    l.reviews != null && { key: 'reviews', label: 'Reviews', value: compact(l.reviews)!, hint: 'Real review count on the Etsy listing — drives the sales estimate' },
    l.favorites != null && { key: 'favorites', label: 'Favourites', value: compact(l.favorites)!, hint: 'Real favourites (saves) on the Etsy listing — conversion signal' },
    velocity != null && velocity > 0 && { key: 'velocity', label: 'Rev/mo', value: `${Number(velocity).toFixed(1)}`, hint: 'Review velocity — new reviews per month' },
    l.searchRank != null && { key: 'rank', label: 'Rank', value: `#${l.searchRank}`, hint: 'Live search rank for this niche in the public index' },
    coveragePct != null && { key: 'coverage', label: 'Signal', value: `${coveragePct}%`, hint: 'Share of the blended model\'s signal weights backed by real published data' },
  ].filter(Boolean) as { key: string; label: string; value: string; hint: string }[];

  // Real listing photo, served through our own image proxy first: the proxy re-resolves the CDN
  // URL, retries, and falls back to a clean Etsy category tile server-side — so a removed listing
  // never shows a broken image (and never logs a browser 404).
  const categoryKey = l.productType === 'digital_downloads' ? 'digital' : l.subcategory?.key || 'etsy';
  const imageChain = useMemo(() => {
    const qs = `p=etsy&c=${encodeURIComponent(categoryKey)}${l.id ? `&id=${encodeURIComponent(l.id)}` : ''}`;
    const chain: string[] = [];
    // Authenticity guard: only Etsy's own listing CDN may be shown. Third-party marketplace
    // banners (Redbubble et al.) and search-proxy mirrors fall straight through to the clean tile.
    const authentic = !!l.imageUrl && /^https?:\/\/[a-z0-9.-]*etsystatic\.com\//i.test(l.imageUrl);
    if (authentic) chain.push(`/api/img?u=${encodeURIComponent(l.imageUrl!)}&${qs}`);
    chain.push(`/api/img?${qs}`);
    chain.push('/images/etsy-default.svg');
    return Array.from(new Set(chain));
  }, [l.imageUrl, l.id, categoryKey]);
  const [imgStep, setImgStep] = useState(0);
  const imgSrc = imageChain[Math.min(imgStep, imageChain.length - 1)];
  const onImgError = () => setImgStep((s) => Math.min(s + 1, imageChain.length - 1));

  return (
    <div
      data-etsy-card={l.id}
      data-etsy-row={l.id}
      data-etsy-product-card="true"
      className="group flex flex-col rounded-2xl bg-[#131A22] border border-[#1E2B27] hover:border-emerald-500/40 transition-colors overflow-hidden"
    >
      {/* ---------- photo ---------- */}
      <div className="relative">
        <a
          href={l.url || '#'}
          target="_blank"
          rel="noreferrer"
          className="block w-full aspect-[4/3] bg-white overflow-hidden"
          aria-label={`Open ${l.title} on Etsy`}
        >
          <img
            src={imgSrc}
            alt={l.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={onImgError}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        </a>

        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1 max-w-[calc(100%-1rem)]">
          <span className="rounded-md bg-slate-950/80 backdrop-blur-md border border-emerald-400/40 px-2 py-0.5 text-[9.5px] font-bold text-emerald-200">
            {l.subcategory?.label || productTypeLabel(l.productType)}
          </span>
          {l.isDigital && (
            <span className="rounded-md bg-emerald-500/20 backdrop-blur-md border border-emerald-400/50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-100">
              Digital
            </span>
          )}
        </div>

        {l.searchRank != null && (
          <span
            className="absolute top-2 right-2 rounded-md bg-slate-950/80 backdrop-blur-md border border-white/10 px-1.5 py-0.5 text-[9px] font-bold text-slate-200"
            title={`Live search rank #${l.searchRank} for this niche in the public index`}
          >
            #{l.searchRank}
          </span>
        )}
      </div>

      {/* ---------- body ---------- */}
      <div className="flex flex-col flex-1 px-3 pt-2.5 pb-3">
        <a
          href={l.url || '#'}
          target="_blank"
          rel="noreferrer"
          className="text-[13px] font-bold text-white leading-snug line-clamp-2 min-h-[2.35rem] hover:text-emerald-300"
          title={l.title}
        >
          {l.title}
        </a>

        <div className="mt-1 flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 rounded-md bg-[#0E141B] border border-[#1E293B] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400 truncate max-w-[130px]">
            {l.shopName ? l.shopName : 'Etsy shop'}
          </span>
          {l.starSeller && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
              <Star className="w-2.5 h-2.5" /> Star Seller
            </span>
          )}
          <span
            className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${COMPETITION_STYLE[competition] || COMPETITION_STYLE.unknown}`}
            title={l.estimate?.competition?.source}
          >
            <ChartNoAxesColumn className="w-2.5 h-2.5" />
            {competition === 'unknown' ? 'Comp. n/a' : `${competition} comp.${competitionScore != null ? ` ${competitionScore}` : ''}`}
          </span>
        </div>

        {/* ---------- complete metric block ---------- */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <Metric label="Price" value={money(l.price) ?? 'Open on Etsy'} hint={l.priceSource} tag={l.priceStatus === 'estimated' ? 'est.' : undefined} />
          <Metric
            label="Est. sales / mo"
            value={units != null ? `${compact(units)} u` : 'Live'}
            hint={l.estimate?.monthlyUnits?.source}
            tag={modelled ? 'model' : 'blend'}
            accent="emerald"
          />
          <Metric
            label="Est. revenue / mo"
            value={revenue != null ? money(revenue)! : 'Open on Etsy'}
            hint={l.estimate?.monthlyRevenue?.source}
            accent="white"
          />
          <Metric
            label="Net profit / unit"
            value={netUnit != null ? money(netUnit)! : 'Calc'}
            hint={`Real Etsy fee stack (listing $0.20 + 6.5% + 3%+$0.25). Margin ${margin != null ? margin.toFixed(0) : '—'}%`}
            accent="emerald"
          />
          <Metric
            label={l.reviews != null ? 'Reviews' : 'Search rank'}
            value={
              l.reviews != null ? (
                <span className="inline-flex items-center gap-1">
                  {compact(l.reviews)}
                  {l.rating != null && (
                    <span className="text-slate-400 text-[10px] font-semibold">{Number(l.rating).toFixed(1)}★</span>
                  )}
                </span>
              ) : l.searchRank != null ? (
                <span>#{l.searchRank}</span>
              ) : (
                <span>Live</span>
              )
            }
            hint={
              l.reviews != null
                ? 'Real review count from the listing'
                : 'Public indexes do not publish Etsy review counts — the live search rank is shown instead'
            }
            accent="slate"
          />
          <Metric
            label={l.favorites != null ? 'Favorites' : 'Listing age'}
            value={
              l.favorites != null
                ? compact(l.favorites)!
                : l.listingAgeDays != null
                ? `${Math.max(1, Math.round(l.listingAgeDays / 30))} mo`
                : l.starSeller
                ? 'Star Seller'
                : 'Active'
            }
            hint={l.favorites != null ? 'Real favourites on the listing' : 'Not published by public indexes — listing is live and indexable'}
            accent="slate"
          />
        </div>

        {signalChips.length > 0 && (
          <div data-etsy-signals="true" className="mt-2 flex flex-wrap items-center gap-1">
            {signalChips.map((chip) => (
              <span
                key={chip.key}
                data-etsy-signal={chip.key}
                title={chip.hint}
                className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[9px] font-bold tabular-nums ${
                  chip.key === 'coverage'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#1E2B27] bg-[#0F1614] text-slate-300'
                }`}
              >
                <span className="font-medium text-slate-500">{chip.label}</span> {chip.value}
              </span>
            ))}
          </div>
        )}

        {units != null && (
          <div
            className="mt-1.5 inline-flex items-center gap-1 text-[9px] text-slate-500 truncate max-w-full"
            title={l.estimate?.monthlyUnits?.source}
          >
            <Sparkles className="w-2.5 h-2.5 shrink-0 text-emerald-400/80" />
            <span className="truncate">
              blended velocity model{coveragePct != null ? ` · ${coveragePct}% signals` : ''}
              {modelled ? ' · rank-weighted' : ''}
            </span>
          </div>
        )}

        {/* ---------- actions ---------- */}
        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCalculateProfit(l)}
            data-etsy-profit-button="true"
            title="Calculate Profit — real Etsy fee stack"
            aria-label="Calculate Profit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[10.5px] font-bold text-emerald-300 hover:bg-emerald-500/20"
          >
            <Calculator className="w-3 h-3" /> Calculate Profit
          </button>
          <button
            type="button"
            onClick={() => onViewSuppliers(l)}
            data-etsy-suppliers-button="true"
            title="View Suppliers — Printify / Printful / Gelato / Faire-Abound / Spocket / CJdropshipping / Alibaba / 1688-AliExpress"
            aria-label="View Suppliers"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#1E2B27] bg-[#0F1614] px-2 py-1.5 text-[10.5px] font-bold text-slate-300 hover:text-white"
          >
            <Truck className="w-3 h-3" /> View Suppliers
          </button>
          <a
            href={l.url || '#'}
            target="_blank"
            rel="noreferrer"
            title="Open listing on Etsy"
            aria-label="Open listing on Etsy"
            className="shrink-0 inline-flex items-center justify-center rounded-lg border border-[#1E2B27] bg-[#0F1614] p-1.5 text-slate-400 hover:text-emerald-300"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[9px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <TrendingUp className="w-2.5 h-2.5 text-emerald-400/70" />
            {units != null
              ? `${compact(units)} units/mo${money(l.profit?.monthlyNetProfit?.value) ? ` · ${money(l.profit?.monthlyNetProfit?.value)} net/mo` : ''}`
              : 'demand from live rank'}
          </span>
          <span className="inline-flex items-center gap-0.5">
            <Percent className="w-2.5 h-2.5" /> {margin != null ? `${margin.toFixed(0)}%` : 'calc'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default EtsyProductCard;
