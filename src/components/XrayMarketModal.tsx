import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ScanLine,
  DollarSign,
  Tag,
  TrendingUp,
  Star,
  Download,
  ArrowUpDown,
  Lock,
  Check,
  ShieldAlert,
} from 'lucide-react';
import type { EnrichedProduct } from '../types';
import { formatCompactMoney, formatMoney } from '../utils/format';
import { buildXraySummary, sortXrayRows, xrayCsv, xrayRows } from '../utils/xray';
import type { XraySortKey } from '../utils/xray';

interface Props {
  open: boolean;
  onClose: () => void;
  products: EnrichedProduct[];
  currency: string;
  rates: Record<string, number>;
  /** True for Pro Plus Elite / Master Owner. */
  unlocked: boolean;
  keyword?: string;
  onUpgrade: () => void;
}

const VERDICT_TONE = {
  emerald: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  amber: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  rose: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
} as const;

const COLUMNS: Array<{ key: XraySortKey | 'image'; label: string; align?: 'right'; sortable?: boolean; hideBelow?: string }> = [
  { key: 'image', label: '' },
  { key: 'title', label: 'Product', sortable: true },
  { key: 'asin', label: 'ASIN', sortable: true, hideBelow: 'hidden sm:table-cell' },
  { key: 'price', label: 'Price', align: 'right', sortable: true },
  { key: 'monthlySales', label: 'Est. Sales/mo', align: 'right', sortable: true },
  { key: 'monthlyRevenue', label: 'Revenue/mo', align: 'right', sortable: true, hideBelow: 'hidden md:table-cell' },
  { key: 'bsr', label: 'BSR', align: 'right', sortable: true, hideBelow: 'hidden lg:table-cell' },
  { key: 'rating', label: 'Rating', align: 'right', sortable: true, hideBelow: 'hidden lg:table-cell' },
  { key: 'marginPct', label: 'Margin', align: 'right', sortable: true },
];

export const XrayMarketModal: React.FC<Props> = ({
  open,
  onClose,
  products,
  currency,
  rates,
  unlocked,
  keyword,
  onUpgrade,
}) => {
  const [sortKey, setSortKey] = useState<XraySortKey>('monthlyRevenue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [exported, setExported] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const summary = useMemo(() => buildXraySummary(products), [products]);
  const rows = useMemo(() => sortXrayRows(xrayRows(products), sortKey, sortDir), [products, sortKey, sortDir]);

  if (!open) return null;

  const toggleSort = (key: XraySortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(key);
      setSortDir(key === 'title' || key === 'asin' ? 'asc' : 'desc');
    }
  };

  const handleExport = async () => {
    if (!unlocked) {
      onUpgrade();
      return;
    }
    const csv = xrayCsv(products, keyword || '');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xray-market-scan-${(keyword || 'filtered').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setExported(true);
    setTimeout(() => setExported(false), 2400);
  };

  // locked preview: first 3 rows readable, the rest blurred behind the CTA
  const visibleRows = unlocked ? rows : rows.slice(0, 3);
  const hiddenCount = unlocked ? 0 : Math.max(0, rows.length - 3);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-6xl rounded-2xl border border-slate-800 bg-[#0B0F14] shadow-2xl my-2 sm:my-6 flex flex-col">
        {/* header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-gradient-to-r from-slate-950 via-[#0B0F14] to-cyan-950/30 flex items-start justify-between gap-3 sticky top-0 rounded-t-2xl z-10">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-sky-500 flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] sm:text-lg font-extrabold text-white flex flex-wrap items-center gap-2">
                Xray Market Scan
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
                  {rows.length} product{rows.length === 1 ? '' : 's'}
                </span>
                {!unlocked && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300">
                    🔒 Preview
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {keyword ? `Keyword: “${keyword}”` : 'Every product in the current search / filter'} · instant market
                totals, ranking and margin per listing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            aria-label="Close Xray Market Scan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 sm:p-5 space-y-4">
          {/* 4 KPI cards + verdict */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-800 bg-[#0E141B] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                <DollarSign className="w-3 h-3 text-emerald-400" /> Total Market Rev / mo
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-white mt-1 truncate">
                {summary.totalMonthlyRevenue > 0
                  ? `${summary.modelledShare > 0 ? '≈' : ''}${formatCompactMoney(summary.totalMonthlyRevenue, currency, rates)}`
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                {summary.totalMonthlyUnits > 0
                  ? `${Math.round(summary.totalMonthlyUnits).toLocaleString()} units/mo combined`
                  : 'add BSR to model units'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0E141B] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                <Tag className="w-3 h-3 text-sky-400" /> Avg Selling Price
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-white mt-1 truncate">
                {summary.avgPrice !== null ? formatMoney(summary.avgPrice, currency, rates) : '—'}
              </div>
              <div className="text-[10px] text-slate-500">
                {summary.medianPrice !== null ? `median ${formatMoney(summary.medianPrice, currency, rates)}` : 'no priced listings'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0E141B] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                <TrendingUp className="w-3 h-3 text-violet-400" /> Avg BSR
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-white mt-1 truncate">
                {summary.avgBsr !== null
                  ? `${summary.modelledShare > 0 ? '≈' : ''}#${Math.round(summary.avgBsr).toLocaleString()}`
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-500">lower rank = more sales</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0E141B] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                <Star className="w-3 h-3 text-amber-400" /> Avg Reviews
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-white mt-1 truncate">
                {summary.avgReviews !== null ? Math.round(summary.avgReviews).toLocaleString() : '—'}
              </div>
              <div className="text-[10px] text-slate-500">review wall you must climb</div>
            </div>
          </div>

          <div className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2 ${VERDICT_TONE[summary.verdict.tone]}`}>
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="text-[11.5px] leading-relaxed">
              <span className="font-extrabold uppercase tracking-wide">Market verdict: {summary.verdict.label}</span>
              <span className="block text-[11px] opacity-90">{summary.verdict.why}</span>
            </div>
          </div>

          {summary.modelledShare > 0 && (
            <p className="text-[10px] leading-relaxed text-slate-500">
              ≈ {summary.modelledRows} of {summary.count} listings have no published BSR, so their rank, sales and
              revenue are modelled from the review base with the app's own demand curve. A real BSR fetch or a Keepa
              key replaces the estimate automatically.
            </p>
          )}

          {/* table */}
          <div className="rounded-xl border border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-[#0E141B]">
              <span className="text-[11px] font-extrabold text-white">Full Xray Data</span>
              <button
                type="button"
                onClick={handleExport}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10.5px] font-extrabold border transition-colors ${
                  unlocked
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
                title={unlocked ? 'Download this scan as CSV' : 'Pro Plus Elite unlocks Xray CSV export'}
              >
                {unlocked ? (
                  exported ? <Check className="w-3 h-3" /> : <Download className="w-3 h-3" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                {unlocked ? (exported ? 'Exported' : 'Export Xray CSV') : 'Export Xray CSV'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#0B1118]">
                    {COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`px-2 py-2 text-[9.5px] font-extrabold uppercase tracking-wide text-slate-500 whitespace-nowrap ${
                          col.align === 'right' ? 'text-right' : ''
                        } ${col.hideBelow || ''}`}
                      >
                        {col.sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key as XraySortKey)}
                            className={`inline-flex items-center gap-1 hover:text-slate-300 ${
                              sortKey === col.key ? 'text-emerald-300' : ''
                            }`}
                          >
                            {col.label}
                            <ArrowUpDown className="w-2.5 h-2.5" />
                          </button>
                        ) : (
                          col.label
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.id} className="border-t border-slate-800/80 hover:bg-[#0E141B]">
                      <td className="px-2 py-1.5">
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-800 overflow-hidden shrink-0">
                          {row.imageUrl ? (
                            <img src={row.imageUrl} alt="" className="w-full h-full object-contain" loading="lazy" />
                          ) : (
                            <div className="w-full h-full bg-slate-900" />
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-[11px] text-white max-w-[240px]">
                        <div className="line-clamp-2 leading-snug">{row.title}</div>
                        <div className="text-[9.5px] text-slate-500 uppercase">{row.platform}</div>
                      </td>
                      <td className="px-2 py-1.5 text-[10px] font-mono text-slate-400 hidden sm:table-cell whitespace-nowrap">
                        {row.asin}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] font-bold text-white text-right whitespace-nowrap">
                        {row.price !== null ? formatMoney(row.price, currency, rates) : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] text-slate-200 text-right whitespace-nowrap">
                        {row.monthlySales !== null
                          ? `${row.salesModelled ? '≈' : ''}${Math.round(row.monthlySales).toLocaleString()}`
                          : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] text-slate-200 text-right whitespace-nowrap hidden md:table-cell">
                        {row.monthlyRevenue !== null
                          ? `${row.modelled ? '≈' : ''}${formatCompactMoney(row.monthlyRevenue, currency, rates)}`
                          : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] text-slate-300 text-right whitespace-nowrap hidden lg:table-cell">
                        {row.bsr !== null
                          ? `${row.bsrModelled ? '≈' : ''}#${Math.round(row.bsr).toLocaleString()}`
                          : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] text-slate-300 text-right whitespace-nowrap hidden lg:table-cell">
                        {row.rating !== null ? `★ ${row.rating.toFixed(1)}` : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-[11px] text-right whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            row.marginPct === null
                              ? 'text-slate-500'
                              : row.marginPct >= 25
                                ? 'text-emerald-300'
                                : row.marginPct >= 12
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                          }`}
                        >
                          {row.marginPct !== null ? `${row.marginPct.toFixed(1)}%` : '—'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={COLUMNS.length} className="px-3 py-8 text-center text-[11.5px] text-slate-400">
                        No products to scan yet — run a search or clear your filters, then open Xray again.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {!unlocked && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3">
              <div className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[12px] font-extrabold text-amber-200">
                    {hiddenCount > 0
                      ? `${hiddenCount} more listing${hiddenCount === 1 ? '' : 's'} hidden — unlock the full market table`
                      : 'Unlock the full market table'}
                  </div>
                  <p className="text-[11px] text-amber-100/90 leading-relaxed mt-0.5">
                    Xray Market Scan, the full sortable table and the 1-click CSV export are part of Pro Plus Elite.
                    You are seeing a real preview of this market.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onUpgrade}
                className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-[11.5px] font-extrabold"
              >
                🔒 Unlock with Pro Plus Elite ($59/mo)
              </button>
            </div>
          )}

          <p className="text-[10px] leading-relaxed text-slate-500">
            Prices, ratings and margins are real listing data run through the app's own fee engine. Amazon does not
            publish per-listing sales, so sales / revenue (and any rank marked ≈) are modelled — never presented as
            verified. Rows flagged with a brand risk still need a trademark check before you source.
          </p>
        </div>
      </div>
    </div>
  );
};
