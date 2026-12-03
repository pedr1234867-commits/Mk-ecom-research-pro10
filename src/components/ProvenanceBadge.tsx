import React from 'react';
import { CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react';
import { ProvenanceStatus } from '../types';

interface Props {
  status: ProvenanceStatus;
  source?: string;
  compact?: boolean;
}

export const ProvenanceBadge: React.FC<Props> = ({ status, source, compact = false }) => {
  const styles: Record<ProvenanceStatus, { cls: string; label: string; Icon: React.FC<{ className?: string }> }> = {
    verified: {
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      label: compact ? 'VER' : 'Verified',
      Icon: CheckCircle2,
    },
    estimated: {
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      label: compact ? 'EST' : 'Estimated',
      Icon: AlertTriangle,
    },
    // Nothing alarming: a calm, helpful prompt instead of a red "MISS" error.
    missing: {
      cls: 'bg-slate-500/12 text-slate-300 border-slate-500/30',
      label: compact ? 'ADD' : 'Add real data',
      Icon: HelpCircle,
    },
  };

  const cfg = styles[status] || styles.missing;
  const Icon = cfg.Icon;

  return (
    <span
      title={source || cfg.label}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${cfg.cls}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      {cfg.label}
    </span>
  );
};
