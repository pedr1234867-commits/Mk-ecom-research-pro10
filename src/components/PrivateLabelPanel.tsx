import React, { useState } from 'react';
import { Sparkles, Copy, Check, Package, Loader2 } from 'lucide-react';
import { buildPrivateLabelPlan } from '../utils/opportunity';
import type { EnrichedProduct } from '../types';

interface Props {
  product: EnrichedProduct;
}

/**
 * One-click private-label planner: 3 differentiation ideas (how to beat the current
 * sellers) + a copy-ready Alibaba OEM / private-label inquiry, pre-filled with the
 * product name and a target unit cost derived from the product's own economics.
 */
export const PrivateLabelPanel: React.FC<Props> = ({ product }) => {
  const [plan, setPlan] = useState<ReturnType<typeof buildPrivateLabelPlan> | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const generate = () => {
    setBusy(true);
    // tiny deferral so the button gives instant feedback on slow phones
    window.setTimeout(() => {
      setPlan(buildPrivateLabelPlan(product));
      setBusy(false);
    }, 60);
  };

  const copy = async (text: string, key: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(key);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setCopied(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0E141B] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[12.5px] font-extrabold text-white flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Private Label Ideas &amp; Supplier Outreach
          </h3>
          <p className="text-[10.5px] text-slate-500">
            3 differentiation angles to beat the current sellers + a copy-ready Alibaba OEM inquiry.
          </p>
        </div>
        <button
          type="button"
          onClick={generate}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-[11.5px] font-extrabold transition-colors shrink-0"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {plan ? 'Regenerate' : 'Generate Ideas + OEM Message'}
        </button>
      </div>

      {plan && (
        <div className="mt-3 space-y-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              3 ways to differentiate &amp; win this niche
            </div>
            <ol className="space-y-1.5">
              {plan.ideas.map((idea, i) => (
                <li key={i} className="flex items-start gap-2 rounded-xl bg-[#0B1118] border border-slate-800 px-2.5 py-2">
                  <span className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="text-[11px] text-slate-300 leading-relaxed">{idea}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B1118] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 border-b border-slate-800">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-amber-400" /> Alibaba OEM / Private-Label Inquiry
                </div>
                <div className="text-[10px] text-slate-500">
                  Target unit cost{' '}
                  <span className="font-bold text-amber-300">
                    {plan.targetUnitCost ? `$${plan.targetUnitCost.toFixed(2)}` : 'ask supplier'}
                  </span>
                  {plan.currentCost ? ` · current cost $${plan.currentCost.toFixed(2)}` : ''} · edit before sending
                </div>
              </div>
              <button
                type="button"
                onClick={() => copy(plan.alibabaTemplate, 'template')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10.5px] font-bold text-white shrink-0"
              >
                {copied === 'template' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied === 'template' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-300 whitespace-pre-wrap max-h-64 overflow-y-auto font-sans">
              {plan.alibabaTemplate}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
};
