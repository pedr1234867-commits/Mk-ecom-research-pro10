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
  ScanLine,
} from 'lucide-react';
import { getAuthToken, getOrCreateClientId, getOwnerPin, setOwnerPin as persistOwnerPin } from '../utils/storage';
import { ownerUnlockUrl } from '../utils/ownerUnlock';
import { AuthUser, MetaResponse } from '../types';

interface Props {
  open: boolean;
  reason?: string | null;
  user: AuthUser | null;
  effectivePlan: 'free' | 'pro' | 'pro_plus' | 'elite' | 'friend' | 'owner';
  isAdminUnlocked: boolean;
  meta: MetaResponse | null;
  /** Current tier, used to show which plan is active. */
  tier?: 'free' | 'pro' | 'pro_plus' | 'elite' | 'friend' | 'owner';
  onClose: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onPlanUpdated: () => Promise<void>;
  onOwnerUnlocked?: (pin: string) => void;
  initialOwnerOpen?: boolean;
  /** Opens the invite-code entry (friends with a FRIEND-… code). */
  onOpenInvite?: () => void;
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
  onOpenInvite,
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
      'Pro checkout is being switched on right now. In the meantime, a Friend invite code unlocks Pro features free.'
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
      'Pro Plus checkout is being switched on right now. In the meantime, a Friend invite code unlocks Pro Plus features free.',
    );
  };

  const saasEliteUrl = saas?.lemonSqueezyEliteCheckoutUrl || '';
  const handleCheckoutElite = () => {
    setCheckoutNotice(null);
    if (!user) {
      onClose();
      onOpenAuth('signup');
      return;
    }
    const url = saasEliteUrl || saasPlusUrl || checkoutUrl;
    if (url) {
      const sep = url.includes('?') ? '&' : '?';
      window.open(
        `${url}${sep}checkout[email]=${encodeURIComponent(user.email)}&checkout[custom][email]=${encodeURIComponent(
          user.email,
        )}&checkout[custom][plan]=elite`,
        '_blank',
        'noopener,noreferrer',
      );
      return;
    }
    setCheckoutNotice(
      'Pro Plus Elite checkout is being switched on right now. In the meantime, an ELITE- invite code unlocks Xray + AI Hunter free.',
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
    <div className="modal-shell fixed inset-0 z-50 flex items-end sm:items-center justify-center px-3 sm:p-4 pb-3 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
      <div className="modal-card w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden my-auto flex flex-col">
        {/* Header — solid, never blurred or clipped under the iPhone status bar */}
        <div className="modal-head px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800 bg-[#0B0F14] flex items-center justify-between gap-3 rounded-t-2xl">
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

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => onOpenInvite?.()}
              className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-300 hover:text-emerald-200 underline decoration-dotted underline-offset-2"
            >
              <Sparkles className="w-3.5 h-3.5" /> Have an Invite Code? Unlock here →
            </button>
          </div>




          {/* ==================== 3 PAID TIERS: PRO $19 / PRO PLUS $39 / PRO PLUS ELITE $59 ==================== */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-white">
                You are on{' '}
                <span className="text-emerald-300">
                  {tier === 'owner'
                    ? 'Master Owner (everything free)'
                    : tier === 'elite'
                      ? 'Pro Plus Elite'
                      : tier === 'pro_plus'
                        ? 'Pro Plus'
                        : tier === 'pro'
                          ? 'Pro'
                          : tier === 'friend'
                            ? 'Friend VIP'
                            : 'Free Starter'}
                </span>
              </div>
              <div className="text-[10.5px] text-slate-400">
                {tier === 'owner'
                  ? 'Everything unlocked forever: full 350+ database, unlimited live searches, Xray Scanner & Ask AI Hunter.'
                  : tier === 'elite'
                    ? 'Everything in Pro Plus plus the Xray Market Scanner and Ask AI Hunter — unlimited searches, 10-product compare.'
                    : tier === 'pro_plus'
                      ? 'Everything automatic: unlimited live searches, real BSR fetch, CSV export, 200 saved, 5-item compare.'
                      : tier === 'pro'
                        ? 'Full 350+ database, manual profit calculator, 30 live searches/month, 50 saved, 3-item compare.'
                        : tier === 'friend'
                          ? 'Friend VIP access: full database and unlimited live searches while your invite is active.'
                          : 'Free forever: first 5 products, 3 live searches/day, 5 saved, 2-item compare.'}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10.5px] font-bold text-slate-200 shrink-0"
            >
              {tier === 'free' ? 'Continue on Free' : 'Done'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* ---------- PRO $19 ---------- */}
            <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-emerald-400" /> Pro
                    </span>
                    {tier === 'pro' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">● Active</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-2xl font-extrabold text-white">$19</span>
                    <span className="text-[11px] text-slate-400">/ month · cancel anytime</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">Research by hand, with the full database unlocked.</p>
                </div>
                <ul className="space-y-2 text-[11.5px] text-slate-200">
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Full 360+ database</strong> — every Amazon &amp; Shopify product</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Manual Profit Calculator</strong> — you enter supplier cost &amp; weight</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">30 live searches</strong> / month</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">50 watchlist</strong> · <strong className="text-white">3-product compare</strong></span></li>
                  <li className="flex items-start gap-2 text-slate-500"><Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" /><span>Automatic profit, CSV, Xray &amp; AI Hunter — Pro Plus and above</span></li>
                </ul>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/50 text-emerald-200 text-[11.5px] font-extrabold transition-colors"
              >
                <Crown className="w-3.5 h-3.5" />
                {!user ? 'Sign Up — Pro $19/mo' : tier === 'pro' ? 'Manage Pro Billing' : 'Choose Pro — $19/mo'}
                {checkoutUrl && <ExternalLink className="w-3 h-3" />}
              </button>
            </div>

            {/* ---------- PRO PLUS $39 (MOST POPULAR) ---------- */}
            <div className="relative rounded-2xl border-2 border-amber-400/70 bg-gradient-to-b from-amber-950/25 via-slate-950 to-slate-950 p-4 flex flex-col justify-between gap-4 shadow-xl shadow-amber-500/10">
              <span className="absolute -top-3 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider shadow">
                <Sparkles className="w-3 h-3" /> Most Popular
              </span>
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" /> Pro Plus
                    </span>
                    {(tier === 'pro_plus' || tier === 'friend') && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">● Active</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-2xl font-extrabold text-white">$39</span>
                    <span className="text-[11px] text-slate-400">/ month · cancel anytime</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">Everything automatic — profit, projections, exports, unlimited search.</p>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-300">
                    <ShieldCheck className="w-3 h-3" /> 7-Day Money-Back Guarantee
                  </div>
                </div>
                <ul className="space-y-2 text-[11.5px] text-slate-200">
                  <li className="flex items-start gap-2"><Zap className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" /><span><strong className="text-white">100% Automatic Profit</strong> + Est. Monthly Revenue per listing</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Unlimited live searches</strong> + 1-click Real BSR fetch</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">CSV / Excel export</strong> unlocked</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">200 watchlist</strong> · <strong className="text-white">5-product compare</strong></span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span>Black Box Finder, Saturation checker and Fresh Weekly VIP Drops</span></li>
                  <li className="flex items-start gap-2 text-slate-500"><Lock className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" /><span>Xray Market Scanner &amp; Ask AI Hunter — Elite only</span></li>
                </ul>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleCheckoutPlus}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/20 transition-all"
                >
                  <Zap className="w-4 h-4" />
                  {!user ? 'Sign Up — Pro Plus $39/mo' : tier === 'pro_plus' ? 'Manage Pro Plus Billing' : 'Choose Pro Plus — $39/mo'}
                  {saasPlusUrl && <ExternalLink className="w-3.5 h-3.5" />}
                </button>
                <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                  <ShieldCheck className="w-3 h-3.5 text-emerald-400" />
                  <span>Lemon Squeezy · instant activation</span>
                </div>
              </div>
            </div>

            {/* ---------- PRO PLUS ELITE $59 ---------- */}
            <div className="relative rounded-2xl border-2 border-fuchsia-400/70 bg-gradient-to-b from-fuchsia-950/25 via-slate-950 to-slate-950 p-4 flex flex-col justify-between gap-4 shadow-xl shadow-fuchsia-500/10">
              <span className="absolute -top-3 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-fuchsia-400 to-sky-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider shadow">
                <ScanLine className="w-3 h-3" /> AI + Xray
              </span>
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
                      <ScanLine className="w-3.5 h-3.5 text-fuchsia-400" /> Pro Plus Elite
                    </span>
                    {tier === 'elite' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">● Active</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1 mt-2">
                    <span className="text-2xl font-extrabold text-white">$59</span>
                    <span className="text-[11px] text-slate-400">/ month · cancel anytime</span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1">The AI + Xray powerhouse: scan a whole market in one click.</p>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-bold text-fuchsia-200">
                    <Sparkles className="w-3 h-3" /> New — built for scaling sellers
                  </div>
                </div>
                <ul className="space-y-2 text-[11.5px] text-slate-200">
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Everything in Pro Plus</strong> — automatic profit, CSV, unlimited search</span></li>
                  <li className="flex items-start gap-2"><ScanLine className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" /><span><strong className="text-white">Xray Market Scanner</strong> — 4 market KPIs, sortable table &amp; 1-click CSV</span></li>
                  <li className="flex items-start gap-2"><Sparkles className="w-3.5 h-3.5 text-fuchsia-400 shrink-0 mt-0.5" /><span><strong className="text-white">Ask AI Hunter</strong> — plain-English product finder with reasons</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">AI Launch Budget</strong> + Private-Label Planner for every pick</span></li>
                  <li className="flex items-start gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /><span><strong className="text-white">Unlimited watchlist</strong> · <strong className="text-white">10-product compare</strong></span></li>
                </ul>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleCheckoutElite}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-sky-500 hover:from-fuchsia-400 hover:to-sky-400 text-white text-xs font-extrabold shadow-lg shadow-fuchsia-500/20 transition-all"
                >
                  <ScanLine className="w-4 h-4" />
                  {!user ? 'Sign Up — Elite $59/mo' : tier === 'elite' ? 'Manage Elite Billing' : 'Choose Pro Plus Elite — $59/mo'}
                  {saasEliteUrl && <ExternalLink className="w-3.5 h-3.5" />}
                </button>
                <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                  <ShieldCheck className="w-3 h-3.5 text-emerald-400" />
                  <span>Includes the 7-day guarantee</span>
                </div>
              </div>
            </div>
          </div>

          {/* ---------- compact feature comparison ---------- */}
          <div className="rounded-xl border border-slate-800 overflow-hidden">
            <div className="grid grid-cols-4 bg-slate-950/80 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wide">
              <span className="text-slate-500">Compare plans</span>
              <span className="text-emerald-300 text-center">Pro $19</span>
              <span className="text-amber-300 text-center">Plus $39</span>
              <span className="text-fuchsia-300 text-center">Elite $59</span>
            </div>
            {[
              { label: 'Full 360+ database', pro: 'Yes', plus: 'Yes', elite: 'Yes' },
              { label: 'Profit calculator', pro: 'Manual', plus: 'Automatic + revenue', elite: 'Automatic + revenue' },
              { label: 'Live searches / mo', pro: '30', plus: 'Unlimited', elite: 'Unlimited' },
              { label: 'CSV / Excel export', pro: '—', plus: 'Yes', elite: 'Yes' },
              { label: 'Watchlist · Compare', pro: '50 · 3', plus: '200 · 5', elite: '∞ · 10' },
              { label: 'Xray Market Scanner', pro: '—', plus: '—', elite: 'Yes' },
              { label: 'Ask AI Hunter + launch plan', pro: '—', plus: '1 sample', elite: 'Unlimited' },
            ].map((row, idx) => (
              <div
                key={row.label}
                className={`grid grid-cols-4 px-3 py-1.5 text-[10.5px] ${idx % 2 ? 'bg-slate-950/40' : ''}`}
              >
                <span className="text-slate-300 font-semibold">{row.label}</span>
                <span className="text-center text-slate-400">{row.pro}</span>
                <span className="text-center text-slate-400">{row.plus}</span>
                <span className="text-center font-bold text-fuchsia-200">{row.elite}</span>
              </div>
            ))}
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
