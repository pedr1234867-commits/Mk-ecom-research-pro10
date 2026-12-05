import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck, Shield, ChevronDown, ChevronUp, AlertOctagon, CheckSquare } from 'lucide-react';
import { AuthenticityResult } from '../types';

interface Props {
  authenticity: AuthenticityResult;
  defaultExpanded?: boolean;
}

export const RiskReportCard: React.FC<Props> = ({ authenticity, defaultExpanded = false }) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const palette = {
    CRITICAL: {
      border: 'border-rose-500/50',
      bg: 'bg-rose-950/35',
      badge: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
      bar: 'bg-rose-500',
      Icon: AlertOctagon,
      iconColor: 'text-rose-400',
    },
    HIGH: {
      border: 'border-orange-500/40',
      bg: 'bg-orange-950/25',
      badge: 'bg-orange-500/20 text-orange-200 border-orange-500/40',
      bar: 'bg-orange-500',
      Icon: ShieldAlert,
      iconColor: 'text-orange-400',
    },
    MODERATE: {
      border: 'border-amber-500/35',
      bg: 'bg-amber-950/20',
      badge: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      bar: 'bg-amber-400',
      Icon: Shield,
      iconColor: 'text-amber-400',
    },
    LOW: {
      border: 'border-emerald-500/30',
      bg: 'bg-emerald-950/20',
      badge: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35',
      bar: 'bg-emerald-400',
      Icon: ShieldCheck,
      iconColor: 'text-emerald-400',
    },
  }[authenticity.level];

  const Icon = palette.Icon;
  const registered = authenticity.registeredBrand;
  // the amber banner above already states the registered-brand warning verbatim
  const detailSignals = authenticity.signals.filter((sig) => sig.code !== 'REGISTERED_BRAND_IP_PROTECTED');

  return (
    <div className={`rounded-2xl border ${palette.border} ${palette.bg} p-4 transition-all`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-xl bg-slate-900/70 border border-slate-800 ${palette.iconColor}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-100">
                Counterfeit &amp; Brand Authenticity Risk
              </h4>
              {registered?.detected && registered.ipProtected ? (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border bg-amber-500/20 text-amber-200 border-amber-500/50">
                  ⚠️ Registered Brand (IP Protected) · {authenticity.riskScore}/100
                </span>
              ) : (
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${palette.badge}`}>
                  {authenticity.level} · {authenticity.riskScore}/100
                </span>
              )}
              {registered?.detected && !registered.ipProtected && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border bg-sky-500/15 text-sky-200 border-sky-500/40">
                  Compatible-with accessory · verification only
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Amazon: <span className="text-slate-200 font-medium">{authenticity.amazonGatingStatus}</span>
              {' · '}
              Shopify: <span className="text-slate-200 font-medium">{authenticity.shopifyPolicyStatus}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs text-slate-300 hover:text-white flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800 shrink-0"
        >
          {expanded ? 'Hide' : 'Details'}
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {registered?.detected && registered.ipProtected && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2">
          <span className="text-[13px] leading-none mt-0.5">⚠️</span>
          <p className="text-[11.5px] leading-relaxed text-amber-100">
            <span className="font-bold">{registered.name}</span> is a registered trademark
            {registered.matchedKeyword ? ` (matched “${registered.matchedKeyword}”)` : ''}. Reselling this exact branded
            product needs authorised wholesale plus a Letter of Authorization —{' '}
            <span className="font-bold">Source Generic / Private Label OEM instead</span>.
          </p>
        </div>
      )}

      {/* Risk Progress Bar */}
      <div className="mt-3 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${palette.bar}`}
          style={{ width: `${Math.max(4, authenticity.riskScore)}%` }}
        />
      </div>

      {/* Top Signal Preview */}
      {authenticity.signals.length > 0 && (
        <p className="text-xs text-slate-300 mt-2.5 leading-relaxed">
          {authenticity.signals[0].message}
        </p>
      )}

      {expanded && (
        <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-3">
          {authenticity.matchedBrands.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Matched Protected Brands
              </div>
              {authenticity.matchedBrands.map((b, i) => (
                <div key={i} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      {b.brand} <span className="text-slate-400 font-normal">(keyword: &ldquo;{b.matchedKeyword}&rdquo;)</span>
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">
                      {b.requiresLOA ? 'LOA Required' : 'Protected'}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{b.enforcementNotes}</p>
                  <p className="text-amber-300/90 text-[11px]">Shopify risk: {b.shopifyRisk}</p>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Detected Risk Signals ({detailSignals.length})
            </div>
            {detailSignals.map((s, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-xs bg-slate-900/60 border border-slate-800/80 rounded-lg p-2.5"
              >
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${
                    s.severity === 'CRITICAL'
                      ? 'bg-rose-500/20 text-rose-300'
                      : s.severity === 'HIGH'
                      ? 'bg-orange-500/20 text-orange-300'
                      : s.severity === 'MODERATE'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {s.severity}
                </span>
                <span className="text-slate-200 leading-relaxed">{s.message}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Compliance &amp; Verification Checklist
            </div>
            <ul className="space-y-1.5">
              {authenticity.checklist.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
