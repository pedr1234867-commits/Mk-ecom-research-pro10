import React, { useState } from 'react';
import {
  X,
  Crown,
  Check,
  Lock,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Zap,
  Loader2,
} from 'lucide-react';
import { getAuthToken, getOrCreateClientId, getOwnerPin, setOwnerPin as persistOwnerPin } from '../utils/storage';
import { ownerUnlockUrl } from '../utils/ownerUnlock';
import { AuthUser, MetaResponse } from '../types';

interface Props {
  open: boolean;
  reason?: string | null;
  user: AuthUser | null;
  effectivePlan: 'free' | 'pro';
  isAdminUnlocked: boolean;
  meta: MetaResponse | null;
  onClose: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onPlanUpdated: () => Promise<void>;
  onOwnerUnlocked?: (pin: string) => void;
  initialOwnerOpen?: boolean;
}

export const UpgradeModal: React.FC<Props> = ({
  open,
  reason,
  user,
  effectivePlan,
  isAdminUnlocked,
  meta,
  onClose,
  onOpenAuth,
  onPlanUpdated,
  onOwnerUnlocked,
  initialOwnerOpen = false,
}) => {
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [togglingDemo, setTogglingDemo] = useState(false);
  const [ownerPinOpen, setOwnerPinOpen] = useState(initialOwnerOpen);
  const [ownerPin, setOwnerPin] = useState('');
  const [ownerPinError, setOwnerPinError] = useState<string | null>(null);
  const [verifyingOwner, setVerifyingOwner] = useState(false);

  if (!open) return null;

  const saas = meta?.settings?.saas;
  const checkoutUrl = saas?.lemonSqueezyCheckoutUrl || '';

  const handleOwnerUnlockHere = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ownerPin.trim();
    if (!cleaned) return;
    setVerifyingOwner(true);
    setOwnerPinError(null);
    window.location.href = ownerUnlockUrl(cleaned);
  };

  const handleCheckout = () => {
    setCheckoutNotice(null);
    if (!user) {
      onClose();
      onOpenAuth('signup');
      return;
    }
    if (checkoutUrl) {
      const sep = checkoutUrl.includes('?') ? '&' : '?';
      const urlWithEmail = `${checkoutUrl}${sep}checkout[email]=${encodeURIComponent(user.email)}&checkout[custom][email]=${encodeURIComponent(user.email)}`;
      window.open(urlWithEmail, '_blank', 'noopener,noreferrer');
      return;
    }
    setCheckoutNotice(
      'Lemon Squeezy Checkout is wired and ready! Site Owner: Paste your Lemon Squeezy $19/mo Buy Link + Webhook Secret in Settings → Owner Admin Console to activate live credit card & PayPal billing.'
    );
  };

  const handleAdminTestTogglePro = async () => {
    if (!user) return;
    setTogglingDemo(true);
    try {
      const pin = getOwnerPin();
      const nextPlan = user.plan === 'pro' ? 'free' : 'pro';
      const res = await fetch('/api/admin/users/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
        body: JSON.stringify({ identifier: user.id, plan: nextPlan }),
      });
      if (res.ok) {
        await onPlanUpdated();
        onClose();
      }
    } finally {
      setTogglingDemo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Simple, Transparent SaaS Pricing
              </h2>
              <p className="text-xs text-slate-400">
                Start free forever with 0 credit risk — upgrade to Pro when you want unlimited live research.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {reason && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-200 font-medium">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{reason}</span>
            </div>
          )}

          {/* Direct Owner Free-Forever Bypass (hides all Pro paywalls permanently on owner's browser) */}
          {!isAdminUnlocked && (
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-400">
                <span>Site Owner? Unlock all Pro features free forever on this device.</span>
                <button
                  type="button"
                  onClick={() => setOwnerPinOpen((v) => !v)}
                  className="text-amber-400 hover:text-amber-300 font-bold underline decoration-dotted"
                >
                  {ownerPinOpen ? 'Hide Owner Unlock' : 'Owner Free Access →'}
                </button>
              </div>
              {ownerPinOpen && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    autoComplete="off"
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value)}
                    placeholder="Enter secret Owner PIN..."
                    className="flex-1 rounded-xl bg-slate-950 border border-amber-500/40 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button" onClick={(e) => handleOwnerUnlockHere(e as any)}
                    disabled={verifyingOwner || !ownerPin.trim()}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
                  >
                    {verifyingOwner ? 'Unlocking...' : 'Unlock Free Forever'}
                  </button>
                </div>
              )}
              {ownerPinError && <div className="text-[11px] text-rose-400 font-medium">{ownerPinError}</div>}
            </div>
          )}


          {/* Side-by-Side Comparison Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* FREE PLAN CARD */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      Free Starter
                    </span>
                    {effectivePlan === 'free' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        Current Plan
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-3xl font-extrabold text-white">$0</span>
                    <span className="text-xs text-slate-400">/ month forever</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Explore verified cached products &amp; profit calculators with zero credit card.
                  </p>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Browse &amp; search cached database (Top 15 products per category)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Shopify Live Stores &amp; Trending Stores Tracker</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Winning Score (1–100), Saturation Bar &amp; Brand Gating Badges</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Amazon FBA &amp; Shopify Net Profit Calculator + Account Watchlist</span>
                  </li>
                  <li className="flex items-start gap-2 text-slate-500">
                    <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    <span>Live Product Fetching (ScraperAPI) — Pro Only</span>
                  </li>
                  <li className="flex items-start gap-2 text-slate-500">
                    <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    <span>Advanced Product Finder &amp; CSV/Excel Export — Pro Only</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition-colors"
              >
                Continue on Free Plan
              </button>
            </div>

            {/* PRO PLAN CARD ($19/mo) */}
            <div className="relative rounded-2xl border-2 border-emerald-500/70 bg-gradient-to-b from-emerald-950/30 via-slate-950/90 to-slate-950 p-5 flex flex-col justify-between gap-5 shadow-xl shadow-emerald-500/10">
              <span className="absolute -top-3 right-4 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider shadow">
                <Sparkles className="w-3 h-3" /> Most Popular
              </span>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      Pro Seller
                    </span>
                    {effectivePlan === 'pro' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        ● Active
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-3xl font-extrabold text-white">$19</span>
                    <span className="text-xs text-slate-400">/ month · cancel anytime</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Full Mk EcomResearch Pro-grade Amazon FBA &amp; Shopify intelligence without limits.
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[10.5px] font-bold text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    7-Day Money-Back Guarantee — cancel anytime
                  </div>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-200">
                  <li className="flex items-start gap-2">
                    <Zap className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Unlimited Live Product Fetching</strong> (Real-time Amazon ASINs &amp; Keyword Pulls via ScraperAPI)
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Full Database Access</strong> (All 330+ Amazon &amp; Shopify products, no 15/category limit)
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Black Box Finder Unlocked</strong> (Price, Score, Max Reviews &amp; Min Revenue filters)
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">1-Click CSV &amp; Excel Export</strong> for Saved Watchlists &amp; Client Reports
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Xray Data Table View + Supplier Price Estimator + Multi-Currency FX</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleCheckout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-slate-950 text-xs sm:text-sm font-extrabold shadow-lg shadow-emerald-500/20 transition-all"
                >
                  <Crown className="w-4 h-4" />
                  {!user
                    ? 'Sign Up & Upgrade to Pro ($19/mo)'
                    : effectivePlan === 'pro'
                    ? 'Manage Pro Billing (Lemon Squeezy)'
                    : 'Upgrade to Pro — $19/mo'}
                  {checkoutUrl && <ExternalLink className="w-3.5 h-3.5" />}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Secure checkout powered by Lemon Squeezy · Instant webhook activation</span>
                </div>

                {isAdminUnlocked && user && (
                  <button
                    type="button"
                    disabled={togglingDemo}
                    onClick={handleAdminTestTogglePro}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-[11px] font-bold text-amber-300 flex items-center justify-center gap-1.5"
                  >
                    {togglingDemo && <Loader2 className="w-3 h-3 animate-spin" />}
                    Owner Test: Switch {user.email} to {user.plan === 'pro' ? 'Free Plan' : 'Pro Plan'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {checkoutNotice && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/35 p-3 text-xs text-sky-200 leading-relaxed">
              {checkoutNotice}
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
