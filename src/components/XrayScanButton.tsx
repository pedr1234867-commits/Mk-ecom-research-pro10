import React from 'react';
import { ScanLine, Lock } from 'lucide-react';

/** Header / sidebar button that opens the scan. Shows a lock for non-elite tiers. */
export const XrayScanButton: React.FC<{
  onClick: () => void;
  unlocked: boolean;
  variant?: 'header' | 'sidebar' | 'compact';
}> = ({ onClick, unlocked, variant = 'header' }) => {
  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-500/30 text-[12.5px] font-bold text-cyan-200 transition-colors"
        title="Xray Market Scan — instant market analysis of the current results"
      >
        <ScanLine className="w-4 h-4 text-cyan-300 shrink-0" />
        <span className="truncate">Xray Market Scan</span>
        {!unlocked && <Lock className="w-3 h-3 ml-auto text-cyan-300/70 shrink-0" />}
      </button>
    );
  }

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={onClick}
        title="Xray Market Scan"
        aria-label="Xray Market Scan"
        className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-[#131A22] hover:bg-[#1B2530] border border-[#1E293B] text-cyan-300 transition-colors shrink-0"
      >
        <ScanLine className="w-4 h-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-cyan-500/12 hover:bg-cyan-500/20 border border-cyan-500/35 text-[11.5px] font-extrabold text-cyan-200 transition-colors shrink-0"
      title="Xray Market Scan — analyse every product in the current results"
    >
      <ScanLine className="w-3.5 h-3.5" />
      <span className="hidden 2xl:inline">Xray Scan</span>
      {!unlocked && <Lock className="w-3 h-3 opacity-80" />}
    </button>
  );
};

