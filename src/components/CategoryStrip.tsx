import React from 'react';
import {
  LayoutGrid,
  Sparkles,
  UtensilsCrossed,
  Cpu,
  Watch,
  Footprints,
  Dumbbell,
  PawPrint,
  Shirt,
} from 'lucide-react';

/**
 * ONE slim, horizontally scrollable row of product-category pills.
 *
 * It replaces the old duplicate "Browse by Category" marketplace cards (Amazon FBA / Shopify /
 * TikTok / eBay) that sat right under Quick Tools and pushed 🔥 Trending Winning Products below the
 * fold. Marketplace switching now lives in exactly one place — the Quick Tools launcher + the tab
 * nav — so the category filter costs ~40px instead of ~190px.
 */
export const CATEGORY_SECTIONS = [
  { key: 'all', label: 'All', short: 'All', Icon: LayoutGrid, accent: 'text-emerald-400' },
  { key: 'home_kitchen', label: 'Home & Kitchen', short: 'Home & Kitchen', Icon: UtensilsCrossed, accent: 'text-emerald-400' },
  { key: 'beauty_health', label: 'Beauty & Skincare', short: 'Beauty & Skincare', Icon: Sparkles, accent: 'text-cyan-400' },
  { key: 'electronics', label: 'Electronics', short: 'Electronics', Icon: Cpu, accent: 'text-cyan-400' },
  { key: 'sports_outdoors', label: 'Sports & Fitness', short: 'Sports & Fitness', Icon: Dumbbell, accent: 'text-emerald-400' },
  { key: 'pet_supplies', label: 'Pet Supplies', short: 'Pet Supplies', Icon: PawPrint, accent: 'text-cyan-400' },
  { key: 'electronics_accessories', label: 'Tech Accessories', short: 'Tech Accessories', Icon: Watch, accent: 'text-emerald-400' },
  { key: 'footwear', label: 'Fashion & Footwear', short: 'Fashion & Footwear', Icon: Shirt, accent: 'text-cyan-400' },
];

interface Props {
  selected: string;
  counts: Record<string, number>;
  totalCount: number;
  onSelect: (key: string) => void;
  /**
   * Kept for backwards compatibility with existing call sites — the brand tiles that used these
   * now live in Quick Tools / the tab nav, so they are accepted but intentionally unused.
   */
  platform?: 'amazon' | 'shopify' | 'tiktok' | 'ebay' | 'all';
  onSelectPlatform?: (p: 'amazon' | 'shopify' | 'tiktok' | 'ebay') => void;
  /** Optional small caption shown on the left (e.g. "Filter"). */
  label?: string;
}

/**
 * The six headline categories the owner asked for are ALWAYS visible (an empty tile that never
 * appears looks broken); the extra ones only show up when the current marketplace actually has them.
 */
const ALWAYS_VISIBLE = new Set(['all', 'home_kitchen', 'beauty_health', 'electronics', 'sports_outdoors', 'pet_supplies']);

export const CategoryStrip: React.FC<Props> = ({ selected, counts, totalCount, onSelect, label = 'Category' }) => {
  const visible = CATEGORY_SECTIONS.filter(({ key }) => {
    if (ALWAYS_VISIBLE.has(key)) return true;
    if (key === selected) return true;
    return (counts[key] || 0) > 0;
  });

  return (
    <div
      data-category-pills="true"
      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible"
      role="group"
      aria-label="Filter by product category"
    >
      <span className="shrink-0 hidden sm:inline text-[10px] font-bold uppercase tracking-wide text-slate-500 pr-0.5">
        {label}
      </span>
      {visible.map(({ key, label: pillLabel, short, Icon, accent }) => {
        const active = selected === key;
        const count = key === 'all' ? 0 : counts[key] || 0;
        // The six headline categories always show; the extra ones only on very wide screens (or when
        // they are the active filter) so the row stays ONE line on a 1280px laptop.
        const extraHidden = !ALWAYS_VISIBLE.has(key) && !active ? 'hidden 2xl:inline-flex' : 'inline-flex';
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(key)}
            className={`shrink-0 ${extraHidden} items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] sm:text-[11.5px] font-bold whitespace-nowrap transition-colors ${
              active
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-[#131A22] text-slate-300 border-[#1E293B] hover:border-[#2A3A4D] hover:bg-[#182430]'
            }`}
            title={`${pillLabel}${count ? ` · ${count} products` : ''}`}
          >
            <Icon className={`w-3.5 h-3.5 ${active ? 'text-slate-950' : accent}`} strokeWidth={2.2} />
            {short}
            {count > 0 && (
              <span
                // Counts only render where there is room for them, so the row never wraps to a
                // second line on a 1280px laptop (which would push Trending below the fold).
                className={`hidden 2xl:inline text-[9.5px] font-extrabold tabular-nums ${
                  active ? 'text-slate-900/70' : 'text-slate-500'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
