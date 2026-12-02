import React, { useState } from 'react';
import {
  Flame,
  Clock,
  Award,
  ArrowRight,
  Package,
  X,
} from 'lucide-react';
import { DailyWinningPick, EnrichedProduct } from '../types';
import { formatMoney, formatCompactMoney } from '../utils/format';

interface Props {
  dailyPick: DailyWinningPick;
  currency: string;
  rates: Record<string, number>;
  onInspect: (p: EnrichedProduct) => void;
}

export const DailyWinningPickCard: React.FC<Props> = ({
  dailyPick,
  currency,
  rates,
  onInspect,
}) => {
  const [imgError, setImgError] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const p = dailyPick.product;
  const f = p.financials;
  const active = f.active;
  const bsr = p.bsrDemand;
  const win = p.winning;

  if (dismissed) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setDismissed(false)}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300/90 hover:text-amber-200 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800"
        >
          <Flame className="w-3 h-3" />
          Show Today&apos;s Winning Pick
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full overflow-hidden rounded-xl border border-amber-500/30 bg-slate-900/90 hover:border-amber-500/45 px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap md:flex-nowrap transition-colors">
      {/* Left: Tiny crisp thumbnail + Daily Pick Pill + Product Title */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onInspect(p)}
          className="w-11 h-11 rounded-lg bg-white border border-slate-800 overflow-hidden flex items-center justify-center shrink-0"
        >
          {p.imageUrl && !imgError ? (
            <img
              src={p.imageUrl}
              alt={p.title}
              onError={() => setImgError(true)}
              className="w-full h-full object-contain p-0.5"
            />
          ) : (
            <Package className="w-5 h-5 text-slate-500" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-md bg-amber-400 text-slate-950">
              <Flame className="w-3 h-3" />
              Daily Pick
            </span>
            {win && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                <Award className="w-3 h-3" />
                {win.winningScore}/100
              </span>
            )}
            <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
              <Clock className="w-2.5 h-2.5" />
              {dailyPick.refreshesIn}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onInspect(p)}
            className="block text-left text-xs sm:text-sm font-bold text-white hover:text-amber-300 truncate max-w-full mt-0.5 transition-colors"
            title={p.title}
          >
            {p.title}
          </button>
        </div>
      </div>

      {/* Right: Compact Key Numbers + Analyze CTA + Dismiss */}
      <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
        <div className="flex items-center gap-3 text-xs">
          <div>
            <div className="text-[9px] uppercase text-slate-500">Price</div>
            <div className="font-extrabold text-white">
              {formatMoney(f.inputs.sellingPrice.value, currency, rates)}
            </div>
          </div>
          {active.netProfit.value !== null && (
            <div>
              <div className="text-[9px] uppercase text-slate-500">Profit</div>
              <div className="font-extrabold text-emerald-400">
                {formatMoney(active.netProfit.value, currency, rates)}
              </div>
            </div>
          )}
          {bsr?.monthlyUnits.value && (
            <div className="hidden md:block">
              <div className="text-[9px] uppercase text-slate-500">Sales/Mo</div>
              <div className="font-bold text-sky-300">
                ~{bsr.monthlyUnits.value.toLocaleString()}
              </div>
            </div>
          )}
          {bsr?.yearlyProfit.value !== null && bsr?.yearlyProfit.value !== undefined && (
            <div className="hidden lg:block">
              <div className="text-[9px] uppercase text-slate-500">Yearly Net</div>
              <div className="font-extrabold text-emerald-300">
                {formatCompactMoney(bsr.yearlyProfit.value, currency, rates)}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInspect(p)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors"
          >
            Analyze
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            title="Hide Daily Pick"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
