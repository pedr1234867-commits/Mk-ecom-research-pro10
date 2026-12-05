import React from 'react';
import { TrendingUp, TrendingDown, Info } from 'lucide-react';
import type { OpportunityResult } from '../utils/opportunity';

interface Props {
  opportunity: OpportunityResult;
  /** Short context line, e.g. "Anchored to a live 12,400 BSR". */
  context?: string;
}

const TONE = {
  emerald: { stroke: '#10B981', text: 'text-emerald-300', ring: 'rgba(16,185,129,0.18)', chip: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' },
  amber: { stroke: '#F59E0B', text: 'text-amber-300', ring: 'rgba(245,158,11,0.18)', chip: 'bg-amber-500/15 border-amber-500/40 text-amber-300' },
  rose: { stroke: '#F43F5E', text: 'text-rose-300', ring: 'rgba(244,63,94,0.18)', chip: 'bg-rose-500/15 border-rose-500/40 text-rose-300' },
} as const;

const BAR = {
  good: 'bg-emerald-500',
  watch: 'bg-amber-400',
  risk: 'bg-rose-500',
} as const;

const BAR_TEXT = {
  good: 'text-emerald-300',
  watch: 'text-amber-300',
  risk: 'text-rose-300',
} as const;

/**
 * Circular Opportunity Score gauge (0–100) + the 7 weighted pillar bars.
 * Everything is driven by real product inputs; modelled pillars say so in their tooltip.
 */
export const OpportunityPanel: React.FC<Props> = ({ opportunity, context }) => {
  const tone = TONE[opportunity.tone] ?? TONE.emerald;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(100, opportunity.score)) / 100;

  return (
    <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0F1620] via-[#0E141B] to-[#0B1118] p-4 sm:p-5">
      <div className="flex flex-col lg:flex-row gap-5">
        {/* ---------------- gauge ---------------- */}
        <div className="flex items-center gap-4 lg:flex-col lg:items-center lg:w-[190px] shrink-0">
          <div className="relative w-[136px] h-[136px] shrink-0">
            <svg viewBox="0 0 136 136" className="w-full h-full -rotate-90">
              <circle cx="68" cy="68" r={radius} fill="none" stroke="#1E293B" strokeWidth="11" />
              <circle
                cx="68"
                cy="68"
                r={radius}
                fill="none"
                stroke={tone.stroke}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={`${circumference * progress} ${circumference}`}
                style={{ transition: 'stroke-dasharray 700ms cubic-bezier(0.22,1,0.36,1)' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-[30px] font-extrabold leading-none ${tone.text}`}>{opportunity.score}</span>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">out of 100</span>
            </div>
          </div>
          <div className="lg:text-center min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Opportunity Score</div>
            <div className={`text-[13px] font-extrabold ${tone.text} leading-tight`}>{opportunity.label}</div>
            {context && <div className="text-[10px] text-slate-500 leading-snug mt-0.5 max-w-[170px]">{context}</div>}
          </div>
        </div>

        {/* ---------------- 7 weighted pillars ---------------- */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[12.5px] font-extrabold text-white flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> 7-Point Breakdown
            </h3>
            <span className="text-[10px] text-slate-500 flex items-center gap-1">
              <Info className="w-3 h-3" /> weights total 100%
            </span>
          </div>

          <ul className="space-y-2">
            {opportunity.factors.map((factor) => (
              <li key={factor.key} className="group">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-200 truncate">
                    {factor.label}
                    <span className="ml-1 text-slate-500 font-normal">{factor.weight}%</span>
                  </span>
                  <span className={`font-extrabold shrink-0 ${BAR_TEXT[factor.status]}`}>
                    {factor.value}
                    <span className="text-slate-500 font-medium"> /100</span>
                  </span>
                </div>
                <div className="mt-1 h-[7px] rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${BAR[factor.status]} transition-all duration-700`}
                    style={{ width: `${factor.value}%` }}
                  />
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500 leading-snug group-hover:text-slate-400">
                  {factor.detail}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

/** Small inline delta chip used next to the charts. */
export const TrendChip: React.FC<{ improving: boolean; changePct: number }> = ({ improving, changePct }) => (
  <span
    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
      improving ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300' : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
    }`}
  >
    {improving ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
    {changePct > 0 ? '+' : ''}
    {changePct.toFixed(1)}%
  </span>
);
