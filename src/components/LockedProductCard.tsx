import React from 'react';
import { Lock, Crown, Sparkles, ShieldCheck, TrendingUp, Star } from 'lucide-react';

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
  /** Real (unique) product previews — at most 2 distinct rows are ever rendered. */
  previews?: Array<LockedPreview | null>;
  onUnlock: () => void;
  /** Optional: open the VIP invite-code redemption flow instead of the paywall. */
  onRedeem?: () => void;
  currency?: string;
  /** Total locked products, used in the overlay headline (e.g. 330+). */
  totalLocked?: number;
}

/** Deterministic, varied masked metrics per row — avoids 3–4 identical repeated cards. */
const ROW_METRICS = [
  { price: '$42.99', sales: '1,840/mo', margin: '48% Margin', score: 91, platform: 'Amazon FBA', rating: '4.7', reviews: '2,431' },
  { price: '$27.50', sales: '3,120/mo', margin: '39% Margin', score: 88, platform: 'Shopify Live', rating: '4.5', reviews: '1,058' },
];

const money = (currency: string, value?: number | null) =>
  value != null ? `${currency === 'USD' ? '$' : `${currency} `}${Number(value).toFixed(2)}` : null;

/**
 * Free-plan lock teaser: at most TWO distinct blurred preview rows covered by ONE
 * glassmorphism "Unlock All" card. Previously the same placeholder card repeated 3–4
 * times, which looked like a duplicate bug.
 */
export const LockedProductCard: React.FC<Props> = ({ previews = [], onUnlock, onRedeem, currency = 'USD', totalLocked }) => {
  // Keep only unique + at most 2 rows (dedupe by id, then by title)
  const seen = new Set<string>();
  const rows: Array<LockedPreview | null> = [];
  for (const p of previews) {
    if (!p) continue;
    const key = String(p.id || p.title || '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push(p);
    if (rows.length === 2) break;
  }
  while (rows.length < 2) rows.push(null);

  const headline = totalLocked && totalLocked > 0 ? `Unlock All ${totalLocked}+ Verified Winning Products` : 'Unlock All 330+ Verified Winning Products';

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-800/80 bg-slate-900/40">
      {/* ---------- 2 distinct blurred preview rows (decorative, unreadable) ---------- */}
      <div className="divide-y divide-slate-800/60" aria-hidden="true">
        {rows.map((preview, i) => {
          const m = ROW_METRICS[i % ROW_METRICS.length];
          const priceLabel = money(currency, preview?.price) || m.price;
          return (
            <div key={i} className="relative">
              <div className="blur-[5px] scale-[1.01] select-none pointer-events-none px-3 py-3 sm:px-4">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl bg-slate-800 overflow-hidden shrink-0 ring-1 ring-slate-700/60">
                    {preview?.imageUrl ? (
                      <img src={preview.imageUrl} alt="" className="w-full h-full object-contain" loading="lazy" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-700 to-slate-800" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
                        <TrendingUp className="w-2.5 h-2.5" /> {m.score}/100
                      </span>
                      <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300">
                        {preview?.platform === 'shopify' ? 'Shopify Live' : m.platform}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-amber-400">
                        <Star className="w-2.5 h-2.5 fill-amber-400" /> {m.rating}
                      </span>
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-white leading-snug line-clamp-1">
                      {preview?.title || 'Verified winning product with full FBA margin breakdown'}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-950/80 border border-slate-800 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        {priceLabel}
                      </span>
                      <span className="rounded-md bg-slate-950/80 border border-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        {m.sales}
                      </span>
                      <span className="rounded-md bg-slate-950/80 border border-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                        {m.margin}
                      </span>
                      <span className="text-[10px] text-slate-500">{m.reviews} reviews</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ---------- ONE glassmorphism unlock card over both rows ---------- */}
      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-4 bg-gradient-to-b from-slate-950/55 via-slate-950/70 to-slate-950/90 backdrop-blur-[3px]">
        <div
          className="relative w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.06] backdrop-blur-xl shadow-2xl shadow-black/50 px-4 py-4 sm:px-5 sm:py-5 text-center overflow-hidden"
          style={{ boxShadow: '0 8px 40px -12px rgba(251,191,36,0.25), inset 0 1px 0 rgba(255,255,255,0.08)' }}
        >
          {/* soft glow accents */}
          <div className="pointer-events-none absolute -top-16 -right-10 w-40 h-40 rounded-full bg-amber-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 w-40 h-40 rounded-full bg-emerald-400/15 blur-3xl" />

          <div className="relative flex flex-col items-center gap-2">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shadow-lg shadow-amber-500/25">
              <Lock className="w-5 h-5 text-slate-950" />
            </div>

            <h3 className="text-sm sm:text-[15px] font-extrabold text-white leading-snug max-w-[300px]">
              {headline}
            </h3>

            <p className="text-[11px] text-slate-300/90 leading-relaxed max-w-[300px]">
              Verified FBA fees, monthly &amp; yearly profit, brand-gating risk, saturation score and winning-product
              filters — all locked on the Free plan.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] border border-white/10 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-300">
                <ShieldCheck className="w-2.5 h-2.5" /> Cancel anytime
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] border border-white/10 px-2 py-0.5 text-[9.5px] font-semibold text-slate-200">
                <Sparkles className="w-2.5 h-2.5 text-amber-300" /> 14-day money-back
              </span>
            </div>

            <button
              type="button"
              onClick={onUnlock}
              className="mt-1 inline-flex items-center justify-center gap-1.5 w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/25 transition-all active:scale-[0.99]"
            >
              <Crown className="w-3.5 h-3.5" />
              Unlock Everything — $19/mo
            </button>

            <button
              type="button"
              onClick={onRedeem || onUnlock}
              className="text-[10px] font-semibold text-slate-400 hover:text-slate-200 underline underline-offset-2"
            >
              Have a VIP invite code?
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
