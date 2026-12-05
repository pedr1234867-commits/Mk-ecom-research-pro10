import React, { useState } from 'react';
import {
  Sparkles,
  Lock,
  Loader2,
  ArrowRight,
  Target,
  Wallet,
  Wand2,
  Check,
} from 'lucide-react';
import type { EnrichedProduct } from '../types';
import { HUNTER_CHIPS, runHunter } from '../utils/aiHunter';
import type { HunterResult } from '../utils/aiHunter';
import { buildPrivateLabelPlan } from '../utils/opportunity';

const PREVIEW_KEY = 'ecom_ai_hunter_preview_used';

interface Props {
  products: EnrichedProduct[];
  /** Pro Plus Elite or Master Owner. */
  unlocked: boolean;
  onUpgrade: (reason?: string) => void;
  variant?: 'bar' | 'panel';
  title?: string;
  /** The dialog that hosts the panel already renders the title — skip the inner copy. */
  hideHeader?: boolean;
}

const readPreviewUsed = () => {
  try {
    return window.localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
};
const markPreviewUsed = () => {
  try {
    window.localStorage.setItem(PREVIEW_KEY, '1');
  } catch {
    /* private mode — the sample simply stays available */
  }
};

/**
 * Ask AI Hunter — type what you're looking for in plain English and it ranks the live +
 * cached catalogue against those constraints, then hands you a launch plan.
 * Non-elite tiers get exactly one real sample, then the upgrade gate.
 */
export const AskAIHunter: React.FC<Props> = ({ products, unlocked, onUpgrade, variant = 'bar', title, hideHeader = false }) => {
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState<HunterResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const ask = (raw?: string) => {
    const text = (raw ?? prompt).trim();
    if (!text) return;
    if (raw) setPrompt(raw);

    if (!unlocked && readPreviewUsed()) {
      setBlocked(true);
      setResult(null);
      return;
    }
    setBlocked(false);
    setBusy(true);
    // defer one tick so the button state paints before the (synchronous) scoring pass
    window.setTimeout(() => {
      const out = runHunter(text, products, 3);
      setResult(out);
      setBusy(false);
      if (!unlocked) {
        markPreviewUsed();
        setSample(true);
      }
    }, 40);
  };

  const reset = () => {
    setResult(null);
    setBlocked(false);
    setSample(false);
    setPrompt('');
  };

  const shell =
    variant === 'panel'
      ? 'rounded-2xl border border-slate-800 bg-[#0E141B] p-3.5 sm:p-4'
      : 'rounded-2xl border border-slate-800 bg-gradient-to-r from-[#0E141B] via-[#0E141B] to-sky-950/30 p-3 sm:p-3.5';

  return (
    <section className={shell}>
      {!hideHeader && (
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-fuchsia-500 to-sky-500 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0">
          <h3 className="text-[12.5px] font-extrabold text-white truncate">
            {title || 'Ask AI Hunter'}
            {!unlocked && (
              <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 align-middle">
                {readPreviewUsed() && !sample ? '🔒 Pro Plus Elite' : '1 free sample'}
              </span>
            )}
          </h3>
          <p className="text-[10px] text-slate-500">Describe what you want in plain English — it ranks the catalogue and explains why.</p>
        </div>
      </div>
      )}

      {/* prompt bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-fuchsia-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                ask();
              }
            }}
            placeholder="e.g. ungated product under $30 with 45%+ margin"
            className="w-full rounded-xl bg-[#0B1118] border border-slate-700 pl-9 pr-3 py-2.5 text-[12px] text-white placeholder-slate-500 focus:outline-none focus:border-fuchsia-500/60"
          />
        </div>
        <button
          type="button"
          onClick={() => ask()}
          disabled={busy || !prompt.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-sky-500 hover:from-fuchsia-400 hover:to-sky-400 disabled:opacity-50 text-white text-[11.5px] font-extrabold shrink-0"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
          Ask AI Hunter
        </button>
      </div>

      {/* quick chips */}
      <div className="flex flex-wrap gap-1.5 mt-2">
        {HUNTER_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => ask(chip)}
            className="px-2 py-1 rounded-full bg-[#0B1118] hover:bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 transition-colors"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* gate */}
      {blocked && (
        <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5">
          <div className="flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-[11px] text-amber-100 leading-relaxed">
              <span className="font-extrabold">You have used your free AI sample.</span> Unlimited Ask AI Hunter
              questions, the top-3 matched products and the full AI Launch &amp; Private-Label Plan come with Pro Plus
              Elite.
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpgrade('Ask AI Hunter and the AI Launch Planner are part of Pro Plus Elite ($59/mo).')}
            className="mt-2 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[11px] font-extrabold"
          >
            🔒 Unlock with Pro Plus Elite ($59/mo)
          </button>
        </div>
      )}

      {/* results */}
      {result && (
        <div className="mt-3 space-y-3">
          {sample && (
            <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-[10.5px] text-sky-200">
              This is your free sample answer. Pro Plus Elite keeps it running for every question, with the full launch plan.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
            <span className="font-bold text-slate-300">Read as:</span>
            <span className="px-1.5 py-0.5 rounded bg-[#0B1118] border border-slate-700 text-slate-300">
              {result.constraints.interpreted}
            </span>
            <span>· scanned {result.scanned} products</span>
            <button type="button" onClick={reset} className="ml-auto text-slate-500 hover:text-slate-300 underline">
              clear
            </button>
          </div>

          {result.relaxed && (
            <div className="text-[10.5px] text-amber-200/90 leading-relaxed">{result.relaxed}</div>
          )}

          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 mb-1.5">
              Top {result.matches.length} AI-matched product{result.matches.length === 1 ? '' : 's'}
            </div>
            <div className="space-y-2">
              {result.matches.map((m, i) => (
                <div key={m.product.id} className="rounded-xl border border-slate-800 bg-[#0B1118] p-2.5">
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-fuchsia-500/20 border border-fuchsia-500/40 text-fuchsia-200 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-800 overflow-hidden shrink-0">
                      {m.product.imageUrl ? (
                        <img src={m.product.imageUrl} alt="" className="w-full h-full object-contain" loading="lazy" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-bold text-white leading-snug line-clamp-2">{m.product.title}</div>
                      <div className="text-[10px] text-slate-500">
                        {m.product.asin || m.product.sku || '—'} · {m.product.financials?.categoryLabel || m.product.category} ·
                        match score {m.score}
                      </div>
                      <ul className="mt-1 space-y-0.5">
                        {m.reasons.map((r, idx) => (
                          <li key={idx} className="flex items-start gap-1 text-[10.5px] text-slate-300 leading-snug">
                            <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0 mt-1" />
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
              {result.matches.length === 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0B1118] p-3 text-[11px] text-slate-400">
                  Nothing in the current catalogue fits that yet. Try a wider price range or drop the review ceiling —
                  or run a live search for that niche first.
                </div>
              )}
            </div>
          </div>

          {result.launchPlan && (
            <div className="rounded-xl border border-slate-800 bg-[#0B1118] p-3">
              <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 mb-2">
                AI launch &amp; differentiation plan
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="rounded-lg bg-[#0E141B] border border-slate-800 px-2 py-1.5">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Target className="w-2.5 h-2.5 text-emerald-400" /> Target unit cost
                  </div>
                  <div className="text-[13px] font-extrabold text-emerald-300">
                    {result.launchPlan.targetUnitCost ? `$${result.launchPlan.targetUnitCost.toFixed(2)}` : 'ask supplier'}
                  </div>
                  <div className="text-[9.5px] text-slate-500">
                    {result.launchPlan.currentCost ? `now $${result.launchPlan.currentCost.toFixed(2)}` : 'FOB Alibaba'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#0E141B] border border-slate-800 px-2 py-1.5">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Wallet className="w-2.5 h-2.5 text-amber-400" /> PPC / day
                  </div>
                  <div className="text-[13px] font-extrabold text-amber-300">${result.launchPlan.dailyPpcBudget}</div>
                  <div className="text-[9.5px] text-slate-500">{result.launchPlan.launchDays}-day launch</div>
                </div>
                <div className="rounded-lg bg-[#0E141B] border border-slate-800 px-2 py-1.5 col-span-2 sm:col-span-1">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500">Total ad budget</div>
                  <div className="text-[13px] font-extrabold text-white">
                    ${result.launchPlan.totalAdBudget.toLocaleString()}
                  </div>
                  <div className="text-[9.5px] text-slate-500">review-collection phase</div>
                </div>
              </div>

              <div className="mt-2 text-[10.5px] text-slate-300 leading-relaxed">{result.launchPlan.positioning}</div>

              <div className="mt-2">
                <div className="text-[9.5px] font-extrabold uppercase tracking-wide text-slate-500 mb-1">
                  3 improvements to beat the existing sellers
                </div>
                <ol className="space-y-1">
                  {result.launchPlan.improvements.map((idea, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[10.5px] text-slate-300 leading-snug">
                      <span className="w-3.5 h-3.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[8.5px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{idea}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {!unlocked && (
                <button
                  type="button"
                  onClick={() => onUpgrade('The full AI Launch & Private-Label Planner is part of Pro Plus Elite ($59/mo).')}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[11px] font-extrabold"
                >
                  🔒 Keep this running — Pro Plus Elite ($59/mo) <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

/** Re-exported so the analyzer can build the same plan for its own product. */
export const hunterPlanFor = buildPrivateLabelPlan;
