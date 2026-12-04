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
  effectivePlan: 'free' | 'pro' | 'pro_plus' | 'friend' | 'owner';
  isAdminUnlocked: boolean;
  meta: MetaResponse | null;
  /** Current tier, used to show which plan is active. */
  tier?: 'free' | 'pro' | 'pro_plus' | 'friend' | 'owner';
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
  tier,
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

  const saasPlusUrl = (saas as any)?.lemonSqueezyProPlusCheckoutUrl || '';
  const handleCheckoutPlus = () => {
    setCheckoutNotice(null);
    if (!user) {
      onClose();
      onOpenAuth('signup');
      return;
    }
    const url = saasPlusUrl || checkoutUrl;
    if (url) {
      const sep = url.includes('?') ? '&' : '?';
      window.open(
        `${url}${sep}checkout[email]=${encodeURIComponent(user.email)}&checkout[custom][email]=${encodeURIComponent(user.email)}&checkout[custom][plan]=pro_plus`,
        '_blank',
        'noopener,noreferrer',
      );
      return;
    }
    setCheckoutNotice(
      'Pro Plus ($39/mo) checkout is ready — add your Lemon Squeezy $39/mo Buy Link in Settings → Owner Admin Console (Pro Plus Checkout URL) to activate live billing. Owner & Friend VIP codes already unlock Pro Plus features for free.',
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


          {/* ==================== 3-TIER PRICING: FREE / PRO $19 / PRO PLUS $39 ==================== */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* ---------- FREE ---------- */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Free Starter</span>
                    {tier === 'free' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">Current</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-2xl font-extrabold text-white">$0</span>
                    <span className="text-[11px] text-slate-400">/ month forever</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">Browse the curated catalog with zero credit card.</p>
                </div>
                <ul className="space-y-2 text-[11.5px] text-slate-300">
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">First 5 products</strong> + Winning Score &amp; Saturation badges</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">3 free live searches</strong> after sign-up</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span>5 saved items · 2-item compare</span></li>
                  <li className="flex items-start gap-2 text-slate-500"><Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" /><span>No full catalog · no CSV export</span></li>
                </ul>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11.5px] font-bold text-slate-200 transition-colors"
              >
                Continue on Free Plan
              </button>
            </div>

            {/* ---------- PRO $19 ---------- */}
            <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-emerald-400" /> Pro · Starter
                    </span>
                    {tier === 'pro' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">● Active</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-2xl font-extrabold text-white">$19</span>
                    <span className="text-[11px] text-slate-400">/ month · cancel anytime</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">Everything you need to research by hand, with the full database.</p>
                </div>
                <ul className="space-y-2 text-[11.5px] text-slate-200">
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">All 350+</strong> Amazon &amp; Shopify products unlocked</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Manual Profit Calculator</strong> — you enter supplier cost &amp; weight</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">30 live keyword searches</strong>/month</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span>Up to <strong className="text-white">50 saved items</strong> · <strong className="text-white">3-item compare</strong></span></li>
                  <li className="flex items-start gap-2 text-slate-500"><Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" /><span>Automatic estimates &amp; monthly projections — Pro Plus only</span></li>
                  <li className="flex items-start gap-2 text-slate-500"><Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" /><span>CSV / Excel export — Pro Plus only</span></li>
                </ul>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/50 text-emerald-200 text-[11.5px] font-extrabold transition-colors"
              >
                <Crown className="w-3.5 h-3.5" />
                {!user ? 'Sign Up — Pro $19/mo' : tier === 'pro' ? 'Manage Pro Billing' : 'Upgrade to Pro — $19/mo'}
                {checkoutUrl && <ExternalLink className="w-3 h-3" />}
              </button>
            </div>

            {/* ---------- PRO PLUS $39 (MOST POPULAR) ---------- */}
            <div className="relative rounded-2xl border-2 border-amber-400/70 bg-gradient-to-b from-amber-950/25 via-slate-950 to-slate-950 p-4 flex flex-col justify-between gap-4 shadow-xl shadow-amber-500/10">
              <span className="absolute -top-3 right-4 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider shadow">
                <Sparkles className="w-3 h-3" /> Most Popular
              </span>
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" /> Pro Plus
                    </span>
                    {(tier === 'pro_plus' || tier === 'friend' || tier === 'owner') && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">● Active</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-2xl font-extrabold text-white">$39</span>
                    <span className="text-[11px] text-slate-400">/ month · cancel anytime</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">Everything automatic — profit, projections, exports and unlimited search.</p>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-300">
                    <ShieldCheck className="w-3 h-3" /> 7-Day Money-Back Guarantee
                  </div>
                </div>
                <ul className="space-y-2 text-[11.5px] text-slate-200">
                  <li className="flex items-start gap-2"><Zap className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" /><span><strong className="text-white">100% Automatic Profit</strong> — smart supplier cost (25%), weight (0.45 lb) &amp; FBA fees pre-filled, manual overrides anytime</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Est. Monthly Net Profit</strong> projection card (net profit × monthly sales)</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Unlimited live searches</strong> + 1-click real BSR fetch</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">1-Click CSV / Excel export</strong> unlocked</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Unlimited saved</strong> · <strong className="text-white">4-item compare</strong></span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span>Advanced Black Box &amp; Saturation checker + 🔥 Fresh Weekly VIP Drops</span></li>
                </ul>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleCheckoutPlus}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/20 transition-all"
                >
                  <Zap className="w-4 h-4" />
                  {!user ? 'Sign Up — Pro Plus $39/mo' : tier === 'pro_plus' ? 'Manage Pro Plus Billing' : 'Upgrade to Pro Plus — $39/mo'}
                  {saasPlusUrl && <ExternalLink className="w-3.5 h-3.5" />}
                </button>
                <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                  <ShieldCheck className="w-3 h-3.5 text-emerald-400" />
                  <span>Lemon Squeezy · instant webhook activation</span>
                </div>
              </div>
            </div>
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
