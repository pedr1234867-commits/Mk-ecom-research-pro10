import React from 'react';
import { Crown, Check, Sparkles, Lock } from 'lucide-react';

interface Props {
  totalLocked?: number;
  freeLimit?: number;
  onUpgrade: () => void;
  onRedeem?: () => void;
}

/**
 * Full-width, properly padded Pro upgrade banner shown after the free preview cards.
 * Replaces the old cramped / clipped paywall box — every line and the CTA stay fully visible
 * on mobile, tablet and desktop (no fixed heights, no truncation).
 */
export const ProUpgradeBanner: React.FC<Props> = ({ totalLocked = 340, freeLimit = 5, onUpgrade, onRedeem }) => {
  const bullets = [
    `Every verified winning product (${totalLocked}+) unlocked`,
    'Full FBA fees, monthly & yearly net profit breakdown',
    'Brand-gating risk + saturation score on each card',
    'Unlimited live Amazon pulls & CSV / Excel export',
  ];

  return (
    <section
      aria-label="Upgrade to Pro"
      className="w-full rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-[#101B16] via-[#131A22] to-[#0E141B] p-5 sm:p-7 overflow-hidden relative"
    >
      <div className="pointer-events-none absolute -top-24 -right-16 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-8">
        <div className="flex-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-bold text-emerald-300">
            <Lock className="w-3 h-3" />
            Free plan preview — first {freeLimit} products per platform
          </div>

          <h2 className="mt-3 text-lg sm:text-2xl font-extrabold text-white leading-snug">
            Unlock All {totalLocked}+ Verified Winning Products
          </h2>
          <p className="mt-1.5 text-[12.5px] sm:text-[13px] leading-relaxed text-slate-400 max-w-xl">
            Stop guessing. Get the full verified database with real profit math on every product — and keep unlimited
            live research credits.
          </p>

          <ul className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
            {bullets.map((b) => (
              <li key={b} className="flex items-start gap-2 text-[12px] text-slate-300 leading-snug">
                <span className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 text-emerald-400" strokeWidth={3} />
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="shrink-0 w-full lg:w-64 flex flex-col gap-2">
          <div className="rounded-xl border border-[#1E293B] bg-[#0E141B]/80 px-3.5 py-3 text-center">
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-2xl font-extrabold text-white">$19</span>
              <span className="text-[11px] font-semibold text-slate-400">/month</span>
            </div>
            <div className="text-[10px] text-emerald-400 font-semibold mt-0.5">Cancel anytime · 7-Day Money-Back Guarantee</div>
          </div>

          <button
            type="button"
            onClick={onUpgrade}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[13px] font-extrabold transition-colors"
          >
            <Crown className="w-4 h-4" />
            Upgrade to Pro — $19/mo
          </button>

          {onRedeem && (
            <button
              type="button"
              onClick={onRedeem}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 underline underline-offset-2 py-1"
            >
              <Sparkles className="w-3 h-3" />
              Have a VIP invite code?
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
