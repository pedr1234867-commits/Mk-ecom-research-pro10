import React, { useMemo, useRef, useState, useEffect } from 'react';
import { GitCompare, X, Trophy, ShieldAlert, ArrowUpRight, Plus, Package, Search, Check } from 'lucide-react';
import { EnrichedProduct, MetaResponse } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';
import { formatMoney, formatCompactMoney } from '../utils/format';

interface Props {
  items: EnrichedProduct[];
  allProducts: EnrichedProduct[];
  meta: MetaResponse;
  currency: string;
  onRemove: (id: string) => void;
  onAdd: (id: string) => void;
  onInspect: (p: EnrichedProduct) => void;
}

export const CompareView: React.FC<Props> = ({
  items,
  allProducts,
  meta,
  currency,
  onRemove,
  onAdd,
  onInspect,
}) => {
  const rates = meta.fx.rates;
  const availableToAdd = allProducts.filter((p) => !items.some((c) => c.id === p.id));

  // ---- Searchable product picker (title / brand / category / ASIN) ----
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableToAdd.slice(0, 8);
    const tokens = q.split(/\s+/).filter(Boolean);
    return availableToAdd
      .filter((p) => {
        const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''} ${p.asin || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 12);
  }, [query, availableToAdd]);

  const safeValid = items.filter((p) => p.authenticity.level !== 'CRITICAL');
  const bestProfitId = safeValid.reduce<string | null>((best, p) => {
    const val = p.financials.active.netProfit.value;
    if (val === null || val <= 0) return best;
    const bestItem = safeValid.find((x) => x.id === best);
    const bestVal = bestItem?.financials.active.netProfit.value ?? -Infinity;
    return val > bestVal ? p.id : best;
  }, null);

  const bestRoiId = safeValid.reduce<string | null>((best, p) => {
    const val = p.financials.active.roiPct.value;
    if (val === null || val <= 0) return best;
    const bestItem = safeValid.find((x) => x.id === best);
    const bestVal = bestItem?.financials.active.roiPct.value ?? -Infinity;
    return val > bestVal ? p.id : best;
  }, null);

  const lowestRiskId = items.reduce<string | null>((best, p) => {
    const bestItem = items.find((x) => x.id === best);
    const bestVal = bestItem ? bestItem.authenticity.riskScore : Infinity;
    return p.authenticity.riskScore < bestVal ? p.id : best;
  }, null);

  return (
    <div className="space-y-4 pb-8">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 flex flex-wrap items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
            <GitCompare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Side-by-Side Product Comparison</h2>
            <p className="text-xs text-slate-400">
              Compare up to 4 Amazon &amp; Shopify products across profit, ROI, break-even, BSR velocity, authenticity risk &amp; verified data.
            </p>
          </div>
        </div>

        {items.length < 4 && availableToAdd.length > 0 && (
          <div className="relative w-full sm:w-auto" ref={pickerRef}>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setOpen(false);
                    setQuery('');
                  }
                  if (e.key === 'Enter' && results.length > 0) {
                    onAdd(results[0].id);
                    setQuery('');
                    setOpen(false);
                  }
                }}
                placeholder="+ Add product to compare… (title, category or ASIN)"
                aria-label="Search products to add to comparison"
                className="w-full sm:w-[330px] text-[11.5px] sm:text-xs bg-slate-950 border border-slate-700 rounded-xl pl-8 pr-8 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setOpen(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {open && (
              <div className="absolute z-40 right-0 mt-1.5 w-full sm:w-[360px] max-h-72 overflow-y-auto rounded-xl border border-[#1E293B] bg-[#0F1720] shadow-2xl shadow-black/60">
                {results.length === 0 ? (
                  <div className="px-3 py-3 text-[11px] text-slate-500">
                    No products match “{query}”.
                  </div>
                ) : (
                  results.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onAdd(p.id);
                        setQuery('');
                        setOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-[#182430] transition-colors flex items-center gap-2 border-b border-[#16202B] last:border-0"
                    >
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                          p.platform === 'amazon'
                            ? 'bg-orange-500/15 text-orange-300 border-orange-500/35'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        }`}
                      >
                        {p.platform === 'amazon' ? 'AMZ' : p.platform === 'shopify' ? 'SHP' : p.platform === 'tiktok' ? 'TTK' : 'EBY'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-semibold text-white truncate">{p.title}</span>
                        <span className="block text-[9.5px] text-slate-500 truncate">
                          {p.category?.replace(/_/g, ' ')}
                          {p.asin ? ` · ${p.asin}` : ''}
                          {p.brand ? ` · ${p.brand}` : ''}
                        </span>
                      </span>
                      <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-2">
          <Plus className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-300">No products selected for comparison</p>
          <p className="text-xs text-slate-500">Tap &ldquo;Compare&rdquo; on any product from Amazon, Shopify, or Saved Watchlist.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/75">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70">
                <th className="p-3.5 text-xs font-semibold uppercase tracking-wider text-slate-400 w-44">Metric</th>
                {items.map((p) => (
                  <th key={p.id} className="p-3.5 align-top min-w-[215px]">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          p.platform === 'amazon'
                            ? 'bg-orange-500/15 text-orange-300 border-orange-500/35'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        }`}
                      >
                        {p.platform === 'amazon'
                          ? 'Amazon FBA'
                          : p.platform === 'shopify'
                            ? 'Shopify DTC'
                            : p.platform === 'tiktok'
                              ? 'TikTok Shop'
                              : 'eBay'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemove(p.id)}
                        className="text-slate-500 hover:text-rose-400 p-1 rounded-lg hover:bg-slate-800"
                        title="Remove from comparison"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Real Product Photo */}
                    <div className="mt-2.5 w-full h-24 rounded-xl bg-white border border-slate-800 overflow-hidden flex items-center justify-center">
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <Package className="w-6 h-6 text-slate-500" />
                      )}
                    </div>

                    <div className="text-xs font-bold text-white mt-2 line-clamp-2">{p.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {p.brand || 'Unbranded'} · {p.financials.categoryLabel}
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspect(p)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                    >
                      Open in Calculator <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              <tr>
                <td className="p-3.5 font-medium text-slate-400">Executive Verdict</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5">
                    <span
                      className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        p.review.verdictTone === 'emerald'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          : p.review.verdictTone === 'rose'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                          : p.review.verdictTone === 'amber'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                          : 'bg-slate-700/50 text-slate-300 border-slate-600'
                      }`}
                    >
                      {p.review.verdict}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Selling Price</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-white">
                        {formatMoney(p.financials.inputs.sellingPrice.value, currency, rates)}
                      </span>
                      <ProvenanceBadge status={p.financials.inputs.sellingPrice.status} compact />
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Supplier Unit Cost</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-200">
                        {formatMoney(p.financials.inputs.supplierCost.value, currency, rates)}
                      </span>
                      <ProvenanceBadge status={p.financials.inputs.supplierCost.status} compact />
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Landed Cost</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5 font-mono text-slate-200">
                    {formatMoney(p.financials.inputs.landedUnitCost.value, currency, rates)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Total Fees &amp; Shipping</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5 font-mono text-slate-300">
                    {formatMoney(p.financials.active.totalFees.value, currency, rates)}
                  </td>
                ))}
              </tr>

              <tr className="bg-slate-950/40">
                <td className="p-3.5 font-semibold text-slate-200">Net Profit / Unit</td>
                {items.map((p) => {
                  const val = p.financials.active.netProfit.value;
                  const isBest = bestProfitId === p.id;
                  return (
                    <td key={p.id} className="p-3.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-sm font-bold ${
                            val === null ? 'text-slate-500' : val > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {val !== null ? formatMoney(val, currency, rates) : 'Incomplete'}
                        </span>
                        {isBest && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                            <Trophy className="w-3 h-3" /> Best
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Margin / ROI</td>
                {items.map((p) => {
                  const m = p.financials.active.marginPct.value;
                  const r = p.financials.active.roiPct.value;
                  const isBest = bestRoiId === p.id;
                  return (
                    <td key={p.id} className="p-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          {m !== null ? `${m}%` : '—'} / {r !== null ? `${r}% ROI` : '—'}
                        </span>
                        {isBest && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                            Top ROI
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">FBA / Fulfillment Fee</td>
                {items.map((p) => {
                  const fee = p.platform === 'amazon'
                    ? p.financials.amazon.fbaFulfillmentFee
                    : p.financials.shopify.outboundShipping;
                  return (
                    <td key={p.id} className="p-3.5 font-mono text-amber-300">
                      {formatMoney(fee?.value, currency, rates)}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Monthly Sales / Rev</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5">
                    {p.bsrDemand?.monthlyUnits.value ? (
                      <div>
                        <span className="font-semibold text-white">
                          {p.bsrDemand.monthlyUnits.value.toLocaleString()} units/mo
                        </span>
                        <div className="text-[11px] text-sky-400">
                          {formatCompactMoney(p.bsrDemand.monthlyRevenue.value, currency, rates)}/mo
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500">Set BSR / Vol</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Yearly Sales / Rev</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5">
                    {p.bsrDemand?.yearlyUnits.value ? (
                      <div>
                        <span className="font-semibold text-slate-200">
                          {p.bsrDemand.yearlyUnits.value.toLocaleString()} units/yr
                        </span>
                        <div className="text-[11px] text-sky-400">
                          {formatCompactMoney(p.bsrDemand.yearlyRevenue.value, currency, rates)}/yr
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Monthly / Yearly Net Profit</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5">
                    {p.bsrDemand?.monthlyProfit.value !== null && p.bsrDemand?.monthlyProfit.value !== undefined ? (
                      <div>
                        <div className={`font-bold ${p.bsrDemand.monthlyProfit.value > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatCompactMoney(p.bsrDemand.monthlyProfit.value, currency, rates)}/mo
                        </div>
                        <div className="text-[11px] text-emerald-300/90">
                          {formatCompactMoney(p.bsrDemand.yearlyProfit.value, currency, rates)}/yr
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500">Add cost / volume</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Break-Even Price</td>
                {items.map((p) => (
                  <td key={p.id} className="p-3.5 font-mono text-slate-200">
                    {formatMoney(p.financials.active.breakEvenPrice.value, currency, rates)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Counterfeit &amp; IP Risk</td>
                {items.map((p) => {
                  const isSafest = lowestRiskId === p.id && p.authenticity.level === 'LOW';
                  return (
                    <td key={p.id} className="p-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            p.authenticity.level === 'CRITICAL'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : p.authenticity.level === 'HIGH'
                              ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                              : p.authenticity.level === 'MODERATE'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          }`}
                        >
                          {p.authenticity.level === 'CRITICAL' && <ShieldAlert className="w-3 h-3" />}
                          {p.authenticity.level} ({p.authenticity.riskScore}/100)
                        </span>
                        {isSafest && (
                          <span className="text-[10px] font-semibold text-emerald-400">Safest IP</span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-3.5 font-medium text-slate-400">Data Verification</td>
                {items.map((p) => {
                  const c = p.financials.dataIntegrity.counts;
                  return (
                    <td key={p.id} className="p-3.5">
                      <span className="text-emerald-300 font-semibold">{c.verified}V</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-amber-300 font-semibold">{c.estimated}E</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-rose-300 font-semibold">{c.missing}M</span>
                      <span className="text-slate-500 ml-1.5">({p.financials.dataIntegrity.scorePct}%)</span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
