import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, X, Loader2, ShieldCheck, AlertTriangle, Check, HelpCircle, Mail, Lock, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { setOwnerPin as persistOwnerPin } from '../utils/storage';
import { ownerUnlockUrl, verifyOwnerPin } from '../utils/ownerUnlock';

interface Props {
  open: boolean;
  onClose: () => void;
  onUnlocked: (pin: string) => void;
}

type Status = { kind: 'idle' } | { kind: 'error'; message: string } | { kind: 'ok'; message: string };

type RecoveryStatus = {
  ok?: boolean;
  envPasswordManaged?: boolean;
  storedPasswordSet?: boolean;
  recoveryPinConfigured?: boolean;
  recoveryPinFromEnv?: boolean;
  recoveryEmail?: string | null;
  recoveryEmailMasked?: string | null;
  minPasswordLength?: number;
  resetTokenTtlMinutes?: number;
  unlocked?: boolean;
};

export const OwnerUnlockModal: React.FC<Props> = ({ open, onClose, onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [diag, setDiag] = useState<string>('');

  /* ------------------------- FORGOT PASSWORD / RECOVERY FLOW ------------------------- */
  // step 'recover' → verify recovery PIN (and email when both are configured)
  // step 'reset'   → choose a new owner password (server stores a scrypt hash, then auto-unlocks)
  // step 'setup'   → no recovery method yet: save a recovery PIN/email (needs the password)
  const [panel, setPanel] = useState<'locked' | 'recover' | 'reset' | 'setup'>('locked');
  const [recovery, setRecovery] = useState<RecoveryStatus | null>(null);
  const [recPin, setRecPin] = useState('');
  const [recEmail, setRecEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [setupPassword, setSetupPassword] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [recBusy, setRecBusy] = useState(false);
  const [recStatus, setRecStatus] = useState<Status>({ kind: 'idle' });

  const loadRecoveryStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/recovery/status');
      const data = (await res.json()) as RecoveryStatus;
      if (data?.ok) setRecovery(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadRecoveryStatus();
      setPanel('locked');
      setRecStatus({ kind: 'idle' });
    }
  }, [open, loadRecoveryStatus]);

  const postJson = async (url: string, body: any) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data } as { ok: boolean; status: number; data: any };
  };

  const startRecovery = async () => {
    setRecBusy(true);
    setRecStatus({ kind: 'idle' });
    try {
      const status = recovery || (await loadRecoveryStatus());
      if (!status) throw new Error('Recovery service unreachable — check your connection.');
      if (!status.recoveryPinConfigured && !status.recoveryEmail) {
        setPanel('setup');
        setRecBusy(false);
        return;
      }
      const { ok, data } = await postJson('/api/owner/recovery/verify', { recoveryPin: recPin, email: recEmail });
      if (!ok) {
        setRecStatus({ kind: 'error', message: data?.error || 'Recovery details did not match.' });
        if (data?.code === 'no_recovery_method') setPanel('setup');
        return;
      }
      setResetToken(data.resetToken);
      setPanel('reset');
      setRecStatus({ kind: 'ok', message: `Verified — choose a new password (link valid ${data.expiresInMinutes} min).` });
    } catch (err: any) {
      setRecStatus({ kind: 'error', message: err?.message || 'Recovery failed.' });
    } finally {
      setRecBusy(false);
    }
  };

  const submitReset = async () => {
    if (newPassword.length < 8) {
      setRecStatus({ kind: 'error', message: 'Use at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setRecStatus({ kind: 'error', message: 'Both passwords must match.' });
      return;
    }
    setRecBusy(true);
    setRecStatus({ kind: 'idle' });
    try {
      const { ok, data } = await postJson('/api/owner/recovery/reset', { resetToken, newPassword });
      if (!ok) {
        setRecStatus({ kind: 'error', message: data?.error || 'Reset failed.' });
        return;
      }
      setRecStatus({ kind: 'ok', message: data.message || 'Owner password updated.' });
      if (data?.verified) {
        // The server already issued the owner cookie — enter Owner Mode right away.
        persistOwnerPin(newPassword);
        onUnlocked(newPassword);
        setNewPassword('');
        setConfirmPassword('');
        setRecPin('');
        setRecEmail('');
        setTimeout(() => {
          setStatus({ kind: 'idle' });
          setPanel('locked');
          onClose();
        }, 900);
      }
    } catch (err: any) {
      setRecStatus({ kind: 'error', message: err?.message || 'Reset failed.' });
    } finally {
      setRecBusy(false);
    }
  };

  const submitSetup = async () => {
    if (!setupPin && !setupEmail) {
      setRecStatus({ kind: 'error', message: 'Enter a recovery PIN and/or recovery email.' });
      return;
    }
    setRecBusy(true);
    setRecStatus({ kind: 'idle' });
    try {
      const { ok, data } = await postJson('/api/owner/recovery/configure', {
        currentPassword: setupPassword,
        recoveryPin: setupPin,
        recoveryEmail: setupEmail,
      });
      if (!ok) {
        setRecStatus({ kind: 'error', message: data?.error || 'Could not save the recovery method.' });
        return;
      }
      setRecovery(data.status);
      setRecStatus({ kind: 'ok', message: data.message || 'Recovery method saved.' });
      setPanel('recover');
    } catch (err: any) {
      setRecStatus({ kind: 'error', message: err?.message || 'Could not save the recovery method.' });
    } finally {
      setRecBusy(false);
    }
  };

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

  // Server-verified unlock. Stays on the current URL (/?mkadmin=1) so the Owner
  // Console opens in place; falls back to a real browser navigation only when
  // fetch is blocked (strict sandboxed iframes).
  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanPin = pin.trim();
    if (!cleanPin || busy) return;
    setBusy(true);
    setStatus({ kind: 'ok', message: 'Verifying on server…' });
    setDiag('');
    const res = await verifyOwnerPin(cleanPin);
    setDiag(`via ${res.via}${res.httpStatus ? ` · HTTP ${res.httpStatus}` : ''}`);
    if (res.ok) {
      finish(cleanPin);
      return;
    }
    if (res.via === 'none' || !res.httpStatus) {
      // Network/fetch unavailable → real browser navigation, which the server answers with
      // /?unlock=ok only when the password verifies; the app then opens the console.
      try {
        sessionStorage.setItem('ecom_owner_console_pending', '1');
      } catch {
        /* ignore */
      }
      window.location.href = ownerUnlockUrl(cleanPin);
      return;
    }
    setBusy(false);
    setStatus({ kind: 'error', message: res.message });
  };

  return (
    <div className="modal-shell fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm px-3 sm:p-4 pb-3">
      <div className="modal-card w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl shadow-black/60 overflow-hidden flex flex-col">
        <div className="modal-head flex items-center justify-between px-4 py-3 bg-[#0B0F14] border-b border-slate-800 rounded-t-2xl">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4 text-slate-950" strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white leading-tight">Master Owner Unlock</div>
              <div className="text-[10px] text-amber-300 leading-tight">Secret console — server-verified</div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {panel === 'locked' && (
          <>
          <div className="text-[11px] text-slate-400 leading-relaxed">
            Enter the master owner password. Nothing is revealed until the server verifies it.
          </div>

          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSubmit(e as unknown as React.FormEvent);
              }
            }}
            placeholder="Master owner password…"
            className="w-full rounded-xl bg-slate-950 border border-amber-500/40 px-3 py-2.5 text-[16px] sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />

          <button
            type="button" onClick={(e) => handleSubmit(e as any)}
            disabled={busy || !pin.trim()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 text-slate-950 text-sm font-extrabold transition-all"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {busy ? 'Verifying…' : 'Unlock Owner Console'}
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

          <button
            type="button"
            data-owner-forgot="true"
            onClick={() => {
              setPanel('recover');
              setRecStatus({ kind: 'idle' });
              loadRecoveryStatus();
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E2B27] bg-[#0F1614] px-3 py-2 text-[11px] font-bold text-slate-300 hover:text-white"
          >
            <HelpCircle className="w-3.5 h-3.5" /> Forgot Owner Password? Reset Password
          </button>
          </>
          )}

          {panel !== 'locked' && (
            <div className="space-y-3" data-owner-recovery-panel={panel}>
              <button
                type="button"
                onClick={() => {
                  setPanel('locked');
                  setRecStatus({ kind: 'idle' });
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-400 hover:text-white"
              >
                <ArrowLeft className="w-3 h-3" /> Back to owner login
              </button>

              {panel === 'recover' && (
                <>
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    Recover Owner Mode without the password. Verify with your{' '}
                    <span className="font-bold text-white">recovery PIN</span>
                    {recovery?.recoveryEmailMasked ? ' and recovery email' : ''} — the server then issues a 10-minute
                    reset token.
                  </div>
                  <div className="rounded-xl border border-[#1E2B27] bg-[#0F1614] p-2.5 text-[10px] text-slate-400 space-y-0.5">
                    <div>
                      Recovery PIN:{' '}
                      <span className={recovery?.recoveryPinConfigured ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
                        {recovery?.recoveryPinConfigured ? (recovery?.recoveryPinFromEnv ? 'set in server env' : 'set') : 'not set'}
                      </span>
                    </div>
                    <div>
                      Recovery email:{' '}
                      <span className={recovery?.recoveryEmailMasked ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
                        {recovery?.recoveryEmailMasked || 'not set'}
                      </span>
                    </div>
                    <div>
                      Server environment password:{' '}
                      <span className={recovery?.envPasswordManaged ? 'text-emerald-300 font-bold' : 'text-slate-500'}>
                        {recovery?.envPasswordManaged ? 'active fallback (OWNER_PASSWORD)' : 'not configured'}
                      </span>
                    </div>
                  </div>

                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">Recovery PIN</span>
                    <input
                      type="text"
                      value={recPin}
                      onChange={(e) => setRecPin(e.target.value)}
                      placeholder="Your recovery PIN"
                      data-owner-recovery-pin="true"
                      className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] px-3 py-2 text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">
                      Recovery email {recovery?.recoveryEmailMasked ? '(required)' : '(only if you set one)'}
                    </span>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                      <input
                        type="email"
                        value={recEmail}
                        onChange={(e) => setRecEmail(e.target.value)}
                        placeholder={recovery?.recoveryEmailMasked || 'owner@example.com'}
                        className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] pl-8 pr-3 py-2 text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={startRecovery}
                    disabled={recBusy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-3 py-2.5 text-[12px] font-extrabold text-slate-950"
                  >
                    {recBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Verify &amp; continue
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanel('setup')}
                    className="w-full text-[10.5px] font-bold text-slate-400 hover:text-white"
                  >
                    I have the password — set up a recovery method instead
                  </button>
                </>
              )}

              {panel === 'reset' && (
                <>
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    Choose a new Owner Password. It is stored as a salted scrypt hash on the server and this device is
                    unlocked immediately.
                  </div>
                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">New owner password (min 8 characters)</span>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        data-owner-new-password="true"
                        className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] pl-8 pr-9 py-2 text-[13px] text-white focus:outline-none focus:border-emerald-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>
                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">Confirm new password</span>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      data-owner-confirm-password="true"
                      className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] px-3 py-2 text-[13px] text-white focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={submitReset}
                    disabled={recBusy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-3 py-2.5 text-[12px] font-extrabold text-slate-950"
                  >
                    {recBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    Save new password &amp; unlock
                  </button>
                </>
              )}

              {panel === 'setup' && (
                <>
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    No recovery method is configured yet, so there is nothing to verify against. Confirm the{' '}
                    <span className="font-bold text-white">current owner password</span> once to save a recovery PIN —
                    after that, a forgotten password is always recoverable.
                  </div>
                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">Current owner password</span>
                    <input
                      type="password"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] px-3 py-2 text-[13px] text-white focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">New recovery PIN (min 6 characters)</span>
                    <input
                      type="text"
                      value={setupPin}
                      onChange={(e) => setSetupPin(e.target.value)}
                      data-owner-setup-pin="true"
                      className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] px-3 py-2 text-[13px] text-white focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] text-slate-400 mb-1">Recovery email (optional)</span>
                    <input
                      type="email"
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="owner@example.com"
                      className="w-full rounded-xl bg-slate-950 border border-[#1E2B27] px-3 py-2 text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={submitSetup}
                    disabled={recBusy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-3 py-2.5 text-[12px] font-extrabold text-slate-950"
                  >
                    {recBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Save recovery method
                  </button>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    Prefer server-side? Set <span className="font-mono text-slate-300">OWNER_RECOVERY_PIN</span> and/or{' '}
                    <span className="font-mono text-slate-300">OWNER_EMAIL</span> (plus{' '}
                    <span className="font-mono text-slate-300">OWNER_PASSWORD</span>) in your hosting environment — the
                    same flow uses them automatically.
                  </p>
                </>
              )}

              {recStatus.kind === 'error' && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/40 p-2.5 text-[11px] text-rose-200">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{recStatus.message}</span>
                </div>
              )}
              {recStatus.kind === 'ok' && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-2.5 text-[11px] text-emerald-200">
                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{recStatus.message}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
