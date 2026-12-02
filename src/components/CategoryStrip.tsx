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
} from 'lucide-react';

export const CATEGORY_SECTIONS = [
  { key: 'all', label: 'All Categories', short: 'All', Icon: LayoutGrid, accent: 'text-sky-400' },
  { key: 'beauty_health', label: 'Beauty & Skincare', short: 'Beauty', Icon: Sparkles, accent: 'text-pink-400' },
  { key: 'home_kitchen', label: 'Kitchen & Home', short: 'Kitchen', Icon: UtensilsCrossed, accent: 'text-amber-400' },
  { key: 'electronics', label: 'Electronics & Tech', short: 'Electronics', Icon: Cpu, accent: 'text-cyan-400' },
  { key: 'electronics_accessories', label: 'Tech Accessories', short: 'Accessories', Icon: Watch, accent: 'text-indigo-400' },
  { key: 'footwear', label: 'Footwear & Fashion', short: 'Footwear', Icon: Footprints, accent: 'text-emerald-400' },
  { key: 'sports_outdoors', label: 'Sports & Fitness', short: 'Sports', Icon: Dumbbell, accent: 'text-orange-400' },
  { key: 'pet_supplies', label: 'Pet Supplies', short: 'Pets', Icon: PawPrint, accent: 'text-violet-400' },
];

interface Props {
  selected: string;
  counts: Record<string, number>;
  totalCount: number;
  onSelect: (key: string) => void;
}

export const CategoryStrip: React.FC<Props> = ({ selected, counts, totalCount, onSelect }) => {
  // Hide any category pill that currently has 0 products (until real products exist for it)
  const visibleSections = CATEGORY_SECTIONS.filter(({ key }) => {
    if (key === 'all') return true;
    if (key === selected) return true; // never hide the active filter mid-session
    return (counts[key] || 0) > 0;
  });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Browse by Category
        </span>
        {selected !== 'all' && (
          <button
            type="button"
            onClick={() => onSelect('all')}
            className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
          >
            Reset filter
          </button>
        )}
      </div>
      <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
        {visibleSections.map(({ key, label, Icon, accent }) => {
          const count = key === 'all' ? totalCount : counts[key] || 0;
          const active = selected === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                active
                  ? 'bg-emerald-500/15 border-emerald-500/45 text-white shadow-sm shadow-emerald-500/10'
                  : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-400' : accent}`} />
              <span>{label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                  active ? 'bg-emerald-500/25 text-emerald-200' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
