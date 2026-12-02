import React from 'react';
import { BarChart3, DollarSign, Award, Gauge } from 'lucide-react';
import { EnrichedProduct } from '../types';
import { formatMoney, formatCompactMoney } from '../utils/format';

interface Props {
  products: EnrichedProduct[];
  currency: string;
  rates: Record<string, number>;
}

export const XraySummaryBar: React.FC<Props> = ({ products, currency, rates }) => {
  if (products.length === 0) return null;

  let totalMonthlyRev = 0;
  let revCount = 0;
  let priceSum = 0;
  let priceCount = 0;
  let scoreSum = 0;
  let scoreCount = 0;
  let lowSatCount = 0;

  for (const p of products) {
    const rev = p.bsrDemand?.monthlyRevenue.value;
    if (typeof rev === 'number' && rev > 0) {
      totalMonthlyRev += rev;
      revCount++;
    }
    const price = p.financials.inputs.sellingPrice.value;
    if (typeof price === 'number' && price > 0) {
      priceSum += price;
      priceCount++;
    }
    const sc = p.winning?.winningScore;
    if (typeof sc === 'number') {
      scoreSum += sc;
      scoreCount++;
    }
    if (p.winning?.saturation?.level === 'LOW') {
      lowSatCount++;
    }
  }

  const avgPrice = priceCount > 0 ? priceSum / priceCount : null;
  const avgScore = scoreCount > 0 ? Math.round(scoreSum / scoreCount) : null;
  const lowSatPct = Math.round((lowSatCount / products.length) * 100);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
      <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
          <BarChart3 className="w-4 h-4 text-sky-400" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
            Est. Niche Rev / Mo
          </div>
          <div className="text-sm sm:text-base font-extrabold text-white truncate">
            {revCount > 0 ? formatCompactMoney(totalMonthlyRev, currency, rates) : '—'}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
          <DollarSign className="w-4 h-4 text-indigo-400" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
            Avg. Selling Price
          </div>
          <div className="text-sm sm:text-base font-extrabold text-white truncate">
            {avgPrice !== null ? formatMoney(avgPrice, currency, rates) : '—'}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
          <Award className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
            Avg. Winning Score
          </div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-300 truncate">
            {avgScore !== null ? `${avgScore} / 100` : '—'}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
          <Gauge className="w-4 h-4 text-amber-400" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
            Low Competition Gems
          </div>
          <div className="text-sm sm:text-base font-extrabold text-white truncate">
            {lowSatCount} <span className="text-[11px] font-semibold text-emerald-400">({lowSatPct}%)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
