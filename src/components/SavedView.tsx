import React, { useState } from 'react';
import {
  Bookmark,
  Download,
  FileSpreadsheet,
  Trash2,
  GitCompare,
  ArrowUpRight,
  Search,
  ShieldAlert,
  ShieldCheck,
  Package,
  Crown,
  Lock,
} from 'lucide-react';
import { AuthUser, EnrichedProduct, MetaResponse } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';
import { formatMoney, exportProductsToCsv, exportProductsToExcel } from '../utils/format';

interface Props {
  items: EnrichedProduct[];
  meta: MetaResponse;
  currency: string;
  user: AuthUser | null;
  isPro: boolean;
  /** CSV/Excel export capability — Master Owner + Pro Plus only. */
  canExport?: boolean;
  onInspect: (p: EnrichedProduct) => void;
  onDelete: (id: string) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
  onRequirePro: (reason: string) => void;
  onOpenAuth: () => void;
}

export const SavedView: React.FC<Props> = ({
  items,
  meta,
  currency,
  user,
  isPro,
  canExport,
  onInspect,
  onDelete,
  onToggleCompare,
  onRequirePro,
  onOpenAuth,
}) => {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'amazon' | 'shopify'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'>('all');
  const rates = meta.fx.rates;

  const filtered = items.filter((p) => {
    if (platformFilter !== 'all' && p.platform !== platformFilter) return false;
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (riskFilter !== 'all' && p.authenticity.level !== riskFilter) return false;
    if (query.trim()) {
      const hay = `${p.title} ${p.brand || ''} ${p.asin || ''} ${p.notes || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(query.trim().toLowerCase());
    }
    return true;
  });

  const exportAllowed = canExport ?? isPro;

  const handleExportCsv = () => {
    if (!exportAllowed) {
      onRequirePro('CSV & Excel export is a Pro Plus feature ($39/mo). Upgrade to Pro Plus to bulk-export your research — Friend VIP and Pro plans cannot download the database.');
      return;
    }
    const csv = exportProductsToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecom-research-saved-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    if (!exportAllowed) {
      onRequirePro('Excel export is a Pro Plus feature ($39/mo). Upgrade to Pro Plus to download spreadsheets — Friend VIP and Pro plans cannot bulk-export the database.');
      return;
    }
    const xml = exportProductsToExcel(filtered);
    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecom-research-saved-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Saved Products Watchlist ({items.length})</h2>
              <p className="text-xs text-slate-400">
                {user ? (
                  <>
                    Synced privately to <strong className="text-emerald-300">{user.email}</strong>
                  </>
                ) : (
                  <>
                    Guest watchlist ·{' '}
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="text-sky-400 hover:text-sky-300 font-semibold underline decoration-dotted"
                    >
                      Log in or Sign up
                    </button>{' '}
                    to store saved products in your personal account.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={isPro && filtered.length === 0}
              onClick={handleExportCsv}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                isPro
                  ? 'bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border-slate-700 text-slate-100'
                  : 'bg-slate-900 hover:bg-slate-800 border-amber-500/35 text-slate-200'
              }`}
            >
              {isPro ? <Download className="w-3.5 h-3.5 text-sky-400" /> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
              Download CSV
              {!isPro && (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                  <Crown className="w-2.5 h-2.5" /> PRO
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={isPro && filtered.length === 0}
              onClick={handleExportExcel}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                isPro
                  ? 'bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950'
                  : 'bg-slate-900 hover:bg-slate-800 border border-amber-500/35 text-slate-200'
              }`}
            >
              {isPro ? <FileSpreadsheet className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
              Download Excel
              {!isPro && (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                  <Crown className="w-2.5 h-2.5" /> PRO
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter saved products..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as 'all' | 'amazon' | 'shopify')}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="all">All Platforms</option>
            <option value="amazon">Amazon FBA</option>
            <option value="shopify">Shopify DTC</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="all">All Categories</option>
            {meta.categories.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </select>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'all' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL')}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="all">All Risk Levels</option>
            <option value="LOW">Low Risk (Safe)</option>
            <option value="MODERATE">Moderate Risk</option>
            <option value="HIGH">High Risk</option>
            <option value="CRITICAL">Critical Counterfeit</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-1.5">
          <p className="text-sm font-medium text-slate-300">No saved products match your filter</p>
          <p className="text-xs text-slate-500">Save any product from Amazon, Shopify, or Calculator to track it here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((p) => {
            const active = p.financials.active;
            const c = p.financials.dataIntegrity.counts;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 p-4 flex flex-col justify-between gap-3 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex gap-3">
                    <div className="w-20 h-20 rounded-xl bg-white border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.title} className="w-full h-full object-contain p-1" />
                      ) : (
                        <Package className="w-6 h-6 text-slate-500" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                              p.platform === 'amazon'
                                ? 'bg-orange-500/15 text-orange-300 border-orange-500/35'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            }`}
                          >
                            {p.platform === 'amazon'
                              ? 'Amazon'
                              : p.platform === 'shopify'
                                ? 'Shopify'
                                : p.platform === 'tiktok'
                                  ? 'TikTok Shop'
                                  : 'eBay'}
                          </span>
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
                            {p.authenticity.level === 'LOW' ? (
                              <ShieldCheck className="w-3 h-3" />
                            ) : (
                              <ShieldAlert className="w-3 h-3" />
                            )}
                            {p.authenticity.level}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDelete(p.id)}
                          className="text-slate-500 hover:text-rose-400 p-1 rounded-lg hover:bg-slate-800"
                          title="Delete saved product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <h3 className="text-sm font-bold text-white line-clamp-2 mt-1">{p.title}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {p.brand || 'Unbranded'} · {p.financials.categoryLabel}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2">
                      <div className="text-[10px] text-slate-400">Net Profit</div>
                      <div
                        className={`text-xs font-bold mt-0.5 ${
                          active.netProfit.value === null
                            ? 'text-slate-500'
                            : active.netProfit.value > 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {active.netProfit.value !== null
                          ? formatMoney(active.netProfit.value, currency, rates)
                          : 'Incomplete'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2">
                      <div className="text-[10px] text-slate-400">ROI / Margin</div>
                      <div className="text-xs font-bold text-white mt-0.5">
                        {active.roiPct.value !== null ? `${active.roiPct.value}%` : '—'} ·{' '}
                        {active.marginPct.value !== null ? `${active.marginPct.value}%` : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2">
                      <div className="text-[10px] text-slate-400">Break-Even</div>
                      <div className="text-xs font-bold text-slate-200 mt-0.5">
                        {formatMoney(active.breakEvenPrice.value, currency, rates)}
                      </div>
                    </div>
                  </div>

                  {p.notes && (
                    <p className="text-[11px] text-slate-400 italic line-clamp-2 bg-slate-950/50 rounded-lg px-2.5 py-1.5 border border-slate-800/60">
                      &ldquo;{p.notes}&rdquo;
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ProvenanceBadge status={active.netProfit.status} compact />
                    <span className="text-[10px] text-slate-500">
                      {c.verified}V · {c.estimated}E · {c.missing}M
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleCompare(p)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                        p.isCompared
                          ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
                      }`}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      {p.isCompared ? 'In Compare' : 'Compare'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspect(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
                    >
                      Analyze <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
