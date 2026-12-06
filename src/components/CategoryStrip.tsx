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
  ArrowRight,
} from 'lucide-react';
import { BrandBadge } from './BrandLogos';

export const CATEGORY_SECTIONS = [
  { key: 'all', label: 'All Categories', short: 'All', Icon: LayoutGrid, accent: 'text-emerald-400' },
  { key: 'home_kitchen', label: 'Home & Kitchen', short: 'Home & Kitchen', Icon: UtensilsCrossed, accent: 'text-emerald-400' },
  { key: 'beauty_health', label: 'Beauty & Skincare', short: 'Beauty & Skincare', Icon: Sparkles, accent: 'text-cyan-400' },
  { key: 'electronics', label: 'Electronics', short: 'Electronics', Icon: Cpu, accent: 'text-cyan-400' },
  { key: 'sports_outdoors', label: 'Sports & Fitness', short: 'Sports & Fitness', Icon: Dumbbell, accent: 'text-emerald-400' },
  { key: 'pet_supplies', label: 'Pet Supplies', short: 'Pet Supplies', Icon: PawPrint, accent: 'text-cyan-400' },
  { key: 'electronics_accessories', label: 'Tech Accessories', short: 'Accessories', Icon: Watch, accent: 'text-emerald-400' },
  { key: 'footwear', label: 'Fashion & Footwear', short: 'Fashion', Icon: Shirt, accent: 'text-cyan-400' },
];

interface Props {
  selected: string;
  counts: Record<string, number>;
  totalCount: number;
  onSelect: (key: string) => void;
  /** Current platform tab — drives the Amazon FBA / Shopify / TikTok / eBay highlight. */
  platform?: 'amazon' | 'shopify' | 'tiktok' | 'ebay' | 'all';
  /** Switch marketplace from the four brand tiles. */
  onSelectPlatform?: (p: 'amazon' | 'shopify' | 'tiktok' | 'ebay') => void;
}

const Tile: React.FC<{
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
  count?: number;
}> = ({ active, onClick, label, icon, count }) => (
  <button
    key={label}
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`shrink-0 w-[84px] sm:w-[104px] h-[100px] sm:h-[112px] rounded-2xl border flex flex-col items-center justify-center gap-1.5 sm:gap-2 px-1.5 sm:px-2 transition-all ${
      active
        ? 'bg-emerald-500/10 border-emerald-400/70 shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_10px_30px_-18px_rgba(16,185,129,0.9)]'
        : 'bg-[#131A22] border-[#1E293B] hover:border-[#2A3A4D] hover:bg-[#182430]'
    }`}
  >
    <span className="h-11 flex items-center justify-center">{icon}</span>
    <span
      className={`text-[10.5px] font-bold text-center leading-tight ${
        active ? 'text-white' : 'text-slate-300'
      }`}
    >
      {label}
    </span>
    {count !== undefined && (
      <span className={`text-[9px] font-bold ${active ? 'text-emerald-300' : 'text-slate-500'}`}>{count}</span>
    )}
  </button>
);

export const CategoryStrip: React.FC<Props> = ({
  selected,
  counts,
  totalCount,
  onSelect,
  platform = 'all',
  onSelectPlatform,
}) => {
  const visibleSections = CATEGORY_SECTIONS.filter(({ key }) => {
    if (key === 'all') return true;
    if (key === selected) return true;
    return (counts[key] || 0) > 0;
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[14px] font-extrabold text-white flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-emerald-400" />
          Browse by Category
        </span>
        <button
          type="button"
          onClick={() => onSelect('all')}
          className="inline-flex items-center gap-1 text-[11.5px] font-bold text-emerald-400 hover:text-emerald-300"
        >
          {selected !== 'all' ? 'Reset filter' : 'View All Categories'}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-stretch gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar pb-1.5">
        {/* Amazon FBA */}
        <Tile
          active={platform === 'amazon'}
          onClick={() => onSelectPlatform?.('amazon')}
          label="Amazon FBA"
          icon={<BrandBadge kind="amazon" w={56} h={34} rounded="rounded-lg" />}
        />
        {/* Shopify Products */}
        <Tile
          active={platform === 'shopify'}
          onClick={() => onSelectPlatform?.('shopify')}
          label="Shopify Products"
          icon={<BrandBadge kind="shopify" w={56} h={34} rounded="rounded-lg" />}
        />
        {/* TikTok Shop */}
        <Tile
          active={platform === 'tiktok'}
          onClick={() => onSelectPlatform?.('tiktok')}
          label="TikTok Shop"
          icon={<BrandBadge kind="tiktok" w={56} h={34} rounded="rounded-lg" />}
        />
        {/* eBay Live */}
        <Tile
          active={platform === 'ebay'}
          onClick={() => onSelectPlatform?.('ebay')}
          label="eBay Products"
          icon={<BrandBadge kind="ebay" w={56} h={34} rounded="rounded-lg" />}
        />
        {/* Category tiles */}
        {visibleSections.map(({ key, label, Icon, accent }) => {
          const active = selected === key && key !== 'all';
          const count = key === 'all' ? totalCount : counts[key] || 0;
          return (
            <Tile
              key={key}
              active={active}
              onClick={() => onSelect(key)}
              label={label === 'All Categories' ? 'All Products' : label}
              count={count}
              icon={
                <span
                  className={`w-11 h-11 rounded-xl flex items-center justify-center border ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400/40'
                      : 'bg-[#0E141B] border-[#1E293B]'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'text-emerald-300' : accent}`} strokeWidth={2.1} />
                </span>
              }
            />
          );
        })}
      </div>
    </div>
  );
};
