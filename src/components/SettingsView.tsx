import React, { useState, useEffect } from 'react';
import {
  Settings,
  Key,
  CheckCircle2,
  Globe,
  Save,
  Loader2,
  Database,
  Trash2,
  Zap,
  RefreshCw,
  Shield,
  Lock,
  KeyRound,
  Unlock,
  Users,
  Crown,
  Ticket,
  Copy,
  Plus,
  XCircle,
  Ban,
  ChevronRight,
  Gauge,
  Table2,
  Download,
} from 'lucide-react';
import { AuthUser, MetaResponse } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';
import { OwnerAccessConsole } from './OwnerAccessConsole';
import {
  getOwnerPin,
  setOwnerPin as persistOwnerPin,
  clearOwnerPin,
  getAuthToken,
  getByokKey,
  setByokKey as persistByokKey,
  clearByokKey,
  getOrCreateClientId,
} from '../utils/storage';

interface Props {
  meta: MetaResponse;
  currency: string;
  onCurrencyChange: (c: string) => void;
  onSettingsSaved: () => Promise<void>;
  onOwnerUnlocked?: (pin: string) => void;
  onOwnerLocked?: () => void;
  onOpenVipAccess?: () => void;
  ownerSessionUnlocked?: boolean;
}

export const SettingsView: React.FC<Props> = ({
  meta,
  currency,
  onCurrencyChange,
  onSettingsSaved,
  onOwnerUnlocked,
  onOwnerLocked,
  onOpenVipAccess,
  ownerSessionUnlocked,
}) => {
  // Public preferences
  const [defaultPlatform, setDefaultPlatform] = useState<'amazon' | 'shopify'>(meta.settings.defaultPlatform);
  const [defaultShippingMode, setDefaultShippingMode] = useState(meta.settings.defaultShippingMode);
  const [defaultShopifyPlan, setDefaultShopifyPlan] = useState(meta.settings.defaultShopifyPlan);
  const [isQ4Peak, setIsQ4Peak] = useState(meta.settings.isQ4Peak);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsToast, setPrefsToast] = useState(false);

  // BYOK ("Bring Your Own Key") — stored only in the user's browser localStorage
  const [byokInput, setByokInput] = useState('');
  const [hasByokKey, setHasByokKey] = useState<boolean>(() => Boolean(getByokKey()));
  const [byokToast, setByokToast] = useState<string | null>(null);

  // Admin Console PIN Lock (stored only in sessionStorage for current browser tab)
  const [adminPinInput, setAdminPinInput] = useState('');
  const [verifiedAdminPin, setVerifiedAdminPin] = useState<string>(() => getOwnerPin());
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Admin-only server fields
  const [dailyLiveLimit, setDailyLiveLimit] = useState<number>(meta.settings.dailyLiveLimitPerUser ?? 3);
  const [newAdminPin, setNewAdminPin] = useState('');
  const [lemonSqueezyCheckoutUrl, setLemonSqueezyCheckoutUrl] = useState(
    meta.settings.saas?.lemonSqueezyCheckoutUrl || ''
  );
  const [lemonSqueezyWebhookSecret, setLemonSqueezyWebhookSecret] = useState('');
  const [lemonSqueezyProPlusCheckoutUrl, setLemonSqueezyProPlusCheckoutUrl] = useState(
    meta.settings.saas?.lemonSqueezyProPlusCheckoutUrl || '',
  );
  const [lemonSqueezyEliteCheckoutUrl, setLemonSqueezyEliteCheckoutUrl] = useState(
    meta.settings.saas?.lemonSqueezyEliteCheckoutUrl || '',
  );
  const [supabaseUrl, setSupabaseUrl] = useState(meta.settings.saas?.supabaseUrl || '');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('');
  const [adminUsers, setAdminUsers] = useState<Array<AuthUser & { savedCount?: number }>>([]);
  const [rapidApiKey, setRapidApiKey] = useState('');
  const [scraperApiKey, setScraperApiKey] = useState('');
  const [scraperApiKey2, setScraperApiKey2] = useState('');
  const [scraperApiKey3, setScraperApiKey3] = useState('');
  const [etsyApiKey, setEtsyApiKey] = useState('');
  const [keyHealth, setKeyHealth] = useState<{
    ok: boolean;
    message: string;
    keys: Array<{ label: string; status: number | null; ok: boolean; creditsLeft: number | null; ms: number; note: string }>;
  } | null>(null);
  const [keyHealthLoading, setKeyHealthLoading] = useState(false);
  const [bsrSyncTarget, setBsrSyncTarget] = useState(20);
  const [bsrSync, setBsrSync] = useState<{
    running: boolean;
    total: number;
    done: number;
    saved: number;
    bsrFound: number;
    log: string[];
  } | null>(null);
  const [brightDataApiKey, setBrightDataApiKey] = useState('');
  const [rainforestApiKey, setRainforestApiKey] = useState('');
  const [cjApiKey, setCjApiKey] = useState('');
  const [keepaApiKey, setKeepaApiKey] = useState('');

  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminToast, setAdminToast] = useState<string | null>(null);
  const [testingApi, setTestingApi] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  // Free cards limit control (owner-only) + one-click CSV export
  const [freeCardsLimit, setFreeCardsLimit] = useState<number>(Number(meta?.security?.freeCardsLimit ?? 5));
  const [savingFreeCards, setSavingFreeCards] = useState(false);
  const [freeCardsMsg, setFreeCardsMsg] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // VIP Invite Codes (owner-only): friend / trial access without sharing the master password
  const [inviteLabel, setInviteLabel] = useState('');
  const [inviteDays, setInviteDays] = useState(30);
  const [inviteMaxUses, setInviteMaxUses] = useState(1);
  /** Which plan the invite code grants: FRIEND (free product+calc), PRO ($19), PRO PLUS ($39). */
  const [invitePlan, setInvitePlan] = useState<'friend' | 'pro' | 'pro_plus' | 'elite'>('friend');
  const [inviteCodes, setInviteCodes] = useState<
    Array<{ code: string; label: string; days: number; maxUses: number; uses: number; revoked: boolean; createdAt: number; expiresAt: number; status: string }>
  >([]);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  /** Bumped after any invite create/revoke so the live access console refreshes instantly. */
  const [consoleRefresh, setConsoleRefresh] = useState(0);

  const isAdminUnlocked = Boolean(verifiedAdminPin) || Boolean(ownerSessionUnlocked);

  const adminHeaders = (): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json', 'x-client-id': getOrCreateClientId() };
    const pin = verifiedAdminPin || getOwnerPin();
    if (pin) h['x-admin-pin'] = pin;
    return h;
  };

  const loadInviteCodes = async () => {
    setInviteLoading(true);
    try {
      const res = await fetch('/api/admin/invite-codes', {
        headers: adminHeaders(),
        credentials: 'same-origin',
      });
      if (res.ok) {
        const d = await res.json();
        setInviteCodes(Array.isArray(d.codes) ? d.codes : []);
      }
    } catch {
      // ignore
    }
    setInviteLoading(false);
  };

  const handleCreateInvite = async () => {
    if (inviteBusy) return;
    setInviteBusy(true);
    setInviteMsg(null);
    try {
      const res = await fetch('/api/admin/invite-codes', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify({ label: inviteLabel, days: inviteDays, maxUses: inviteMaxUses, plan: invitePlan }),
      });
      const d = await res.json().catch(() => ({}) as any);
      if (res.ok && d.code?.code) {
        setInviteMsg(
          `Created ${d.code.code} (${
            d.code.plan === 'elite'
              ? 'Pro Plus Elite $59'
              : d.code.plan === 'pro_plus'
                ? 'Pro Plus $39'
                : d.code.plan === 'pro'
                  ? 'Pro $19'
                  : 'Friend VIP'
          }) — copy it and send it over.`,
        );
        setInviteLabel('');
        await loadInviteCodes();
        setConsoleRefresh((n) => n + 1);
      } else {
        setInviteMsg(d?.error || 'Could not create the code. Is the Owner console unlocked?');
      }
    } catch {
      setInviteMsg('Network error — please try again.');
    }
    setInviteBusy(false);
  };

  const handleRevokeInvite = async (code: string) => {
    try {
      const res = await fetch('/api/admin/invite-codes/revoke', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        setInviteMsg(`${code} revoked — any friend using it is locked out immediately.`);
        await loadInviteCodes();
        setConsoleRefresh((n) => n + 1);
      }
    } catch {
      // ignore
    }
  };

  const handleSaveFreeCardsLimit = async () => {
    setSavingFreeCards(true);
    setFreeCardsMsg(null);
    try {
      const res = await fetch('/api/admin/free-cards-limit', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify({ limit: freeCardsLimit }),
      });
      const d = await res.json().catch(() => ({}) as any);
      if (res.ok && d.updated) {
        setFreeCardsMsg(`Saved — public visitors now see ${d.freeCardsLimit} free cards per platform.`);
        await onSettingsSaved();
      } else {
        setFreeCardsMsg(d?.error || 'Could not save the limit.');
      }
    } catch {
      setFreeCardsMsg('Network error — please try again.');
    }
    setSavingFreeCards(false);
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await fetch('/api/catalog?platform=all&includeLive=true', {
        headers: adminHeaders(),
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      const items = Array.isArray(data?.items) ? data.items : [];
      if (!items.length) {
        setFreeCardsMsg('Nothing to export yet — catalogue is still loading.');
        setExportingCsv(false);
        return;
      }
      const header = [
        'ID', 'Platform', 'Title', 'Brand', 'ASIN', 'Category',
        'Selling Price', 'Supplier Cost', 'Net Profit', 'Margin %', 'ROI %',
        'Monthly Sales', 'Winning Score', 'Risk Level', 'Saved At',
      ];
      const esc = (v: unknown) => {
        const str = v == null ? '' : String(v);
        return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      };
      const rows = items.map((p: any) => {
        const price = p.financials?.inputs?.sellingPrice?.value ?? '';
        const cost = p.financials?.inputs?.supplierCost?.value ?? '';
        const profit = p.financials?.active?.netProfit?.value ?? '';
        const margin =
          typeof price === 'number' && price > 0 && typeof profit === 'number' ? ((profit / price) * 100).toFixed(1) : '';
        return [
          p.id, p.platform, p.title, p.brand, p.asin, p.financials?.categoryLabel || p.category,
          price, cost, profit, margin, p.financials?.active?.roiPct?.value ?? '',
          p.bsrDemand?.monthlyUnits?.value ?? '', p.winning?.winningScore ?? '',
          p.authenticity?.level ?? '', new Date().toISOString(),
        ].map(esc).join(',');
      });
      const csv = [header.join(','), ...rows].join('\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mkecomresearchpro-products-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setFreeCardsMsg(`Exported ${items.length} products to CSV.`);
    } catch {
      setFreeCardsMsg('CSV export failed — please try again.');
    }
    setExportingCsv(false);
  };

  const handleDeleteInvite = async (code: string) => {
    try {
      const res = await fetch('/api/admin/invite-codes/delete', {
        method: 'POST',
        headers: adminHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        setInviteMsg(`${code} deleted permanently.`);
        await loadInviteCodes();
      }
    } catch {
      // ignore
    }
  };

  const handleCopyInvite = async (code: string) => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(code);
      ok = true;
    } catch {
      // Fallback for non-HTTPS / sandboxed contexts where the Clipboard API is blocked
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1600);
    }
  };

  const loadAdminUsers = async (pin: string) => {
    if (!pin) return;
    try {
      const res = await fetch('/api/admin/users', { headers: { 'x-admin-pin': pin } });
      if (res.ok) {
        const d = await res.json();
        setAdminUsers(d.users || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (verifiedAdminPin) {
      loadAdminUsers(verifiedAdminPin);
    }
  }, [verifiedAdminPin]);

  useEffect(() => {
    if (isAdminUnlocked) void loadInviteCodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminUnlocked]);

  const handleToggleUserPlan = async (u: AuthUser) => {
    if (!verifiedAdminPin) return;
    const nextPlan = u.plan === 'pro' ? 'free' : 'pro';
    const res = await fetch('/api/admin/users/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': verifiedAdminPin },
      body: JSON.stringify({ identifier: u.id, plan: nextPlan }),
    });
    if (res.ok) {
      await loadAdminUsers(verifiedAdminPin);
      window.dispatchEvent(new Event('auth-updated'));
    }
  };

  const getByokHeaders = (): Record<string, string> => {
    try {
      const k = localStorage.getItem('ecomresearch_byok_scraperapi_key');
      return k ? { 'x-user-scraperapi-key': k } : {};
    } catch {
      return {};
    }
  };

  const getAdminHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = verifiedAdminPin ? { 'x-admin-pin': verifiedAdminPin } : {};
    const byokKey = getByokKey();
    if (byokKey) headers['x-user-scraperapi-key'] = byokKey;
    return headers;
  };

  /** OWNER BATCH SYNC — auto-fetch REAL Amazon /dp BSRs for N products in one click.
   *  Reads the catalogue, targets Amazon products with NO real BSR, enriches them 6 at a
   *  time in parallel, saves every real BSR permanently and reports the honest outcome. */
  const runBatchBsrSync = async () => {
    if (bsrSync?.running) return;
    setBsrSync({ running: true, total: 0, done: 0, saved: 0, bsrFound: 0, log: [] });
    const push = (line: string) =>
      setBsrSync((cur) => (cur ? { ...cur, log: [...cur.log.slice(-6), line] } : cur));
    try {
      const catRes = await fetch('/api/catalog?platform=amazon&includeLive=false', { headers: getAdminHeaders() });
      const cat = await catRes.json();
      const all = Array.isArray(cat.items) ? cat.items : [];
      const missing = all
        .filter((p: any) => p.asin && (p.bsrDemand?.bsr?.value ?? p.bsr) == null)
        .map((p: any) => p.asin);
      const queue = missing.slice(0, bsrSyncTarget);
      if (queue.length === 0) {
        setBsrSync({ running: false, total: 0, done: 0, saved: 0, bsrFound: 0, log: ['Every Amazon product already has a real BSR. Nothing to sync.'] });
        return;
      }
      setBsrSync({ running: true, total: queue.length, done: 0, saved: 0, bsrFound: 0, log: [`Queued ${queue.length} ASINs missing a real BSR…`] });

      const CHUNK = 6;
      for (let i = 0; i < queue.length; i += CHUNK) {
        const chunk = queue.slice(i, i + CHUNK);
        try {
          const r = await fetch('/api/amazon/enrich-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
            body: JSON.stringify({ asins: chunk, limit: CHUNK }),
          });
          const data = await r.json();
          const bsrRows = (data.results || []).filter((x: any) => x.bsr != null);
          setBsrSync((cur) =>
            cur
              ? {
                  ...cur,
                  done: i + chunk.length,
                  saved: cur.saved + (data.enrichedCount || 0),
                  bsrFound: cur.bsrFound + bsrRows.length,
                  log: [
                    ...cur.log.slice(-6),
                    `Chunk ${Math.ceil((i + chunk.length) / CHUNK)}: ${bsrRows.length}/${chunk.length} real BSRs${
                      bsrRows.length ? ` (e.g. #${Number(bsrRows[0].bsr).toLocaleString()} · ${bsrRows[0].asin})` : ''
                    }`,
                  ],
                }
              : cur
          );
        } catch {
          setBsrSync((cur) => (cur ? { ...cur, done: i + chunk.length, log: [...cur.log.slice(-6), 'Chunk failed — network error'] } : cur));
        }
      }
      push('Sync finished — every fetched BSR was saved permanently to the database.');
      setBsrSync((cur) => (cur ? { ...cur, running: false } : cur));
      await onSettingsSaved();
    } catch {
      setBsrSync({ running: false, total: 0, done: 0, saved: 0, bsrFound: 0, log: ['Sync failed — could not read the catalogue.'] });
    }
  };

  // Save public calculation preferences (no Admin PIN required)
  const handleSavePublicPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsToast(false);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultPlatform,
          defaultShippingMode,
          defaultShopifyPlan,
          defaultCurrency: currency,
          isQ4Peak,
        }),
      });
      if (res.ok) {
        await onSettingsSaved();
        setPrefsToast(true);
        setTimeout(() => setPrefsToast(false), 3000);
      }
    } finally {
      setSavingPrefs(false);
    }
  };

  // BYOK handlers
  const handleSaveByokKey = () => {
    const trimmed = byokInput.trim();
    if (!trimmed) return;
    persistByokKey(trimmed);
    setHasByokKey(true);
    setByokInput('');
    setByokToast('Personal BYOK key active — you now have unlimited live Amazon searches!');
    setTimeout(() => setByokToast(null), 4000);
    window.dispatchEvent(new Event('byok-updated'));
  };

  const handleClearByokKey = () => {
    clearByokKey();
    setHasByokKey(false);
    setByokInput('');
    setByokToast('Personal BYOK key removed.');
    setTimeout(() => setByokToast(null), 3000);
    window.dispatchEvent(new Event('byok-updated'));
  };

  // Admin Console unlock / lock
  const handleUnlockAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const pin = adminPinInput.trim();
    if (!pin) return;
    setVerifyingPin(true);
    setPinError(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/verify-pin', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': getOrCreateClientId(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setPinError(data.error || 'Incorrect Owner PIN.');
        return;
      }
      setVerifiedAdminPin(pin);
      setAdminPinInput('');
      persistOwnerPin(pin);
      onOwnerUnlocked?.(pin);
      window.dispatchEvent(new CustomEvent('admin-updated', { detail: { unlocked: true, pin } }));
      onSettingsSaved();
    } catch {
      setPinError('Network error verifying PIN.');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleLockAdmin = () => {
    setVerifiedAdminPin('');
    clearOwnerPin();
    fetch('/api/admin/lock', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'x-client-id': getOrCreateClientId() },
    }).catch(() => {});
    onOwnerLocked?.();
    window.dispatchEvent(new CustomEvent('admin-updated', { detail: { unlocked: false } }));
  };

  // Save Admin Settings (Server API Keys, Daily Limit, New Admin PIN)
  const handleSaveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAdmin(true);
    setAdminToast(null);
    setTestResult(null);
    try {
      const apiKeysPayload: Record<string, string> = {
        ...(rapidApiKey ? { rapidApiKey } : {}),
        ...(scraperApiKey ? { scraperApiKey } : {}),
        ...(scraperApiKey2 ? { scraperApiKey2 } : {}),
        ...(scraperApiKey3 ? { scraperApiKey3 } : {}),
        ...(etsyApiKey ? { etsyApiKey } : {}),
        ...(brightDataApiKey ? { brightDataApiKey } : {}),
        ...(rainforestApiKey ? { rainforestApiKey } : {}),
        ...(cjApiKey ? { cjApiKey } : {}),
        ...(keepaApiKey ? { keepaApiKey } : {}),
      };
      const saasPayload: Record<string, string> = {
        lemonSqueezyCheckoutUrl,
        lemonSqueezyProPlusCheckoutUrl,
        lemonSqueezyEliteCheckoutUrl,
        supabaseUrl,
        ...(lemonSqueezyWebhookSecret ? { lemonSqueezyWebhookSecret } : {}),
        ...(supabaseAnonKey ? { supabaseAnonKey } : {}),
      };
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
        body: JSON.stringify({
          dailyLiveLimitPerUser: dailyLiveLimit,
          saas: saasPayload,
          ...(newAdminPin.trim().length >= 4 ? { newAdminPin: newAdminPin.trim() } : {}),
          ...(Object.keys(apiKeysPayload).length > 0 ? { apiKeys: apiKeysPayload } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, msg: data.error || 'Failed to save admin settings.' });
        return;
      }
      if (newAdminPin.trim().length >= 4) {
        const updatedPin = newAdminPin.trim();
        setVerifiedAdminPin(updatedPin);
        try {
          localStorage.setItem('ecomresearch_owner_pin', updatedPin);
          sessionStorage.setItem('ecomresearch_admin_pin', updatedPin);
        } catch {
          // ignore
        }
      }
      setRapidApiKey('');
      setScraperApiKey('');
      setScraperApiKey2('');
      setScraperApiKey3('');
      setBrightDataApiKey('');
      setRainforestApiKey('');
      setCjApiKey('');
      setKeepaApiKey('');
      setLemonSqueezyWebhookSecret('');
      setSupabaseAnonKey('');
      setNewAdminPin('');
      await onSettingsSaved();
      setAdminToast('Admin settings & API pool saved securely!');
      setTimeout(() => setAdminToast(null), 3500);
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const res = await fetch('/api/cache/asin', {
        method: 'DELETE',
        headers: { ...getAdminHeaders() },
      });
      if (res.ok) {
        await onSettingsSaved();
        setTestResult({ ok: true, msg: '24-hour ASIN & Search cache cleared.' });
      }
    } finally {
      setClearingCache(false);
    }
  };

  const handleTestLiveApi = async () => {
    setTestingApi(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/amazon/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getByokHeaders(), ...getAdminHeaders() },
        body: JSON.stringify({ query: 'kitchen gadgets' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, msg: data.error || 'API test failed' });
      } else {
        await onSettingsSaved();
        setTestResult({
          ok: true,
          msg: data.failoverNote
            ? data.failoverNote
            : `LIVE Connected (${data.provider})! Pulled ${data.count} real Amazon US products${
                data.cached ? ' (from 24h cache — 0 credits)' : ' (cached 24h)'
              }.`,
        });
      }
    } catch {
      setTestResult({ ok: false, msg: 'Network error testing API connection.' });
    } finally {
      setTestingApi(false);
    }
  };

  const handleAdminSyncAllCategories = async () => {
    setSyncingAll(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/amazon/sync-categories', {
        method: 'POST',
        headers: { ...getByokHeaders(), ...getAdminHeaders() },
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, msg: data.error || 'Failed to sync Amazon categories.' });
      } else {
        await onSettingsSaved();
        setTestResult({
          ok: true,
          msg: `Admin Sync Complete! Synced ${data.categoriesSynced} LIVE Amazon categories (+${data.totalPulled} real products, 24h cached).`,
        });
      }
    } catch {
      setTestResult({ ok: false, msg: 'Network error syncing Amazon categories.' });
    } finally {
      setSyncingAll(false);
    }
  };

  const cache = meta.cacheStats || { cachedAsinsCount: 0, cachedAsins: [], hits: 0, savedCredits: 0, ttlHours: 24 };
  const quota = meta.dailyQuota;

  return (
    <div className="space-y-4 pb-8 max-w-3xl">
      {/* 1. Public Currency & Live FX Rates */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-bold text-white">Display Currency &amp; Live Exchange Rates</h3>
          </div>
          <ProvenanceBadge status={meta.fx.status} source={meta.fx.source} />
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
          {Object.entries(meta.fx.rates).map(([code, rate]) => (
            <button
              key={code}
              type="button"
              onClick={() => onCurrencyChange(code)}
              className={`rounded-xl p-2 border text-left transition-all ${
                currency === code
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="font-bold">{code}</div>
              <div className="text-[11px] font-mono text-slate-400">{rate}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Public User Calculation Preferences */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">FBA &amp; Shopify Calculation Defaults</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Default Marketplace</label>
            <select
              value={defaultPlatform}
              onChange={(e) => setDefaultPlatform(e.target.value as 'amazon' | 'shopify')}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white"
            >
              <option value="amazon">Amazon FBA</option>
              <option value="shopify">Shopify DTC</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Default Inbound Shipping</label>
            <select
              value={defaultShippingMode}
              onChange={(e) => setDefaultShippingMode(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white"
            >
              {meta.shippingModes.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Shopify Plan Tier</label>
            <select
              value={defaultShopifyPlan}
              onChange={(e) => setDefaultShopifyPlan(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white"
            >
              {meta.shopifyPlans.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} ({p.ratePct}% + ${p.fixed.toFixed(2)})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 pt-5">
            <input
              id="q4-peak"
              type="checkbox"
              checked={isQ4Peak}
              onChange={(e) => setIsQ4Peak(e.target.checked)}
              className="rounded bg-slate-950 border-slate-700 text-emerald-500"
            />
            <label htmlFor="q4-peak" className="text-slate-300">
              Use Q4 Peak FBA Storage Rate ($2.40/cu ft Oct–Dec)
            </label>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button" onClick={(e) => handleSavePublicPrefs(e as any)}
            disabled={savingPrefs}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
          >
            {savingPrefs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Preferences
          </button>
          {prefsToast && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> Preferences saved!
            </span>
          )}
        </div>
      </div>

      {/* 3. Public BYOK ("Bring Your Own Key") — Unlock Unlimited Live Amazon Searches */}
      <div className="rounded-2xl border border-purple-500/30 bg-slate-900/90 p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-bold text-white">Bring Your Own ScraperAPI Key (Unlimited Live Search)</h3>
          </div>
          {hasByokKey ? (
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              ● Unlimited Personal Key Active
            </span>
          ) : quota ? (
            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-950 text-slate-300 border border-slate-700">
              Free Plan: {quota.remaining}/{quota.limit} Live Searches Left Today
            </span>
          ) : null}
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Free visitors get access to our <strong className="text-white">first 5 curated products</strong>. Upgrade to Pro for unlimited live Amazon searches, or paste your own free ScraperAPI key below.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={byokInput}
            onChange={(e) => setByokInput(e.target.value)}
            placeholder={hasByokKey ? '•••••••••••••••• (enter new key to replace)' : 'Paste your personal ScraperAPI key...'}
            className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSaveByokKey}
              disabled={!byokInput.trim()}
              className="px-3.5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold transition-colors"
            >
              Activate Key
            </button>
            {hasByokKey && (
              <button
                type="button"
                onClick={handleClearByokKey}
                className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-rose-300 text-xs font-semibold"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        {byokToast && <div className="text-[11px] text-emerald-300 font-semibold">{byokToast}</div>}
      </div>

      {/* 4. PIN-LOCKED ADMIN CONSOLE (Owner Only — Protects Server API Pool, Cache & Bulk Sync) */}
      <div className="rounded-2xl border border-amber-500/30 bg-slate-900/90 p-4 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {isAdminUnlocked ? (
              <Unlock className="w-4 h-4 text-emerald-400" />
            ) : (
              <Lock className="w-4 h-4 text-amber-400" />
            )}
            <div>
              <h3 className="text-sm font-bold text-white">Owner Admin Console</h3>
              <p className="text-[11px] text-slate-400">
                Server API Key Rotation (#1/#2/#3), Daily User Limits, Cache Control &amp; Bulk Category Sync.
              </p>
              <button
                type="button"
                onClick={() => onOpenVipAccess?.()}
                className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-amber-300 transition-colors"
                title="Ctrl + Shift + O"
              >
                <KeyRound className="w-3 h-3" />
                Owner / VIP Access
                <span className="text-slate-600">(Ctrl+Shift+O)</span>
              </button>
            </div>
          </div>

          {isAdminUnlocked && (
            <button
              type="button"
              onClick={handleLockAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-amber-300"
            >
              <Lock className="w-3 h-3" /> Lock Admin
            </button>
          )}
        </div>

        {!isAdminUnlocked ? (
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                autoComplete="off"
                value={adminPinInput}
                onChange={(e) => setAdminPinInput(e.target.value)}
                placeholder="Enter secret Owner PIN..."
                className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button" onClick={(e) => handleUnlockAdmin(e as any)}
                disabled={verifyingPin || !adminPinInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-extrabold transition-colors"
              >
                {verifyingPin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlock className="w-3.5 h-3.5" />}
                Unlock Admin Console
              </button>
            </div>
            {pinError && <div className="text-xs text-rose-400 font-medium">{pinError}</div>}
            <p className="text-[11px] text-slate-500">
              Public visitors cannot view, edit, or drain your server API keys while locked. Only the App Owner can unlock this console.
            </p>
          </div>
        ) : (
          <div className="space-y-4 pt-2 border-t border-slate-800">
            {/* Public Protection: Daily Live Limit + Change Admin PIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-1.5">
                <label className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  Daily Free Live Searches / Public User
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={dailyLiveLimit}
                  onChange={(e) => setDailyLiveLimit(Math.max(1, Number(e.target.value) || 3))}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white focus:outline-none focus:border-sky-500"
                />
                <p className="text-[10px] text-slate-500">
                  After this limit, public visitors seamlessly search the 200+ Local DB (0 credits) or enter their own BYOK key.
                </p>
              </div>

              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-1.5">
                <label className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  Change Admin PIN (4+ chars)
                </label>
                <input
                  type="password"
                  value={newAdminPin}
                  onChange={(e) => setNewAdminPin(e.target.value)}
                  placeholder="Leave blank to keep current PIN..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-slate-500">
                  Custom Owner PIN is active. Enter a new PIN above anytime to update it.
                </p>
              </div>
            </div>

            {/* SaaS Billing (Lemon Squeezy) & Google OAuth (Supabase) Config */}
            <div className="rounded-xl bg-slate-950/60 border border-amber-500/25 p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  SaaS Billing (Lemon Squeezy $19 / $39 / $59) &amp; Google Auth (Supabase)
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  Webhook: POST /api/webhooks/lemonsqueezy
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Lemon Squeezy Checkout URL</label>
                  <input
                    type="url"
                    value={lemonSqueezyCheckoutUrl}
                    onChange={(e) => setLemonSqueezyCheckoutUrl(e.target.value)}
                    placeholder="https://yourstore.lemonsqueezy.com/checkout/buy/..."
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Pro Plus $39 Checkout URL</label>
                  <input
                    type="url"
                    value={lemonSqueezyProPlusCheckoutUrl}
                    onChange={(e) => setLemonSqueezyProPlusCheckoutUrl(e.target.value)}
                    placeholder="Optional — falls back to the Pro checkout"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Pro Plus Elite $59 Checkout URL</label>
                  <input
                    type="url"
                    value={lemonSqueezyEliteCheckoutUrl}
                    onChange={(e) => setLemonSqueezyEliteCheckoutUrl(e.target.value)}
                    placeholder="Optional — falls back to Pro Plus"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-slate-300">Lemon Squeezy Webhook Secret</label>
                    {meta.settings.saas?.hasLemonSqueezyWebhook && (
                      <span className="text-[10px] font-bold text-emerald-400">Configured</span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={lemonSqueezyWebhookSecret}
                    onChange={(e) => setLemonSqueezyWebhookSecret(e.target.value)}
                    placeholder={meta.settings.saas?.hasLemonSqueezyWebhook ? '••••••••••••' : 'Signing secret for auto Pro upgrade...'}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">Supabase Project URL (Google Auth)</label>
                  <input
                    type="url"
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                    placeholder="https://xxxx.supabase.co"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-slate-300">Supabase Anon Key</label>
                    {meta.settings.saas?.hasGoogleAuth && (
                      <span className="text-[10px] font-bold text-emerald-400">Google Auth Ready</span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={supabaseAnonKey}
                    onChange={(e) => setSupabaseAnonKey(e.target.value)}
                    placeholder={meta.settings.saas?.hasGoogleAuth ? '••••••••••••' : 'Paste Supabase anon public key...'}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white placeholder-slate-500"
                  />
                </div>
              </div>

              {/* Registered SaaS Users List (1-click Free <-> Pro toggle for owner) */}
              {adminUsers.length > 0 && (
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Registered SaaS Accounts ({adminUsers.length})
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {adminUsers.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {u.name} <span className="text-slate-400 font-normal">({u.email})</span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {u.savedCount ?? 0} saved · joined {u.createdAt?.slice(0, 10)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleUserPlan(u)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border shrink-0 transition-colors ${
                            u.plan === 'pro'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-rose-500/15 hover:text-rose-300'
                              : 'bg-slate-950 text-amber-300 border-amber-500/35 hover:bg-emerald-500 hover:text-slate-950'
                          }`}
                        >
                          {u.plan === 'pro' ? '● PRO (Switch Free)' : 'FREE (Upgrade Pro)'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 24-Hour Smart Cache Dashboard */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-bold text-white">24-Hour Smart Database Cache</h4>
                </div>
                <button
                  type="button"
                  onClick={handleClearCache}
                  disabled={clearingCache}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-[11px] font-semibold text-slate-300"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Cache
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">Cached ASINs</div>
                  <div className="text-sm font-extrabold text-white">{cache.cachedAsinsCount}</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">API Credits Saved</div>
                  <div className="text-sm font-extrabold text-emerald-400">{cache.savedCredits}</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">Cache TTL</div>
                  <div className="text-sm font-extrabold text-sky-300">{cache.ttlHours}h</div>
                </div>
              </div>
            </div>

            {/* 4-Step Zero-Downtime Failover Chain */}
            <div className="rounded-xl border border-sky-500/25 bg-sky-950/15 p-3 space-y-2">
              <div className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                4-Step Automatic Failover Chain (Zero Downtime)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="font-bold text-emerald-300">1. 24h DB Cache</div>
                  <div className="text-slate-400">0 credits</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="font-bold text-sky-300">2. ScraperAPI Pool</div>
                  <div className="text-slate-400">BYOK → #1 → #2 → #3</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="font-bold text-amber-300">3. RapidAPI / BD</div>
                  <div className="text-slate-400">Auto backup</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2">
                  <div className="font-bold text-purple-300">4. Local DB</div>
                  <div className="text-slate-400">200+ saved (0 cr)</div>
                </div>
              </div>
            </div>

            {/* ScraperAPI 3-Key Auto-Rotation Pool */}
            <div className="rounded-xl bg-slate-950/50 border border-sky-500/25 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-slate-200 font-semibold flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-sky-400" />
                  Amazon ScraperAPI — 3-Key Auto-Rotation Pool
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-emerald-400">
                    {meta.settings.apiKeys.scraperKeyCount ?? (meta.settings.apiKeys.hasScraperApi ? 1 : 0)}/3 Keys Active
                  </span>
                  <button
                    type="button"
                    disabled={keyHealthLoading}
                    onClick={async () => {
                      setKeyHealthLoading(true);
                      try {
                        const r = await fetch('/api/diagnostics/scraper-key', { headers: getAdminHeaders() });
                        setKeyHealth(await r.json());
                      } catch {
                        setKeyHealth({ ok: false, message: 'Could not reach the diagnostics endpoint.', keys: [] });
                      } finally {
                        setKeyHealthLoading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-1 text-[10px] font-extrabold text-sky-300 transition-colors disabled:opacity-60"
                    title="Ping ScraperAPI and show real credits / status for every key"
                  >
                    {keyHealthLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                    {keyHealthLoading ? 'Testing…' : 'Test live key'}
                  </button>
                </div>
              </div>

              {keyHealth && (
                <div
                  className={`rounded-lg border px-2.5 py-2 text-[10.5px] ${
                    keyHealth.ok
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <div className="font-bold">{keyHealth.message}</div>
                  {keyHealth.keys?.map((k, i) => (
                    <div key={i} className="mt-1 text-slate-300">
                      <span className="font-semibold">{k.label}</span> · HTTP {k.status ?? '—'} ·{' '}
                      {k.creditsLeft !== null ? `${k.creditsLeft} credits left · ` : ''}
                      {k.ms}ms — {k.note}
                    </div>
                  ))}
                </div>
              )}

              {/* OWNER BATCH SYNC — real Amazon BSRs for 20–50 products in one click */}
              <div className="rounded-xl bg-slate-950/70 border border-emerald-500/30 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-slate-100 font-bold text-[11.5px] flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    Sync Real BSRs (Batch)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={bsrSyncTarget}
                      onChange={(e) => setBsrSyncTarget(Number(e.target.value))}
                      disabled={bsrSync?.running}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-1.5 py-1 text-[10.5px] font-bold text-slate-200 focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                      title="How many Amazon products to sync in this run"
                    >
                      {[20, 30, 40, 50].map((n) => (
                        <option key={n} value={n}>
                          {n} products
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={bsrSync?.running}
                      onClick={runBatchBsrSync}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950 transition-colors disabled:opacity-60"
                      title="Fetches /dp/{asin} for every Amazon product missing a real BSR and saves it permanently"
                    >
                      {bsrSync?.running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      {bsrSync?.running ? 'Syncing…' : 'Sync Real BSRs'}
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Auto-fetches the real Amazon <code className="text-emerald-300">/dp/&lt;asin&gt;</code> page for Amazon products
                  that have no verified BSR yet — real rank, seller, FBA &amp; ratings, saved permanently. Nothing is guessed.
                </p>

                {bsrSync && (
                  <div className="rounded-lg border border-slate-700 bg-slate-900/80 p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className={bsrSync.running ? 'text-sky-300' : 'text-emerald-300'}>
                        {bsrSync.running ? 'Syncing live Amazon pages…' : 'Sync complete'}
                      </span>
                      <span className="text-slate-300 tabular-nums">
                        {bsrSync.done}/{bsrSync.total || 0} · real BSRs {bsrSync.bsrFound} · saved {bsrSync.saved}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${bsrSync.total ? Math.min(100, (bsrSync.done / bsrSync.total) * 100) : 0}%` }}
                      />
                    </div>
                    {bsrSync.log.slice(-3).map((line, i) => (
                      <div key={i} className="text-[9.5px] text-slate-400 leading-snug truncate" title={line}>
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Key #1 (Primary)</span>
                    {meta.settings.apiKeys.hasScraperApi && <span className="text-[10px] font-bold text-emerald-400">● Connected</span>}
                  </div>
                  <input
                    type="password"
                    value={scraperApiKey}
                    onChange={(e) => setScraperApiKey(e.target.value)}
                    placeholder={meta.settings.apiKeys.hasScraperApi ? '•••••••••••••••• (enter new key to replace)' : 'Paste primary ScraperAPI key...'}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Key #2 (Auto-Backup)</span>
                    {meta.settings.apiKeys.hasScraperApi2 && <span className="text-[10px] font-bold text-emerald-400">● Backup Ready</span>}
                  </div>
                  <input
                    type="password"
                    value={scraperApiKey2}
                    onChange={(e) => setScraperApiKey2(e.target.value)}
                    placeholder={meta.settings.apiKeys.hasScraperApi2 ? '•••••••••••••••• (enter new key to replace)' : 'Optional 2nd free ScraperAPI key...'}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">Key #3 (Auto-Backup)</span>
                    {meta.settings.apiKeys.hasScraperApi3 && <span className="text-[10px] font-bold text-emerald-400">● Backup Ready</span>}
                  </div>
                  <input
                    type="password"
                    value={scraperApiKey3}
                    onChange={(e) => setScraperApiKey3(e.target.value)}
                    placeholder={meta.settings.apiKeys.hasScraperApi3 ? '•••••••••••••••• (enter new key to replace)' : 'Optional 3rd free ScraperAPI key...'}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            </div>

            {/* Secondary Backup APIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300 font-medium">RapidAPI (Auto-Fallback)</label>
                  {meta.settings.apiKeys.hasRapidApi && <span className="text-[10px] font-bold text-emerald-400">Connected</span>}
                </div>
                <input
                  type="password"
                  value={rapidApiKey}
                  onChange={(e) => setRapidApiKey(e.target.value)}
                  placeholder={meta.settings.apiKeys.hasRapidApi ? '••••••••••••' : 'Paste x-rapidapi-key...'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300 font-medium">Bright Data Token</label>
                  {meta.settings.apiKeys.hasBrightData && <span className="text-[10px] font-bold text-emerald-400">Connected</span>}
                </div>
                <input
                  type="password"
                  value={brightDataApiKey}
                  onChange={(e) => setBrightDataApiKey(e.target.value)}
                  placeholder={meta.settings.apiKeys.hasBrightData ? '••••••••••••' : 'Paste Bright Data token...'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300 font-medium">Etsy Open API v3 Key</label>
                  {meta.settings.apiKeys.hasEtsyApi && <span className="text-[10px] font-bold text-emerald-400">Connected</span>}
                </div>
                <input
                  type="password"
                  value={etsyApiKey}
                  onChange={(e) => setEtsyApiKey(e.target.value)}
                  data-etsy-key-input="true"
                  placeholder={meta.settings.apiKeys.hasEtsyApi ? '••••••••••••' : 'etsy_keystring… (optional — live Etsy fallback works without it)'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Powers <span className="text-emerald-400 font-semibold">Verified Etsy API</span> data. Without it the
                  Etsy module uses the live marketplace fallback (ScraperAPI) — never fake listings.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300 font-medium">CJ Dropshipping Token</label>
                  {meta.settings.apiKeys.hasCj && <span className="text-[10px] font-bold text-emerald-400">Connected</span>}
                </div>
                <input
                  type="password"
                  value={cjApiKey}
                  onChange={(e) => setCjApiKey(e.target.value)}
                  placeholder={meta.settings.apiKeys.hasCj ? '••••••••••••' : 'Paste CJ token...'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300 font-medium">Keepa API Key</label>
                  {meta.settings.apiKeys.hasKeepa && <span className="text-[10px] font-bold text-emerald-400">Connected</span>}
                </div>
                <input
                  type="password"
                  value={keepaApiKey}
                  onChange={(e) => setKeepaApiKey(e.target.value)}
                  placeholder={meta.settings.apiKeys.hasKeepa ? '••••••••••••' : 'Paste Keepa key...'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500"
                />
              </div>
            </div>

            {/* Admin Actions Row */}
            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              <button
                type="button" onClick={(e) => handleSaveAdminSettings(e as any)}
                disabled={savingAdmin}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition-colors"
              >
                {savingAdmin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Admin Settings
              </button>

              <button
                type="button"
                onClick={handleTestLiveApi}
                disabled={testingApi || syncingAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 text-xs font-bold transition-colors"
              >
                {testingApi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                {testingApi ? 'Testing...' : 'Test Live API'}
              </button>

              <button
                type="button"
                onClick={handleAdminSyncAllCategories}
                disabled={syncingAll || testingApi}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-orange-500/40 text-orange-300 text-xs font-bold transition-colors"
              >
                {syncingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {syncingAll ? 'Syncing...' : 'Sync All Categories Live (+120)'}
              </button>
            </div>

            {adminToast && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> {adminToast}
              </div>
            )}

            {testResult && (
              <div
                className={`rounded-xl border p-3 text-xs font-medium ${
                  testResult.ok
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                }`}
              >
                {testResult.msg}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. VIP INVITE CODES (Owner only — friend / trial access, revocable, stored in Supabase) */}
      {isAdminUnlocked && (
        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
                <Ticket className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">VIP Invite Codes</h3>
                <p className="text-[11px] text-slate-400">
                  Give friends, clients or trial users full Pro access — without sharing your master owner password.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadInviteCodes()}
              disabled={inviteLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[10px] font-semibold text-slate-300 hover:text-white"
            >
              <RefreshCw className={`w-3 h-3 ${inviteLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          {/* Plan the code grants */}
          <div className="text-xs">
            <label className="block text-[10px] font-semibold text-slate-400 mb-1">Invite type (what the code unlocks)</label>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {([
                { key: 'friend', title: 'FRIEND', sub: 'Free products + calculator · no settings, no CSV', tone: 'emerald' },
                { key: 'pro', title: 'PRO · $19', sub: 'All 350+ products · manual calculator · 30 searches', tone: 'sky' },
                { key: 'pro_plus', title: 'PRO PLUS · $39', sub: 'Automatic profit · CSV · unlimited everything', tone: 'amber' },
                { key: 'elite', title: 'ELITE · $59', sub: 'Everything in Pro Plus + Xray Scanner + Ask AI Hunter', tone: 'fuchsia' },
              ] as const).map((opt) => {
                const active = invitePlan === opt.key;
                const tone =
                  opt.tone === 'fuchsia'
                    ? active ? 'border-fuchsia-400/70 bg-fuchsia-500/12 text-fuchsia-200' : 'border-slate-800 bg-slate-950/60 text-slate-300'
                    : opt.tone === 'amber'
                    ? active ? 'border-amber-400/70 bg-amber-500/12 text-amber-200' : 'border-slate-800 bg-slate-950/60 text-slate-300'
                    : opt.tone === 'sky'
                    ? active ? 'border-sky-400/70 bg-sky-500/12 text-sky-200' : 'border-slate-800 bg-slate-950/60 text-slate-300'
                    : active ? 'border-emerald-400/70 bg-emerald-500/12 text-emerald-200' : 'border-slate-800 bg-slate-950/60 text-slate-300';
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setInvitePlan(opt.key)}
                    aria-pressed={active}
                    className={`text-left rounded-xl border px-3 py-2 transition-colors ${tone} ${active ? 'ring-1 ring-inset ring-white/10' : 'hover:border-slate-700'}`}
                  >
                    <div className="text-[11px] font-extrabold tracking-wide">{opt.title}</div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* generator */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="col-span-2">
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">Label / who is it for</label>
              <input
                type="text"
                value={inviteLabel}
                onChange={(e) => setInviteLabel(e.target.value)}
                placeholder="e.g. Ahmed trial"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">Valid days</label>
              <input
                type="number"
                min={1}
                max={365}
                value={inviteDays}
                onChange={(e) => setInviteDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">Max uses</label>
              <input
                type="number"
                min={1}
                max={50}
                value={inviteMaxUses}
                onChange={(e) => setInviteMaxUses(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCreateInvite()}
            disabled={inviteBusy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
          >
            {inviteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            {inviteBusy
              ? 'Generating…'
              : `Generate ${
                  invitePlan === 'elite'
                    ? 'ELITE ($59)'
                    : invitePlan === 'pro_plus'
                      ? 'PRO PLUS ($39)'
                      : invitePlan === 'pro'
                        ? 'PRO ($19)'
                        : 'FRIEND'
                } Code`}
          </button>

          {inviteMsg && (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" /> {inviteMsg}
            </div>
          )}

          {/* existing codes */}
          {inviteCodes.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {inviteCodes.map((c) => {
                const statusStyles: Record<string, string> = {
                  active: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
                  used: 'bg-slate-700/40 border-slate-600/50 text-slate-400',
                  expired: 'bg-amber-500/10 border-amber-500/35 text-amber-300',
                  revoked: 'bg-rose-500/10 border-rose-500/35 text-rose-300',
                };
                return (
                  <div
                    key={c.code}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <code className="text-[11.5px] font-extrabold text-white tracking-wider">{c.code}</code>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            statusStyles[c.status] || statusStyles.used
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {c.label || 'VIP Invite'} · {c.uses}/{c.maxUses} used · {c.days}d · expires{' '}
                        {new Date(c.expiresAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite(c.code)}
                        title="Copy code"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-200 hover:text-white"
                      >
                        {copiedCode === c.code ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copiedCode === c.code ? 'Copied' : 'Copy'}
                      </button>
                      {!c.revoked && c.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeInvite(c.code)}
                          title="Revoke immediately"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/40 text-[10px] font-bold text-rose-300 hover:text-rose-200"
                        >
                          <Ban className="w-3 h-3" /> Revoke
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteInvite(c.code)}
                        title="Delete this code permanently"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-300 hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[10px] text-slate-500 leading-relaxed">
            Codes are stored in your persistent database (Supabase) and survive redeploys. A friend opens{' '}
            <button type="button" onClick={() => onOpenVipAccess?.()} className="text-amber-300 hover:underline">VIP Access</button>{' '}
            → <span className="text-slate-300">Invite Code</span>, pastes the code, and gets the full database on that
            device until it expires or you revoke it.
          </p>
        </div>
      )}

      {/* 5b. TASK 33 — Live Users / Friends / Owner Sessions manager (Supabase-backed store) */}
      {isAdminUnlocked && <OwnerAccessConsole onNotify={(m) => setInviteMsg(m)} refreshSignal={consoleRefresh} />}

      {/* 6. OWNER CONTROLS: Free Cards Limit + One-Click CSV Export */}
      {isAdminUnlocked && (
        <div className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center">
              <Gauge className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Owner Controls</h3>
              <p className="text-[11px] text-slate-400">
                Public free-card limit &amp; one-click CSV export for owner / Pro accounts.
              </p>
            </div>
          </div>

          {/* Free cards limit */}
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
            <label className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-400" />
              Free Cards Limit — how many cards public visitors see (per platform)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                max={50}
                value={freeCardsLimit}
                onChange={(e) => setFreeCardsLimit(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-24 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => void handleSaveFreeCardsLimit()}
                disabled={savingFreeCards}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
              >
                {savingFreeCards ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {savingFreeCards ? 'Saving…' : 'Save Limit'}
              </button>
              <span className="text-[10px] text-slate-500">
                Default 5 · stored in Supabase · takes effect for everyone on next load
              </span>
            </div>
          </div>

          {/* One-click CSV export */}
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                <Table2 className="w-3.5 h-3.5 text-emerald-400" />
                Export full filtered catalogue to CSV
              </div>
              <div className="text-[10px] text-slate-500">
                Owner &amp; Pro only — every product with price, cost, profit, margin, ROI &amp; risk level.
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={exportingCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold transition-colors"
            >
              {exportingCsv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {exportingCsv ? 'Exporting…' : 'Export CSV (One Click)'}
            </button>
          </div>

          {freeCardsMsg && (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" /> {freeCardsMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
