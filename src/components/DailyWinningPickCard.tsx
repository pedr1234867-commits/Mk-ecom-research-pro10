import React, { useState } from 'react';
import { Flame, Clock, Award, ArrowRight, Package, Bookmark, BookmarkCheck, Sparkles } from 'lucide-react';
import { DailyWinningPick, EnrichedProduct } from '../types';
import { formatMoney } from '../utils/format';

interface Props {
  dailyPick: DailyWinningPick;
  currency: string;
  rates: Record<string, number>;
  onInspect: (p: EnrichedProduct) => void;
  onSave?: (p: EnrichedProduct) => void;
  isSaved?: boolean;
}

/**
 * DAILY PICK spotlight — gold-accented card: rounded-square product photo on the left,
 * DAILY PICK pill + winning score + countdown, title, PRICE / PROFIT values, a gold
 * "Analyze →" CTA (opens the Profit Calculator & supplier view) and a Save bookmark.
 */
export const DailyWinningPickCard: React.FC<Props> = ({
  dailyPick,
  currency,
  rates,
  onInspect,
  onSave,
  isSaved,
}) => {
  const [imgError, setImgError] = useState(false);
  const p = dailyPick.product;
  const f = p.financials;
  const active = f.active;

  const priceValue = f.inputs.sellingPrice.value;
  const profitValue = active.netProfit.value;

  return (
    <div className="w-full rounded-2xl border border-amber-500/45 bg-[#141310]/95 px-3.5 py-3.5 sm:px-4 sm:py-4 transition-colors hover:border-amber-400/60">
      <div className="flex items-start gap-3 sm:gap-4">
        {/* ---------- Product photo (rounded square) ---------- */}
        <button
          type="button"
          onClick={() => onInspect(p)}
          aria-label={`Analyze ${p.title}`}
          className="w-[86px] h-[86px] sm:w-24 sm:h-24 rounded-2xl bg-white overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-amber-500/25"
        >
          {p.imageUrl && !imgError ? (
            <img
              src={p.imageUrl}
              alt={p.title}
              onError={() => setImgError(true)}
              loading="lazy"
              className="w-full h-full object-contain p-2"
            />
          ) : (
            <Package className="w-8 h-8 text-slate-300" />
          )}
        </button>

        {/* ---------- Middle: pill row + title + metrics ---------- */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-full bg-amber-400 text-slate-950">
              <Flame className="w-3 h-3" />
              Daily Pick
            </span>
            {p.winning?.winningScore != null && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                <Award className="w-3.5 h-3.5" />
                {p.winning.winningScore}/100
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Clock className="w-3 h-3" />
              {dailyPick.refreshesIn}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onInspect(p)}
            className="block text-left mt-1.5 text-[13px] sm:text-[15px] font-extrabold text-white leading-snug line-clamp-2 hover:text-amber-200 transition-colors"
            title={p.title}
          >
            {p.title}
          </button>

          <div className="mt-2.5 flex items-end gap-6 sm:gap-10">
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">Price</div>
              <div className="text-[15px] sm:text-[17px] font-extrabold text-white leading-tight tabular-nums">
                {priceValue != null ? formatMoney(priceValue, currency, rates) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">Profit</div>
              <div className="text-[15px] sm:text-[17px] font-extrabold text-emerald-400 leading-tight tabular-nums">
                {profitValue != null ? formatMoney(profitValue, currency, rates) : '—'}
              </div>
            </div>
            {p.bsrDemand?.monthlyUnits?.value != null && (
              <div className="hidden sm:block">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500">Sales/Mo</div>
                <div className="text-[15px] sm:text-[17px] font-extrabold text-sky-300 leading-tight tabular-nums">
                  {Math.round(p.bsrDemand.monthlyUnits.value).toLocaleString()}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ---------- Right: Analyze CTA + Save ---------- */}
        <div className="flex items-center gap-1.5 shrink-0 self-center">
          <button
            type="button"
            onClick={() => onInspect(p)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[12.5px] font-extrabold transition-colors shadow-lg shadow-amber-500/15"
          >
            Analyze
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSave?.(p)}
            title={isSaved ? 'Remove from Saved' : 'Save this pick'}
            aria-label={isSaved ? 'Remove from Saved' : 'Save this pick'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
              isSaved
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-[#1B1A15] border-[#3A3527] text-slate-300 hover:text-amber-300 hover:border-amber-500/40'
            }`}
          >
            {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* subtle highlight line */}
      <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-500">
        <Sparkles className="w-3 h-3 text-amber-400/70" />
        Hand-scored daily from{' '}
        {p.platform === 'shopify'
          ? 'live Shopify stores'
          : p.platform === 'tiktok'
            ? 'live TikTok Shop trends'
            : p.platform === 'ebay'
              ? 'live eBay US listings'
              : 'verified Amazon FBA data'}{' '}
        — refreshed every 24h
      </div>
    </div>
  );
};
