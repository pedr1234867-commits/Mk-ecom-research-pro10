import React, { useState, useEffect } from 'react';
import {
  Store,
  TrendingUp,
  ArrowLeft,
  ExternalLink,
  Search,
  Loader2,
  PlusCircle,
  Sparkles,
  AlertCircle,
  Wifi,
} from 'lucide-react';
import { EnrichedProduct, TrendingStoreSummary } from '../types';
import { ProductCard } from './ProductCard';
import { formatMoney } from '../utils/format';

interface Props {
  currency: string;
  rates: Record<string, number>;
  onSave: (p: EnrichedProduct) => void;
  onToggleCompare: (p: EnrichedProduct) => void;
  onInspect: (p: EnrichedProduct) => void;
  onQuickCostUpdate: (p: EnrichedProduct, cost: number, status?: 'verified' | 'estimated', source?: string) => Promise<void>;
  onStoreImported: () => Promise<void>;
}

export const TrendingStoresView: React.FC<Props> = ({
  currency,
  rates,
  onSave,
  onToggleCompare,
  onInspect,
  onQuickCostUpdate,
  onStoreImported,
}) => {
  const [stores, setStores] = useState<TrendingStoreSummary[]>([]);
  const [loadingStores, setLoadingStores] = useState(true);
  const [storeSearch, setStoreSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [newStoreUrl, setNewStoreUrl] = useState('');
  const [importingStore, setImportingStore] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Selected store drill-down (Best-Selling Products via free /products.json!)
  const [activeStore, setActiveStore] = useState<TrendingStoreSummary | null>(null);
  const [storeProducts, setStoreProducts] = useState<EnrichedProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);

  const loadStores = async () => {
    setLoadingStores(true);
    try {
      const res = await fetch('/api/trending-stores');
      if (res.ok) {
        const d = await res.json();
        setStores(d.stores || []);
      }
    } finally {
      setLoadingStores(false);
    }
  };

  useEffect(() => {
    loadStores();
  }, []);

  const handleOpenStore = async (store: TrendingStoreSummary) => {
    setActiveStore(store);
    setLoadingProducts(true);
    setStoreError(null);
    setStoreProducts([]);
    try {
      const res = await fetch(`/api/trending-stores/${encodeURIComponent(store.domain)}`);
      const data = await res.json();
      if (!res.ok) {
        setStoreError(data.error || 'Could not load best-selling products from this store.');
        return;
      }
      setStoreProducts(data.items || []);
    } catch {
      setStoreError('Network error loading store best-sellers.');
    } finally {
      setLoadingProducts(false);
    }
  };

  const handleTrackNewStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreUrl.trim()) return;
    setImportingStore(true);
    setImportError(null);
    try {
      const res = await fetch('/api/shopify/import-store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeUrl: newStoreUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || 'Failed to import Shopify store');
        return;
      }
      setNewStoreUrl('');
      await loadStores();
      await onStoreImported();
      // Immediately open the newly tracked store's best-sellers!
      setActiveStore({
        domain: data.domain,
        label: data.label,
        category: data.items?.[0]?.category || 'general',
        categoryLabel: data.items?.[0]?.financials?.categoryLabel || 'Imported Store',
        isCustom: true,
        productsCount: data.productsCount,
        avgPrice: null,
        minPrice: null,
        maxPrice: null,
        thumbnails: [],
        topProductTitle: data.items?.[0]?.title || '',
      });
      setStoreProducts(data.items || []);
    } catch {
      setImportError('Network error importing Shopify store.');
    } finally {
      setImportingStore(false);
    }
  };

  const handleCardQuickCost = async (
    p: EnrichedProduct,
    cost: number,
    status: 'verified' | 'estimated' = 'verified',
    source?: string
  ) => {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...p,
        supplierCost: {
          value: cost,
          status,
          source: source || 'User supplier cost',
        },
      }),
    });
    if (res.ok) {
      const updated: EnrichedProduct = await res.json();
      setStoreProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    }
    await onQuickCostUpdate(p, cost, status, source);
  };

  // ==================== STORE BEST-SELLERS DRILL-DOWN VIEW ====================
  if (activeStore) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveStore(null)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 hover:text-emerald-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to All Trending Stores
            </button>
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <h2 className="text-lg font-extrabold text-white">{activeStore.label}</h2>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                Best-Selling Products · Free /products.json
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Live products sorted by store best-sellers directly from{' '}
              <a
                href={`https://${activeStore.domain}`}
                target="_blank"
                rel="noreferrer"
                className="text-sky-300 hover:underline inline-flex items-center gap-0.5"
              >
                {activeStore.domain} <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>

          <div className="text-right">
            <div className="text-xs text-slate-400">Live Products Found</div>
            <div className="text-xl font-extrabold text-white">{storeProducts.length}</div>
          </div>
        </div>

        {loadingProducts ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
            <p className="text-xs">Fetching live best-selling products from {activeStore.domain}/products.json...</p>
          </div>
        ) : storeError ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-6 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
            <p className="text-xs text-rose-200">{storeError}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {storeProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                currency={currency}
                rates={rates}
                onSave={onSave}
                onToggleCompare={onToggleCompare}
                onInspect={onInspect}
                onQuickCostUpdate={handleCardQuickCost}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== ALL TRENDING SHOPIFY STORES DIRECTORY ====================
  const categories = Array.from(new Set(stores.map((s) => s.categoryLabel))).sort();
  const filteredStores = stores.filter((s) => {
    if (selectedCategory !== 'all' && s.categoryLabel !== selectedCategory) return false;
    if (storeSearch.trim()) {
      const hay = `${s.label} ${s.domain} ${s.categoryLabel} ${s.topProductTitle}`.toLowerCase();
      return hay.includes(storeSearch.trim().toLowerCase());
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Header Banner + Free Track New Store Form */}
      <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-violet-950/25 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-violet-500 text-slate-950">
                <TrendingUp className="w-3.5 h-3.5" /> Trending Shopify Stores Tracker
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <Wifi className="w-3 h-3" /> 100% Free · Live /products.json ({stores.length} Stores)
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-extrabold text-white">
              Spy on Top-Performing Shopify Stores &amp; Their Best-Selling Products
            </h1>
            <p className="text-xs text-slate-400">
              Click any store card below to load its live <strong className="text-slate-200">Best-Selling Products</strong>, verified retail prices, Winning Score, and Alibaba supplier cost benchmarks — or track any new Shopify store URL below.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Store className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            <input
              type="text"
              value={newStoreUrl}
              onChange={(e) => setNewStoreUrl(e.target.value)}
              placeholder="Track ANY Shopify store free (e.g. https://chubbiesshorts.com, https://kith.com, https://puravidabracelets.com)"
              className="w-full rounded-xl bg-slate-950 border border-slate-700/80 pl-9 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>
          <button
            type="button" onClick={(e) => handleTrackNewStore(e as any)}
            disabled={importingStore || !newStoreUrl.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-bold shrink-0 transition-colors"
          >
            {importingStore ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
            Track Store Free
          </button>
        </div>

        {importError && (
          <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-xl p-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{importError}</span>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={storeSearch}
            onChange={(e) => setStoreSearch(e.target.value)}
            placeholder="Filter stores by name, domain, or niche..."
            className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
        >
          <option value="all">All Store Niches ({stores.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Stores Grid */}
      {loadingStores ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-violet-400" />
          <p className="text-xs">Loading live Shopify stores tracker...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredStores.map((s) => (
            <div
              key={s.domain}
              onClick={() => handleOpenStore(s)}
              className="group cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/85 hover:border-violet-500/50 p-4 flex flex-col justify-between gap-3 transition-all shadow-sm"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-extrabold text-white group-hover:text-violet-300 truncate transition-colors">
                        {s.label}
                      </h3>
                      {s.isCustom && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          Tracked
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">{s.domain}</div>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                    {s.categoryLabel}
                  </span>
                </div>

                {/* Live Product Thumbnails Strip */}
                {s.thumbnails.length > 0 && (
                  <div className="grid grid-cols-4 gap-1.5">
                    {s.thumbnails.map((src, i) => (
                      <div
                        key={i}
                        className="aspect-square rounded-lg bg-white border border-slate-800 overflow-hidden p-1 flex items-center justify-center"
                      >
                        <img
                          src={src}
                          alt={s.label}
                          loading="lazy"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2">
                    <div className="text-[9px] text-slate-500 uppercase">Avg Price</div>
                    <div className="text-xs font-extrabold text-white mt-0.5">
                      {s.avgPrice ? formatMoney(s.avgPrice, currency, rates) : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2">
                    <div className="text-[9px] text-slate-500 uppercase">Price Range</div>
                    <div className="text-[11px] font-bold text-sky-300 mt-0.5 truncate">
                      {s.minPrice && s.maxPrice
                        ? `${formatMoney(s.minPrice, currency, rates)}–${formatMoney(s.maxPrice, currency, rates)}`
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800/80 p-2">
                    <div className="text-[9px] text-slate-500 uppercase">Catalog</div>
                    <div className="text-xs font-extrabold text-emerald-400 mt-0.5">
                      Live JSON
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 truncate max-w-[160px]">
                  <Sparkles className="w-3 h-3 text-violet-400 shrink-0" />
                  Best-sellers ready
                </span>
                <span className="font-bold text-violet-300 group-hover:text-violet-200 shrink-0">
                  View Best Sellers →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
