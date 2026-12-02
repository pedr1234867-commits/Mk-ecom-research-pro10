import React, { useState } from 'react';
import { KeyRound, X, Loader2, ShieldCheck, AlertTriangle, Check } from 'lucide-react';
import { setOwnerPin as persistOwnerPin } from '../utils/storage';
import { ownerUnlockUrl } from '../utils/ownerUnlock';

interface Props {
  open: boolean;
  onClose: () => void;
  onUnlocked: (pin: string) => void;
}

type Status = { kind: 'idle' } | { kind: 'error'; message: string } | { kind: 'ok'; message: string };

export const OwnerUnlockModal: React.FC<Props> = ({ open, onClose, onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [diag, setDiag] = useState<string>('');

  if (!open) return null;

  const finish = (cleanPin: string) => {
    persistOwnerPin(cleanPin);
    setStatus({ kind: 'ok', message: 'Owner Mode activated! Everything is 100% FREE and UNLIMITED.' });
    onUnlocked(cleanPin);
    setBusy(false);
    setTimeout(() => {
      setPin('');
      setStatus({ kind: 'idle' });
      onClose();
    }, 900);
  };

  // Real browser navigation — immune to iframe fetch/form blocking
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pin.trim();
    if (!cleanPin || busy) return;
    setBusy(true);
    setStatus({ kind: 'ok', message: 'Unlocking…' });
    window.location.href = ownerUnlockUrl(cleanPin);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl shadow-black/60 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-amber-500/20 to-transparent border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4 text-slate-950" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white leading-tight">Owner Free Access</div>
              <div className="text-[10px] text-amber-300 leading-tight">Unlock every Pro feature free forever</div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="text-[11px] text-slate-400 leading-relaxed">
            Enter your secret Owner PIN. All locks (Live Fetch, Black Box Finder, CSV/Excel, full database) will
            unlock instantly — no payment, no signup.
          </div>

          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSubmit(e as unknown as React.FormEvent);
              }
            }}
            placeholder="Owner PIN…"
            className="w-full rounded-xl bg-slate-950 border border-amber-500/40 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />

          <button
            type="button" onClick={(e) => handleSubmit(e as any)}
            disabled={busy || !pin.trim()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 text-slate-950 text-sm font-extrabold transition-all"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {busy ? 'Verifying…' : 'Unlock Free Forever'}
          </button>

          {status.kind === 'error' && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/40 p-2.5 text-[11px] text-rose-200">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{status.message}</span>
            </div>
          )}

          {status.kind === 'ok' && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-2.5 text-[11px] text-emerald-200">
              <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{status.message}</span>
            </div>
          )}

          {diag && <div className="text-[10px] text-slate-500 break-words">Diagnostics: {diag}</div>}
        </div>
      </div>
    </div>
  );
};
