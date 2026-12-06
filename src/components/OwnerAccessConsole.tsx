import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  ShieldCheck,
  Monitor,
  Smartphone,
  RefreshCw,
  Ban,
  LogOut,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  Crown,
  Trash2,
  UserX,
  UserCheck,
  AlertTriangle,
  Copy,
  Check,
} from 'lucide-react';
import { getOwnerPin, getOrCreateClientId } from '../utils/storage';

/**
 * TASK 33 — LIVE USERS / FRIENDS / OWNER SESSIONS MANAGER
 * -------------------------------------------------------
 * Three live tables for the Master Owner, all inside the unlocked Owner Admin Console:
 *   1. Active Friends & VIP Invite Codes  — live counter, per-friend plan/device/last-active,
 *      one click Revoke & Remove (the friend's very next API call is Public Free Mode again).
 *   2. Active Owner Sessions              — every owner unlock is a named, revocable device.
 *   3. Registered Users (public & paid)   — email / plan / joined / searches used + Suspend.
 */

type FriendRow = {
  code: string;
  label: string;
  plan: string;
  status: 'active' | 'revoked' | 'expired' | string;
  revoked: boolean;
  days: number;
  uses: number;
  maxUses: number;
  createdAt: number | null;
  expiresAt: number | null;
  revokedAt: number | null;
  activeDevices: number;
  deviceLabel: string;
  lastActiveAt: number | null;
};

type OwnerSessionRow = {
  session_id: string;
  device_label: string;
  ip: string;
  unlocked_at: number;
  last_seen: number;
  expires_at: number;
  current: boolean;
};

type UserRow = {
  id: string;
  email: string;
  name: string;
  plan: string;
  provider: string;
  joined_at: string | number | null;
  searchesUsed: number;
  suspended: boolean;
};

type Overview = {
  generatedAt: number;
  activeFriends: number;
  totalFriends: number;
  activeVipPasses: number;
  friends: FriendRow[];
  activeOwnerSessions: number;
  currentSessionId: string | null;
  ownerSessions: OwnerSessionRow[];
  users: UserRow[];
  registeredUsers: number;
  suspendedUsers: number;
  storage: { backend: string; persistent: boolean; problem: string | null };
};

const PLAN_STYLE: Record<string, string> = {
  friend: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  pro: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
  pro_plus: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  elite: 'bg-fuchsia-500/15 border-fuchsia-500/40 text-fuchsia-300',
  free: 'bg-slate-700/40 border-slate-600/50 text-slate-300',
};

const planLabel = (plan: string) =>
  plan === 'pro_plus' ? 'PRO PLUS' : plan === 'elite' ? 'ELITE' : plan === 'pro' ? 'PRO' : plan === 'friend' ? 'FRIEND' : 'FREE';

const timeAgo = (ts: number | string | null | undefined) => {
  if (!ts) return '—';
  const ms = typeof ts === 'number' ? ts : new Date(ts).getTime();
  if (!Number.isFinite(ms)) return '—';
  const diff = Date.now() - ms;
  if (diff < 0) return 'just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} d ago`;
};

const deviceIcon = (label: string) =>
  /iPhone|Android|iPad|Mobile/i.test(label) ? (
    <Smartphone className="w-3.5 h-3.5 text-slate-400" />
  ) : (
    <Monitor className="w-3.5 h-3.5 text-slate-400" />
  );

export const OwnerAccessConsole: React.FC<{ onNotify?: (msg: string) => void; refreshSignal?: number }> = ({
  onNotify,
  refreshSignal = 0,
}) => {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const headers = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-client-id': getOrCreateClientId(),
    };
    const pin = getOwnerPin();
    if (pin) h['x-admin-pin'] = pin;
    return h;
  }, []);

  const loadOwnerConsole = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/admin/console/overview', { headers: headers(), credentials: 'same-origin' });
        if (res.ok) {
          setData(await res.json());
          setErr(null);
        } else if (!silent) {
          setErr('Owner console locked — re-enter the Owner PIN.');
        }
      } catch {
        if (!silent) setErr('Network error — could not read the access database.');
      }
      if (!silent) setLoading(false);
    },
    [headers],
  );

  // Live floor: refresh every 15s while the console is open, and immediately whenever the owner
  // creates or revokes a code above (refreshSignal) — no scroll changes, no focus stealing.
  useEffect(() => {
    void loadOwnerConsole();
    const id = window.setInterval(() => void loadOwnerConsole(true), 15000);
    return () => window.clearInterval(id);
  }, [loadOwnerConsole, refreshSignal]);

  // Coming back to the tab must show the truth, not a 15s-old snapshot.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadOwnerConsole(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [loadOwnerConsole]);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // clipboard blocked (sandboxed iframe) — select-and-copy fallback
      const el = document.createElement('textarea');
      el.value = code;
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
      } catch {
        /* ignore */
      }
      document.body.removeChild(el);
    }
    setCopied(code);
    window.setTimeout(() => setCopied((c) => (c === code ? null : c)), 1800);
  };

  const call = async (key: string, url: string, body: Record<string, unknown>, successMsg: string) => {
    setBusy(key);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(url, { method: 'POST', headers: headers(), credentials: 'same-origin', body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}) as any);
      if (res.ok) {
        if (d?.overview) setData(d.overview as Overview);
        else await loadOwnerConsole(true);
        setMsg(successMsg);
        onNotify?.(successMsg);
      } else {
        setErr(d?.error || 'Action failed — is the Owner console still unlocked?');
      }
    } catch {
      setErr('Network error — please try again.');
    }
    setBusy(null);
  };

  const activeFriends = data?.activeFriends ?? 0;
  const activeOwnerSessions = data?.activeOwnerSessions ?? 0;

  return (
    <div className="rounded-2xl border border-violet-500/30 bg-slate-900/90 p-4 space-y-4">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/35 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4 text-violet-300" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Live Users, Friends &amp; Owner Sessions</h3>
            <p className="text-[11px] text-slate-400">
              Everyone with access, right now. Revoke anyone in one click — it takes effect on their very next request.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadOwnerConsole()}
          disabled={loading}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[10px] font-semibold text-slate-300 hover:text-white"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* LIVE COUNTERS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2">
          <div className="text-[9.5px] font-bold uppercase tracking-wide text-emerald-300/80">Active Friends</div>
          <div className="text-lg font-extrabold text-emerald-200 leading-tight">{activeFriends}</div>
          <div className="text-[9.5px] text-slate-400">{data?.activeVipPasses ?? 0} live device pass(es)</div>
        </div>
        <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 px-3 py-2">
          <div className="text-[9.5px] font-bold uppercase tracking-wide text-violet-300/80">Active Owner Sessions</div>
          <div className="text-lg font-extrabold text-violet-200 leading-tight">{activeOwnerSessions}</div>
          <div className="text-[9.5px] text-slate-400">this device included</div>
        </div>
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-3 py-2">
          <div className="text-[9.5px] font-bold uppercase tracking-wide text-sky-300/80">Registered Users</div>
          <div className="text-lg font-extrabold text-sky-200 leading-tight">{data?.registeredUsers ?? 0}</div>
          <div className="text-[9.5px] text-slate-400">{data?.suspendedUsers ?? 0} suspended</div>
        </div>
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2">
          <div className="text-[9.5px] font-bold uppercase tracking-wide text-slate-400">Storage</div>
          <div className="text-[12px] font-extrabold text-white leading-tight uppercase">
            {data?.storage?.backend === 'local-file' ? 'JSON file' : data?.storage?.backend || 'JSON file'}
          </div>
          <div className="text-[9.5px] text-slate-500 truncate" title={data?.storage?.problem || ''}>
            {data?.storage?.persistent === false ? 'non-permanent host — set SUPABASE_URL' : 'persistent'}
          </div>
        </div>
      </div>

      {msg && (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5" /> {msg}
        </div>
      )}
      {err && (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5" /> {err}
        </div>
      )}

      {/* 1. FRIENDS & VIP INVITE CODES */}
      <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-400" /> Active Friends &amp; VIP Invite Codes
            <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-1.5 py-0.5 text-[9px] font-bold">
              Active Friends: {activeFriends}
            </span>
          </div>
          <div className="text-[9.5px] text-slate-500">Revoke = instant lockout on their next API check</div>
        </div>

        {(!data || data.friends.length === 0) && (
          <div className="text-[10.5px] text-slate-500 py-2">
            No friend codes yet — generate one above and it appears here with a live device readout.
          </div>
        )}

        {data && data.friends.length > 0 && (
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full min-w-[620px] border-separate border-spacing-y-1 text-left">
              <thead>
                <tr className="text-[9px] uppercase tracking-wide text-slate-500">
                  <th className="font-semibold px-2">Friend</th>
                  <th className="font-semibold px-2">Code</th>
                  <th className="font-semibold px-2">Plan</th>
                  <th className="font-semibold px-2">Status</th>
                  <th className="font-semibold px-2">Last Active / Device</th>
                  <th className="font-semibold px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.friends.map((f) => (
                  <tr key={f.code} className="bg-slate-900/70">
                    <td className="px-2 py-1.5 rounded-l-lg">
                      <div className="text-[11px] font-bold text-white truncate max-w-[120px]">{f.label || 'Friend'}</div>
                      <div className="text-[9px] text-slate-500">
                        {f.uses}/{f.maxUses} device(s) · {f.days}d
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <code className="text-[10.5px] font-extrabold text-white tracking-wider">{f.code}</code>
                    </td>
                    <td className="px-2 py-1.5">
                      <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${PLAN_STYLE[f.plan] || PLAN_STYLE.free}`}>
                        {planLabel(f.plan)}
                      </span>
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          f.status === 'active'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : f.status === 'expired'
                              ? 'bg-amber-500/10 border-amber-500/35 text-amber-300'
                              : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                        }`}
                      >
                        {f.status}
                      </span>
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1 text-[10px] text-slate-300">
                        {deviceIcon(f.deviceLabel)}
                        <span className="truncate max-w-[120px]">{f.deviceLabel === '—' ? 'never used' : f.deviceLabel}</span>
                      </div>
                      <div className="text-[9px] text-slate-500">{timeAgo(f.lastActiveAt)}</div>
                    </td>
                    <td className="px-2 py-1.5 rounded-r-lg text-right">
                      <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copyCode(f.code)}
                        title={`Copy ${f.code}`}
                        aria-label={`Copy invite code ${f.code}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-200 hover:text-white"
                      >
                        {copied === f.code ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copied === f.code ? 'Copied' : 'Copy'}
                      </button>
                      {f.status !== 'revoked' ? (
                        <button
                          type="button"
                          onClick={() =>
                            void call('friend-' + f.code, '/api/admin/friends/revoke', { code: f.code }, `${f.code} revoked — ${f.label || 'that friend'} is locked out now.`)
                          }
                          disabled={busy === 'friend-' + f.code}
                          title="Revoke this friend's access immediately"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/50 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          {busy === 'friend-' + f.code ? <Loader2 className="w-3 h-3 animate-spin" /> : <Ban className="w-3 h-3" />}
                          Revoke &amp; Remove
                        </button>
                      ) : (
                        <span className="text-[9.5px] text-slate-500">locked out {timeAgo(f.revokedAt)}</span>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. LIVE OWNER SESSIONS */}
      <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5 text-violet-400" /> Live Owner Sessions
            <span className="rounded-full bg-violet-500/15 border border-violet-500/40 text-violet-200 px-1.5 py-0.5 text-[9px] font-bold">
              Active Owner Sessions: {activeOwnerSessions}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              void call('logout-others', '/api/admin/owner-sessions/logout-others', {}, 'All other owner devices are logged out — only this device keeps access.')
            }
            disabled={busy === 'logout-others' || activeOwnerSessions <= 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/45 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
          >
            {busy === 'logout-others' ? <Loader2 className="w-3 h-3 animate-spin" /> : <LogOut className="w-3 h-3" />}
            Log Out All Other Owner Devices
          </button>
        </div>

        {(!data || data.ownerSessions.length === 0) && (
          <div className="text-[10.5px] text-slate-500 py-2">No owner device sessions recorded yet.</div>
        )}

        {data && data.ownerSessions.length > 0 && (
          <div className="space-y-1.5">
            {data.ownerSessions.map((s) => (
              <div
                key={s.session_id}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/70 border border-slate-800 px-2.5 py-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  {deviceIcon(s.device_label)}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold text-white truncate">{s.device_label}</span>
                      {s.current && (
                        <span className="rounded-full bg-violet-500/20 border border-violet-500/50 text-violet-200 px-1.5 py-0.5 text-[8.5px] font-bold uppercase">
                          This device
                        </span>
                      )}
                    </div>
                    <div className="text-[9.5px] text-slate-500">
                      unlocked {timeAgo(s.unlocked_at)} · last seen {timeAgo(s.last_seen)}
                      {s.ip ? ` · ${s.ip}` : ''}
                    </div>
                  </div>
                </div>
                {s.current ? (
                  <span className="text-[9.5px] text-slate-500 shrink-0">current</span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void call('sess-' + s.session_id, '/api/admin/owner-sessions/revoke', { sessionId: s.session_id }, `${s.device_label} can no longer open the owner console.`)
                    }
                    disabled={busy === 'sess-' + s.session_id}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/50 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50 shrink-0"
                  >
                    {busy === 'sess-' + s.session_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                    Revoke Device
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. REGISTERED PUBLIC & PAID USERS */}
      <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
        <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
          <Crown className="w-3.5 h-3.5 text-amber-400" /> Registered Users (public &amp; paid)
          <span className="rounded-full bg-sky-500/15 border border-sky-500/40 text-sky-300 px-1.5 py-0.5 text-[9px] font-bold">
            {data?.registeredUsers ?? 0} total
          </span>
        </div>

        {(!data || data.users.length === 0) && (
          <div className="text-[10.5px] text-slate-500 py-2">No accounts have signed up yet.</div>
        )}

        {data && data.users.length > 0 && (
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full min-w-[560px] border-separate border-spacing-y-1 text-left">
              <thead>
                <tr className="text-[9px] uppercase tracking-wide text-slate-500">
                  <th className="font-semibold px-2">User</th>
                  <th className="font-semibold px-2">Plan</th>
                  <th className="font-semibold px-2">Joined</th>
                  <th className="font-semibold px-2">Searches</th>
                  <th className="font-semibold px-2 text-right">Access</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className={`bg-slate-900/70 ${u.suspended ? 'opacity-70' : ''}`}>
                    <td className="px-2 py-1.5 rounded-l-lg">
                      <div className="text-[11px] font-bold text-white truncate max-w-[180px]">{u.email}</div>
                      <div className="text-[9px] text-slate-500">
                        {u.name} · {u.provider}
                        {u.suspended && <span className="text-rose-300"> · SUSPENDED</span>}
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${PLAN_STYLE[u.plan] || PLAN_STYLE.free}`}>
                        {planLabel(u.plan)}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-slate-400">
                      {u.joined_at ? new Date(u.joined_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-slate-300 font-semibold">{u.searchesUsed}</td>
                    <td className="px-2 py-1.5 rounded-r-lg text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void call(
                            'user-' + u.id,
                            '/api/admin/users/suspend',
                            { identifier: u.id, suspended: !u.suspended },
                            u.suspended ? `${u.email} restored.` : `${u.email} suspended — dropped to Public Free Mode now.`,
                          )
                        }
                        disabled={busy === 'user-' + u.id}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-extrabold disabled:opacity-50 ${
                          u.suspended
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/25'
                            : 'bg-rose-500/15 border-rose-500/50 text-rose-200 hover:bg-rose-500/25'
                        }`}
                      >
                        {busy === 'user-' + u.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : u.suspended ? (
                          <UserCheck className="w-3 h-3" />
                        ) : (
                          <UserX className="w-3 h-3" />
                        )}
                        {u.suspended ? 'Restore' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] text-slate-500 leading-relaxed flex items-start gap-1.5">
        <ShieldAlert className="w-3 h-3 mt-0.5 shrink-0 text-slate-500" />
        Revocation is enforced server-side on every request — a revoked friend or device falls back to Public Free Mode
        within seconds, with no restart and no cached access.
      </p>
    </div>
  );
};

export default OwnerAccessConsole;
