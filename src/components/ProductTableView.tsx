import React from 'react';
import {
  Award,
  Bookmark,
  BookmarkCheck,
  Calculator,
  Factory,
  GitCompare,
  Package,
  Star,
} from 'lucide-react';
import { EnrichedProduct } from '../types';
import { formatMoney, formatCompactMoney } from '../utils/format';

interface Props {
  products: EnrichedProduct[];
  currency: string;
  rates: Record<string, number>;
  onInspect: (p: EnrichedProduct) => void;
  onSave: (p: EnrichedProduct) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
}

function cleanKw(title: string) {
  return (title || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 5)
    .join(' ');
}

export const ProductTableView: React.FC<Props> = ({
  products,
  currency,
  rates,
  onInspect,
  onSave,
  onToggleCompare,
}) => {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="bg-slate-950/90 border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <th className="py-3 pl-4 pr-3 w-[320px]">Product / ASIN</th>
              <th className="py-3 px-2.5 text-center">Score</th>
              <th className="py-3 px-2.5">Saturation</th>
              <th className="py-3 px-2.5 text-right">Price</th>
              <th className="py-3 px-2.5 text-right">FBA / Fee</th>
              <th className="py-3 px-2.5 text-right">Est. Sales / Mo</th>
              <th className="py-3 px-2.5 text-right">Est. Rev / Mo</th>
              <th className="py-3 px-2.5 text-right">Unit Profit</th>
              <th className="py-3 px-2.5">Gating</th>
              <th className="py-3 pl-2.5 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 text-xs">
            {products.map((p) => {
              const f = p.financials;
              const win = p.winning;
              const sat = win?.saturation;
              const bsr = p.bsrDemand;
              const isAmazon = p.platform === 'amazon';
              const feeVal = isAmazon
                ? f.amazon.fbaFulfillmentFee?.value
                : p.platform === 'tiktok'
                  ? f.tiktok?.paymentFee?.value ?? f.tiktok?.marketplaceFee?.value ?? null
                  : p.platform === 'ebay'
                    ? f.ebay?.marketplaceFee?.value ?? null
                    : f.shopify.outboundShipping?.value;
              const alibabaUrl = `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(cleanKw(p.title))}`;

              const scoreClass =
                win?.scoreTone === 'emerald'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : win?.scoreTone === 'sky'
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : win?.scoreTone === 'amber'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

              const satClass =
                sat?.color === 'emerald'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : sat?.color === 'amber'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/35';

              const riskClass =
                p.authenticity.level === 'CRITICAL'
                  ? 'text-rose-300 bg-rose-500/15 border-rose-500/35'
                  : p.authenticity.level === 'HIGH'
                  ? 'text-orange-300 bg-orange-500/15 border-orange-500/35'
                  : p.authenticity.level === 'MODERATE'
                  ? 'text-amber-300 bg-amber-500/15 border-amber-500/35'
                  : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35';

              return (
                <tr
                  key={p.id}
                  className="hover:bg-slate-800/40 transition-colors group"
                >
                  {/* Product Cell */}
                  <td className="py-2.5 pl-4 pr-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onInspect(p)}
                        className="w-10 h-10 rounded-lg bg-white border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center"
                      >
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.title} loading="lazy" className="w-full h-full object-contain p-0.5" />
                        ) : (
                          <Package className="w-4 h-4 text-slate-500" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspect(p)}
                          className="text-left text-xs font-bold text-white hover:text-emerald-300 line-clamp-1 transition-colors"
                          title={p.title}
                        >
                          {p.title}
                        </button>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-300 truncate max-w-[110px]">{p.brand || 'Unbranded'}</span>
                          {p.asin && <span className="font-mono text-slate-500">{p.asin}</span>}
                          {p.rating && (
                            <span className="inline-flex items-center gap-0.5 text-amber-300">
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                              {p.rating.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Winning Score */}
                  <td className="py-2.5 px-2.5 text-center">
                    {win ? (
                      <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${scoreClass}`}>
                        <Award className="w-3 h-3" />
                        {win.winningScore}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>

                  {/* Saturation */}
                  <td className="py-2.5 px-2.5">
                    {sat ? (
                      <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${satClass}`}>
                        {sat.level === 'LOW' ? 'Low (Green)' : sat.level === 'MEDIUM' ? 'Medium' : 'Saturated'}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>

                  {/* Price */}
                  <td className="py-2.5 px-2.5 text-right font-extrabold text-white whitespace-nowrap">
                    {formatMoney(f.inputs.sellingPrice.value, currency, rates)}
                  </td>

                  {/* FBA / Ship Fee */}
                  <td className="py-2.5 px-2.5 text-right font-semibold text-amber-300 whitespace-nowrap">
                    {feeVal !== null && feeVal !== undefined ? formatMoney(feeVal, currency, rates) : <span className="text-slate-500">—</span>}
                  </td>

                  {/* Est Monthly Sales */}
                  <td className="py-2.5 px-2.5 text-right font-semibold text-slate-200 whitespace-nowrap">
                    {bsr?.monthlyUnits.value ? bsr.monthlyUnits.value.toLocaleString() : <span className="text-slate-600">—</span>}
                  </td>

                  {/* Est Monthly Rev */}
                  <td className="py-2.5 px-2.5 text-right font-bold text-sky-300 whitespace-nowrap">
                    {bsr?.monthlyRevenue.value ? formatCompactMoney(bsr.monthlyRevenue.value, currency, rates) : <span className="text-slate-600">—</span>}
                  </td>

                  {/* Unit Profit */}
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    {f.active.netProfit.value !== null ? (
                      <span className={`font-extrabold ${f.active.netProfit.value > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatMoney(f.active.netProfit.value, currency, rates)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onInspect(p)}
                        className="text-[10px] font-semibold text-sky-400 hover:text-sky-300 underline decoration-dotted"
                      >
                        + Add Cost
                      </button>
                    )}
                  </td>

                  {/* Brand Gating */}
                  <td className="py-2.5 px-2.5">
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${riskClass}`}>
                      {p.authenticity.level === 'LOW'
                        ? 'Ungated'
                        : p.authenticity.level === 'MODERATE'
                        ? 'IP Check'
                        : p.authenticity.level === 'HIGH'
                        ? 'Gated'
                        : 'Counterfeit'}
                    </span>
                  </td>

                  {/* Actions */}
                  <td className="py-2.5 pl-2.5 pr-4">
                    <div className="flex items-center justify-end gap-1">
                      <a
                        href={alibabaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-amber-300"
                        title="Find Suppliers on Alibaba"
                      >
                        <Factory className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onSave(p)}
                        className={`p-1.5 rounded-lg border ${
                          p.isSaved
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                        title="Save to Watchlist"
                      >
                        {p.isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleCompare(p)}
                        className={`p-1.5 rounded-lg border ${
                          p.isCompared
                            ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                        title="Compare"
                      >
                        <GitCompare className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspect(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold"
                      >
                        <Calculator className="w-3 h-3" />
                        Xray
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
