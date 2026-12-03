import React, { useState, useEffect } from 'react';
import { X, Mail, Lock, User, Loader2, ShieldCheck, AlertCircle, Sparkles, Eye, EyeOff } from 'lucide-react';
import { AuthUser, MetaResponse } from '../types';
import { getAuthToken, getOrCreateClientId, setOwnerPin as persistOwnerPin } from '../utils/storage';
import { ownerUnlockUrl } from '../utils/ownerUnlock';

interface Props {
  open: boolean;
  initialMode?: 'login' | 'signup';
  meta: MetaResponse | null;
  onClose: () => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onOwnerUnlocked?: (pin: string) => void;
}

export const AuthModal: React.FC<Props> = ({
  open,
  initialMode = 'login',
  meta,
  onClose,
  onAuthSuccess,
  onOwnerUnlocked,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [ownerPin, setOwnerPin] = useState('');
  const [showOwnerPin, setShowOwnerPin] = useState(true);
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [verifyingOwner, setVerifyingOwner] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  if (!open) return null;

  const saas = meta?.settings?.saas;

  // Real browser navigation — works even when the preview iframe blocks fetch/forms
  const handleOwnerUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = ownerPin.trim();
    if (!cleaned) return;
    setOwnerError(null);
    setVerifyingOwner(true);
    window.location.href = ownerUnlockUrl(cleaned);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setGoogleNotice(null);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'signup' ? { name, email, password } : { email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthSuccess(data.token, data.user);
      setName('');
      setEmail('');
      setPassword('');
      onClose();
    } catch {
      setError('Network error connecting to authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    setError(null);
    if (saas?.hasGoogleAuth && saas.supabaseUrl) {
      const redirectTo = encodeURIComponent(window.location.origin);
      window.location.href = `${saas.supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`;
      return;
    }
    setGoogleNotice(
      'Google OAuth is ready for Supabase! Add your Supabase Project URL & Anon Key in Owner Admin Console (Settings) to enable 1-click Google Sign-In — or create your account instantly with Email & Password below.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-950/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md my-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-visible max-h-none">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-slate-950" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                {mode === 'signup' ? 'Create Your Free Account' : 'Log In to Mk EcomResearch Pro'}
              </h2>
              <p className="text-[11px] text-slate-400">
                Save products to your personal account &amp; manage your plan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 rounded-xl bg-slate-950 border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                mode === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                mode === 'signup' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign Up Free
            </button>
          </div>

          {/* Google OAuth Button (Supabase Auth Ready) */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google {saas?.hasGoogleAuth ? '' : '(Supabase Ready)'}
          </button>

          {googleNotice && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 p-3 text-[11px] text-sky-200 leading-relaxed">
              {googleNotice}
            </div>
          )}

          <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-slate-500">
            <div className="h-px flex-1 bg-slate-800" />
            <span>or with email</span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>

          {/* Email & Password Form */}
          <div className="space-y-3 text-xs">
            {mode === 'signup' && (
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ali Raza"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-9 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button" onClick={(e) => handleSubmit(e as any)}
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {mode === 'signup' ? 'Create Free Account' : 'Log In'}
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Free Plan includes $0 forever access · Upgrade to Pro anytime</span>
          </div>

          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <button
              type="button"
              onClick={() => setOwnerOpen((v) => !v)}
              className="w-full text-center text-[11px] font-bold text-amber-400 hover:text-amber-300 underline decoration-dotted"
            >
              {ownerOpen ? 'Hide Owner Unlock' : 'Site Owner? Unlock Free Forever with Owner PIN →'}
            </button>

            {ownerOpen && (
              <div className="space-y-2">
                <div className="relative">
                  <input
                    type={showOwnerPin ? 'text' : 'password'}
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value)}
                    placeholder="Enter secret Owner PIN..."
                    className="w-full rounded-xl bg-slate-950 border border-amber-500/40 pl-3 pr-9 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnerPin((v) => !v)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                  >
                    {showOwnerPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {ownerError && <div className="text-[11px] text-rose-400 font-medium">{ownerError}</div>}
                <button
                  type="button" onClick={(e) => handleOwnerUnlock(e as any)}
                  disabled={verifyingOwner || !ownerPin.trim()}
                  className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
                >
                  {verifyingOwner ? 'Unlocking...' : 'Unlock Owner Free Forever'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
