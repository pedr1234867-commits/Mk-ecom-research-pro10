import React, { useState } from 'react';
import {
  Crown,
  X,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  KeyRound,
  Zap,
  Download,
  Table2,
  Ticket,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import { getOrCreateClientId } from '../utils/storage';

interface VipPassInfo {
  code: string;
  label?: string;
  expiresAt?: number | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onUnlocked: () => void;
  /** Active invite pass info (shown so the user can see what they are using). */
  vipPassLabel?: string | null;
  vipPassExpiry?: number | null;
  onVipPassActivated?: (pass: VipPassInfo) => void;
  onVipPassCleared?: () => void;
}

/**
 * Owner / VIP Access modal.
 *  - "Invite Code" tab → redeem a friend/trial VIP code (server-validated, revocable).
 * The password is verified ONLY on the server. Two transports: JSON POST, then a plain
 * browser-navigation fallback for sandboxed iframes.
 */
export const VipAccessModal: React.FC<Props> = ({
  open,
  onClose,
  onUnlocked,
  vipPassLabel,
  vipPassExpiry,
  onVipPassActivated,
  onVipPassCleared,
}) => {
  const [mode, setMode] = useState<'invite' | 'owner'>('invite');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!open) return null;

  const navUrl = (pass: string) =>
    `/api/vip/unlock?password=${encodeURIComponent(pass.trim())}&cid=${encodeURIComponent(getOrCreateClientId())}&t=${Date.now()}`;

  const handleRedeem = async () => {
    const clean = inviteCode.trim().toUpperCase();
    if (!clean || inviteBusy) return;
    setInviteBusy(true);
    setInviteError(null);
    setInviteSuccess(null);
    try {
      const res = await fetch('/api/vip/redeem', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-client-id': getOrCreateClientId() },
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json().catch(() => ({}) as any);
      if (res.ok && data?.verified) {
        const pass: VipPassInfo = {
          code: data.code || clean,
          label: data.label || 'VIP Invite',
          expiresAt: data.expiresAt ?? null,
        };
        onVipPassActivated?.(pass);
        setInviteSuccess(`Unlocked! ${pass.label} — valid until ${new Date(pass.expiresAt || Date.now()).toLocaleDateString()}`);
        setInviteCode('');
        setInviteBusy(false);
        setTimeout(() => {
          setInviteSuccess(null);
          onClose();
        }, 1800);
        return;
      }
      setInviteError(data?.error || 'Could not redeem this code. Please check it with the owner.');
    } catch {
      setInviteError('Network error — please try again.');
    }
    setInviteBusy(false);
  };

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

  const expiryLabel = vipPassExpiry ? new Date(vipPassExpiry).toLocaleDateString() : null;

  return (
    <div className="modal-shell fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/85 backdrop-blur-sm px-3 sm:p-4 pb-3">
      <div className="modal-card w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl overflow-hidden flex flex-col">
        <div className="modal-head flex items-center justify-between px-4 py-3 bg-[#0B0F14] border-b border-slate-800 rounded-t-2xl">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
              <Crown className="w-4 h-4 text-slate-950" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white leading-tight">VIP Access</div>
              <div className="text-[10px] text-amber-300 leading-tight">Have an invite code?</div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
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

          {/* ---- Active pass banner ---- */}
          {vipPassLabel && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-emerald-200 truncate flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {vipPassLabel} active
                </div>
                {expiryLabel && <div className="text-[10px] text-emerald-300/80">Valid until {expiryLabel}</div>}
              </div>
              <button
                type="button"
                onClick={() => {
                  onVipPassCleared?.();
                  onClose();
                }}
                className="inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-lg bg-slate-900/70 border border-slate-700 text-[10px] font-semibold text-slate-300 hover:text-white"
              >
                <LogOut className="w-3 h-3" /> Remove
              </button>
            </div>
          )}

            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-amber-400" />
                VIP invite code
              </label>
              <input
                type="text"
                autoComplete="off"
                autoFocus
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleRedeem();
                  }
                }}
                placeholder="VIP-XXXX-XXXX"
                className="w-full rounded-xl bg-slate-950 border border-amber-500/40 px-3 py-2.5 text-sm text-white placeholder-slate-500 tracking-wider font-mono focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => void handleRedeem()}
                disabled={inviteBusy || !inviteCode.trim()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 text-slate-950 text-sm font-extrabold transition-all"
              >
                {inviteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ticket className="w-4 h-4" />}
                {inviteBusy ? 'Checking code…' : 'Unlock with Invite Code'}
              </button>

              {inviteError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/40 p-2.5 text-[11px] text-rose-200">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{inviteError}</span>
                </div>
              )}
              {inviteSuccess && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-2.5 text-[11px] text-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{inviteSuccess}</span>
                </div>
              )}

              <p className="text-[10px] text-slate-500 leading-relaxed">
                Invite codes are single-use (or limited-use) and can be revoked by the owner at any time. They unlock
                the full database on this device — no password sharing needed.
              </p>
            </div>
        </div>
      </div>
    </div>
  );
};
