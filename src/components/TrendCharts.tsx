import React, { useMemo, useState } from 'react';
import { LineChart as LineChartIcon, Activity, Info } from 'lucide-react';
import type { TrendResult } from '../utils/opportunity';
import { TrendChip } from './OpportunityPanel';

interface Props {
  trends: TrendResult;
  /** Formats a price for the tooltip (currency-aware). */
  formatPrice?: (value: number) => string;
  /** True when a Keepa key is configured — changes the "connect Keepa" hint. */
  keepaConfigured?: boolean;
}

interface Point {
  day: number;
  value: number;
}

const W = 620;
const H = 190;
const PAD_X = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 22;

function buildPath(points: Point[], min: number, max: number, invert = false) {
  const span = max - min || 1;
  const innerW = W - PAD_X * 2;
  const innerH = H - PAD_TOP - PAD_BOTTOM;
  return points.map((p, i) => {
    const x = PAD_X + (i / Math.max(1, points.length - 1)) * innerW;
    const ratio = (p.value - min) / span;
    const y = PAD_TOP + (invert ? ratio : 1 - ratio) * innerH;
    return { x, y, point: p };
  });
}

const dateLabel = (dayIndex: number, total: number) => {
  const daysAgo = total - 1 - dayIndex;
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const Chart: React.FC<{
  title: string;
  subtitle: string;
  points: Point[];
  color: string;
  invertAxis?: boolean;
  format: (v: number) => string;
  note: string;
  badge: React.ReactNode;
  axisHint?: string;
}> = ({ title, subtitle, points, color, invertAxis, format, note, badge, axisHint }) => {
  const [hover, setHover] = useState<number | null>(null);

  const { coords, min, max } = useMemo(() => {
    const values = points.map((p) => p.value);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo) * 0.12 || Math.max(1, hi * 0.05);
    const minV = Math.max(0, lo - pad);
    const maxV = hi + pad;
    return { coords: buildPath(points, minV, maxV, Boolean(invertAxis)), min: minV, max: maxV };
  }, [points, invertAxis]);

  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${PAD_X},${H - PAD_BOTTOM} ${line} ${W - PAD_X},${H - PAD_BOTTOM}`;
  const active = hover !== null ? coords[hover] : null;
  const gradientId = `grad-${title.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0E141B] p-3.5">
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="min-w-0">
          <h4 className="text-[12px] font-extrabold text-white flex items-center gap-1.5">
            <LineChartIcon className="w-3.5 h-3.5" style={{ color }} /> {title}
          </h4>
          <p className="text-[10px] text-slate-500">{subtitle}</p>
        </div>
        {badge}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[190px] touch-pan-y"
          role="img"
          aria-label={`${title} interactive chart`}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            const idx = Math.round(ratio * (points.length - 1));
            setHover(Math.max(0, Math.min(points.length - 1, idx)));
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* horizontal guides */}
          {[0, 0.25, 0.5, 0.75, 1].map((r) => {
            const y = PAD_TOP + r * (H - PAD_TOP - PAD_BOTTOM);
            return <line key={r} x1={PAD_X} y1={y} x2={W - PAD_X} y2={y} stroke="#1E293B" strokeWidth="1" strokeDasharray="3 5" />;
          })}

          <polygon points={area} fill={`url(#${gradientId})`} />
          <polyline points={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />

          {/* last point dot */}
          <circle cx={coords[coords.length - 1]?.x} cy={coords[coords.length - 1]?.y} r="3.5" fill={color} />

          {active && (
            <g>
              <line x1={active.x} y1={PAD_TOP} x2={active.x} y2={H - PAD_BOTTOM} stroke="#475569" strokeWidth="1" />
              <circle cx={active.x} cy={active.y} r="4.5" fill="#0B0F14" stroke={color} strokeWidth="2.5" />
            </g>
          )}

          {/* axis labels */}
          <text x={PAD_X} y={PAD_TOP + 4} fontSize="9" fill="#64748B">{format(max)}</text>
          <text x={PAD_X} y={H - PAD_BOTTOM - 2} fontSize="9" fill="#64748B">{format(min)}</text>
          <text x={W - PAD_X} y={H - 6} fontSize="9" fill="#64748B" textAnchor="end">Today</text>
          <text x={PAD_X} y={H - 6} fontSize="9" fill="#64748B">90 days ago</text>
        </svg>

        {active && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-950/95 px-2 py-1 text-[10px] shadow-xl whitespace-nowrap z-10"
            style={{ left: `${(active.x / W) * 100}%`, top: 4 }}
          >
            <div className="font-extrabold text-white">{format(active.point.value)}</div>
            <div className="text-slate-400">{dateLabel(active.point.day, points.length)}</div>
          </div>
        )}
      </div>

      {axisHint && <div className="text-[10px] text-slate-500 mt-0.5">{axisHint}</div>}
      <div className="mt-1.5 flex items-start gap-1 text-[10px] text-slate-500 leading-snug">
        <Info className="w-3 h-3 mt-0.5 shrink-0" />
        <span>{note}</span>
      </div>
    </div>
  );
};

/** Two interactive dark-mode charts: 90-day price history + BSR trend. */
export const TrendCharts: React.FC<Props> = ({ trends, formatPrice, keepaConfigured }) => {
  const priceFmt = formatPrice || ((v: number) => `$${v.toFixed(2)}`);
  const bsrFmt = (v: number) => `#${Math.round(v).toLocaleString()}`;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      <Chart
        title="Price History (90 Days)"
        subtitle={`Live price ${priceFmt(trends.price.current)} · range ${priceFmt(trends.price.min)}–${priceFmt(trends.price.max)}`}
        points={trends.price.points}
        color="#10B981"
        format={priceFmt}
        badge={
          <span
            className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
              trends.price.source === 'keepa'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
            }`}
          >
            {trends.price.source === 'keepa' ? 'Keepa · real' : 'Modeled'}
          </span>
        }
        note={
          trends.price.source === 'keepa'
            ? trends.price.note
            : `${trends.price.note}${keepaConfigured ? '' : ' Add a Keepa key in Settings → APIs to switch this chart to real history.'}`
        }
      />

      <Chart
        title="Sales Rank / BSR Trend (90 Days)"
        subtitle={
          trends.bsr.hasLiveBsr
            ? `Current rank ${bsrFmt(trends.bsr.current)} · lower rank = more sales`
            : `Estimated rank ${bsrFmt(trends.bsr.current)} (no live BSR yet) · lower rank = more sales`
        }
        points={trends.bsr.points}
        color="#38BDF8"
        invertAxis
        format={bsrFmt}
        badge={<TrendChip improving={trends.bsr.improving} changePct={trends.bsr.changePct} />}
        axisHint="Y-axis inverted: a rising line means the rank number is getting smaller (sales improving)."
        note={trends.bsr.note}
      />
    </div>
  );
};

export const TrendSectionTitle: React.FC = () => (
  <h3 className="text-[12.5px] font-extrabold text-white flex items-center gap-1.5">
    <Activity className="w-3.5 h-3.5 text-sky-400" /> 90-Day Trends
  </h3>
);
