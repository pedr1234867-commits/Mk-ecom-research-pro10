import React, { useState } from 'react';
import { Crown, X, Loader2, ShieldCheck, AlertTriangle, KeyRound, Zap, Download, Table2 } from 'lucide-react';
import { getOrCreateClientId } from '../utils/storage';

interface Props {
  open: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}

/**
 * Owner / VIP Access modal.
 * The password is verified ONLY on the server (against the OWNER_PASSWORD env var).
 * Two transports: JSON POST, then a plain browser-navigation fallback for sandboxed iframes.
 */
export const VipAccessModal: React.FC<Props> = ({ open, onClose, onUnlocked }) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!open) return null;

  const navUrl = (pass: string) =>
    `/api/vip/unlock?password=${encodeURIComponent(pass.trim())}&cid=${encodeURIComponent(getOrCreateClientId())}&t=${Date.now()}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = password.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch('/api/vip/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-client-id': getOrCreateClientId() },
        body: JSON.stringify({ password: clean }),
      });
      const data = await res.json().catch(() => ({}) as any);
      if (res.ok && data.verified) {
        setSuccess(true);
        onUnlocked();
        setTimeout(() => {
          setPassword('');
          setSuccess(false);
          setBusy(false);
          onClose();
        }, 1100);
        return;
      }
      if (res.status === 401) {
        setError('Incorrect Owner / VIP password.');
        setBusy(false);
        return;
      }
    } catch {
      // fall through to navigation transport
    }

    // Navigation fallback (works even if the preview iframe blocks fetch)
    window.location.href = navUrl(clean);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-amber-500/25 via-amber-500/10 to-transparent border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
              <Crown className="w-4 h-4 text-slate-950" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white leading-tight">Owner / VIP Access</div>
              <div className="text-[10px] text-amber-300 leading-tight">Secret password · server-verified</div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-300">
            <div className="flex items-center gap-1 rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <Zap className="w-3 h-3 text-emerald-400" /> Unlimited live credits
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <Table2 className="w-3 h-3 text-sky-400" /> Black Box Finder
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <Download className="w-3 h-3 text-amber-400" /> CSV / Excel export
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5">
              <ShieldCheck className="w-3 h-3 text-emerald-400" /> Full database
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              Owner / VIP password
            </label>
            <input
              type="password"
              autoComplete="off"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit(e as unknown as React.FormEvent);
                }
              }}
              placeholder="Enter secret password…"
              className="w-full rounded-xl bg-slate-950 border border-amber-500/40 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="button"
              onClick={(e) => handleSubmit(e as unknown as React.FormEvent)}
              disabled={busy || !password.trim()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 text-slate-950 text-sm font-extrabold transition-all"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4" />}
              {busy ? 'Verifying on server…' : 'Activate Owner VIP Mode'}
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/40 p-2.5 text-[11px] text-rose-200">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-2.5 text-[11px] text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>Owner VIP Mode activated — unlimited credits and every feature unlocked.</span>
            </div>
          )}

          <p className="text-[10px] text-slate-500 leading-relaxed">
            The password is checked on the server against a private environment variable. It is never included in the
            browser code, so it cannot be stolen by inspecting the page.
          </p>
        </div>
      </div>
    </div>
  );
};
