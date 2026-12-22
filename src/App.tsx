import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Barcode,
  Bookmark,
  Calculator,
  Container,
  Crown,
  GitCompare,
  KeyRound,
  LayoutDashboard,
  LayoutList,
  Link2,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Music2,
  PlusCircle,
  RefreshCw,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Table2,
  Tag,
  TrendingUp,
  User,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { AuthUser, EnrichedProduct, MetaResponse, DailyWinningPick } from './types';
import { ProductCard } from './components/ProductCard';
import { ProductGridCard } from './components/ProductGridCard';
import { saveLocalRealData, applyLocalRealData } from './utils/localRealData';
import { readCachedCatalog, writeCachedCatalog, readCachedMeta, writeCachedMeta } from './utils/catalogCache';
import { DashboardView } from './components/DashboardView';
import { ProUpgradeBanner } from './components/ProUpgradeBanner';
import { ProductTableView } from './components/ProductTableView';
import { XraySummaryBar } from './components/XraySummaryBar';
import { XrayScanButton } from './components/XrayScanButton';


import { AuthModal } from './components/AuthModal';
import { OwnerUnlockModal } from './components/OwnerUnlockModal';
import { VipAccessModal } from './components/VipAccessModal';
import { LockedProductCard } from './components/LockedProductCard';
import { Footer } from './components/Footer';
import { InstallAppButton } from './components/InstallAppButton';
import { InstallBanner } from './components/InstallBanner';
import { OfflineNotice } from './components/OfflineNotice';
import { getVipPass, setVipPass, clearVipPass, isVipPassActive } from './utils/vipPass';
import { verifyOwnerPin, ownerUnlockUrl } from './utils/ownerUnlock';
import { UpgradeModal } from './components/UpgradeModal';
import {
  getOwnerPin,
  setOwnerPin,
  clearOwnerPin,
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  getByokKey,
  getOrCreateClientId,
} from './utils/storage';
import { DailyWinningPickCard } from './components/DailyWinningPickCard';

import { CategoryStrip } from './components/CategoryStrip';




import { ErrorBoundary } from './components/ErrorBoundary';

// The Xray modal is only mounted when opened — lazy so it never delays first paint.
const XrayMarketModal = lazy(() =>
  import('./components/XrayMarketModal').then((m) => ({ default: m.XrayMarketModal })),
);
// Ask AI Hunter ships as its own chunk; the bar paints a lightweight placeholder first.
const AskAIHunter = lazy(() => import('./components/AskAIHunter').then((m) => ({ default: m.AskAIHunter })));

type Tab =
  | 'dashboard'
  | 'amazon'
  | 'shopify'
  | 'etsy'
  | 'tiktok'
  | 'ebay'
  | 'alibaba'
  | 'blackbox'
  | 'stores'
  | 'calculator'
  | 'compare'
  | 'saved'
  | 'settings';
/** Marketplace tabs that share the same research grid. */
const MARKETPLACE_TABS = ['amazon', 'shopify', 'tiktok', 'ebay'] as const;
type MarketplaceTab = (typeof MARKETPLACE_TABS)[number];

// Instant fallback meta — the UI renders even if /api/meta is slow or unreachable
const FALLBACK_META: MetaResponse = {
  categories: [],
  shopifyPlans: [],
  shippingModes: [],
  fx: {
    status: 'estimated',
    source: 'Fallback rates',
    rates: { USD: 1, PKR: 278.5, GBP: 0.79, EUR: 0.92, AED: 3.67, CNY: 7.24, CAD: 1.38 },
  },
  security: { freeCardsLimit: 5, serverKeysOnly: true },
  settings: {
    defaultPlatform: 'amazon',
    defaultShippingMode: 'sea_ddp',
    defaultShopifyPlan: 'basic',
    defaultCurrency: 'USD',
    isQ4Peak: false,
    hasCustomAdminPin: true,
    apiKeys: {},
    saas: { proPriceMonthly: 19, freeTopPerCategory: 15, lemonSqueezyCheckoutUrl: '' },
  },
} as unknown as MetaResponse;

/**
 * Heavy, tab-only views are code-split: the first paint only ships the dashboard + grid,
 * then each view is streamed in the first time the visitor opens that tab.
 */
const BlackBoxFinderView = lazy(() =>
  import('./components/BlackBoxFinderView').then((m) => ({ default: m.BlackBoxFinderView })),
);
const TrendingStoresView = lazy(() =>
  import('./components/TrendingStoresView').then((m) => ({ default: m.TrendingStoresView })),
);
// Etsy Research ships as its own chunk — additive module, never blocks first paint.
const EtsyResearchView = lazy(() =>
  import('./components/EtsyResearchView').then((m) => ({ default: m.EtsyResearchView })),
);
const AlibabaSourcingView = lazy(() =>
  import('./components/AlibabaSourcingView').then((m) => ({ default: m.AlibabaSourcingView })),
);
const AnalyzerView = lazy(() => import('./components/AnalyzerView').then((m) => ({ default: m.AnalyzerView })));
const CompareView = lazy(() => import('./components/CompareView').then((m) => ({ default: m.CompareView })));
const SavedView = lazy(() => import('./components/SavedView').then((m) => ({ default: m.SavedView })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));

const LazyView: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense
    fallback={
      <div className="flex items-center justify-center py-16 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    }
  >
    {children}
  </Suspense>
);


/**
 * First-paint shell for a genuinely cold visit (no SWR cache yet). It mirrors the real
 * layout so the app looks alive instantly — it never shows invented numbers, just shape.
 */
const StartupSkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse" aria-busy="true" aria-live="polite">
    <div className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-emerald-900/20 to-[#0F1620] h-[150px]" />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-2xl border border-[#1E293B] bg-[#131A22] h-[92px]" />
      ))}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-2xl border border-[#1E293B] bg-[#131A22] h-[260px]" />
      ))}
    </div>
    <p className="text-center text-[11px] text-slate-500 pt-1">Loading the verified 350+ product catalogue…</p>
  </div>
);

/**
 * Instant-startup hydration: read the cached catalogue + meta synchronously so the very
 * first React render already has real products, counts and prices — no spinner, no
 * waiting on the network. A background refresh replaces it a moment later (SWR).
 */
const BOOT_CACHE = readCachedCatalog();
/** First paint only needs this many products — the rest stream in silently. */
const FIRST_PAGE_SIZE = 12;
const BOOT_META = readCachedMeta<MetaResponse>();

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  // Always a usable meta object on first paint: cached, else the built-in fallback.
  const [meta, setMeta] = useState<MetaResponse>(() => BOOT_META ?? FALLBACK_META);
  const [currency, setCurrency] = useState<string>('USD');

  const [allCatalog, setAllCatalog] = useState<EnrichedProduct[]>(() =>
    (BOOT_CACHE?.items || []).map((p) => applyLocalRealData(p)),
  );
  const [lockedCatalogCount, setLockedCatalogCount] = useState<number>(() => BOOT_CACHE?.lockedCount ?? 0);
  const [curatedCatalogCount, setCuratedCatalogCount] = useState<number>(() => BOOT_CACHE?.curatedCount ?? 0);
  const [serverTotals, setServerTotals] = useState<{
    total: number;
    amazon: number;
    shopify: number;
    tiktok: number;
    ebay: number;
  }>(
    () => ({
      total: Number(BOOT_CACHE?.totals?.total || 0),
      amazon: Number(BOOT_CACHE?.totals?.amazon || 0),
      shopify: Number(BOOT_CACHE?.totals?.shopify || 0),
      tiktok: Number(BOOT_CACHE?.totals?.tiktok || 0),
      ebay: Number(BOOT_CACHE?.totals?.ebay || 0),
    }),
  );
  const [lockedPreviews, setLockedPreviews] = useState<Array<Record<string, any>>>(() => BOOT_CACHE?.lockedPreviews ?? []);
  /** Aggregates over the FULL catalogue from the server, so the first 12-product page shows true KPIs. */
  const [dashboardStats, setDashboardStats] = useState<{
    avgMarginPct: number;
    profitSampleSize: number;
    monthlyRevenue: number;
    categories: number;
    brands: number;
  } | null>(null);
  const [vipModalOpen, setVipModalOpen] = useState(false);
  /**
   * SECRET OWNER ENTRY. The Owner console is invisible in the normal UI: it only exists when
   * the visitor arrives via /?mkadmin=1 or presses Ctrl+Shift+M. Nothing hints at it otherwise.
   */
  const [secretOwnerMode, setSecretOwnerMode] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('mkadmin') === '1';
    } catch {
      return false;
    }
  });
  const [ownerUnlockOpen, setOwnerUnlockOpen] = useState(false);
  const [dailyPick, setDailyPick] = useState<DailyWinningPick | null>(() => BOOT_CACHE?.dailyPick ?? null);
  const [savedItems, setSavedItems] = useState<EnrichedProduct[]>([]);
  /** Server-resolved tier + capabilities (owner / friend / pro_plus / pro / free). */
  const [ent, setEnt] = useState<{
    tier: 'owner' | 'elite' | 'friend' | 'pro_plus' | 'pro' | 'free';
    label: string;
    products: number;
    liveSearches: number;
    saved: number;
    compare: number;
    csv: boolean;
    settings: boolean;
    admin: boolean;
    autoProfit: boolean;
    freshDrops: boolean;
    blackbox: boolean;
    xray?: boolean;
    aiHunter?: boolean;
    monthlyLiveSearches?: number;
  } | null>(null);
  /** Optimistic bookkeeping: a broken/split backend must never erase a save the user just made. */
  const savedItemsRef = useRef<EnrichedProduct[]>([]);
  const pendingSaveIdsRef = useRef<Set<string>>(new Set());
  const pendingDeleteIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    savedItemsRef.current = savedItems;
  }, [savedItems]);
  const [compareItems, setCompareItems] = useState<EnrichedProduct[]>([]);
  /** Compare picks made in this session — a stale server echo must not erase them. */
  const compareItemsRef = useRef<EnrichedProduct[]>([]);
  const pendingCompareAddRef = useRef<Map<string, EnrichedProduct>>(new Map());
  const pendingCompareRemoveRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    compareItemsRef.current = compareItems;
  }, [compareItems]);
  const [activeProduct, setActiveProduct] = useState<EnrichedProduct | null>(null);
  const [liveFeedMeta, setLiveFeedMeta] = useState<{
    storesSucceeded: number;
    storesTotal: number;
    liveCount: number;
    updatedAt: string | null;
  } | null>(() => BOOT_CACHE?.liveFeedMeta ?? null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  // A live pull must land at least this many products — below it we ask the server for page 2.
  const LIVE_RESULT_TARGET = 20;
  // Exact reason a live pull returned nothing (shown in a visible banner — never fail silently).
  const [liveSearchError, setLiveSearchError] = useState<string | null>(null);
  const [liveSearchWarning, setLiveSearchWarning] = useState<string | null>(null);
  const [liveSearch, setLiveSearch] = useState<{
    query: string;
    items: EnrichedProduct[];
    cachedCount: number;
    liveCount: number;
    note: string | null;
    pending: boolean;
  } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Where the mobile ← Back button returns to (the last browsing tab, never Calculator itself).
  const lastMainTabRef = useRef<Tab>('dashboard');
  const [asinFetchingIds, setAsinFetchingIds] = useState<string[]>([]);
  const [asinFetchErrors, setAsinFetchErrors] = useState<Record<string, string>>({});
  const [serverSearch, setServerSearch] = useState<{ key: string; total: number; items: EnrichedProduct[] }>({
    key: '',
    total: 0,
    items: [],
  });
  /** Keyword-search marketplace selector: All / Amazon / Shopify / TikTok / eBay. */
  const [searchMarketplace, setSearchMarketplace] = useState<'all' | 'amazon' | 'shopify' | 'tiktok' | 'ebay'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'>('all');
  const [completeOnly, setCompleteOnly] = useState<boolean>(false);
  // Advanced Winning Filters
  const [pricePreset, setPricePreset] = useState<'all' | 'under15' | '15to50' | '50plus' | 'custom'>('all');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minScore, setMinScore] = useState<number>(0);
  const [lowCompetitionOnly, setLowCompetitionOnly] = useState<boolean>(false);
  const [highProfitOnly, setHighProfitOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<
    | 'default'
    | 'winning_score'
    | 'lowest_saturation'
    | 'monthly_sales'
    | 'yearly_profit'
    | 'unit_profit'
    | 'roi'
    | 'lowest_risk'
    | 'price_asc'
    | 'price_desc'
    | 'margin'
    | 'newest'
  >('monthly_sales');
  const [visibleCount, setVisibleCount] = useState<number>(24);
  /** Sentinel that lazily streams in the next batch as the visitor scrolls (never blocks first paint). */
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [urlInput, setUrlInput] = useState('');
  /** Which of the two header search boxes a phone is showing (desktop shows both at once). */
  const [searchMode, setSearchMode] = useState<'keyword' | 'asin'>('keyword');
  const [asinInput, setAsinInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [liveAmazonQuery, setLiveAmazonQuery] = useState('kitchen gadgets');
  const [liveAmazonPage, setLiveAmazonPage] = useState(1);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Never block the first paint on the network: the shell renders immediately.
  const [loading, setLoading] = useState<boolean>(false);
  /** Device reports no network (or every fetch failed) → the offline gate replaces the grid. */
  const [isOffline, setIsOffline] = useState<boolean>(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [liveUnreachable, setLiveUnreachable] = useState<boolean>(false);
  const [offlineRetrying, setOfflineRetrying] = useState<boolean>(false);
  const wasOfflineRef = useRef<boolean>(false);
  /** A skeleton may only appear if boot genuinely takes longer than this grace window. */
  const [bootSlow, setBootSlow] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // SaaS Auth & Freemium Subscription state
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  /** Xray Market Scanner modal — gated to Pro Plus Elite + Master Owner (others see a real preview). */
  const [xrayOpen, setXrayOpen] = useState(false);
  /** ✨ Ask AI Hunter dialog — opened from the header, the sidebar and the ☰ drawer. */
  const [hunterOpen, setHunterOpen] = useState(false);
  const [liveSearchWarningOpen, setLiveSearchWarningOpen] = useState(false);
  const [ownerUnlockHint, setOwnerUnlockHint] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);

  const [hasByokKey, setHasByokKey] = useState<boolean>(() => Boolean(getByokKey()));
  // Free signed-up users get a small daily allowance of live pulls (default 3/day)
  const [liveQuota, setLiveQuota] = useState<{ remaining: number; limit: number; exhausted: boolean } | null>(null);
  /** Catalogue loading state — the grid must never render a misleading "0 of 0". */
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>(() => (BOOT_CACHE ? 'ready' : 'loading'));
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => Boolean(getOwnerPin()));
  /**
   * OWNER MODE. True only for a verified Master Owner: the PIN stored after a successful
   * server verification, or a server-confirmed owner session. Public visitors and FRIEND
   * invite holders can never satisfy this, so Settings & APIs stays invisible to them.
   */
  const ownerModeActive = isAdminUnlocked;

  // VIP invite pass (friend / trial access) — server-validated, cached locally for instant UI
  const [vipPassActive, setVipPassActive] = useState<boolean>(() => isVipPassActive());
  const [vipPassLabel, setVipPassLabel] = useState<string | null>(() => getVipPass()?.label || null);
  const [vipPassExpiry, setVipPassExpiry] = useState<number | null>(() => getVipPass()?.expiresAt ?? null);

  const isPro = authUser?.plan === 'pro' || isAdminUnlocked || vipPassActive;
  // Pro Plus Elite capability flags come from the server entitlements (owner always has them).
  const xrayUnlocked = Boolean(ent?.xray) || isAdminUnlocked;
  const aiHunterUnlocked = Boolean(ent?.aiHunter) || isAdminUnlocked;
  // Navbar plan pill: free visitors see a single "Upgrade" CTA, paying members see their plan.
  const planBadgeLabel = (() => {
    if (isAdminUnlocked) return 'Owner';
    if (ent?.tier === 'elite') return 'Elite Plan';
    if (ent?.tier === 'pro_plus') return 'Pro Plus Plan';
    if (ent?.tier === 'friend') return 'Friend VIP';
    if (ent?.tier === 'pro') return 'Pro Plan';
    if (isPro) return 'Pro Plan';
    return null;
  })();
  // Every visitor — guest or free account — gets 3 free live-search credits per day
  // (tracked server-side per device); Pro / BYOK / owner are unlimited.
  const freeCreditsLeft = !isPro && !hasByokKey ? liveQuota?.remaining ?? 3 : 0;
  const canFetchLive = isPro || hasByokKey || freeCreditsLeft > 0;
  const FREE_TOP_PER_CATEGORY = meta?.settings?.saas?.freeTopPerCategory ?? 15;
  const FREE_CARDS_LIMIT = meta?.security?.freeCardsLimit ?? 5;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'M' || e.key === 'm')) {
        e.preventDefault();
        setSecretOwnerMode(true);
        setOwnerUnlockOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Escape always backs out of the on-demand tool overlays (Xray · AI Hunter) — no dead-end modal.
  useEffect(() => {
    if (!xrayOpen && !hunterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (hunterOpen) setHunterOpen(false);
      if (xrayOpen) setXrayOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [xrayOpen, hunterOpen]);

  // Arriving on /?mkadmin=1 shows the Master Owner unlock box immediately.
  useEffect(() => {
    if (secretOwnerMode) setOwnerUnlockOpen(true);
  }, [secretOwnerMode]);

  // Hard safety: without Owner Mode there is no settings route at all.
  useEffect(() => {
    if (!ownerModeActive && tab === 'settings') setTab('dashboard');
  }, [ownerModeActive, tab]);

  const openUpgradeModal = (reason?: string) => {
    setUpgradeReason(reason || null);
    setOwnerUnlockHint(false);
    setUpgradeModalOpen(true);
  };

  const openOwnerUnlock = () => {
    setVipModalOpen(true);
  };

  const getRequestHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'x-client-id': getOrCreateClientId() };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const k = getByokKey();
    if (k) headers['x-user-scraperapi-key'] = k;
    const pin = getOwnerPin();
    if (pin) headers['x-admin-pin'] = pin;
    return headers;
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3800);
  };



  // Fetch helper with a hard deadline — a slow upstream must never freeze the UI.
  const fetchJson = async (url: string, ms = 9000): Promise<any | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, { headers: getRequestHeaders(), credentials: 'same-origin', signal: controller.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * Loads the FULL catalogue for every visitor (logged out, free, friend, pro, owner).
   * Retries with a longer deadline so a cold Vercel function or a flaky mobile
   * connection can never leave the grid on "Showing 0 of 0".
   */
  const fetchCatalog = async (limit?: number, includeLive = true): Promise<any | null> => {
    const query = `/api/catalog?platform=all&includeLive=${includeLive ? 'true' : 'false'}${limit ? `&limit=${limit}` : ''}`;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const data = await fetchJson(query, attempt === 1 ? 12000 : 18000);
      if (data && Array.isArray(data.items) && data.items.length > 0) return data;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 500 : 1200));
    }
    return null;
  };

  /** Applies a /api/catalog payload to state (used by the fast first page AND the silent full load). */
  const applyCatalog = useCallback((c: any) => {
    setAllCatalog((c.items || []).map((p: EnrichedProduct) => applyLocalRealData(p)));
    setLockedCatalogCount(Number(c.lockedCount || 0));
    setCuratedCatalogCount(Number(c.curatedCount || 0));
    setServerTotals({
      total: Number(c.total || 0),
      amazon: Number(c.countsByPlatform?.amazon || 0),
      shopify: Number(c.countsByPlatform?.shopify || 0),
      tiktok: Number(c.countsByPlatform?.tiktok || 0),
      ebay: Number(c.countsByPlatform?.ebay || 0),
    });
    setLockedPreviews(Array.isArray(c.lockedPreviews) ? c.lockedPreviews : []);
    if (c.dashboardStats) setDashboardStats(c.dashboardStats);
    if (c.vipActive) {
      setVipPassActive(true);
      const local = getVipPass();
      if (local?.label) setVipPassLabel(local.label);
    } else if (isVipPassActive()) {
      clearVipPass();
      setVipPassActive(false);
      setVipPassLabel(null);
      setVipPassExpiry(null);
    }
    setDailyPick(c.dailyPick || null);
    setLiveFeedMeta(c.liveFeedMeta || null);
    setActiveProduct((prev) => prev || c.items?.[0] || null);
    setCatalogState('ready');
    setLiveUnreachable(false);
    setIsOffline(false);
    // Persist a small slice for an instant next launch (installed PWA / repeat visits).
    writeCachedCatalog({
      items: (c.items || []).map((p: EnrichedProduct) => applyLocalRealData(p)),
      totals: {
        total: Number(c.total || 0),
        amazon: Number(c.countsByPlatform?.amazon || 0),
        shopify: Number(c.countsByPlatform?.shopify || 0),
        tiktok: Number(c.countsByPlatform?.tiktok || 0),
        ebay: Number(c.countsByPlatform?.ebay || 0),
      },
      lockedCount: Number(c.lockedCount || 0),
      curatedCount: Number(c.curatedCount || 0),
      lockedPreviews: Array.isArray(c.lockedPreviews) ? c.lockedPreviews.slice(0, 12) : [],
      dailyPick: c.dailyPick || null,
      liveFeedMeta: c.liveFeedMeta || null,
      vipActive: Boolean(c.vipActive),
    });
  }, []);

  /** Loads the remaining catalogue AFTER the UI is interactive (never blocks first paint). */
  const loadFullCatalog = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const full = await fetchCatalog(undefined, true);
    if (full) applyCatalog(full);
  }, [applyCatalog]);

  const loadFullRef = useRef(loadFullCatalog);
  useEffect(() => {
    loadFullRef.current = loadFullCatalog;
  }, [loadFullCatalog]);

  const scheduleFullCatalog = useCallback(() => {
    const run = () => {
      void loadFullRef.current();
    };
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
    if (typeof idle === 'function') idle(run, { timeout: 1200 });
    else setTimeout(run, 250);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      // 0) No network? Do not paint stale data — the OfflineNotice takes over instead.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
        setLoading(false);
        return;
      }

      // 1) FAST FIRST PAGE — only the top 20 products, no live scrape: the shell becomes
      // interactive in a few hundred ms. The rest of the catalogue streams in afterwards.
      const [c, a, s, q] = await Promise.all([
        fetchCatalog(FIRST_PAGE_SIZE, false),
        fetchJson('/api/auth/me', 6000),
        fetchJson('/api/saved', 6000),
        fetchJson('/api/quota', 5000),
      ]);
      if (q) setLiveQuota({ remaining: Number(q.remaining ?? 0), limit: Number(q.limit ?? 3), exhausted: Boolean(q.exhausted) });

      if (c) {
        applyCatalog(c);
        // 2) The remaining 300+ products load silently, after the UI is already usable.
        scheduleFullCatalog();
      } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
      } else {
        setCatalogState((prev) => (prev === 'ready' ? prev : 'error'));
        setLiveUnreachable(true);
      }
      if (a) {
        setAuthUser(a.user || null);
        if (a.isAdmin) setIsAdminUnlocked(true);
        if (a.entitlements) setEnt(a.entitlements);
      }
      if (s) {
        const serverItems: EnrichedProduct[] = s.items || [];
        const serverIds = new Set(serverItems.map((i: EnrichedProduct) => i.id));
        // keep saves the backend hasn't acknowledged yet (Supabase outage / lambda instance split)
        const stillPending = savedItemsRef.current.filter(
          (p) => pendingSaveIdsRef.current.has(p.id) && !serverIds.has(p.id),
        );
        pendingSaveIdsRef.current.forEach((id) => { if (serverIds.has(id)) pendingSaveIdsRef.current.delete(id); });
        pendingDeleteIdsRef.current.forEach((id) => { if (!serverIds.has(id)) pendingDeleteIdsRef.current.delete(id); });
        setSavedItems([
          ...stillPending,
          ...serverItems.filter((p) => !pendingDeleteIdsRef.current.has(p.id)),
        ]);
      }

      // 2) Unblock the UI immediately — meta/compare stream in afterwards
      setLoading(false);

      const [m, cmp, entRes] = await Promise.all([
        fetchJson('/api/meta', 8000),
        fetchJson('/api/compare', 6000),
        fetchJson('/api/entitlements', 5000),
      ]);
      if (entRes) setEnt(entRes as any);
      if (m) {
        setMeta(m);
        writeCachedMeta(m);
      }
      if (cmp) {
        const serverItems: EnrichedProduct[] = cmp.items || [];
        const serverIds = new Set(serverItems.map((i: EnrichedProduct) => i.id));
        pendingCompareAddRef.current.forEach((prod, id) => { if (serverIds.has(id)) pendingCompareAddRef.current.delete(id); });
        pendingCompareRemoveRef.current.forEach((id) => { if (!serverIds.has(id)) pendingCompareRemoveRef.current.delete(id); });
        const kept = [...pendingCompareAddRef.current.values()].filter((p) => !serverIds.has(p.id));
        setCompareItems([
          ...serverItems.filter((p) => !pendingCompareRemoveRef.current.has(p.id)),
          ...kept,
        ]);
      }
    } catch {
      // never leave the user on the loading screen
    } finally {
      setLoading(false);
    }
  }, []);

  // Give the network 350ms before any skeleton is allowed on screen (instant shell otherwise).
  useEffect(() => {
    const timer = setTimeout(() => setBootSlow(true), 350);
    return () => clearTimeout(timer);
  }, []);

  // Live-mode gate: offline → straight to the No Internet Connection screen; back online → reload.
  useEffect(() => {
    const gotoOffline = () => {
      wasOfflineRef.current = true;
      setIsOffline(true);
      setLoading(false);
    };
    const backOnline = () => {
      const wasDown = wasOfflineRef.current;
      wasOfflineRef.current = false;
      setIsOffline(false);
      setLiveUnreachable(false);
      // Chromium fires a spurious 'online' at startup — only refetch when we really were down.
      if (wasDown) void refreshAll();
    };
    window.addEventListener('offline', gotoOffline);
    window.addEventListener('online', backOnline);
    return () => {
      window.removeEventListener('offline', gotoOffline);
      window.removeEventListener('online', backOnline);
    };
  }, [refreshAll]);

  const retryConnection = useCallback(async () => {
    setOfflineRetrying(true);
    try {
      await refreshAll();
    } finally {
      setOfflineRetrying(false);
    }
  }, [refreshAll]);

  // If the catalogue ever failed to load, keep retrying quietly (back online / tab refocus).
  useEffect(() => {
    if (catalogState !== 'error') return;
    const retry = () => {
      if (document.visibilityState === 'visible') refreshAll();
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    const timer = setInterval(retry, 20000);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
      clearInterval(timer);
    };
  }, [catalogState, refreshAll]);

  /** Unlock Owner Mode — called ONLY after POST /api/admin/verify-pin returns 200 OK. */
  const unlockConsole = useCallback(() => {
    setIsAdminUnlocked(true);
    setSecretOwnerMode(true);
    setOwnerUnlockOpen(false);
    setTab('settings');
  }, []);

  // Immediate Owner Mode activation — never waits for storage/network round-trips
  const handleOwnerUnlocked = useCallback(
    (pin: string) => {
      setOwnerPin(pin);
      setIsAdminUnlocked(true);
      setToast('Owner Mode Unlocked — Everything is 100% Free & Unlimited!');
      setTimeout(() => setToast(null), 3800);
      refreshAll();
    },
    [refreshAll]
  );

  // Result of the browser-navigation unlock (/api/admin/unlock or /api/vip/unlock → /?unlock=ok|bad)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search || '');
    const unlock = params.get('unlock');
    if (!unlock) return;
    window.history.replaceState(null, '', window.location.pathname);
    if (unlock === 'ok') {
      setIsAdminUnlocked(true);
      let pendingConsole = false;
      try {
        pendingConsole = sessionStorage.getItem('ecom_owner_console_pending') === '1';
        sessionStorage.removeItem('ecom_owner_console_pending');
      } catch {
        /* ignore */
      }
      if (pendingConsole) {
        // server-verified navigation unlock → Owner Mode is on, open Settings & APIs
        setSecretOwnerMode(true);
        setTab('settings');
      }
      setToast('Owner VIP Mode activated — everything is 100% FREE & Unlimited!');
    } else if (unlock === 'ratelimited') {
      setToast('Too many attempts in one minute — please wait and try again.');
    } else {
      setToast('Incorrect Owner / VIP password — please try again.');
    }
    setTimeout(() => setToast(null), 4200);
    refreshAll();
  }, [refreshAll]);

  const handleOwnerLocked = useCallback(() => {
    clearOwnerPin();
    setIsAdminUnlocked(false);
    setTab('dashboard');
    setToast('Owner Mode locked. Back to the standard plan.');
    setTimeout(() => setToast(null), 3800);
    refreshAll();
  }, [refreshAll]);

  // Handle instant Owner URL unlock (?owner=...) & Supabase Google OAuth redirect hash (#access_token=...)
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search || '');
    const ownerQueryPin = searchParams.get('owner');
    if (ownerQueryPin) {
      window.history.replaceState(null, '', window.location.pathname);
      fetch('/api/admin/verify-pin', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        body: JSON.stringify({ pin: ownerQueryPin.trim() }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.verified) {
            setOwnerPin(ownerQueryPin.trim());
            setIsAdminUnlocked(true);
            refreshAll();
            showToast('Owner Mode Activated — Everything is 100% Free & Unlimited for you!');
          }
        })
        .catch(() => {});
    }

    const hash = window.location.hash || '';
    if (hash.includes('access_token=')) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const accessToken = params.get('access_token');
      if (accessToken) {
        window.history.replaceState(null, '', window.location.pathname);
        fetch('/api/auth/google-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.token && d.user) {
              setAuthToken(d.token);
              setAuthUser(d.user);
              refreshAll();
              showToast(`Signed in with Google as ${d.user.email}`);
            }
          })
          .catch(() => {});
      }
    }
  }, [refreshAll]);

  useEffect(() => {
    const syncState = (evt?: Event) => {
      const custom = evt as CustomEvent<{ unlocked?: boolean; pin?: string }> | undefined;
      if (custom?.detail?.pin) {
        setOwnerPin(custom.detail.pin);
      }
      setHasByokKey(Boolean(getByokKey()));
      if (typeof custom?.detail?.unlocked === 'boolean') {
        setIsAdminUnlocked(custom.detail.unlocked);
        if (custom.detail.unlocked) {
          showToast('Owner Mode Unlocked — All Pro features are now 100% FREE for you!');
        }
      } else {
        setIsAdminUnlocked(Boolean(getOwnerPin()));
      }
      refreshAll();
    };
    window.addEventListener('byok-updated', syncState);
    window.addEventListener('admin-updated', syncState);
    window.addEventListener('auth-updated', syncState);
    return () => {
      window.removeEventListener('byok-updated', syncState);
      window.removeEventListener('admin-updated', syncState);
      window.removeEventListener('auth-updated', syncState);
    };
  }, [refreshAll]);

  const handleAuthSuccess = (token: string, user: AuthUser) => {
    setAuthToken(token);
    setAuthUser(user);
    refreshAll();
    showToast(`Welcome, ${user.name}! Your account watchlist is now synced.`);
  };

  const handleSignOut = () => {
    clearAuthToken();
    setAuthUser(null);
    refreshAll();
    showToast('Signed out cleanly.');
  };

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Smooth background pagination: the next 24 products stream in as the grid is scrolled,
  // so the first screenful paints instantly and the rest never blocks it.
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((n) => n + 24);
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [tab, visibleCount, allCatalog.length]);

  // Remember the last non-detail tab so ← Back lands where the user came from.
  useEffect(() => {
    if (tab !== 'calculator') lastMainTabRef.current = tab;
  }, [tab]);

  const handleRefreshLiveFeed = async () => {
    setRefreshingLive(true);
    try {
      const res = await fetch('/api/live-feed/refresh', { method: 'POST' });
      if (res.ok) {
        const d = await res.json();
        await refreshAll();
        showToast(`Refreshed ${d.liveCount} real products from ${d.storesSucceeded} live Shopify stores!`);
      }
    } finally {
      setRefreshingLive(false);
    }
  };

  const handleFetchUrl = async (e: React.FormEvent, directValue?: string) => {
    e.preventDefault();
    const raw = (directValue ?? urlInput).trim();
    if (!raw) return;
    setUrlInput(raw);

    const isAmazonAsinOrUrl = /^[A-Z0-9]{10}$/i.test(raw) || /amazon\./i.test(raw);
    const looksLikeDomainOrUrl = /^https?:\/\//i.test(raw) || /\.[a-z]{2,}(\/|$)/i.test(raw);
    const isSingleShopifyProduct = /\/products\/[^/?#]+/i.test(raw) && !/\/products\.json/i.test(raw);

    // STRICT 0-CREDIT FREE PLAN LOCK: Lock Live Product Fetching behind Pro ($19/mo)
    if (!canFetchLive && (tab === 'amazon' || isAmazonAsinOrUrl || isSingleShopifyProduct)) {
      openUpgradeModal(
        'Fetch Live Product (real-time ScraperAPI pulls) is a Pro feature ($19/mo). Upgrade to Pro for unlimited live fetching, or filter the cached database below for free!'
      );
      return;
    }

    setFetchingUrl(true);
    setFetchError(null);
    try {
      // Case 1: Amazon tab keyword search (e.g. "kitchen gadgets", "dog toys") -> Live Amazon Search API with 4-Step Auto-Failover!
      if (tab === 'amazon' && !isAmazonAsinOrUrl && !looksLikeDomainOrUrl) {
        const res = await fetch('/api/amazon/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
          body: JSON.stringify({ query: raw }),
        });
        const data = await res.json();
        if (res.status === 402 || data.requiresPro) {
          openUpgradeModal(data.error);
          return;
        }
        if (!res.ok) {
          setFetchError(data.error || 'Live Amazon search failed');
          return;
        }
        await refreshAll();
        setUrlInput('');
        setSelectedCategory('all');
        setSearchQuery(raw);
        showToast(
          data.fallbackMode === 'daily_limit_local_db'
            ? `Daily free limit reached — showing ${data.count} matches from database. Add your own free key in Settings for unlimited live pulls!`
            : data.fallbackMode === 'local_database'
            ? `Showing ${data.count} saved Amazon matches for "${raw}" from database`
            : data.failoverNote
            ? `${data.failoverNote} · Loaded ${data.count} products`
            : data.cached
            ? `Loaded ${data.count} verified Amazon products for "${raw}"`
            : `Fetched ${data.count} live Amazon US products for "${raw}"!`
        );
        return;
      }

      // Case 2: Free Full-Store Shopify /products.json Importer when user enters a store domain
      if (!isAmazonAsinOrUrl && !isSingleShopifyProduct) {
        const res = await fetch('/api/shopify/import-store', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storeUrl: raw }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFetchError(data.error || 'Could not import Shopify store via /products.json');
          return;
        }
        await refreshAll();
        setUrlInput('');
        setTab('shopify');
        setSelectedCategory('all');
        setSearchQuery(data.label || '');
        showToast(`Imported ${data.productsCount} real products from ${data.domain} via free /products.json!`);
        return;
      }

      // Case 3: Single Amazon ASIN/URL or Single Shopify Product URL
      const res = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        body: JSON.stringify({ url: raw }),
      });
      const data = await res.json();
      if (res.status === 402 || data.requiresPro) {
        openUpgradeModal(data.error);
        return;
      }
      if (!res.ok) {
        setFetchError(data.error || 'Unable to fetch product from URL');
        return;
      }
      setActiveProduct(data.product);
      setUrlInput('');
      setTab('calculator');
      await refreshAll();
      showToast(`Imported via ${data.product.fetchedVia || 'Live Fetch'}`);
    } catch {
      setFetchError('Network error while fetching live data.');
    } finally {
      setFetchingUrl(false);
    }
  };

  /**
   * UNIVERSAL KEYWORD SEARCH (the top search bar).
   * 1. Shows every cached match instantly.
   * 2. If fewer than 6 matches exist, automatically fires the LIVE ScraperAPI Amazon search +
   *    Shopife store scan for that exact keyword, shows the 15–20 fresh products and SAVES them.
   */
  const handleUniversalSearch = async (
    rawKeyword: string,
    platformOverride?: 'amazon' | 'shopify' | 'tiktok' | 'ebay',
  ) => {
    // A tab-level "Search live eBay/TikTok" click scopes this one search to that marketplace
    // (and lights up the same selector pill) without touching the default "All" behaviour.
    const scope = platformOverride ?? searchMarketplace;
    if (platformOverride) setSearchMarketplace(platformOverride);
    const keyword = rawKeyword.trim();
    if (!keyword) {
      setLiveSearch(null);
      return;
    }
    const q = keyword.toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = (p: EnrichedProduct) => {
      const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''} ${p.asin || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    };
    const inMarketplace = (p: EnrichedProduct) =>
      scope === 'all' || (p.platform || 'amazon') === scope;
    const cachedMatches = allCatalog.filter(matches).filter(inMarketplace);
    // instant local paint — no waiting on the network
    // An explicit submit: this is the ONLY place the page is allowed to move.
    setLiveSearchError(null);
    setLiveSearchWarning(null);
    setLiveSearch({ query: keyword, items: cachedMatches, cachedCount: cachedMatches.length, liveCount: 0, note: null, pending: true });
    // Results render directly beneath the search bar — we never move the page ourselves.
    // A marketplace-scoped search jumps to that marketplace's section so the grid shows it;
    // "All" keeps whatever research tab the user is already on.
    setTab((cur) =>
      scope !== 'all'
        ? (scope as Tab)
        : MARKETPLACE_TABS.includes(cur as MarketplaceTab)
          ? cur
          : 'amazon',
    );

    // ALWAYS go live for an explicit submit: cached matches paint instantly above, then the
    // ScraperAPI Amazon + Shopify pull for this exact keyword replaces them with 20+ fresh ones.
    setSearchBusy(true);
    try {
      const res = await fetch('/api/search/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        // forceLive: an explicit submit always pulls a full live page instead of settling for
        // the few cached matches the server happens to hold.
        body: JSON.stringify({ query: keyword, forceLive: true, platform: scope }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setLiveSearch({
          query: keyword,
          items: (data.items || cachedMatches) as EnrichedProduct[],
          cachedCount: Number(data.cachedCount ?? cachedMatches.length),
          liveCount: 0,
          note: null,
          pending: false,
        });
        setLiveSearchError(String(data.error || 'Live search needs a paid plan or a ScraperAPI key.'));
        openUpgradeModal(data.error);
        return;
      }
      if (!res.ok) throw new Error(data.error || `Live search failed (HTTP ${res.status})`);
      const items = (data.items || []) as EnrichedProduct[];
      setLiveSearch({
        query: keyword,
        items,
        cachedCount: Number(data.cachedCount || 0),
        liveCount: Number(data.liveCount || 0),
        note: data.note || null,
        pending: false,
      });
      // The server tells us exactly why a pull came back empty — surface it, never swallow it.
      setLiveSearchError(
        data.liveError
          ? String(data.liveError)
          : items.length === 0
            ? `No products found for “${keyword}” — ScraperAPI returned an empty page. Try a broader keyword.`
            : null,
      );
      setLiveSearchWarning(data.liveWarning ? String(data.liveWarning) : null);
      if (data.liveCount) {
        showToast(`${data.liveCount} live product${data.liveCount === 1 ? '' : 's'} pulled for “${keyword}” and saved.`);
        refreshAll();
      }
    } catch (err: any) {
      const message = err?.message || 'Live search failed — showing cached matches.';
      setLiveSearchError(message);
      setLiveSearch((cur) => (cur ? { ...cur, pending: false, note: message } : cur));
    } finally {
      setSearchBusy(false);
    }
  };

  /**
   * ONE master search bar for the whole app.
   * Keyword or plain phrase → live Amazon + Shopify keyword search (20+ products).
   * 10-character ASIN or any Amazon link → live single-product fetch.
   * Any other domain / product URL → free Shopify store import.
   */
  const handleMasterSearch = (raw: string) => {
    const value = raw.trim();
    if (!value) {
      setLiveSearch(null);
      return;
    }
    const looksLikeAsin = /^[A-Z0-9]{10}$/i.test(value);
    const looksLikeAmazon = /amazon\./i.test(value) || /\/dp\/[A-Z0-9]{10}/i.test(value);
    const looksLikeStore = /^https?:\/\//i.test(value) || (/\.[a-z]{2,}(\/|$)/i.test(value) && !looksLikeAmazon);

    if (looksLikeAsin || looksLikeAmazon || looksLikeStore) {
      setSearchQuery(value);
      setUrlInput(value);
      void handleFetchUrl({ preventDefault() {} } as React.FormEvent, value);
      return;
    }
    setSearchQuery(value);
    void handleUniversalSearch(value);
  };

  const handleQuickLiveAmazonSearch = async (keyword: string, page = 1) => {
    if (!canFetchLive) {
      openUpgradeModal(
        'Live Amazon Fetching (ScraperAPI) is locked on the Free Plan (0 credits used). Upgrade to Pro ($19/mo) for unlimited live Amazon searches!'
      );
      return;
    }
    setFetchingUrl(true);
    setFetchError(null);
    // Hard timeout — the spinner must never get stuck forever.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch('/api/amazon/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        body: JSON.stringify({ query: keyword, page }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (res.status === 402 || data.requiresPro || data.requiresSignup) {
        openUpgradeModal(data.error);
        return;
      }
      if (!res.ok) {
        setFetchError(data.error || 'Live Amazon search failed');
        return;
      }
      // Graceful fallback: a live pull that returns nothing must never leave a blank screen —
      // keep the cached catalogue visible and tell the user what happened.
      if (!data.count) {
        setFetchError(`No live Amazon results for "${keyword}" right now — showing your cached catalogue instead. Try another keyword or your own free ScraperAPI key.`);
        return;
      }
      if (data.dailyQuota && typeof data.dailyQuota.remaining === 'number') {
        setLiveQuota({
          remaining: Number(data.dailyQuota.remaining),
          limit: Number(data.dailyQuota.limit ?? 3),
          exhausted: Boolean(data.dailyQuota.exhausted),
        });
      }
      await refreshAll();
      setLiveAmazonQuery(keyword);
      setLiveAmazonPage(page);

      // AUTO-ENRICH: pull the REAL /dp page for the top live products so BSR / seller / FBA /
      // ratings are genuine instead of blank. Only when real API keys are available — and we
      // never fabricate a value if Amazon publishes none.
      const asinsToEnrich = (data.items || [])
        .filter((it: EnrichedProduct) => it.platform === 'amazon' && it.asin && (it.bsrDemand?.bsr?.value ?? it.bsr) == null)
        .slice(0, 2)
        .map((it: EnrichedProduct) => it.asin as string);
      if (asinsToEnrich.length > 0 && (isPro || hasByokKey)) {
        fetch('/api/amazon/enrich-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
          body: JSON.stringify({ asins: asinsToEnrich }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((res) => {
            if (res?.enrichedCount > 0) {
              refreshAll();
              showToast(`Real /dp data saved for ${res.enrichedCount} product(s) — BSR & seller verified.`);
            }
          })
          .catch(() => {});
      }
      setSelectedCategory('all');
      setVisibleCount((v) => Math.max(v, 48));
      showToast(
        data.fallbackMode === 'daily_limit_local_db'
          ? `Daily free limit reached — showing ${data.count} database matches. Connect your own free key in Settings for unlimited live pulls!`
          : data.fallbackMode === 'local_database'
          ? `Showing ${data.count} saved Amazon matches for "${keyword}"`
          : data.failoverNote
          ? `${data.failoverNote}`
          : data.cached
          ? `Loaded ${data.count} Amazon products for "${keyword}" (Page ${page})`
          : `Pulled ${data.count} live Amazon US products for "${keyword}" (Page ${page})!`
      );
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      setFetchError(
        aborted
          ? `Live Amazon search timed out — showing cached matches for "${keyword}" instead. Try again or add your own free ScraperAPI key in Settings.`
          : 'Network error during live Amazon search — cached catalogue is still available.'
      );
    } finally {
      clearTimeout(timeoutId);
      setFetchingUrl(false);
    }
  };

  /** Fetch the REAL Amazon product page (/dp/ASIN) — true BSR, category, seller/FBA, ratings.
   *  Nothing is guessed: if Amazon returns no rank, the card keeps showing "No real BSR yet". */
  /**
   * ONE GLOBAL SYNC PATH. Whenever real /dp data arrives — from an outer card OR from inside the
   * Calculator — every view reads from this: the whole catalogue state, the open product, saved &
   * compare lists, plus the device cache. The outer card therefore switches from
   * "No real BSR yet" to "✓ BSR #N • X/mo" immediately, with no reload.
   */
  const applyFetchedRealData = React.useCallback(
    (payload: {
      productId?: string | null;
      asin?: string | null;
      product?: EnrichedProduct | null;
      verified?: {
        bsr?: number | null;
        bsrSource?: string | null;
        monthlyUnits?: number | null;
        sellerName?: string | null;
        rating?: number | null;
        ratingsTotal?: number | null;
        sellingPrice?: number | null;
        isFba?: boolean | null;
      } | null;
      provider?: string | null;
    }) => {
      const { productId, asin, product, verified, provider } = payload || {};
      const key = String(asin || product?.asin || '').toUpperCase();

      if (key && verified) {
        saveLocalRealData({
          asin: key,
          bsr: verified.bsr ?? null,
          monthlyUnits: verified.monthlyUnits ?? null,
          seller: verified.sellerName ?? null,
          rating: verified.rating ?? null,
          ratingsTotal: verified.ratingsTotal ?? null,
          price: verified.sellingPrice ?? null,
          source: provider || 'Amazon /dp page',
        });
      }

      const patch = (p: EnrichedProduct): EnrichedProduct => {
        const matches = (productId && p.id === productId) || (key && String(p.asin || '').toUpperCase() === key);
        if (!matches) return p;
        if (product?.bsrDemand) return { ...p, ...product, id: p.id }; // full enriched product wins
        if (!verified || verified.bsr == null) return p;
        const units = verified.monthlyUnits ?? null;
        return {
          ...p,
          bsr: verified.bsr,
          bsrVerifiedFromDp: true,
          sellerName: verified.sellerName ?? p.sellerName ?? null,
          isFba: verified.isFba ?? p.isFba ?? null,
          bsrDemand: {
            ...(p.bsrDemand || ({} as EnrichedProduct['bsrDemand'])),
            bsr: {
              value: verified.bsr,
              status: 'verified',
              source: verified.bsrSource || `Amazon /dp page${provider ? ` · ${provider}` : ''}`,
            },
            monthlyUnits: {
              value: units,
              status: units != null ? 'estimated' : 'missing',
              source: units != null ? `Real Amazon BSR #${Number(verified.bsr).toLocaleString()} → monthly units` : 'BSR found, sales pending',
            },
            dailyUnits: {
              value: units != null ? units / 30 : null,
              status: 'estimated',
              source: 'Derived from the real Amazon BSR',
            },
            yearlyUnits: {
              value: units != null ? units * 12 : null,
              status: 'estimated',
              source: 'Derived from the real Amazon BSR',
            },
            demandTier: p.bsrDemand?.demandTier || 'REAL /dp VERIFIED',
          } as EnrichedProduct['bsrDemand'],
        };
      };

      setAllCatalog((items) => items.map(patch));
      setSavedItems((items) => items.map(patch));
      setCompareItems((items) => items.map(patch));
      setActiveProduct((cur) => (cur ? patch(cur) : cur));
    },
    []
  );

  const handleFetchAsinData = async (
    p: EnrichedProduct
  ): Promise<{ ok: boolean; product?: EnrichedProduct | null; verified?: Record<string, any> | null; note?: string | null; errorMessage?: string }> => {
    if (asinFetchingIds.includes(p.id)) return { ok: false, errorMessage: 'Already fetching this product.' };
    setAsinFetchingIds((ids) => [...ids, p.id]);
    setAsinFetchErrors((prev) => {
      const next = { ...prev };
      delete next[p.id];
      return next;
    });
    showToast(
      p.asin
        ? `Fetching real Amazon product page for ${p.asin}…`
        : `Resolving "${(p.title || '').slice(0, 40)}" on Amazon, then fetching its real /dp page…`
    );
    // Hard client-side cap so the card NEVER spins forever (server aborts its /dp call at 8s).
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch('/api/amazon/product-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        // No ASIN on the card? The server resolves it from the live Amazon search by title.
        // ASIN → product URL → title, in that order. The server also extracts /dp/([A-Z0-9]{10}).
        body: JSON.stringify({
          asin: p.asin || undefined,
          url: p.asin ? undefined : (p as any).url || (p as any).productUrl || (p as any).amazonUrl || undefined,
          query: p.asin ? undefined : p.title,
          productId: p.id, // save onto THIS card so it updates in place
          persist: true,
        }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (res.status === 402 || data.requiresPro || data.requiresSignup) {
        const msg = data.error || 'Free real-ASIN fetches used up for today.';
        setAsinFetchErrors((m) => ({ ...m, [p.id]: msg }));
        showToast(msg);
        openUpgradeModal(msg);
        return { ok: false, errorMessage: msg };
      }
      if (!res.ok) {
        const msg = data.error || data.reason || `Real /dp fetch failed (HTTP ${res.status}).`;
        setAsinFetchErrors((m) => ({ ...m, [p.id]: msg }));
        setFetchError(msg);
        showToast(msg);
        return { ok: false, errorMessage: msg };
      }
      clearTimeout(timer);
      if (data.dailyQuota && typeof data.dailyQuota.remaining === 'number') {
        setLiveQuota({
          remaining: Number(data.dailyQuota.remaining),
          limit: Number(data.dailyQuota.limit ?? 3),
          exhausted: Boolean(data.dailyQuota.exhausted),
        });
      }
      // GLOBAL SYNC: patch every view + the device cache from the REAL response.
      applyFetchedRealData({
        productId: p.id,
        asin: p.asin || data.asin || null,
        product: (data.product as EnrichedProduct) || null,
        verified: data.verified || null,
        provider: data.provider || null,
      });
      await refreshAll();
      const v = data.verified || {};
      if (v.bsr == null) {
        setAsinFetchErrors((m) => ({
          ...m,
          [p.id]: data.note || 'BSR not listed on Amazon for this item — nothing was invented.',
        }));
      }
      showToast(
        v.bsr
          ? `Real data saved${data.resolvedFromTitle ? ` for ${data.resolvedFromTitle}` : ''} · BSR #${Number(
              v.bsr
            ).toLocaleString()}${v.sellerName ? ` · Seller: ${v.sellerName}` : ''}${v.isFba ? ' · FBA' : ''}`
          : data.note || 'BSR not listed on Amazon for this item — nothing was invented.'
      );
      return {
        ok: true,
        product: (data.product as EnrichedProduct) || null,
        verified: data.verified || null,
        note: data.note || null,
      };
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      const msg = aborted
        ? 'Fetch timed out after 30s — Amazon did not answer. Nothing was invented; try again.'
        : 'Network error while fetching real Amazon data — nothing was invented.';
      setAsinFetchErrors((m) => ({ ...m, [p.id]: msg }));
      showToast(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      clearTimeout(timer);
      setAsinFetchingIds((ids) => ids.filter((id) => id !== p.id));
    }
  };

  const handleNewManualProduct = async () => {
    const targetPlatform = tab === 'shopify' ? 'shopify' : 'amazon';
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `New ${targetPlatform === 'shopify' ? 'Shopify' : 'Amazon'} Product Draft`,
        brand: '',
        platform: targetPlatform,
        category: selectedCategory !== 'all' ? selectedCategory : 'home_kitchen',
        sellingPrice: { value: null, status: 'missing', source: 'Enter target selling price' },
        supplierCost: { value: null, status: 'missing', source: 'Enter verified supplier quote' },
        weightLb: { value: null, status: 'missing', source: 'Enter packaged weight (lb)' },
        shippingMode: meta?.settings.defaultShippingMode || 'sea_ddp',
        customsDutyRate: 0.03,
        adTacosRate: 0.1,
        shopifyPlan: meta?.settings.defaultShopifyPlan || 'basic',
      }),
    });
    if (res.ok) {
      const blank: EnrichedProduct = await res.json();
      setActiveProduct(blank);
      setTab('calculator');
      showToast('Created new draft — missing fields honestly marked MISSING');
    }
  };

  /**
   * SAVE = INSTANT (optimistic).
   * The bookmark icon, the toast and the Saved counters update in 0ms; the API call runs in the
   * background and is only reverted if the server actually rejects it.
   */
  const handleSaveProduct = async (p: EnrichedProduct) => {
    if (savedItems.some((sv) => sv.id === p.id)) return; // already saved — nothing to do
    // ---- SaaS plan limit: free visitors track up to 5 products (Pro/Owner/VIP = unlimited) ----
    const SAVED_LIMIT = ent?.saved ?? 5; // -1 = unlimited
    if (SAVED_LIMIT !== -1 && savedItems.length >= SAVED_LIMIT) {
      openUpgradeModal(
        ent?.tier === 'pro'
          ? `Pro tracks up to ${SAVED_LIMIT} saved products. Upgrade to Pro Plus ($39/mo) for an unlimited watchlist.`
          : `Your ${ent?.label || 'Free'} plan tracks up to ${SAVED_LIMIT} saved products. Upgrade to Pro Plus ($39/mo) for an unlimited watchlist.`,
      );
      return;
    }
    const snapshot = savedItems;
    pendingSaveIdsRef.current.add(p.id);
    pendingDeleteIdsRef.current.delete(p.id);
    setSavedItems((items) => [{ ...p, isSaved: true }, ...items]);
    showToast(authUser ? `Saved to ${authUser.email}'s Watchlist` : 'Saved to Watchlist');
    try {
      const res = await fetch('/api/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        body: JSON.stringify(p),
      });
      if (res.status === 402) {
        let reason = 'Upgrade to Pro ($19/mo) to save unlimited products.';
        try {
          const body = await res.json();
          if (body?.error) reason = body.error;
        } catch { /* keep default */ }
        pendingSaveIdsRef.current.delete(p.id);
        setSavedItems(snapshot);
        openUpgradeModal(reason);
        return;
      }
      if (!res.ok) throw new Error('save rejected');
      let saved: EnrichedProduct | null = null;
      try { saved = await res.json(); } catch { saved = null; } // a non-JSON body must not undo the save
      if (saved) {
        setSavedItems((items) => items.map((sv) => (sv.id === (saved!.id || p.id) ? { ...sv, ...saved! } : sv)));
        setActiveProduct((cur) => (cur && cur.id === saved!.id ? saved! : cur));
      }
      refreshAll(); // background sync — never blocks the UI
    } catch {
      pendingSaveIdsRef.current.delete(p.id);
      setSavedItems(snapshot); // revert only on real failure
      showToast('Could not save — server rejected it. Nothing was changed.');
    }
  };

  /** UNSAVE = INSTANT (optimistic), same revert-on-failure rule. */
  const handleDeleteSaved = async (id: string) => {
    const snapshot = savedItems;
    pendingDeleteIdsRef.current.add(id);
    pendingSaveIdsRef.current.delete(id);
    setSavedItems((items) => items.filter((sv) => sv.id !== id));
    showToast('Removed from Saved Watchlist');
    try {
      const res = await fetch(`/api/saved/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getRequestHeaders(),
      });
      if (!res.ok) throw new Error('delete rejected');
      refreshAll();
    } catch {
      pendingDeleteIdsRef.current.delete(id);
      setSavedItems(snapshot);
      showToast('Could not remove — server rejected it. Restored.');
    }
  };

  /** Bookmark toggle used by the product cards: saved → remove, not saved → save. */
  const handleToggleSaveProduct = (p: EnrichedProduct) => {
    if (savedItems.some((sv) => sv.id === p.id)) return handleDeleteSaved(p.id);
    return handleSaveProduct(p);
  };

  const handleToggleCompare = async (p: EnrichedProduct) => {
    const exists = compareItems.some((c) => c.id === p.id);
    const COMPARE_LIMIT = ent?.compare ?? 4;
    if (!exists && compareItems.length >= COMPARE_LIMIT) {
      showToast(
        COMPARE_LIMIT >= 4
          ? 'Max 4 products in comparison — remove one first'
          : `Your plan compares up to ${COMPARE_LIMIT} products. Upgrade to Pro Plus ($39/mo) for 4-item side-by-side compare.`,
      );
      if (COMPARE_LIMIT < 4) openUpgradeModal(`Side-by-side comparison is limited to ${COMPARE_LIMIT} products on your plan. Pro Plus ($39/mo) unlocks 4-item compare, unlimited saved items and CSV export.`);
      return;
    }
    // ---- optimistic: the column appears / disappears immediately ----
    const snapshot = compareItems;
    if (exists) {
      pendingCompareRemoveRef.current.add(p.id);
      pendingCompareAddRef.current.delete(p.id);
      setCompareItems((items) => items.filter((c) => c.id !== p.id));
      showToast('Removed from Comparison');
    } else {
      pendingCompareAddRef.current.set(p.id, p);
      pendingCompareRemoveRef.current.delete(p.id);
      setCompareItems((items) => [...items, p]);
      showToast('Added to Comparison');
    }
    const nextIds = exists
      ? snapshot.filter((c) => c.id !== p.id).map((c) => c.id)
      : [...snapshot.map((c) => c.id), p.id];

    try {
      if (!p.isSaved && !p.isReferenceSample && !p.isLiveStoreFeed) {
        fetch('/api/saved', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-saved-implicit': '1' },
          body: JSON.stringify(p),
        }).catch(() => undefined);
      }
      const res = await fetch('/api/compare', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: nextIds }),
      });
      if (!res.ok) throw new Error('compare rejected');
      setActiveProduct((cur) => (cur && cur.id === p.id ? { ...cur, isCompared: !exists } : cur));
      refreshAll(); // background — never blocks the picker
    } catch {
      pendingCompareAddRef.current.delete(p.id);
      pendingCompareRemoveRef.current.delete(p.id);
      setCompareItems(snapshot); // revert only on real failure
      showToast('Could not update the comparison — server rejected it. Nothing was changed.');
    }
  };

  const handleInspectProduct = (p: EnrichedProduct) => {
    setActiveProduct(p);
    setTab('calculator');
  };

  const handleQuickCostUpdate = async (
    p: EnrichedProduct,
    supplierCostUsd: number,
    status: 'verified' | 'estimated' = 'verified',
    source?: string
  ) => {
    const payload = {
      ...p,
      supplierCost: {
        value: supplierCostUsd,
        status,
        source: source || 'User-entered supplier quote (quick card calc)',
      },
    };
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated: EnrichedProduct = await res.json();
      setAllCatalog((prev) => prev.map((item) => (item.id === p.id ? updated : item)));
      if (activeProduct?.id === p.id) setActiveProduct(updated);
      const profit = updated.financials.active.netProfit.value;
      const margin = updated.financials.active.marginPct.value;
      if (profit !== null) {
        showToast(`Profit updated: $${profit.toFixed(2)}/unit (${margin}% margin)`);
      } else {
        showToast('Supplier cost applied — open Calculator to set missing weight');
      }
    }
  };

  // Separate marketplace lists (Amazon / Shopify / TikTok Shop / eBay) + Category counts
  const amazonProducts = allCatalog.filter((p) => p.platform === 'amazon');
  const shopifyProducts = allCatalog.filter((p) => p.platform === 'shopify');
  const tiktokProducts = allCatalog.filter((p) => p.platform === 'tiktok');
  const ebayProducts = allCatalog.filter((p) => p.platform === 'ebay');
  // Public visitors only receive 5 cards, but we still show the true catalog size
  const amazonCount = Math.max(amazonProducts.length, serverTotals.amazon);
  const shopifyCount = Math.max(shopifyProducts.length, serverTotals.shopify);
  const tiktokCount = Math.max(tiktokProducts.length, serverTotals.tiktok || 0);
  const ebayCount = Math.max(ebayProducts.length, serverTotals.ebay || 0);
  const productsForTab = (target: Tab): EnrichedProduct[] => {
    if (target === 'shopify') return shopifyProducts;
    if (target === 'tiktok') return tiktokProducts;
    if (target === 'ebay') return ebayProducts;
    return amazonProducts;
  };
  const fullSectionCount = Math.max(
    sectionBaseProductsCount(),
    0
  );
  function sectionBaseProductsCount() {
    if (tab === 'shopify') return Math.max(shopifyProducts.length, serverTotals.shopify);
    if (tab === 'tiktok') return Math.max(tiktokProducts.length, serverTotals.tiktok || 0);
    if (tab === 'ebay') return Math.max(ebayProducts.length, serverTotals.ebay || 0);
    return Math.max(amazonProducts.length, serverTotals.amazon);
  }

  const sectionBaseProducts = productsForTab(tab);
  const categoryCounts: Record<string, number> = {};
  for (const p of sectionBaseProducts) {
    categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
  }

  // Counts for the Dashboard's single slim category pill row (all four marketplaces combined).
  const dashboardCategoryCounts: Record<string, number> = {};
  for (const p of allCatalog) {
    dashboardCategoryCounts[p.category] = (dashboardCategoryCounts[p.category] || 0) + 1;
  }

  const hasActiveAdvancedFilters =
    pricePreset !== 'all' ||
    minPrice !== '' ||
    maxPrice !== '' ||
    minScore > 0 ||
    lowCompetitionOnly ||
    highProfitOnly ||
    completeOnly ||
    riskFilter !== 'all';

  const resetAdvancedFilters = () => {
    setPricePreset('all');
    setMinPrice('');
    setMaxPrice('');
    setMinScore(0);
    setLowCompetitionOnly(false);
    setHighProfitOnly(false);
    setCompleteOnly(false);
    setRiskFilter('all');
    setVisibleCount(24);
  };

  // ---------- global product search (Amazon + Shopify + TikTok + eBay, live as you type) ----------
  const trimmedSearch = searchQuery.trim();
  const isSearching = trimmedSearch.length >= 2;
  const searchNeedle = trimmedSearch.toLowerCase();
  const searchPool: EnrichedProduct[] = (() => {
    if (!isSearching) return [];
    const seen = new Set<string>();
    const out: EnrichedProduct[] = [];
    for (const p of [...amazonProducts, ...shopifyProducts, ...tiktokProducts, ...ebayProducts]) {
      if (!p || seen.has(p.id)) continue;
      if (searchMarketplace !== 'all' && (p.platform || 'amazon') !== searchMarketplace) continue;
      seen.add(p.id);
      out.push(p);
    }
    return out;
  })();
  const searchTokens = searchNeedle.split(/\s+/).filter(Boolean);
  let relatedFallback = false;
  const clientMatches = isSearching
    ? (() => {
        const hayOf = (p: EnrichedProduct) =>
          [
            p.title,
            p.brand || '',
            p.asin || '',
            p.category || '',
            p.financials?.categoryLabel || '',
            (p.tags || []).join(' '),
          ]
            .join(' ')
            .toLowerCase();
        const every = searchPool.filter((p) => {
          const hay = hayOf(p);
          return searchTokens.every((t) => hay.includes(t));
        });
        // graceful OR fallback — an extra word must never blank the results
        if (every.length) return every;
        relatedFallback = true;
        return searchPool.filter((p) => {
          const hay = hayOf(p);
          return searchTokens.some((t) => hay.includes(t));
        });
      })()
    : [];
  // Merge the server-wide matches (full 350+ catalogue) with the instant client matches.
  const searchMatches: EnrichedProduct[] = (() => {
    if (!isSearching) return [];
    const seen = new Set(clientMatches.map((p) => p.id));
    const merged = [...clientMatches];
    for (const p of serverSearch.items) {
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        merged.push(p);
      }
    }
    return merged;
  })();
  const searchTotal = Math.max(serverSearch.key === trimmedSearch ? serverSearch.total : 0, searchMatches.length);

  const filteredSectionProducts = (isSearching ? searchMatches : sectionBaseProducts)
    .filter((p) => {
      // when searching, the text match IS the filter — never hide a real match behind another filter
      if (isSearching) return true;
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (riskFilter !== 'all' && p.authenticity.level !== riskFilter) return false;
      if (completeOnly && p.financials.active.netProfit.value === null) return false;

      // Price Range Filter
      const price = p.financials.inputs.sellingPrice.value;
      if (pricePreset === 'under15' && (price === null || price >= 15)) return false;
      if (pricePreset === '15to50' && (price === null || price < 15 || price > 50)) return false;
      if (pricePreset === '50plus' && (price === null || price <= 50)) return false;
      if (minPrice !== '') {
        const minVal = Number(minPrice);
        if (Number.isFinite(minVal) && (price === null || price < minVal)) return false;
      }
      if (maxPrice !== '') {
        const maxVal = Number(maxPrice);
        if (Number.isFinite(maxVal) && (price === null || price > maxVal)) return false;
      }

      // Minimum Winning Score Filter
      if (minScore > 0 && (p.winning?.winningScore ?? 0) < minScore) return false;

      // Low Competition (Green Saturation) Filter
      if (lowCompetitionOnly && p.winning?.saturation?.level !== 'LOW') return false;

      // High Profit Filter (either verified profit >= $5 / ROI >= 20%, OR strong price headroom >= $20 with low brand risk)
      if (highProfitOnly) {
        const net = p.financials.active.netProfit.value;
        const roi = p.financials.active.roiPct.value;
        const margin = p.financials.active.marginPct.value;
        const passesVerifiedProfit =
          (net !== null && net >= 5) ||
          (roi !== null && roi >= 20) ||
          (margin !== null && margin >= 20);
        const passesHeadroom =
          net === null && (p.winning?.breakdown?.profitPts ?? 0) >= 20 && p.authenticity.level !== 'CRITICAL';
        if (!passesVerifiedProfit && !passesHeadroom) return false;
      }

      if (searchQuery.trim()) {
        const hay = `${p.title} ${p.brand || ''} ${p.asin || ''} ${p.financials.categoryLabel} ${(p.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(searchQuery.trim().toLowerCase());
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'winning_score') {
        return (b.winning?.winningScore ?? 0) - (a.winning?.winningScore ?? 0);
      }
      if (sortBy === 'lowest_saturation') {
        return (a.winning?.saturation?.score ?? 50) - (b.winning?.saturation?.score ?? 50);
      }
      if (sortBy === 'monthly_sales') {
        return (b.bsrDemand?.monthlyUnits.value ?? -1) - (a.bsrDemand?.monthlyUnits.value ?? -1);
      }
      if (sortBy === 'yearly_profit') {
        return (b.bsrDemand?.yearlyProfit.value ?? -999999) - (a.bsrDemand?.yearlyProfit.value ?? -999999);
      }
      if (sortBy === 'unit_profit') {
        return (b.financials.active.netProfit.value ?? -999999) - (a.financials.active.netProfit.value ?? -999999);
      }
      if (sortBy === 'roi') {
        return (b.financials.active.roiPct.value ?? -999999) - (a.financials.active.roiPct.value ?? -999999);
      }
      if (sortBy === 'lowest_risk') {
        return a.authenticity.riskScore - b.authenticity.riskScore;
      }
      if (sortBy === 'margin') {
        const marginOf = (p: typeof a) => {
          const price = p.financials.inputs.sellingPrice.value ?? 0;
          const profit = p.financials.active.netProfit.value ?? 0;
          return price > 0 ? (profit / price) * 100 : -999999;
        };
        return marginOf(b) - marginOf(a);
      }
      if (sortBy === 'newest') {
        const ts = (p: typeof a) => Number((p as any).createdAt || (p as any).updatedAt || (p as any).savedAt || 0) || 0;
        return ts(b) - ts(a);
      }
      if (sortBy === 'price_asc') {
        return (a.financials.inputs.sellingPrice.value ?? 999999) - (b.financials.inputs.sellingPrice.value ?? 999999);
      }
      if (sortBy === 'price_desc') {
        return (b.financials.inputs.sellingPrice.value ?? -1) - (a.financials.inputs.sellingPrice.value ?? -1);
      }
      return 0;
    });

  // STRICT 5-CARD FREE PAYWALL: public visitors see the first 5 cards per platform only
  // (the server also refuses to send more than 5 per platform to locked visitors)
  const freeLimitedProducts = isPro ? filteredSectionProducts : filteredSectionProducts.slice(0, FREE_CARDS_LIMIT);

  const hiddenByFreePlanCount = isPro
    ? 0
    : Math.max(lockedCatalogCount, Math.max(0, filteredSectionProducts.length - freeLimitedProducts.length));
  // Every card also reads the device cache of verified /dp results, so a BSR fetched anywhere
  // (outer card OR the Calculator) shows up on every card for that ASIN.
  // A live keyword search overrides the grid with exactly what was found (cached + freshly pulled).
  const searchResultProducts = liveSearch
    ? isPro
      ? liveSearch.items
      : liveSearch.items.slice(0, FREE_CARDS_LIMIT)
    : null;
  const displayedProducts = (searchResultProducts ?? freeLimitedProducts.slice(0, visibleCount)).map((p) =>
    applyLocalRealData(p),
  );
  // How many results exist in total vs. how many are painted right now (drives the
  // "Show all matching results" control — every match is always reachable).
  const totalAvailableProducts = searchResultProducts ? searchResultProducts.length : freeLimitedProducts.length;
  const hasMoreProducts = displayedProducts.length < totalAvailableProducts;
  // One number for every "Showing X results" label: the live payload wins when it belongs to
  // the keyword in the box, otherwise the catalogue match count does.
  const liveResultCount = liveSearch && liveSearch.query === trimmedSearch ? liveSearch.items.length : null;
  const resultsCountForQuery = liveResultCount ?? Math.max(searchTotal, displayedProducts.length);

  const desktopNav: Array<{
    id: Tab;
    label: string;
    Icon: React.FC<{ className?: string }>;
    badge?: number;
    accent?: string;
    proOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard, accent: 'text-emerald-400' },
    { id: 'amazon', label: 'Amazon FBA', Icon: ShoppingBag, badge: amazonCount, accent: 'text-orange-400' },
    { id: 'shopify', label: 'Shopify Live', Icon: Store, badge: shopifyCount, accent: 'text-emerald-400' },
    // Etsy Research — additive module (never replaces an existing tab).
    { id: 'etsy', label: 'Etsy Research', Icon: Sparkles, accent: 'text-emerald-400' },
    { id: 'tiktok', label: 'TikTok Shop', Icon: Music2, badge: tiktokCount, accent: 'text-fuchsia-400' },
    { id: 'ebay', label: 'eBay Live', Icon: Tag, badge: ebayCount, accent: 'text-amber-400' },
    { id: 'alibaba', label: 'Alibaba Sourcing', Icon: Container, accent: 'text-orange-400' },
    { id: 'blackbox', label: 'Black Box Finder', Icon: SlidersHorizontal, badge: allCatalog.length, accent: 'text-cyan-400', proOnly: true },
    { id: 'stores', label: 'Trending Stores', Icon: TrendingUp, badge: (liveFeedMeta?.storesSucceeded || 22) + (meta?.customShopifyStores?.length || 0), accent: 'text-violet-400' },
    { id: 'calculator', label: 'Calculator', Icon: Calculator, accent: 'text-sky-400' },
    { id: 'compare', label: 'Compare', Icon: GitCompare, badge: compareItems.length, accent: 'text-fuchsia-400' },
    { id: 'saved', label: 'Saved', Icon: Bookmark, badge: savedItems.length, accent: 'text-amber-400' },
    // Settings & APIs / Owner Console is INVISIBLE unless the secret /?mkadmin=1 mode is active
    // AND the Master Owner has actually unlocked (server-verified).
    ...(ownerModeActive
      ? [{ id: 'settings' as Tab, label: 'Settings & APIs', Icon: Settings, accent: 'text-amber-400' }]
      : []),
  ];

  // Phones: Dashboard · Amazon · Shopify · Calculator · Saved (Black Box / Trending Stores / Compare live in the ☰ drawer)
  // Keep the exact same five phone tabs (Dashboard · Amazon · Shopify · Calculator · Saved) — the
  // new TikTok / eBay tabs sit in the ☰ drawer right below Shopify, exactly like desktop.
  // Phones keep EXACTLY the same five tabs as before, selected by id (so adding a tab such as
  // Etsy Research can never shift them).
  const mobileNavIds=['dashboard','amazon','shopify','calculator','saved'];
  const mobileNav = mobileNavIds
    .map((id) => desktopNav.find((t) => t.id === id))
    .filter((t): t is (typeof desktopNav)[number] => Boolean(t));
  const rates = meta?.fx.rates || { USD: 1 };
  const scraperCount = meta?.settings.apiKeys.scraperKeyCount ?? (meta?.settings.apiKeys.hasScraperApi ? 1 : 0);
  const activeAmazonProvider = hasByokKey
    ? 'BYOK ScraperAPI'
    : scraperCount > 1
    ? `ScraperAPI (${scraperCount}-Key Auto-Rotate)`
    : scraperCount === 1
    ? 'ScraperAPI'
    : meta?.settings.apiKeys.hasRapidApi
    ? 'RapidAPI'
    : meta?.settings.apiKeys.hasBrightData
    ? 'Bright Data'
    : meta?.settings.apiKeys.hasRainforest
    ? 'Rainforest'
    : null;

  // Debounced server-side search — keeps search accurate across the WHOLE catalogue
  // (including products the current plan hasn't loaded into the browser yet).
  useEffect(() => {
    if (!isSearching) {
      setServerSearch({ key: '', total: 0, items: [] });
      return;
    }
    let cancelled = false;
    const handle = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/catalog?q=${encodeURIComponent(trimmedSearch)}&platform=all&includeLive=false`,
          { headers: getRequestHeaders(), credentials: 'same-origin' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setServerSearch({
          key: trimmedSearch,
          total: Number(data.total) || (data.items?.length ?? 0),
          items: Array.isArray(data.items) ? data.items : [],
        });
      } catch {
        /* offline / blocked → the instant client matches still show */
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [trimmedSearch, isSearching]);

  // Typing NEVER scrolls the page (the mobile keyboard must not be yanked around). We only make
  // sure the results grid exists — i.e. leave a home/analytics tab for the product list — and the
  // one-and-only scroll happens later, on an explicit submit (see handleUniversalSearch).
  useEffect(() => {
    if (!isSearching) return;
    setTab((currentTab) => {
      const gridTabs: Tab[] = ['amazon', 'shopify', 'tiktok', 'ebay', 'calculator', 'settings', 'blackbox', 'stores', 'compare', 'saved'];
      return gridTabs.includes(currentTab) ? currentTab : 'amazon';
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSearching]);

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100 flex flex-col lg:flex-row">
      {/* ==================== DESKTOP LEFT SIDEBAR (clean, no count pills) ==================== */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[232px] lg:shrink-0 border-r border-[#1E293B] bg-[#0B0F14] px-3 py-4 sticky top-0 h-screen">
        {/* Brand: logo DP + name */}
        <div className="flex items-center gap-2.5 px-1.5 pb-5">
          <img
            src="/logo-mark.png"
            alt="Mk EcomResearch Pro logo"
            width={40}
            height={40}
            className="w-10 h-10 rounded-full object-cover ring-2 ring-emerald-500/40 shadow-lg shadow-emerald-500/10 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[12px] font-extrabold tracking-tight text-white leading-tight whitespace-nowrap">
              Mk <span className="text-white">EcomResearch</span>
            </div>
            <div className="text-[11px] font-extrabold tracking-wide text-emerald-400 leading-tight">Pro</div>
          </div>
        </div>

        {/* Clean nav — icons + labels only, soft emerald highlight on the active tab */}
        <nav className="space-y-1 flex-1 overflow-y-auto no-scrollbar">
          {desktopNav
            .filter((n) => n.id !== 'settings')
            .map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    if (MARKETPLACE_TABS.includes(id as MarketplaceTab)) setSelectedCategory('all');
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${
                    active
                      ? 'bg-emerald-500/12 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-[#131A22]'
                  }`}
                >
                  <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
        </nav>

        {/* Settings + account — the Settings entry is Master Owner only */}
        <div className="pt-2.5 mt-2 space-y-1.5 border-t border-[#1E293B]">
          <button
            type="button"
            onClick={() => setHunterOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-fuchsia-500/10 hover:bg-fuchsia-500/15 border border-fuchsia-500/30 text-[12.5px] font-bold text-fuchsia-200 transition-colors"
            title="Ask AI Hunter — describe what you want in plain English"
          >
            <Sparkles className="w-4 h-4 text-fuchsia-300 shrink-0" />
            <span className="truncate">AI Hunter</span>
            {!aiHunterUnlocked && <Lock className="w-3 h-3 ml-auto text-fuchsia-300/70 shrink-0" />}
          </button>
          <XrayScanButton onClick={() => setXrayOpen(true)} unlocked={xrayUnlocked} variant="sidebar" />
          <InstallAppButton variant="sidebar" />

          {!isPro ? (
            <button
              type="button"
              onClick={() => openUpgradeModal()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[12.5px] font-extrabold transition-colors"
            >
              <Crown className="w-3.5 h-3.5" />
              Upgrade to Pro ($19/mo)
            </button>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                {isAdminUnlocked ? 'Owner · Unlimited' : 'Pro Plan Active'}
              </div>
              {isAdminUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    clearOwnerPin();
                    fetch('/api/admin/lock', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
                    setIsAdminUnlocked(false);
                    refreshAll();
                    showToast('Switched to Public Free-User Preview');
                  }}
                  className="text-[10px] text-slate-400 hover:text-amber-300 underline decoration-dotted"
                >
                  Preview as Free User
                </button>
              )}
            </div>
          )}

          {/* Settings & APIs — visible ONLY in Owner Mode, directly under Owner · Unlimited */}
          {ownerModeActive && (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                tab === 'settings' ? 'bg-emerald-500/12 text-white' : 'text-slate-400 hover:text-white hover:bg-[#131A22]'
              }`}
            >
              <Settings className={`w-[17px] h-[17px] shrink-0 ${tab === 'settings' ? 'text-emerald-400' : 'text-slate-400'}`} />
              Settings &amp; APIs
            </button>
          )}

          {authUser ? (
            <div className="rounded-xl bg-[#131A22] border border-[#1E293B] px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-white truncate flex items-center gap-1">
                  <User className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="truncate">{authUser.name}</span>
                </div>
                <div className="text-[10px] text-slate-500 truncate">{authUser.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-[#1B2530] shrink-0"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#131A22] hover:bg-[#1B2530] border border-[#1E293B] text-[12px] font-bold text-slate-200 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-emerald-400" />
              Log In / Sign Up Free
            </button>
          )}

          <div>
            <div className="text-[9.5px] uppercase tracking-wider text-slate-500 font-bold px-1 mb-1">
              Display Currency
            </div>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl bg-[#131A22] border border-[#1E293B] px-2.5 py-1.5 text-[11.5px] font-semibold text-white focus:outline-none focus:border-emerald-500"
            >
              {Object.keys(rates).map((c) => (
                <option key={c} value={c}>
                  {c} {c !== 'USD' ? `(1 USD = ${rates[c]})` : '(Base)'}
                </option>
              ))}
            </select>
          </div>

          {/* Emerald promo card */}
          <div className="relative mt-2 rounded-xl overflow-hidden border border-emerald-500/30 bg-gradient-to-br from-[#0E2A22] via-[#0C1F1A] to-[#0B0F14] px-3 pt-3.5 pb-3">
            <div className="pointer-events-none absolute -bottom-8 -right-6 w-24 h-24 rounded-full bg-emerald-500/15 blur-2xl" />
            <div className="relative flex items-start gap-2">
              <TrendingUp className="w-7 h-7 text-emerald-400 shrink-0" strokeWidth={2.2} />
              <div>
                <div className="text-[12px] font-extrabold text-white leading-tight">Find Winning</div>
                <div className="text-[12px] font-extrabold text-white leading-tight">Products Faster</div>
                <div className="text-[9.5px] text-emerald-300/80 mt-1">Research. Analyze. Grow.</div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full overflow-x-clip">
        {/* ==================== TOP HEADER BAR ==================== */}
        <header className="sticky top-0 z-30 bg-[#0B0F14]/95 backdrop-blur-md border-b border-[#1E293B] safe-top">
          <div className="flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2.5">
            {/* Hamburger — full navigation drawer on phones */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden -ml-1 p-2 rounded-xl text-slate-300 hover:text-white hover:bg-[#131A22] shrink-0"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              title="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Brand (mobile / tablet) */}
            <div className="flex items-center gap-2 lg:hidden shrink-0">
              <img
                src="/logo-mark.png"
                alt="Mk EcomResearch Pro logo"
                width={32}
                height={32}
                className="w-8 h-8 rounded-full object-cover ring-2 ring-emerald-500/40 shrink-0"
              />
              <span className="hidden sm:block text-[12px] font-extrabold text-white whitespace-nowrap">
                Mk EcomResearch <span className="text-emerald-400">Pro</span>
              </span>
            </div>

            {/* ===== TWO CLEAN SEARCH MODES =====
                Desktop: keyword bar + compact ASIN box side by side.
                Phones: one bar with a [Keyword | ASIN] pill switch inside it, so both are 1 tap away. */}

            {/* ---- phones: single bar + segmented mode pill ---- */}
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                if (searchMode === 'keyword') handleMasterSearch(searchQuery);
                else if (asinInput.trim()) handleMasterSearch(asinInput.trim());
              }}
              className="sm:hidden order-last w-full"
            >
              <div className="flex items-center gap-1.5 rounded-full bg-[#131A22] border border-[#1E293B] pl-1 pr-1 py-1 focus-within:border-emerald-500/60">
                <div className="flex items-center rounded-full bg-[#0B0F14] border border-[#1E293B] p-0.5 shrink-0" role="tablist" aria-label="Search mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={searchMode === 'keyword'}
                    onClick={() => setSearchMode('keyword')}
                    className={`px-1.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                      searchMode === 'keyword' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    Keyword
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={searchMode === 'asin'}
                    onClick={() => setSearchMode('asin')}
                    className={`px-1.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                      searchMode === 'asin' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    ASIN
                  </button>
                </div>
                {searchMode === 'keyword' ? (
                  <input
                    type="text"
                    inputMode="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setVisibleCount(24);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setLiveSearch(null);
                        setSearchQuery('');
                      }
                    }}
                    placeholder={searchMode === 'keyword' ? 'Search keyword…' : ''}
                    aria-label="Search products by keyword"
                    className="flex-1 min-w-0 bg-transparent px-1 text-[16px] leading-tight text-white placeholder-slate-500 focus:outline-none"
                  />
                ) : (
                  <input
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    value={asinInput}
                    onChange={(e) => setAsinInput(e.target.value.toUpperCase())}
                    placeholder="Paste ASIN…"
                    aria-label="Look up an Amazon ASIN"
                    className="flex-1 min-w-0 bg-transparent px-1 text-[16px] leading-tight text-white placeholder-slate-500 focus:outline-none"
                  />
                )}
                <button
                  type="submit"
                  aria-label={searchMode === 'keyword' ? 'Search live Amazon and Shopify' : 'Fetch this Amazon ASIN'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors shrink-0"
                >
                  {searchBusy || fetchingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" strokeWidth={2.6} />}
                </button>
              </div>
            </form>

            {/* ---- desktop: keyword bar + dedicated ASIN lookup ---- */}
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                handleMasterSearch(searchQuery);
              }}
              className="hidden sm:block relative flex-1 min-w-[180px]"
            >
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(24);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleMasterSearch(searchQuery);
                  }
                  if (e.key === 'Escape') {
                    setLiveSearch(null);
                    setSearchQuery('');
                  }
                }}
                placeholder="Search ANY keyword"
                aria-label="Search products by keyword (e.g. watch, skincare)"
                className="w-full rounded-full bg-[#131A22] border border-[#1E293B] pl-10 pr-12 py-2.5 text-[16px] lg:text-[13px] leading-tight text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 transition-colors"
              />
              <button
                type="submit"
                aria-label="Search live Amazon and Shopify"
                title="Search live Amazon & Shopify by keyword"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
              >
                {searchBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" strokeWidth={2.6} />}
              </button>
            </form>

            {/* ---- desktop: dedicated Amazon ASIN lookup → /dp/{asin} analysis ---- */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (asinInput.trim()) handleMasterSearch(asinInput.trim());
              }}
              className="hidden sm:block relative w-[136px] lg:w-[192px] 2xl:w-[224px] shrink-0"
            >
              <Barcode className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoCapitalize="characters"
                value={asinInput}
                onChange={(e) => setAsinInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (asinInput.trim()) handleMasterSearch(asinInput.trim());
                  }
                }}
                placeholder="Paste ASIN"
                aria-label="Amazon ASIN lookup"
                title="Paste an Amazon ASIN (e.g. B0GVQ6NYR3) to fetch its live /dp page and profit analysis"
                className="w-full rounded-full bg-[#131A22] border border-[#1E293B] pl-8 pr-[86px] py-2.5 text-[16px] lg:text-[12px] leading-tight text-white placeholder-slate-500 focus:outline-none focus:border-sky-500/60 transition-colors uppercase"
              />
              <button
                type="submit"
                disabled={fetchingUrl || !asinInput.trim()}
                aria-label="Fetch this Amazon ASIN"
                className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-[10.5px] font-extrabold transition-colors"
              >
                {fetchingUrl ? <Loader2 className="w-3 h-3 animate-spin" /> : <Barcode className="w-3 h-3" />}
                <span className="hidden lg:inline">Fetch</span>
              </button>
            </form>

            {/* ✨ Ask AI Hunter — on demand, next to Xray Scan (never crowds the home screen) */}
            <button
              type="button"
              onClick={() => setHunterOpen(true)}
              title="Ask AI Hunter — plain-English product finder"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-fuchsia-500/12 hover:bg-fuchsia-500/20 border border-fuchsia-500/35 text-[11.5px] font-extrabold text-fuchsia-200 transition-colors shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">AI Hunter</span>
            </button>

            {/* Xray Market Scan — desktop pill (phones reach it from the ☰ drawer + full-width bar) */}
            <XrayScanButton onClick={() => setXrayOpen(true)} unlocked={xrayUnlocked} variant="header" />

            {/* Sort by (desktop) */}
            <div className="hidden md:flex items-center gap-1.5 shrink-0 rounded-full bg-[#131A22] border border-[#1E293B] pl-3 pr-1 py-1">
              <span className="hidden xl:inline text-[11px] font-semibold text-slate-500 whitespace-nowrap">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as typeof sortBy);
                  setVisibleCount(24);
                }}
                className="bg-transparent text-[12px] font-bold text-white py-1 pr-1 focus:outline-none cursor-pointer"
              >
                <option value="monthly_sales">Most Sales</option>
                <option value="margin">Highest Margin</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="newest">Newest</option>
                <option value="default">Featured</option>
                <option value="winning_score">Highest Winning Score</option>
                <option value="lowest_saturation">Lowest Saturation</option>
                <option value="yearly_profit">Highest Yearly Profit</option>
                <option value="unit_profit">Highest Unit Profit</option>
                <option value="roi">Highest ROI %</option>
                <option value="lowest_risk">Lowest Brand Risk</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>

            {/* Upgrade + account */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!isPro ? (
                <button
                  type="button"
                  onClick={() => openUpgradeModal()}
                  title="Upgrade your research plan"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 text-[11.5px] font-extrabold tracking-tight shadow-lg shadow-emerald-500/20 transition-colors"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Upgrade
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openUpgradeModal()}
                  title="Your current plan"
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-[11.5px] font-extrabold transition-colors ${
                    isAdminUnlocked
                      ? 'bg-amber-500/12 border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                      : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/20'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  {planBadgeLabel}
                </button>
              )}

              {authUser ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full bg-[#131A22] border border-[#1E293B] text-[11px]">
                  <span className="font-bold text-white max-w-[80px] truncate hidden sm:inline">{authUser.name}</span>
                  <span
                    className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${
                      isPro ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#1E293B] text-slate-300'
                    }`}
                  >
                    {isPro ? 'PRO' : 'FREE'}
                  </span>
                  <button type="button" onClick={handleSignOut} className="text-slate-400 hover:text-rose-300" title="Sign Out">
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#131A22] hover:bg-[#1B2530] border border-[#1E293B] text-[11.5px] font-bold text-slate-200 transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden xs:inline sm:inline">Log In</span>
                </button>
              )}

              {/* Live pull / New product (kept) */}
              <button
                type="button"
                onClick={handleNewManualProduct}
                title="New Product / Live Pull"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
              </button>

              {/* Install App (mobile) — native prompt or iOS/macOS instructions */}
              <div className="lg:hidden">
                <InstallAppButton variant="mobile" />
              </div>

              {/* Settings (mobile) — Master Owner only */}
              {ownerModeActive && (
              <button
                type="button"
                onClick={() => setTab('settings')}
                title="Owner Console"
                className={`lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-full border transition-colors ${
                  tab === 'settings'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#131A22] text-slate-400 border-[#1E293B]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
              )}
            </div>
          </div>

          {/* Compact nav for tablet / small laptop (640–1023px) — no count pills */}
          <nav className="sm:flex lg:hidden hidden items-center gap-1.5 overflow-x-auto no-scrollbar px-3 pb-2">
            {desktopNav.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (MARKETPLACE_TABS.includes(id as MarketplaceTab)) setSelectedCategory('all');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap border transition-colors ${
                  tab === id
                    ? 'bg-emerald-500/12 text-white border-emerald-500/40'
                    : 'bg-[#131A22] text-slate-400 border-[#1E293B] hover:text-white'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${tab === id ? 'text-emerald-400' : 'text-slate-400'}`} />
                {label}
              </button>
            ))}
          </nav>

          {/* Compact sort for phones */}
          <div className="md:hidden flex items-center gap-2 px-3 pb-2 overflow-x-auto no-scrollbar">
            {/* ← Back — one tap out of any sub-page in the installed PWA / mobile browser */}
            {tab !== 'dashboard' && (
              <button
                type="button"
                onClick={() => {
                  const back = lastMainTabRef.current;
                  setTab(tab === 'calculator' && back && back !== 'calculator' ? back : 'dashboard');
                  setSelectedCategory('all');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#131A22] border border-[#1E293B] text-slate-200 active:bg-[#1B2530] text-[10.5px] font-extrabold shrink-0"
                aria-label="Back to previous page"
                title="Back"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            <button
              type="button"
              onClick={() => openUpgradeModal()}
              className={`sm:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[10.5px] font-extrabold shrink-0 ${
                isPro
                  ? 'bg-emerald-500/12 border border-emerald-500/35 text-emerald-200'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow shadow-emerald-500/20'
              }`}
              title={isPro ? 'Your current plan' : 'Upgrade your research plan'}
            >
              <Crown className="w-3 h-3" /> {isPro ? planBadgeLabel : 'Upgrade'}
            </button>
            <div className="ml-auto flex items-center gap-1 rounded-full bg-[#131A22] border border-[#1E293B] pl-2.5 pr-1 py-0.5 shrink-0">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as typeof sortBy);
                  setVisibleCount(24);
                }}
                className="bg-transparent text-[11px] font-bold text-white py-1 focus:outline-none"
              >
                <option value="monthly_sales">Most Sales</option>
                <option value="margin">Highest Margin</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="newest">Newest</option>
                <option value="winning_score">Winning Score</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="bg-transparent text-[11px] font-bold text-emerald-300 py-1 border-l border-[#1E293B] pl-1 focus:outline-none"
              >
                {Object.keys(rates).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* Main Scroll Area */}
        <main className="flex-1 px-3 sm:px-5 py-4 w-full max-w-[1400px] mx-auto pb-20 sm:pb-8 min-w-0">
          {isOffline || (liveUnreachable && allCatalog.length === 0) ? (
            <OfflineNotice
              offline={isOffline}
              retrying={offlineRetrying}
              onRetry={retryConnection}
              lastError={fetchError}
            />
          ) : bootSlow && (loading || !meta) && allCatalog.length === 0 ? (
            <StartupSkeleton />
          ) : (
            <>
              {/* ==================== DASHBOARD HOME ==================== */}
              {tab === 'dashboard' && (
                <ErrorBoundary sectionName="Dashboard">
                  <DashboardView
                    products={allCatalog}
                    stats={dashboardStats}
                    currency={currency}
                    rates={rates}
                    isPro={isPro}
                    freeLimit={FREE_CARDS_LIMIT}
                    lockedCount={lockedCatalogCount}
                    totalProducts={Math.max(serverTotals.total || 0, allCatalog.length)}
                    amazonTotal={serverTotals.amazon}
                    shopifyTotal={serverTotals.shopify}
                    tiktokTotal={serverTotals.tiktok}
                    ebayTotal={serverTotals.ebay}
                    savedItems={savedItems}
                    compareItems={compareItems}
                    onNavigate={(t) => {
                      setTab(t as Tab);
                      if (MARKETPLACE_TABS.includes(t as MarketplaceTab)) setSelectedCategory('all');
                    }}
                    onSave={handleSaveProduct}
                    onToggleSave={handleToggleSaveProduct}
                    onToggleCompare={handleToggleCompare}
                    onCalculateProfit={handleInspectProduct}
                    onFetchAsinData={handleFetchAsinData}
                    asinFetchingIds={asinFetchingIds}
                    asinFetchErrors={asinFetchErrors}
                    onUpgrade={() => openUpgradeModal()}
                    onRedeem={() => setVipModalOpen(true)}
                    categoryCounts={dashboardCategoryCounts}
                    selectedCategory={selectedCategory}
                    onSelectCategory={setSelectedCategory}
                  />
                </ErrorBoundary>
              )}

              {/* ============ DEDICATED MARKETPLACE SECTIONS (Amazon · Shopify · TikTok · eBay) ============ */}
              {MARKETPLACE_TABS.includes(tab as MarketplaceTab) && (
                <div className="flex flex-col gap-3">
                  {/* While a search is live the RESULTS come first: the dashboard widgets below are
                      pushed under them with order-last, so nothing has to be scrolled into view. */}
                  {/* Phones: Xray Market Scan bar (the header pill is desktop-only) */}
                  <div className="sm:hidden flex gap-2">
                    <button
                      type="button"
                      onClick={() => setXrayOpen(true)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-cyan-500/12 border border-cyan-500/35 text-[12px] font-extrabold text-cyan-200"
                    >
                      <ScanLine className="w-4 h-4" /> Xray Scan
                      {!xrayUnlocked && <Lock className="w-3.5 h-3.5 opacity-80" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHunterOpen(true)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-fuchsia-500/12 border border-fuchsia-500/35 text-[12px] font-extrabold text-fuchsia-200"
                    >
                      <Sparkles className="w-4 h-4" /> AI Hunter
                    </button>
                  </div>


                  {/* 0. MARKETPLACE-SCOPED KEYWORD SEARCH — All / Amazon / Shopify / TikTok / eBay.
                      Picking a marketplace re-scopes both the instant client match and the live pull. */}
                  <div className="flex flex-wrap items-center gap-1.5 py-0.5">
                    <span className="hidden sm:inline shrink-0 text-[10px] font-bold uppercase text-slate-500 pl-1">
                      Search in:
                    </span>
                    {(
                      [
                        { id: 'all', label: 'All', accent: 'bg-emerald-500 text-slate-950' },
                        { id: 'amazon', label: 'Amazon', accent: 'bg-orange-500 text-slate-950' },
                        { id: 'shopify', label: 'Shopify', accent: 'bg-emerald-500 text-slate-950' },
                        { id: 'tiktok', label: 'TikTok', accent: 'bg-fuchsia-500 text-white' },
                        { id: 'ebay', label: 'eBay', accent: 'bg-sky-500 text-slate-950' },
                      ] as const
                    ).map((opt) => {
                      const active = searchMarketplace === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSearchMarketplace(opt.id);
                            setSelectedCategory('all');
                            setVisibleCount(24);
                            if (opt.id !== 'all') setTab(opt.id as Tab);
                          }}
                          className={`shrink-0 px-2 sm:px-2.5 py-1 rounded-full text-[10.5px] sm:text-[11px] font-extrabold border transition-colors ${
                            active
                              ? `${opt.accent} border-transparent`
                              : 'bg-[#131A22] text-slate-300 border-[#1E293B] hover:border-[#2A3A4D]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                    {searchMarketplace !== 'all' && (
                      <span
                        className="shrink-0 text-[10px] font-semibold text-slate-500"
                        title={`Live source: ${meta?.marketplaceLive?.[searchMarketplace] || 'ScraperAPI'}`}
                      >
                        · live pulls limited to{' '}
                        {searchMarketplace === 'tiktok'
                          ? 'TikTok Shop'
                          : searchMarketplace === 'ebay'
                            ? 'eBay US'
                            : searchMarketplace === 'shopify'
                              ? 'Shopify stores'
                              : 'Amazon US'}
                        {meta?.marketplaceLive?.[searchMarketplace] ? ` (${meta.marketplaceLive[searchMarketplace]})` : ''}
                      </span>
                    )}
                  </div>

                  {/* 1. SLIM TOOLBAR — the bulky "Winning Product Research" search card is gone.
                      One line: live status + the 1-tap quick-pull pills (they run the same master search). */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    <span className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {tab === 'shopify'
                        ? `Live Stores · ${shopifyCount} products`
                        : tab === 'tiktok'
                          ? `TikTok Shop · ${tiktokCount} viral products`
                          : tab === 'ebay'
                            ? `eBay US · ${ebayCount} high-margin listings`
                            : 'US Marketplace · Live'}
                    </span>

                    {tab === 'shopify' ? (
                      <button
                        type="button"
                        onClick={handleRefreshLiveFeed}
                        disabled={refreshingLive}
                        className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950 hover:bg-slate-800 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300"
                      >
                        <RefreshCw className={`w-3 h-3 ${refreshingLive ? 'animate-spin' : ''}`} />
                        {refreshingLive ? 'Syncing...' : 'Refresh Stores'}
                      </button>
                    ) : (
                      <>
                        {(tab === 'tiktok' || tab === 'ebay') && (
                          <button
                            type="button"
                            disabled={searchBusy}
                            onClick={() => handleUniversalSearch(searchQuery.trim() || (tab === 'tiktok' ? 'viral' : 'bundle'), tab)}
                            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold transition-colors disabled:opacity-50"
                            title={`Pull live ${tab === 'tiktok' ? 'TikTok Shop trending products' : 'eBay US listings'} for the keyword in the search bar`}
                          >
                            {searchBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                            Search live {tab === 'tiktok' ? 'TikTok' : 'eBay'}
                          </button>
                        )}
                        <span className="shrink-0 text-[10px] font-semibold text-slate-500 uppercase pl-1">Quick pull:</span>
                        {(tab === 'tiktok'
                          ? ['viral slime', 'led lamp', 'skincare serum', 'pet hair remover', 'mini projector']
                          : tab === 'ebay'
                            ? ['iphone unlocked', 'vintage watch', 'lego sealed', 'tool set', 'graphics card']
                            : ['kitchen gadgets', 'beauty skincare', 'pet toys', 'fitness gear', 'phone accessories']
                        ).map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            disabled={searchBusy}
                            onClick={() =>
                              tab === 'tiktok' || tab === 'ebay' ? handleUniversalSearch(kw, tab) : handleMasterSearch(kw)
                            }
                            className="shrink-0 px-2.5 py-1 rounded-full bg-[#131A22] hover:bg-orange-500/20 border border-[#1E293B] hover:border-orange-500/40 text-[11px] font-semibold text-slate-300 hover:text-orange-200 transition-colors disabled:opacity-50"
                          >
                            + {kw}
                          </button>
                        ))}

                      </>
                    )}
                  </div>

                  {fetchError && (
                    <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-xl p-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{fetchError}</span>
                    </div>
                  )}

                  {/* 2. Slim Collapsible Daily Winning Pick Spotlight Strip (Cleanly tucked below search) */}
                  {!isSearching && tab === 'amazon' && dailyPick && (
                    <ErrorBoundary sectionName="Daily Winning Pick">
                      <DailyWinningPickCard
                        dailyPick={dailyPick}
                        currency={currency}
                        rates={rates}
                        onInspect={handleInspectProduct}
                        onSave={handleSaveProduct}
                        isSaved={savedItems.some((sv) => sv.id === dailyPick.product.id)}
                      />
                    </ErrorBoundary>
                  )}

                  {/* 3. Dedicated Category Sections Strip (dashboard only — never pushes results down) */}
                  {!isSearching && <CategoryStrip
                    selected={selectedCategory}
                    counts={categoryCounts}
                    totalCount={sectionBaseProducts.length}
                    onSelect={setSelectedCategory}
                    platform={(MARKETPLACE_TABS.includes(tab as MarketplaceTab) ? tab : 'amazon') as 'amazon' | 'shopify' | 'tiktok' | 'ebay'}
                    onSelectPlatform={(p) => {
                      setTab(p);
                      setSelectedCategory('all');
                    }}
                  />}

                  {/* Risk / Live-search filter bar — dashboard only: while a search is on, nothing filters the results */}
                  {!isSearching && (
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSearching && tab === 'amazon' && activeAmazonProvider && searchQuery.trim().length >= 2 && (
                        <button
                          type="button"
                          disabled={searchBusy}
                          onClick={() => handleUniversalSearch(searchQuery.trim())}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11.5px] font-extrabold shrink-0 transition-colors"
                        >
                          {fetchingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                          Search LIVE Amazon: &ldquo;{searchQuery.trim().slice(0, 18)}&rdquo;
                        </button>
                      )}
                      <select
                        value={riskFilter}
                        onChange={(e) => {
                          setRiskFilter(e.target.value as 'all' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL');
                          setVisibleCount(24);
                        }}
                        className="rounded-full bg-[#131A22] border border-[#1E293B] px-3 py-2 text-[11.5px] font-semibold text-slate-200 focus:outline-none focus:border-emerald-500"
                      >
                        <option value="all">All Risks</option>
                        <option value="LOW">Low Risk (Safe)</option>
                        <option value="MODERATE">Moderate Risk</option>
                        <option value="HIGH">High Risk</option>
                        <option value="CRITICAL">Critical Counterfeit</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setCompleteOnly((v) => !v);
                          setVisibleCount(24);
                        }}
                        className={`px-3.5 py-2 rounded-full text-[11.5px] font-semibold border transition-colors ${
                          completeOnly
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : 'bg-[#131A22] text-slate-300 border-[#1E293B] hover:border-[#2A3A4D]'
                        }`}
                        title="Show only products that already have real supplier cost + full Monthly/Yearly Net Profit"
                      >
                        {completeOnly ? '✓ Complete Profit Only' : 'Complete Profit Ready'}
                      </button>
                      {searchQuery.trim() && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="px-3 py-2 rounded-full text-[11.5px] font-semibold text-slate-400 hover:text-white border border-[#1E293B]"
                        >
                          Clear search
                        </button>
                      )}
                    </div>
                  )}

                  {/* Advanced Winning Filters Row (Price Range, Min Winning Score, Low Competition, High Profit) */}
                  <div className={`rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs ${isSearching ? 'order-last' : ''}`}>
                    {/* Price Range Quick Presets */}
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[10px] font-bold uppercase text-slate-500 mr-0.5">Price:</span>
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'under15', label: '<$15' },
                          { id: '15to50', label: '$15–$50' },
                          { id: '50plus', label: '$50+' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPricePreset(opt.id);
                            setMinPrice('');
                            setMaxPrice('');
                            setVisibleCount(24);
                          }}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            pricePreset === opt.id && !minPrice && !maxPrice
                              ? 'bg-sky-500/20 text-sky-300 border-sky-500/45'
                              : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      <div className="flex items-center gap-1 ml-1">
                        <input
                          type="number"
                          min="0"
                          value={minPrice}
                          onChange={(e) => {
                            setMinPrice(e.target.value);
                            setPricePreset('custom');
                            setVisibleCount(24);
                          }}
                          placeholder="Min $"
                          className="w-16 rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                        />
                        <span className="text-slate-600">–</span>
                        <input
                          type="number"
                          min="0"
                          value={maxPrice}
                          onChange={(e) => {
                            setMaxPrice(e.target.value);
                            setPricePreset('custom');
                            setVisibleCount(24);
                          }}
                          placeholder="Max $"
                          className="w-16 rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>

                    <span className="hidden sm:inline text-slate-800">|</span>

                    {/* Minimum Winning Score Filter */}
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[10px] font-bold uppercase text-slate-500 mr-0.5">Score:</span>
                      {[
                        { val: 0, label: 'Any' },
                        { val: 60, label: '60+' },
                        { val: 70, label: '70+' },
                        { val: 80, label: '80+ Winners' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            setMinScore(opt.val);
                            setVisibleCount(24);
                          }}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            minScore === opt.val
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
                              : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <span className="hidden sm:inline text-slate-800">|</span>

                    {/* 1-Click Winning Chips: Low Competition & High Profit */}
                    <button
                      type="button"
                      onClick={() => {
                        setLowCompetitionOnly((v) => !v);
                        setVisibleCount(24);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        lowCompetitionOnly
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
                          : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:border-emerald-500/35'
                      }`}
                    >
                      {lowCompetitionOnly ? '✓ Low Competition' : 'Low Competition (Green)'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHighProfitOnly((v) => !v);
                        setVisibleCount(24);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        highProfitOnly
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                          : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:border-amber-500/35'
                      }`}
                    >
                      {highProfitOnly ? '✓ High Profit' : 'High Profit ($5+ / 20%+ ROI)'}
                    </button>

                    {hasActiveAdvancedFilters && (
                      <button
                        type="button"
                        onClick={resetAdvancedFilters}
                        className="ml-auto px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-colors"
                      >
                        Reset Filters ✕
                      </button>
                    )}
                  </div>

                  {/* ==================== SEARCH RESULTS HEADER ==================== */}
                  {isSearching && (
                    <div
                      id="product-results-section"
                      className="scroll-mt-32 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] px-3 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] sm:text-[14px] font-extrabold text-white leading-tight">
                          Showing <span className="text-emerald-300">{resultsCountForQuery}</span> result
                          {resultsCountForQuery === 1 ? '' : 's'} for &ldquo;{trimmedSearch}&rdquo;
                        </div>
                        <div className="hidden sm:block text-[10.5px] text-slate-400 mt-0.5">
                          Searched all Amazon &amp; Shopify products — title, brand, ASIN, category and tags
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {tab === 'amazon' && activeAmazonProvider && (
                          <button
                            type="button"
                            disabled={searchBusy}
                            onClick={() => handleUniversalSearch(trimmedSearch)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11.5px] font-extrabold transition-colors disabled:opacity-60"
                          >
                            {fetchingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                            Search LIVE Amazon
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#131A22] border border-[#1E293B] hover:border-[#2A3A4D] text-slate-200 text-[11.5px] font-bold transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                          Clear Search
                        </button>
                      </div>
                    </div>
                  )}

                  {/* LIVE SEARCH IN FLIGHT — explicit skeleton so nobody stares at a blank grid */}
                  {(searchBusy || liveSearch?.pending) && (
                    <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.07] px-3.5 py-3">
                      <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-emerald-200">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        Searching live Amazon &amp; Shopify for &ldquo;{(liveSearch?.query || trimmedSearch)}&rdquo;…
                      </div>
                      <p className="text-[10.5px] text-slate-400 mt-1">
                        Pulling a full ScraperAPI result page — this usually takes 3–10 seconds and the products are
                        saved to your database.
                      </p>
                      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <div key={i} className="rounded-2xl border border-[#1E293B] bg-[#131A22] overflow-hidden animate-pulse">
                            <div className="h-28 bg-[#1B2530]" />
                            <div className="p-2.5 space-y-2">
                              <div className="h-2.5 w-4/5 rounded bg-[#1B2530]" />
                              <div className="h-2.5 w-3/5 rounded bg-[#1B2530]" />
                              <div className="h-3.5 w-1/2 rounded bg-[#1B2530]" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* LIVE SEARCH WARNING — one compact line, and only when the pull really is thin
                      (a full 20+ result page never needs an alarm on top of the products). */}
                  {liveSearchWarning && !searchBusy && !liveSearchError && resultsCountForQuery < LIVE_RESULT_TARGET && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="text-[11px] font-bold text-amber-100 flex-1 min-w-0">
                          Only {resultsCountForQuery} result{resultsCountForQuery === 1 ? '' : 's'} — live provider degraded
                        </span>
                        <button
                          type="button"
                          onClick={() => setLiveSearchWarningOpen((v) => !v)}
                          className="px-2 py-0.5 rounded-md bg-[#131A22] border border-[#1E293B] text-slate-300 text-[10px] font-bold shrink-0"
                        >
                          {liveSearchWarningOpen ? 'Hide' : 'Details'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLiveSearchWarning(null)}
                          className="px-2 py-0.5 rounded-md bg-[#131A22] border border-[#1E293B] text-slate-300 text-[10px] font-bold shrink-0"
                        >
                          Dismiss
                        </button>
                      </div>
                      {liveSearchWarningOpen && (
                        <p className="mt-1 text-[10.5px] text-amber-200/80 break-words">{liveSearchWarning}</p>
                      )}
                    </div>
                  )}

                  {/* LIVE SEARCH ERROR — the exact reason, never a silent empty screen */}
                  {liveSearchError && !searchBusy && (
                    <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-3 flex flex-wrap items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-auto">
                        <div className="text-[12.5px] font-extrabold text-rose-200">Live search could not return products</div>
                        <p className="text-[11px] text-rose-200/80 break-words mt-0.5">{liveSearchError}</p>
                        <p className="text-[10.5px] text-slate-400 mt-1">
                          Cached catalogue matches are still shown below. Add or rotate a ScraperAPI key in
                          Settings, or try a broader keyword.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto justify-end shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUniversalSearch(liveSearch?.query || trimmedSearch)}
                          className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-[11px] font-extrabold"
                        >
                          Retry live search
                        </button>
                        <button
                          type="button"
                          onClick={() => setLiveSearchError(null)}
                          className="px-3 py-1.5 rounded-lg bg-[#131A22] border border-[#1E293B] text-slate-300 text-[11px] font-bold"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}

                  {isSearching && relatedFallback && !liveSearch && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 flex flex-wrap items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-extrabold text-amber-100">
                          No exact catalogue match for &ldquo;{trimmedSearch}&rdquo; — these are related products
                        </div>
                        <p className="text-[10.5px] text-amber-200/80">
                          Press Enter (or the button) to pull 20+ fresh live Amazon products for this exact keyword.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUniversalSearch(trimmedSearch)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shrink-0"
                      >
                        Search live now
                      </button>
                    </div>
                  )}

                  {isSearching && filteredSectionProducts.length === 0 && !searchBusy && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12px] font-semibold text-amber-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      No catalogue match for &ldquo;{trimmedSearch}&rdquo;. Try another keyword, or pull it live from Amazon.
                    </div>
                  )}

                  {catalogState !== 'ready' && filteredSectionProducts.length === 0 && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-[12px] font-semibold text-amber-100 flex flex-wrap items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      {catalogState === 'loading'
                        ? 'Loading all 350+ verified products…'
                        : 'The product catalogue did not load (slow connection or a cold server). Your data is safe.'}
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogState('loading');
                          refreshAll();
                        }}
                        className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Retry now
                      </button>
                    </div>
                  )}

                  {/* Xray-style niche KPI summary bar */}
                  {!isSearching && (
                    <XraySummaryBar
                      products={filteredSectionProducts}
                      currency={currency}
                      rates={rates}
                    />
                  )}

                  {/* Results count + view switcher (cards vs Xray table) */}
                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-slate-400 px-0.5">
                    <span>
                      {isSearching ? null : catalogState !== 'ready' && filteredSectionProducts.length === 0 ? (
                        <span>
                          {catalogState === 'loading' ? 'Loading the full catalogue…' : 'Catalogue unavailable — retrying'}
                        </span>
                      ) : (
                        <>
                          Showing <strong className="text-white">{displayedProducts.length}</strong> of{' '}
                          <strong className="text-white">
                            {Math.max(filteredSectionProducts.length, fullSectionCount + lockedCatalogCount > 0 && !isPro ? fullSectionCount : filteredSectionProducts.length)}
                          </strong>{' '}
                          {tab === 'amazon'
                            ? 'Amazon FBA'
                            : tab === 'shopify'
                              ? 'Shopify Live'
                              : tab === 'tiktok'
                                ? 'TikTok Shop'
                                : 'eBay'}{' '}
                          product
                          {filteredSectionProducts.length === 1 ? '' : 's'}
                        </>
                      )}
                    </span>

                    <div className="flex items-center gap-2">
                      {/* View Toggle: Cards vs Xray Pro Table */}
                      <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-800 p-0.5">
                        <button
                          type="button"
                          onClick={() => setViewMode('cards')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            viewMode === 'cards'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutList className="w-3.5 h-3.5" />
                          Cards
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('table')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            viewMode === 'table'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Table2 className="w-3.5 h-3.5" />
                          Xray Table
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setTab(tab === 'amazon' ? 'shopify' : 'amazon');
                          setSelectedCategory('all');
                          setVisibleCount(24);
                        }}
                        className="hidden sm:inline text-sky-400 hover:text-sky-300 font-semibold"
                      >
                        {tab === 'amazon' ? `Shopify (${shopifyCount})` : `Amazon (${amazonCount})`} →
                      </button>
                    </div>
                  </div>

                  {/* Full-result control — every match is one tap away, never a "handful" */}
                  {isSearching && isPro && hasMoreProducts && (
                    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-2">
                      <span className="text-[11.5px] font-bold text-emerald-200">
                        Showing {displayedProducts.length} of {totalAvailableProducts || searchTotal} matching products for “{trimmedSearch}”
                      </span>
                      <div className="ml-auto flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setVisibleCount((n) => n + 24)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-white"
                        >
                          Show 24 more
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisibleCount(totalAvailableProducts + 1)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold"
                        >
                          Show all {totalAvailableProducts || searchTotal} matching results
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Product Grid with REAL Photos & REAL Verified Prices */}
                  {filteredSectionProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-3">
                      <p className="text-sm font-medium text-slate-300">No cached products matched this filter yet</p>
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        {tab === 'amazon' && activeAmazonProvider && searchQuery.trim() && (
                          <button
                            type="button"
                            disabled={searchBusy}
                            onClick={() => handleUniversalSearch(searchQuery.trim())}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold"
                          >
                            {fetchingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                            Pull LIVE from Amazon.com for &ldquo;{searchQuery.trim()}&rdquo;
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategory('all');
                            setRiskFilter('all');
                            setCompleteOnly(false);
                            setSearchQuery('');
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                        >
                          Reset Filters
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {liveSearch && (
                        <div className="mb-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.06] px-3.5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-200">
                            {searchBusy || liveSearch.pending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Search className="w-3.5 h-3.5" />
                            )}
                            {searchBusy || liveSearch.pending ? 'Searching live Amazon & Shopify…' : 'Live search'}
                          </span>
                          {liveSearch.liveCount > 0 && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              ⚡ {liveSearch.liveCount} live &amp; saved to Supabase
                            </span>
                          )}
                          {liveSearch.cachedCount > 0 && (
                            <span className="text-[11px] text-slate-400">{liveSearch.cachedCount} cached</span>
                          )}
                          {/* the long provider note is desktop-only: on a phone it just pushes the products down */}
                          {liveSearch.note && (
                            <span className="hidden sm:inline text-[11px] text-slate-400">{liveSearch.note}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setLiveSearch(null);
                              setSearchQuery('');
                            }}
                            className="ml-auto text-[11px] font-bold text-slate-300 hover:text-white underline decoration-dotted"
                          >
                            Clear search
                          </button>
                        </div>
                      )}

                      <ErrorBoundary sectionName="Product Catalog">
                        {viewMode === 'table' ? (
                          <ProductTableView
                            products={displayedProducts}
                            currency={currency}
                            rates={rates}
                            onInspect={handleInspectProduct}
                            onSave={handleSaveProduct}
                            onToggleCompare={handleToggleCompare}
                          />
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {displayedProducts.map((p) => (
                              <ProductGridCard
                                key={p.id}
                                product={p}
                                currency={currency}
                                rates={rates}
                                isSaved={savedItems.some((sv) => sv.id === p.id)}
                                isCompared={compareItems.some((c) => c.id === p.id)}
                                onSave={handleSaveProduct}
                                onToggleSave={handleToggleSaveProduct}
                                onToggleCompare={handleToggleCompare}
                                onCalculateProfit={handleInspectProduct}
                                onOpenDetail={handleInspectProduct}
                                onFetchAsinData={handleFetchAsinData}
                                asinFetching={asinFetchingIds.includes(p.id)}
                                fetchError={asinFetchErrors[p.id] || null}
                              />
                            ))}

                            {/* Spacious, full-width Pro upgrade banner (nothing clipped) */}
                            {!isPro && (
                              <div className="md:col-span-2 lg:col-span-3">
                                <ProUpgradeBanner
                                  freeLimit={FREE_CARDS_LIMIT}
                                  totalLocked={(() => {
                                    const n = Math.max(curatedCatalogCount || 0, serverTotals.total || 0);
                                    return n > 20 ? Math.floor(n / 10) * 10 : n || 340;
                                  })()}
                                  onUpgrade={() =>
                                    openUpgradeModal(
                                      `Unlock all ${filteredSectionProducts.length + lockedCatalogCount}+ winning products — you are seeing the first ${FREE_CARDS_LIMIT} free cards.`
                                    )
                                  }
                                  onRedeem={() => setVipModalOpen(true)}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </ErrorBoundary>

                      {/* Free Plan Top-15/Category Upgrade Banner */}
                      {!isPro && hiddenByFreePlanCount > 0 && (
                        <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                              <Lock className="w-4 h-4 text-amber-400" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-extrabold text-white">
                                Free Plan Preview: Showing First {FREE_CARDS_LIMIT} Products Only
                              </div>
                              <p className="text-[11px] text-slate-400">
                                <strong className="text-amber-300">+{hiddenByFreePlanCount} more verified products</strong> are hidden on the Free Plan (0 API credits used). Upgrade to Pro ($19/mo) for full database access &amp; unlimited live pulls!
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openUpgradeModal(
                                `Unlock all ${filteredSectionProducts.length} products in the full database + unlimited live ScraperAPI fetching on Pro ($19/mo)!`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-extrabold shrink-0"
                          >
                            <Crown className="w-3.5 h-3.5" />
                            Unlock Full Database — $19/mo
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
                        {hasMoreProducts && <div ref={loadMoreRef} className="h-px w-full" aria-hidden />}
                        {hasMoreProducts && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((n) => n + 24)}
                            className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
                          >
                            Load 24 more ({totalAvailableProducts - displayedProducts.length} remaining)
                          </button>
                        )}
                        {hasMoreProducts && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount(totalAvailableProducts + 1)}
                            className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition-colors"
                          >
                            Show all {totalAvailableProducts} results
                          </button>
                        )}

                        {tab === 'amazon' && activeAmazonProvider && (
                          <button
                            type="button"
                            disabled={fetchingUrl}
                            onClick={() =>
                              handleQuickLiveAmazonSearch(
                                searchQuery.trim() || liveAmazonQuery || 'best sellers',
                                liveAmazonPage + 1
                              )
                            }
                            className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl disabled:opacity-50 text-xs font-extrabold transition-colors ${
                              canFetchLive
                                ? 'bg-orange-500 hover:bg-orange-400 text-slate-950'
                                : 'bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-200'
                            }`}
                          >
                            {fetchingUrl ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : !canFetchLive ? (
                              <Lock className="w-3.5 h-3.5 text-amber-400" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            Pull +24 More LIVE from Amazon (Page {liveAmazonPage + 1})
                            {!canFetchLive && (
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                                PRO
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ==================== TRENDING SHOPIFY STORES TRACKER ==================== */}
              {tab === 'stores' && (
                <ErrorBoundary sectionName="Trending Stores Tracker">
                  <LazyView>
                  <TrendingStoresView
                    currency={currency}
                    rates={rates}
                    onSave={handleSaveProduct}
                    onToggleCompare={handleToggleCompare}
                    onInspect={handleInspectProduct}
                    onQuickCostUpdate={handleQuickCostUpdate}
                    onStoreImported={refreshAll}
                  />
                  </LazyView>
                </ErrorBoundary>
              )}

              {/* ==================== ETSY RESEARCH MODULE (additive) ==================== */}
              {tab === 'etsy' && (
                <ErrorBoundary sectionName="Etsy Research">
                  <LazyView>
                    <EtsyResearchView currency={currency} rates={rates} meta={meta} />
                  </LazyView>
                </ErrorBoundary>
              )}

              {/* ==================== ALIBABA SOURCING & PRODUCT RESEARCH (additive) ==================== */}
              {tab === 'alibaba' && (
                <ErrorBoundary sectionName="Alibaba Sourcing">
                  <LazyView>
                    <AlibabaSourcingView />
                  </LazyView>
                </ErrorBoundary>
              )}

              {/* ==================== BLACK BOX FINDER (Pro Feature — Locked on Free Plan) ==================== */}
              {tab === 'blackbox' && (
                <ErrorBoundary sectionName="Black Box Finder">
                  {isPro ? (
                    <LazyView>
                      <BlackBoxFinderView
                        allProducts={allCatalog}
                        meta={meta}
                        currency={currency}
                        rates={rates}
                        onInspect={handleInspectProduct}
                        onSave={handleSaveProduct}
                        onToggleCompare={handleToggleCompare}
                      />
                    </LazyView>
                  ) : (
                    <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/20 p-6 sm:p-10 text-center space-y-5 max-w-2xl mx-auto my-4">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20">
                        <Crown className="w-7 h-7 text-slate-950" />
                      </div>
                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400 text-slate-950">
                          <Lock className="w-3 h-3" /> Pro Feature · $19/mo
                        </span>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                          Unlock Mk EcomResearch Pro — Advanced Product Finder
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                          Instantly filter all <strong className="text-white">{Math.max(340, Math.floor(Math.max(curatedCatalogCount, serverTotals.total) / 10) * 10)}+ verified Amazon &amp; Shopify winning products</strong> by Price Range, Minimum Winning Score (70+, 80+), Max Reviews (low competition), Minimum Monthly Revenue, and Category — plus unlimited Live ScraperAPI fetching and CSV/Excel Export.
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            openUpgradeModal(
                              'Black Box Finder is included in Pro ($19/mo) alongside unlimited Live Product Fetching and CSV/Excel Export.'
                            )
                          }
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-slate-950 text-sm font-extrabold shadow-lg shadow-emerald-500/20"
                        >
                          <Crown className="w-4 h-4" />
                          Upgrade to Pro — $19/mo
                        </button>
                        {!authUser && (
                          <button
                            type="button"
                            onClick={() => {
                              setAuthModalMode('signup');
                              setAuthModalOpen(true);
                            }}
                            className="px-5 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                          >
                            Create Free Account First
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </ErrorBoundary>
              )}

              {/* ==================== CALCULATOR / ANALYZER ==================== */}
              {tab === 'calculator' && activeProduct && (
                <ErrorBoundary sectionName="Profit Calculator">
                  <LazyView>
                  <AnalyzerView
                    product={activeProduct}
                    meta={meta}
                    currency={currency}
                    onSave={handleSaveProduct}
                    onToggleCompare={handleToggleCompare}
                    onProductUpdated={(updated) => {
                      setActiveProduct(updated);
                      setAllCatalog((items) => items.map((it) => (it.id === updated.id ? { ...it, ...updated, id: it.id } : it)));
                    }}
                    onRealDataFetched={applyFetchedRealData}
                    onFetchRealBsr={handleFetchAsinData}
                    autoProfit={ent?.autoProfit ?? true}
                    tier={ent?.tier ?? 'owner'}
                    catalog={allCatalog}
                    aiHunterUnlocked={aiHunterUnlocked}
                    onRequireUpgrade={openUpgradeModal}
                  />
                  </LazyView>
                </ErrorBoundary>
              )}

              {/* ==================== COMPARE ==================== */}
              {tab === 'compare' && (
                <ErrorBoundary sectionName="Product Comparison">
                  <LazyView>
                  <CompareView
                    items={compareItems}
                    allProducts={allCatalog}
                    meta={meta}
                    currency={currency}
                    onRemove={(id) => {
                      const item = compareItems.find((c) => c.id === id);
                      if (item) handleToggleCompare(item);
                    }}
                    onAdd={(id) => {
                      const item = allCatalog.find((c) => c.id === id);
                      if (item) handleToggleCompare(item);
                    }}
                    onInspect={handleInspectProduct}
                  />
                  </LazyView>
                </ErrorBoundary>
              )}

              {/* ==================== SAVED ==================== */}
              {tab === 'saved' && (
                <ErrorBoundary sectionName="Saved Watchlist">
                  <LazyView>
                  <SavedView
                    items={savedItems}
                    meta={meta}
                    currency={currency}
                    user={authUser}
                    isPro={isPro}
                    canExport={ent?.csv ?? false}
                    onInspect={handleInspectProduct}
                    onDelete={handleDeleteSaved}
                    onToggleCompare={handleToggleCompare}
                    onRequirePro={(reason) => openUpgradeModal(reason)}
                    onOpenAuth={() => {
                      setAuthModalMode('login');
                      setAuthModalOpen(true);
                    }}
                  />
                  </LazyView>
                </ErrorBoundary>
              )}

              {/* ==================== SETTINGS & APK ==================== */}
              {tab === 'settings' && ownerModeActive && (
                <ErrorBoundary sectionName="Settings">
                  <LazyView>
                  <SettingsView
                    meta={meta}
                    currency={currency}
                    onCurrencyChange={setCurrency}
                    onSettingsSaved={refreshAll}
                    onOwnerUnlocked={handleOwnerUnlocked}
                    onOwnerLocked={handleOwnerLocked}
                    onOpenVipAccess={() => setVipModalOpen(true)}
                    ownerSessionUnlocked={ownerModeActive}
                  />
                  </LazyView>
                </ErrorBoundary>
              )}
            </>
          )}

          {/* Paddle-ready legal footer: Terms, Privacy, Refund, Contact (modal views) */}
          <Footer />
        </main>
      </div>

      {/* ==================== MOBILE FULL NAVIGATION DRAWER (☰) ==================== */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[276px] max-w-[86vw] bg-[#0B0F14] border-r border-[#1E293B] flex flex-col overflow-y-auto">
            {/* Drawer header */}
            <div className="flex items-center gap-2.5 px-3.5 py-3.5 border-b border-[#1E293B] sticky top-0 bg-[#0B0F14] z-10 safe-top">
              <img
                src="/logo-mark.png"
                alt="Mk EcomResearch Pro logo"
                width={36}
                height={36}
                className="w-9 h-9 rounded-full object-cover ring-2 ring-emerald-500/40 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-extrabold text-white leading-tight truncate">
                  Mk EcomResearch <span className="text-emerald-400">Pro</span>
                </div>
                <div className="text-[10px] text-slate-500 leading-tight">
                  {isAdminUnlocked ? 'Owner · Unlimited' : isPro ? 'Pro Plan Active' : 'Free Plan'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#131A22] shrink-0"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Every laptop menu item */}
            <nav className="flex-1 px-2.5 py-3 space-y-1">
              {/* Xray Market Scan — the phone-sized sidebar entry */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setXrayOpen(true);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-semibold bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 mb-1"
              >
                <ScanLine className="w-[18px] h-[18px] shrink-0 text-cyan-300" />
                <span className="truncate">Xray Market Scan</span>
                {!xrayUnlocked && <Lock className="w-3.5 h-3.5 ml-auto text-cyan-300/70 shrink-0" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setHunterOpen(true);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-semibold bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-200 mb-1"
              >
                <Sparkles className="w-[18px] h-[18px] shrink-0 text-fuchsia-300" />
                <span className="truncate">AI Hunter</span>
                {!aiHunterUnlocked && <Lock className="w-3.5 h-3.5 ml-auto text-fuchsia-300/70 shrink-0" />}
              </button>
              {desktopNav
                .filter((entry) => entry.id !== 'settings')
                .map(({ id, label, Icon, accent }) => {
                const active = tab === id;
                const display = id === 'compare' ? `Compare (${compareItems.length})` : id === 'saved' ? `Saved (${savedItems.length})` : label;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTab(id);
                      if (MARKETPLACE_TABS.includes(id as MarketplaceTab)) setSelectedCategory('all');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-semibold transition-colors ${
                      active ? 'bg-emerald-500/12 text-white' : 'text-slate-400 hover:text-white hover:bg-[#131A22]'
                    }`}
                  >
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-emerald-400' : accent || 'text-slate-400'}`} />
                    <span className="truncate">{display}</span>
                  </button>
                );
              })}
            </nav>

            {/* Settings, currency, upgrade, account */}
            <div className="px-2.5 pb-5 pt-2 border-t border-[#1E293B] space-y-2">
              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500 font-bold px-1 mb-1">Display Currency</div>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl bg-[#131A22] border border-[#1E293B] px-2.5 py-2 text-[12px] font-semibold text-white focus:outline-none focus:border-emerald-500"
                >
                  {Object.keys(rates).map((c) => (
                    <option key={c} value={c}>
                      {c} {c !== 'USD' ? `(1 USD = ${rates[c]})` : '(Base)'}
                    </option>
                  ))}
                </select>
              </div>

              {!isPro ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openUpgradeModal();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[12.5px] font-extrabold transition-colors"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Upgrade to Pro ($19/mo)
                </button>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11.5px] font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {isAdminUnlocked ? 'Owner · Unlimited' : 'Pro Plan Active'}
                </div>
              )}

              {/* Settings & APIs — Owner Mode only, right under Owner · Unlimited */}
              {ownerModeActive && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('settings');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-semibold transition-colors ${
                    tab === 'settings' ? 'bg-emerald-500/12 text-white' : 'text-emerald-300 hover:text-white hover:bg-[#131A22]'
                  }`}
                >
                  <Settings className={`w-[18px] h-[18px] shrink-0 ${tab === 'settings' ? 'text-emerald-400' : 'text-emerald-400'}`} />
                  Settings &amp; APIs
                </button>
              )}

              {authUser ? (
                <div className="rounded-xl bg-[#131A22] border border-[#1E293B] px-2.5 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold text-white truncate flex items-center gap-1">
                      <User className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">{authUser.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">{authUser.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleSignOut();
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-[#1B2530] shrink-0"
                    title="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#131A22] hover:bg-[#1B2530] border border-[#1E293B] text-[12px] font-bold text-slate-200 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 text-emerald-400" />
                  Log In / Sign Up Free
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar — ONLY shown on narrow phones (<640px) */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0F14]/97 backdrop-blur-lg border-t border-[#1E293B] px-2 pt-1.5 safe-bottom">
        <div className="grid grid-cols-5 gap-1">
          {mobileNav.map(({ id, label, Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (MARKETPLACE_TABS.includes(id as MarketplaceTab)) setSelectedCategory('all');
                }}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                  active ? 'text-emerald-400 bg-emerald-500/12' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold mt-0.5 truncate max-w-full">
                  {id === 'amazon' ? 'Amazon' : id === 'shopify' ? 'Shopify' : label}
                </span>
                {(id === 'saved' || id === 'compare') && (badge ?? 0) > 0 && (
                  <span
                    className="absolute top-0 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center"
                    aria-label={`${badge ?? 0} ${id}`}
                  >
                    {badge ?? 0}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Smart, dismissible cross-device install banner (hidden once installed) */}
      <InstallBanner />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-200 px-4 py-2.5 text-xs font-semibold shadow-xl shadow-black/40">
          {toast}
        </div>
      )}

      {/* Login / Signup Modal (Email/Password + Google Supabase Auth Ready) */}
      <VipAccessModal
        open={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
        vipPassLabel={vipPassLabel}
        vipPassExpiry={vipPassExpiry}
        onVipPassActivated={(pass) => {
          setVipPass({ code: pass.code, label: pass.label, plan: 'pro', expiresAt: pass.expiresAt ?? null });
          setVipPassActive(true);
          setVipPassLabel(pass.label || 'VIP Invite');
          setVipPassExpiry(pass.expiresAt ?? null);
          setToast(`VIP access activated${pass.label ? ` — ${pass.label}` : ''}! All products unlocked.`);
          setTimeout(() => setToast(null), 4600);
          refreshAll();
        }}
        onVipPassCleared={() => {
          clearVipPass();
          setVipPassActive(false);
          setVipPassLabel(null);
          setVipPassExpiry(null);
          setToast('VIP pass removed from this device.');
          setTimeout(() => setToast(null), 3600);
          refreshAll();
        }}
        onUnlocked={() => {
          setIsAdminUnlocked(true);
          setToast('Owner VIP Mode activated — unlimited everything unlocked!');
          setTimeout(() => setToast(null), 4200);
          refreshAll();
        }}
      />

      {/* SECRET OWNER UNLOCK — only reachable via /?mkadmin=1 or Ctrl+Shift+M */}
      <OwnerUnlockModal
        open={secretOwnerMode && ownerUnlockOpen && !ownerModeActive}
        onClose={() => setOwnerUnlockOpen(false)}
        onUnlocked={() => {
          unlockConsole();
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('mkadmin', '1');
            window.history.replaceState({}, '', url.toString());
          } catch { /* ignore */ }
          showToast('Master Owner console unlocked.');
          refreshAll();
        }}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        meta={meta}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onOwnerUnlocked={handleOwnerUnlocked}
      />

      {/* Xray Market Scan — instant market analysis of the current search / filters */}
      {hunterOpen && (
        <Suspense fallback={null}>
          <div
            className="modal-shell fixed inset-0 z-50 flex items-start justify-center px-2 sm:p-4 pb-2 bg-slate-950/85 backdrop-blur-sm overflow-y-auto"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setHunterOpen(false);
            }}
          >
            <div className="modal-card w-full max-w-3xl rounded-2xl border border-slate-800 bg-[#0B0F14] shadow-2xl my-2 sm:my-10 flex flex-col">
              <div className="modal-head px-4 sm:px-5 py-3.5 border-b border-slate-800 flex items-start justify-between gap-3 rounded-t-2xl">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500 to-sky-500 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] sm:text-lg font-extrabold text-white">Ask AI Hunter</h2>
                    <p className="text-[11px] text-slate-400">Plain-English product research over the live + cached catalogue.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHunterOpen(false)}
                  aria-label="Close Ask AI Hunter"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#131A22] shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3 sm:p-4 overflow-y-auto">
                <AskAIHunter
                  products={allCatalog.length ? allCatalog : filteredSectionProducts}
                  unlocked={aiHunterUnlocked}
                  onUpgrade={(reason) => {
                    setHunterOpen(false);
                    openUpgradeModal(reason);
                  }}
                  variant="panel"
                  hideHeader
                />
              </div>
            </div>
          </div>
        </Suspense>
      )}

      {xrayOpen && (
      <Suspense fallback={null}>
      <XrayMarketModal
        open={xrayOpen}
        onClose={() => setXrayOpen(false)}
        products={filteredSectionProducts}
        currency={currency}
        rates={rates}
        unlocked={xrayUnlocked}
        keyword={trimmedSearch}
        onUpgrade={() => {
          setXrayOpen(false);
          openUpgradeModal('Xray Market Scan is part of Pro Plus Elite ($59/mo) — unlock the full market table and CSV export.');
        }}
      />
      </Suspense>
      )}

      {/* Pricing Comparison & Lemon Squeezy Upgrade Modal */}
      <UpgradeModal
        open={upgradeModalOpen}
        reason={upgradeReason}
        user={authUser}
        effectivePlan={isAdminUnlocked ? 'owner' : ent?.tier ?? (isPro ? 'pro' : 'free')}
        tier={ent?.tier ?? (isAdminUnlocked ? 'owner' : 'free')}
        isAdminUnlocked={isAdminUnlocked}
        meta={meta}
        onClose={() => setUpgradeModalOpen(false)}
        onOpenAuth={(m) => {
          setAuthModalMode(m);
          setAuthModalOpen(true);
        }}
        onPlanUpdated={refreshAll}
        onOwnerUnlocked={handleOwnerUnlocked}
        initialOwnerOpen={ownerUnlockHint}
        onOpenInvite={() => {
          setUpgradeModalOpen(false);
          setVipModalOpen(true);
        }}
      />
    </div>
  );
}
