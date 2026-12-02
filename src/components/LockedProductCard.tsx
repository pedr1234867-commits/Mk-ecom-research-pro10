import React from 'react';
import { Lock, Crown, Star, TrendingUp, ShieldCheck } from 'lucide-react';

export interface LockedPreview {
  id?: string;
  platform?: 'amazon' | 'shopify';
  imageUrl?: string | null;
  title?: string;
  price?: number | null;
  winningScore?: number | null;
  brand?: string | null;
}

interface Props {
  preview?: LockedPreview | null;
  onUnlock: () => void;
  currency?: string;
}

/**
 * Attractive "blurred real product" teaser shown from card #6 onwards for public visitors.
 * The content behind the blur is a real product preview (image / price / score) so the visitor
 * can see how valuable the full card is — but it is visually unreadable and blurred.
 */
export const LockedProductCard: React.FC<Props> = ({ preview, onUnlock, currency = 'USD' }) => {
  const score = preview?.winningScore ?? 87;
  const priceLabel =
    preview?.price != null
      ? `${currency === 'USD' ? '$' : currency + ' '}${Number(preview.price).toFixed(2)}`
      : '$——';

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
      {/* ---------- Blurred real product card (decorative) ---------- */}
      <div className="blur-[7px] scale-[1.02] select-none pointer-events-none" aria-hidden="true">
        <div className="p-3 sm:p-4 space-y-3">
          <div className="flex items-start gap-3">
            {/* product image */}
            <div className="w-20 h-20 rounded-xl bg-slate-800 overflow-hidden shrink-0 ring-1 ring-slate-700/60">
              {preview?.imageUrl ? (
                <img src={preview.imageUrl} alt="" className="w-full h-full object-contain" loading="lazy" />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-700 to-slate-800" />
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              {/* badges row */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                  <TrendingUp className="w-3 h-3" />
                  Winning Score: {score}/100
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  <ShieldCheck className="w-3 h-3" /> Ungated
                </span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                  {preview?.platform === 'shopify' ? 'Shopify Live' : 'Amazon FBA'}
                </span>
              </div>

              {/* title */}
              <div className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-2">
                {preview?.title || 'Premium winning product with verified FBA margin'}
              </div>

              {/* rating + sellers */}
              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-0.5 text-amber-400">
                  <Star className="w-3 h-3 fill-amber-400" /> 4.7
                </span>
                <span>· 2,431 reviews</span>
                <span>· 1,120 sellers</span>
              </div>
            </div>
          </div>

          {/* price / profit / revenue grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <div className="text-[9px] uppercase font-bold text-slate-500">Price</div>
              <div className="text-xs font-extrabold text-white">{priceLabel}</div>
            </div>
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <div className="text-[9px] uppercase font-bold text-slate-500">Net Profit</div>
              <div className="text-xs font-extrabold text-emerald-400">$—.—</div>
            </div>
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <div className="text-[9px] uppercase font-bold text-slate-500">Monthly Sales</div>
              <div className="text-xs font-extrabold text-white">~2,300</div>
            </div>
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <div className="text-[9px] uppercase font-bold text-slate-500">Monthly Rev</div>
              <div className="text-xs font-extrabold text-emerald-300">$XX,XXX</div>
            </div>
          </div>

          {/* action row */}
          <div className="flex items-center gap-2">
            <div className="h-7 flex-1 rounded-lg bg-slate-800" />
            <div className="h-7 w-24 rounded-lg bg-slate-800" />
            <div className="h-7 w-20 rounded-lg bg-emerald-500/40" />
          </div>
        </div>
      </div>

      {/* ---------- Lock overlay ---------- */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-slate-950/55 via-slate-950/75 to-slate-950/90 backdrop-blur-[2px] p-4 text-center">
        <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center shadow-lg shadow-amber-500/10">
          <Lock className="w-5 h-5 text-amber-400" />
        </div>
        <div className="text-[11px] sm:text-xs font-extrabold text-white leading-snug max-w-[240px]">
          Unlock All 250+ Winning Products — Upgrade to Pro
        </div>
        <div className="text-[10px] text-slate-300 -mt-0.5">
          Verified FBA fees · Monthly &amp; Yearly profit · Brand gating
        </div>
        <button
          type="button"
          onClick={onUnlock}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-[11px] font-extrabold shadow-md shadow-amber-500/20"
        >
          <Crown className="w-3.5 h-3.5" />
          Upgrade to Pro — $19/mo
        </button>
      </div>
    </div>
  );
};
