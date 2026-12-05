import React from 'react';
import { WifiOff, RefreshCw, Loader2 } from 'lucide-react';

/**
 * Full-screen "you are offline" gate.
 *
 * This app is live data only (Amazon + Shopify prices, BSR, margins), so instead of
 * silently showing a stale offline cache we say so plainly and offer a Retry.
 * `offline` distinguishes "the device has no network" from "the servers could not be
 * reached", so the headline is never a lie.
 */
export const OfflineNotice: React.FC<{
  offline: boolean;
  retrying: boolean;
  onRetry: () => void;
  lastError?: string | null;
}> = ({ offline, retrying, onRetry, lastError }) => (
  <div className="min-h-[70vh] flex items-center justify-center px-3 py-8">
    <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#0F1620] px-5 py-7 text-center shadow-2xl shadow-black/50">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center">
        <WifiOff className="w-7 h-7 text-rose-400" />
      </div>

      <h1 className="mt-4 text-[17px] font-extrabold text-white leading-tight tracking-tight">
        {offline ? 'No Internet Connection' : 'Live data unreachable'}
      </h1>
      <p className="mt-1.5 text-[12.5px] text-slate-400 leading-relaxed">
        {offline
          ? 'Please connect to the internet to load live Amazon & Shopify data.'
          : 'We could not reach the live Amazon & Shopify servers. Check your connection and try again.'}
      </p>

      {!offline && lastError && (
        <p className="mt-2 text-[11px] text-rose-200/80 break-words">{lastError}</p>
      )}

      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-[13px] font-extrabold transition-colors"
      >
        {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
        {retrying ? 'Reconnecting…' : 'Retry'}
      </button>

      <p className="mt-3 text-[10.5px] text-slate-500">
        Mk EcomResearch Pro never shows offline copies of live prices — reconnect and everything reloads.
      </p>
    </div>
  </div>
);
