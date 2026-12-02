import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, ArrowRight, Scale, BarChart3, CheckCircle2 } from 'lucide-react';
import { ProductReview } from '../types';
import { formatMoney } from '../utils/format';

interface Props {
  review: ProductReview;
  currency: string;
  rates: Record<string, number>;
  defaultExpanded?: boolean;
}

export const ProductReviewCard: React.FC<Props> = ({
  review,
  currency,
  rates,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const verdictStyles = {
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    rose: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    slate: 'bg-slate-700/40 text-slate-200 border-slate-600/50',
  }[review.verdictTone];

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
      {/* Header + Verdict */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <h4 className="text-sm font-semibold text-white">Executive Product Review</h4>
        </div>
        <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${verdictStyles}`}>
          {review.verdict}
        </span>
      </div>

      {/* Short, Professional Summary */}
      <p className="text-xs sm:text-sm text-slate-200 mt-2.5 leading-relaxed">
        {review.shortReview.summary}
      </p>

      {/* 3 Scannable Highlights */}
      <ul className="mt-3 space-y-1.5">
        {review.shortReview.highlights.map((h, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 mt-1.5 shrink-0" />
            <span>{h}</span>
          </li>
        ))}
      </ul>

      {/* Expandable Full Analysis Trigger */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-3.5 w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/70 text-xs font-medium text-sky-300 transition-colors"
      >
        {expanded ? 'Collapse Full Analysis' : 'Expand Full Analysis'}
        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {/* Expandable Deep-Dive Section */}
      {expanded && (
        <div className="mt-4 pt-4 border-t border-slate-800 space-y-4 text-xs">
          {/* Financial Breakdown */}
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
              Unit Economics &amp; Margin Audit
            </div>
            <div className="space-y-1.5 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
              {review.fullAnalysis.financialBullets.map((b, i) => (
                <p key={i} className="text-slate-300 leading-relaxed">
                  {b}
                </p>
              ))}
              <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
                Data Provenance: {review.fullAnalysis.dataAuditNote}
              </p>
            </div>
          </div>

          {/* Amazon vs Shopify Channel Fit */}
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <Scale className="w-3.5 h-3.5 text-sky-400" />
              Amazon FBA vs Shopify Channel Fit
            </div>
            <p className="text-slate-300 leading-relaxed bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
              {review.fullAnalysis.channelRecommendation}
            </p>
          </div>

          {/* Price Sensitivity Matrix */}
          {review.fullAnalysis.sensitivity.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Price Sensitivity Stress Test
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-950/80 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 px-3">Scenario</th>
                      <th className="py-2 px-3">Price</th>
                      <th className="py-2 px-3">Net Profit</th>
                      <th className="py-2 px-3">Margin</th>
                      <th className="py-2 px-3">ROI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                    {review.fullAnalysis.sensitivity.map((row, idx) => (
                      <tr key={idx} className={idx === 1 ? 'bg-sky-500/5 font-medium' : ''}>
                        <td className="py-2 px-3 text-slate-200">{row.scenario}</td>
                        <td className="py-2 px-3 text-slate-200">{formatMoney(row.price, currency, rates)}</td>
                        <td className={`py-2 px-3 font-semibold ${row.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatMoney(row.netProfit, currency, rates)}
                        </td>
                        <td className="py-2 px-3 text-slate-300">
                          {row.marginPct !== null ? `${row.marginPct}%` : '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-300">
                          {row.roiPct !== null ? `${row.roiPct}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Actionable Next Steps */}
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Recommended Next Steps
            </div>
            <ul className="space-y-1.5">
              {review.fullAnalysis.nextSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-300">
                  <ArrowRight className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
