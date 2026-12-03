import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Calculator,
  GitCompare,
  Bookmark,
  Settings,
  Link2,
  PlusCircle,
  TrendingUp,
  Loader2,
  Sparkles,
  AlertCircle,
  ShoppingBag,
  Store,
  RefreshCw,
  Wifi,
  LayoutList,
  Table2,
  ShieldCheck,
  SlidersHorizontal,
  Crown,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  User,
} from 'lucide-react';
import { AuthUser, EnrichedProduct, MetaResponse, DailyWinningPick } from './types';
import { ProductCard } from './components/ProductCard';
import { ProductTableView } from './components/ProductTableView';
import { XraySummaryBar } from './components/XraySummaryBar';
import { BlackBoxFinderView } from './components/BlackBoxFinderView';
import { AuthModal } from './components/AuthModal';
import { OwnerUnlockModal } from './components/OwnerUnlockModal';
import { VipAccessModal } from './components/VipAccessModal';
import { LockedProductCard } from './components/LockedProductCard';
import { Footer } from './components/Footer';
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
import { TrendingStoresView } from './components/TrendingStoresView';
import { CategoryStrip } from './components/CategoryStrip';
import { AnalyzerView } from './components/AnalyzerView';
import { CompareView } from './components/CompareView';
import { SavedView } from './components/SavedView';
import { SettingsView } from './components/SettingsView';
import { ErrorBoundary } from './components/ErrorBoundary';

type Tab = 'amazon' | 'shopify' | 'blackbox' | 'stores' | 'calculator' | 'compare' | 'saved' | 'settings';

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

export default function App() {
  const [tab, setTab] = useState<Tab>('amazon');
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [currency, setCurrency] = useState<string>('USD');

  const [allCatalog, setAllCatalog] = useState<EnrichedProduct[]>([]);
  const [lockedCatalogCount, setLockedCatalogCount] = useState<number>(0);
  const [curatedCatalogCount, setCuratedCatalogCount] = useState<number>(0);
  const [serverTotals, setServerTotals] = useState<{ total: number; amazon: number; shopify: number }>({
    total: 0,
    amazon: 0,
    shopify: 0,
  });
  const [lockedPreviews, setLockedPreviews] = useState<Array<Record<string, any>>>([]);
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [dailyPick, setDailyPick] = useState<DailyWinningPick | null>(null);
  const [savedItems, setSavedItems] = useState<EnrichedProduct[]>([]);
  const [compareItems, setCompareItems] = useState<EnrichedProduct[]>([]);
  const [activeProduct, setActiveProduct] = useState<EnrichedProduct | null>(null);
  const [liveFeedMeta, setLiveFeedMeta] = useState<{
    storesSucceeded: number;
    storesTotal: number;
    liveCount: number;
    updatedAt: string | null;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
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
  >('default');
  const [visibleCount, setVisibleCount] = useState<number>(24);

  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [liveAmazonQuery, setLiveAmazonQuery] = useState('kitchen gadgets');
  const [liveAmazonPage, setLiveAmazonPage] = useState(1);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // SaaS Auth & Freemium Subscription state
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [ownerUnlockHint, setOwnerUnlockHint] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);

  const [hasByokKey, setHasByokKey] = useState<boolean>(() => Boolean(getByokKey()));
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => Boolean(getOwnerPin()));

  // VIP invite pass (friend / trial access) — server-validated, cached locally for instant UI
  const [vipPassActive, setVipPassActive] = useState<boolean>(() => isVipPassActive());
  const [vipPassLabel, setVipPassLabel] = useState<string | null>(() => getVipPass()?.label || null);
  const [vipPassExpiry, setVipPassExpiry] = useState<number | null>(() => getVipPass()?.expiresAt ?? null);

  const isPro = authUser?.plan === 'pro' || isAdminUnlocked || vipPassActive;
  const canFetchLive = isPro || hasByokKey;
  const FREE_TOP_PER_CATEGORY = meta?.settings?.saas?.freeTopPerCategory ?? 15;
  const FREE_CARDS_LIMIT = meta?.security?.freeCardsLimit ?? 5;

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

  const refreshAll = useCallback(async () => {
    try {
      // 1) Catalog FIRST — it now comes from the built-in seed/cache, so it lands in ms
      const [c, a, s] = await Promise.all([
        fetchJson('/api/catalog?platform=all&includeLive=true', 9000),
        fetchJson('/api/auth/me', 6000),
        fetchJson('/api/saved', 6000),
      ]);

      if (c) {
        setAllCatalog(c.items || []);
        setLockedCatalogCount(Number(c.lockedCount || 0));
        setCuratedCatalogCount(Number(c.curatedCount || 0));
        setServerTotals({
          total: Number(c.total || 0),
          amazon: Number(c.countsByPlatform?.amazon || 0),
          shopify: Number(c.countsByPlatform?.shopify || 0),
        });
        setLockedPreviews(Array.isArray(c.lockedPreviews) ? c.lockedPreviews : []);
        // Server is the source of truth for VIP invite passes (revoked/expired passes drop instantly)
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
      }
      if (a) {
        setAuthUser(a.user || null);
        if (a.isAdmin) setIsAdminUnlocked(true);
      }
      if (s) setSavedItems(s.items || []);

      // 2) Unblock the UI immediately — meta/compare stream in afterwards
      setLoading(false);

      const [m, cmp] = await Promise.all([fetchJson('/api/meta', 8000), fetchJson('/api/compare', 6000)]);
      if (m) setMeta(m);
      else setMeta((prev) => prev ?? FALLBACK_META);
      if (cmp) setCompareItems(cmp.items || []);
    } catch {
      // never leave the user on the loading screen
    } finally {
      setMeta((prev) => prev ?? FALLBACK_META);
      setLoading(false);
    }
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

  const handleFetchUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;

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

  const handleQuickLiveAmazonSearch = async (keyword: string, page = 1) => {
    if (!canFetchLive) {
      openUpgradeModal(
        'Live Amazon Fetching (ScraperAPI) is locked on the Free Plan (0 credits used). Upgrade to Pro ($19/mo) for unlimited live Amazon searches!'
      );
      return;
    }
    setFetchingUrl(true);
    setFetchError(null);
    try {
      const res = await fetch('/api/amazon/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
        body: JSON.stringify({ query: keyword, page }),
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
      setLiveAmazonQuery(keyword);
      setLiveAmazonPage(page);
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
    } catch {
      setFetchError('Network error during live Amazon search.');
    } finally {
      setFetchingUrl(false);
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

  const handleSaveProduct = async (p: EnrichedProduct) => {
    const res = await fetch('/api/saved', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getRequestHeaders() },
      body: JSON.stringify(p),
    });
    if (res.ok) {
      const saved: EnrichedProduct = await res.json();
      setActiveProduct((cur) => (cur && cur.id === saved.id ? saved : cur));
      await refreshAll();
      showToast(authUser ? `Saved to ${authUser.email}'s Watchlist` : 'Saved to Watchlist');
    }
  };

  const handleDeleteSaved = async (id: string) => {
    const res = await fetch(`/api/saved/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getRequestHeaders(),
    });
    if (res.ok) {
      await refreshAll();
      showToast('Removed from Saved Watchlist');
    }
  };

  const handleToggleCompare = async (p: EnrichedProduct) => {
    if (!p.isSaved && !p.isReferenceSample && !p.isLiveStoreFeed) {
      await fetch('/api/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
    }
    const exists = compareItems.some((c) => c.id === p.id);
    let nextIds: string[];
    if (exists) {
      nextIds = compareItems.filter((c) => c.id !== p.id).map((c) => c.id);
    } else {
      if (compareItems.length >= 4) {
        showToast('Max 4 products in comparison — remove one first');
        return;
      }
      nextIds = [...compareItems.map((c) => c.id), p.id];
    }
    const res = await fetch('/api/compare', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: nextIds }),
    });
    if (res.ok) {
      await refreshAll();
      setActiveProduct((cur) => (cur && cur.id === p.id ? { ...cur, isCompared: !exists } : cur));
      showToast(exists ? 'Removed from Comparison' : 'Added to Comparison');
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

  // Separate Amazon & Shopify lists + Category counts for active section
  const amazonProducts = allCatalog.filter((p) => p.platform === 'amazon');
  const shopifyProducts = allCatalog.filter((p) => p.platform === 'shopify');
  // Public visitors only receive 5 cards, but we still show the true catalog size
  const amazonCount = Math.max(amazonProducts.length, serverTotals.amazon);
  const shopifyCount = Math.max(shopifyProducts.length, serverTotals.shopify);
  const fullSectionCount = Math.max(
    sectionBaseProductsCount(),
    0
  );
  function sectionBaseProductsCount() {
    return tab === 'shopify'
      ? Math.max(shopifyProducts.length, serverTotals.shopify)
      : Math.max(amazonProducts.length, serverTotals.amazon);
  }

  const sectionBaseProducts = tab === 'shopify' ? shopifyProducts : amazonProducts;
  const categoryCounts: Record<string, number> = {};
  for (const p of sectionBaseProducts) {
    categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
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

  const filteredSectionProducts = sectionBaseProducts
    .filter((p) => {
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
  const displayedProducts = freeLimitedProducts.slice(0, visibleCount);

  const desktopNav: Array<{
    id: Tab;
    label: string;
    Icon: React.FC<{ className?: string }>;
    badge?: number;
    accent?: string;
    proOnly?: boolean;
  }> = [
    { id: 'amazon', label: 'Amazon FBA', Icon: ShoppingBag, badge: amazonCount, accent: 'text-orange-400' },
    { id: 'shopify', label: 'Shopify Live', Icon: Store, badge: shopifyCount, accent: 'text-emerald-400' },
    { id: 'blackbox', label: 'Black Box Finder', Icon: SlidersHorizontal, badge: allCatalog.length, accent: 'text-cyan-400', proOnly: true },
    { id: 'stores', label: 'Trending Stores', Icon: TrendingUp, badge: (liveFeedMeta?.storesSucceeded || 22) + (meta?.customShopifyStores?.length || 0), accent: 'text-violet-400' },
    { id: 'calculator', label: 'Calculator', Icon: Calculator, accent: 'text-sky-400' },
    { id: 'compare', label: 'Compare', Icon: GitCompare, badge: compareItems.length, accent: 'text-fuchsia-400' },
    { id: 'saved', label: 'Saved', Icon: Bookmark, badge: savedItems.length, accent: 'text-amber-400' },
    { id: 'settings', label: 'Settings & APIs', Icon: Settings, accent: 'text-slate-400' },
  ];

  const mobileNav = [desktopNav[0], desktopNav[1], desktopNav[2], desktopNav[3], desktopNav[6]];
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar (1024px+) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-slate-800/90 bg-slate-950/95 p-4 sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-2 pb-5 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <TrendingUp className="w-5 h-5 text-slate-950" strokeWidth={2.5} />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-white">EcomResearch Pro</div>
            <div className="text-[10px] font-medium text-emerald-400">
              {amazonCount} Amazon · {shopifyCount} Shopify
            </div>
          </div>
        </div>

        <nav className="mt-4 space-y-1 flex-1 overflow-y-auto">
          {desktopNav.map(({ id, label, Icon, badge, accent, proOnly }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                if (id === 'amazon' || id === 'shopify') {
                  setSelectedCategory('all');
                }
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                tab === id
                  ? 'bg-emerald-500/15 text-white border border-emerald-500/35'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${tab === id ? 'text-emerald-400' : accent}`} />
                <span className="truncate">{label}</span>
              </span>
              {proOnly && !isPro ? (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 shrink-0">
                  <Crown className="w-2.5 h-2.5" /> PRO
                </span>
              ) : badge !== undefined && badge > 0 ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 shrink-0">
                  {badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        {/* Sidebar Plan Upgrade CTA + Account Box */}
        <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
          {!isPro ? (
            <button
              type="button"
              onClick={() => openUpgradeModal()}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/15 transition-all"
            >
              <Crown className="w-4 h-4" />
              Upgrade to Pro ($19/mo)
            </button>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {isAdminUnlocked ? 'Owner · Unlimited Free' : 'Pro Plan Active'}
                </span>
                <span className="text-[10px] text-emerald-400">●</span>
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
                  className="w-full text-left text-[10px] text-slate-400 hover:text-amber-300 underline decoration-dotted"
                >
                  Preview as Public Free User
                </button>
              )}
            </div>
          )}

          {authUser ? (
            <div className="rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                  <User className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="truncate">{authUser.name}</span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">{authUser.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800 shrink-0"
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
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-sky-400" />
              Log In / Sign Up Free
            </button>
          )}

          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold px-1">
              Display Currency
            </div>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
            >
              {Object.keys(rates).map((c) => (
                <option key={c} value={c}>
                  {c} {c !== 'USD' ? `(1 USD = ${rates[c]})` : '(Base)'}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full overflow-x-clip">
        {/* Top Sticky Header (with Tablet/Laptop Split-Pane Top Nav Bar so bottom stays 100% free!) */}
        <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/80 px-4 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4 text-slate-950" strokeWidth={2.5} />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white leading-tight">EcomResearch Pro</div>
                <div className="text-[10px] text-emerald-400 leading-tight">
                  {amazonCount} Amazon US · {shopifyCount} Live Shopify
                </div>
              </div>
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                <strong className="text-slate-200">{amazonCount}</strong> Verified Amazon US ASINs ·{' '}
                <strong className="text-slate-200">{shopifyCount}</strong> Live Shopify Products · Brand Gating &amp; FBA Margin Engine
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
              {!isPro ? (
                <button
                  type="button"
                  onClick={() => openUpgradeModal()}
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-[11px] sm:text-xs font-extrabold transition-all shadow-sm"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Upgrade to Pro</span>
                </button>
              ) : isAdminUnlocked ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-extrabold">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  Owner VIP Active
                </span>
              ) : null}

              {authUser ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px]">
                  <span className="font-bold text-white max-w-[90px] truncate">{authUser.name}</span>
                  <span
                    className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                      isPro ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {isPro ? 'PRO' : 'FREE'}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="text-slate-400 hover:text-rose-300 ml-0.5"
                    title="Sign Out"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 text-sky-400" />
                  <span>Log In</span>
                </button>
              )}

              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="lg:hidden rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs font-semibold text-white"
              >
                {Object.keys(rates).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className={`lg:hidden p-1.5 rounded-lg border ${
                  tab === 'settings'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800'
                }`}
                title="Settings & APIs"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNewManualProduct}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Product</span>
                <span className="sm:hidden">New</span>
              </button>
            </div>
          </div>

          {/* Top Navigation Tabs for Tablet / Split-Screen Laptop (640px–1023px) — replaces bottom bar! */}
          <nav className="hidden sm:flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            {desktopNav.map(({ id, label, Icon, badge, accent }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (id === 'amazon' || id === 'shopify') setSelectedCategory('all');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                  tab === id
                    ? 'bg-emerald-500/15 text-white border-emerald-500/40'
                    : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${tab === id ? 'text-emerald-400' : accent}`} />
                {label}
                {badge !== undefined && badge > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-200">
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </header>

        {/* Main Scroll Area */}
        <main className="flex-1 p-3 sm:p-4 max-w-6xl w-full mx-auto pb-20 sm:pb-8 min-w-0">
          {loading || !meta ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
              <p className="text-xs">Loading live real Shopify stores &amp; Amazon research engines...</p>
            </div>
          ) : (
            <>
              {/* ==================== DEDICATED AMAZON & SHOPIFY SECTIONS ==================== */}
              {(tab === 'amazon' || tab === 'shopify') && (
                <div className="space-y-3">
                  {/* 1. Compact Top Search & Live Sync Header */}
                  <div
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${
                      tab === 'amazon'
                        ? 'border-slate-800 bg-slate-900/90'
                        : 'border-slate-800 bg-slate-900/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h1 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                          {tab === 'amazon' ? (
                            <ShoppingBag className="w-4 h-4 text-orange-400" />
                          ) : (
                            <Store className="w-4 h-4 text-emerald-400" />
                          )}
                          {tab === 'amazon' ? 'Amazon FBA Research' : 'Shopify Live Products'}
                        </h1>

                        {tab === 'amazon' && (
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            US Marketplace · Live Intelligence
                          </span>
                        )}

                        {tab === 'amazon' && (
                          <button
                            type="button"
                            onClick={() => (isPro ? setTab('settings') : openUpgradeModal())}
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border transition-colors ${
                              isPro
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                : 'bg-slate-950 text-amber-300 border-amber-500/35 hover:bg-amber-500/15'
                            }`}
                          >
                            {isPro ? <Crown className="w-3 h-3 text-amber-400" /> : <ShieldCheck className="w-3 h-3 text-sky-400" />}
                            {isPro
                              ? isAdminUnlocked
                                ? 'Owner · Unlimited Free'
                                : 'Pro Unlimited Active'
                              : hasByokKey
                              ? 'Personal Key Active'
                              : 'Free Plan · First 5 Products Free'}
                          </button>
                        )}

                        {tab === 'shopify' && liveFeedMeta && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            <Wifi className="w-3 h-3" />
                            Live Store Intelligence · {shopifyCount} Products
                          </span>
                        )}
                      </div>

                      {tab === 'shopify' && (
                        <button
                          type="button"
                          onClick={handleRefreshLiveFeed}
                          disabled={refreshingLive}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshingLive ? 'animate-spin' : ''}`} />
                          {refreshingLive ? 'Syncing...' : 'Refresh Stores'}
                        </button>
                      )}
                    </div>

                    {/* Search / URL / ASIN Bar */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Link2 className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                        <input
                          type="text"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder={
                            tab === 'amazon'
                              ? activeAmazonProvider
                                ? `Search LIVE Amazon US by keyword (e.g. "kitchen gadgets", "pet toys") OR paste any ASIN (e.g. B0D1XD1ZV3)`
                                : 'Paste Amazon URL or ASIN (e.g. B0D1XD1ZV3) — add free ScraperAPI/RapidAPI key in Settings for live keyword search'
                              : 'Paste ANY Shopify store URL (e.g. https://tentree.com) for FREE /products.json import, or a product link'
                          }
                          className="w-full rounded-xl bg-slate-950 border border-slate-700/80 pl-9 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={fetchingUrl || (canFetchLive && !urlInput.trim())}
                        onClick={(e) => {
                          if (tab === 'amazon' && !canFetchLive) {
                            e.preventDefault();
                            openUpgradeModal(
                              'Fetch Live Product (real-time ScraperAPI pulls) is a Pro feature ($19/mo). Upgrade to Pro to unlock unlimited live fetching without limits!'
                            );
                            return;
                          }
                          handleFetchUrl(e as any);
                        }}
                        className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl disabled:opacity-50 text-xs sm:text-sm font-bold shrink-0 transition-colors ${
                          tab === 'shopify'
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            : canFetchLive
                            ? 'bg-orange-500 hover:bg-orange-400 text-slate-950'
                            : 'bg-slate-950 hover:bg-slate-800 border border-amber-500/45 text-amber-200'
                        }`}
                      >
                        {fetchingUrl ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : tab === 'amazon' && !canFetchLive ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <Search className="w-4 h-4" />
                        )}
                        <span>
                          {tab === 'shopify'
                            ? 'Import Free Store / Product'
                            : canFetchLive
                            ? 'Fetch Live Product / Search'
                            : 'Fetch Live Product'}
                        </span>
                        {tab === 'amazon' && !canFetchLive && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                            <Crown className="w-2.5 h-2.5" /> PRO
                          </span>
                        )}
                      </button>
                    </div>

                    {/* 1-Click Live Amazon Keyword Search Chips (Pro / BYOK only so Free users spend 0 credits) */}
                    {tab === 'amazon' && activeAmazonProvider && canFetchLive && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase">Quick Live Pull:</span>
                        {['kitchen gadgets', 'beauty skincare', 'pet toys', 'fitness gear', 'phone accessories'].map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            disabled={fetchingUrl}
                            onClick={() => handleQuickLiveAmazonSearch(kw)}
                            className="px-2.5 py-1 rounded-lg bg-slate-950/90 hover:bg-orange-500/20 border border-slate-800 hover:border-orange-500/40 text-[11px] font-medium text-slate-300 hover:text-orange-200 transition-colors"
                          >
                            + {kw}
                          </button>
                        ))}
                      </div>
                    )}

                    {fetchError && (
                      <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-xl p-2.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{fetchError}</span>
                      </div>
                    )}
                  </div>

                  {/* 2. Slim Collapsible Daily Winning Pick Spotlight Strip (Cleanly tucked below search) */}
                  {tab === 'amazon' && dailyPick && (
                    <ErrorBoundary sectionName="Daily Winning Pick">
                      <DailyWinningPickCard
                        dailyPick={dailyPick}
                        currency={currency}
                        rates={rates}
                        onInspect={handleInspectProduct}
                      />
                    </ErrorBoundary>
                  )}

                  {/* 3. Dedicated Category Sections Strip */}
                  <CategoryStrip
                    selected={selectedCategory}
                    counts={categoryCounts}
                    totalCount={sectionBaseProducts.length}
                    onSelect={setSelectedCategory}
                  />

                  {/* Search + Risk + Sort Filter Bar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setVisibleCount(24);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && tab === 'amazon' && activeAmazonProvider && searchQuery.trim()) {
                            e.preventDefault();
                            handleQuickLiveAmazonSearch(searchQuery.trim(), 1);
                          }
                        }}
                        placeholder={
                          tab === 'amazon' && activeAmazonProvider
                            ? 'Filter or press Enter to Search LIVE on Amazon.com...'
                            : `Search ${tab === 'amazon' ? 'Amazon' : 'Shopify'} products, brands, ASIN, category...`
                        }
                        className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    {tab === 'amazon' && activeAmazonProvider && searchQuery.trim().length >= 2 && (
                      <button
                        type="button"
                        disabled={fetchingUrl}
                        onClick={() => handleQuickLiveAmazonSearch(searchQuery.trim(), 1)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold shrink-0"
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
                      className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      <option value="all">All Risks</option>
                      <option value="LOW">Low Risk (Safe)</option>
                      <option value="MODERATE">Moderate Risk</option>
                      <option value="HIGH">High Risk</option>
                      <option value="CRITICAL">Critical Counterfeit</option>
                    </select>
                    <select
                      value={sortBy}
                      onChange={(e) => {
                        setSortBy(
                          e.target.value as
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
                        );
                        setVisibleCount(24);
                      }}
                      className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      <option value="default">Sort: Featured</option>
                      <option value="winning_score">Highest Winning Score (1–100)</option>
                      <option value="lowest_saturation">Lowest Saturation (Green First)</option>
                      <option value="monthly_sales">Highest Monthly Sales</option>
                      <option value="yearly_profit">Highest Yearly Net Profit</option>
                      <option value="unit_profit">Highest Unit Profit</option>
                      <option value="roi">Highest ROI %</option>
                      <option value="lowest_risk">Lowest Brand Risk</option>
                      <option value="price_asc">Price: Low → High</option>
                      <option value="price_desc">Price: High → Low</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setCompleteOnly((v) => !v);
                        setVisibleCount(24);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        completeOnly
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                      title="Show only products that already have real supplier cost + full Monthly/Yearly Net Profit"
                    >
                      {completeOnly ? '✓ Complete Profit Only' : 'Complete Profit Ready'}
                    </button>
                  </div>

                  {/* Advanced Winning Filters Row (Price Range, Min Winning Score, Low Competition, High Profit) */}
                  <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs">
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

                  {/* Helium 10 Xray-Style Niche KPI Summary Bar */}
                  <XraySummaryBar
                    products={filteredSectionProducts}
                    currency={currency}
                    rates={rates}
                  />

                  {/* Results Count + Helium 10 View Switcher (Cards vs Xray Table) */}
                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-slate-400 px-0.5">
                    <span>
                      Showing <strong className="text-white">{displayedProducts.length}</strong> of{' '}
                      <strong className="text-white">
                        {Math.max(filteredSectionProducts.length, fullSectionCount + lockedCatalogCount > 0 && !isPro ? fullSectionCount : filteredSectionProducts.length)}
                      </strong>{' '}
                      {tab === 'amazon' ? 'Amazon FBA' : 'Shopify Live'} product
                      {filteredSectionProducts.length === 1 ? '' : 's'}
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

                  {/* Product Grid with REAL Photos & REAL Verified Prices */}
                  {filteredSectionProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-3">
                      <p className="text-sm font-medium text-slate-300">No cached products matched this filter yet</p>
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        {tab === 'amazon' && activeAmazonProvider && searchQuery.trim() && (
                          <button
                            type="button"
                            disabled={fetchingUrl}
                            onClick={() => handleQuickLiveAmazonSearch(searchQuery.trim(), 1)}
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
                          <div className="space-y-3">
                            {displayedProducts.map((p) => (
                              <ProductCard
                                key={p.id}
                                product={p}
                                currency={currency}
                                rates={rates}
                                onSave={handleSaveProduct}
                                onToggleCompare={handleToggleCompare}
                                onInspect={handleInspectProduct}
                                onQuickCostUpdate={handleQuickCostUpdate}
                              />
                            ))}

                            {/* Cards #6 onwards → max 2 distinct blurred rows + ONE glass unlock card */}
                            {!isPro && (
                              <LockedProductCard
                                previews={lockedPreviews}
                                currency={currency}
                                totalLocked={(() => {
                                  // Curated catalogue size → clean marketing figure (331 → "330+")
                                  const n = Math.max(curatedCatalogCount || 0, serverTotals.total || 0, lockedCatalogCount || 0);
                                  return n > 20 ? Math.floor(n / 10) * 10 : n;
                                })()}
                                onUnlock={() =>
                                  openUpgradeModal(
                                    `Unlock all ${filteredSectionProducts.length + lockedCatalogCount}+ winning products — you are seeing the first ${FREE_CARDS_LIMIT} free cards.`
                                  )
                                }
                                onRedeem={() => setVipModalOpen(true)}
                              />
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
                        {displayedProducts.length < freeLimitedProducts.length && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((n) => n + 24)}
                            className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
                          >
                            Show More Loaded ({freeLimitedProducts.length - displayedProducts.length} remaining)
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
                  <TrendingStoresView
                    currency={currency}
                    rates={rates}
                    onSave={handleSaveProduct}
                    onToggleCompare={handleToggleCompare}
                    onInspect={handleInspectProduct}
                    onQuickCostUpdate={handleQuickCostUpdate}
                    onStoreImported={refreshAll}
                  />
                </ErrorBoundary>
              )}

              {/* ==================== BLACK BOX FINDER (Pro Feature — Locked on Free Plan) ==================== */}
              {tab === 'blackbox' && (
                <ErrorBoundary sectionName="Black Box Finder">
                  {isPro ? (
                    <BlackBoxFinderView
                      allProducts={allCatalog}
                      meta={meta}
                      currency={currency}
                      rates={rates}
                      onInspect={handleInspectProduct}
                      onSave={handleSaveProduct}
                      onToggleCompare={handleToggleCompare}
                    />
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
                          Unlock Helium 10-Style Black Box Finder
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                          Instantly filter all <strong className="text-white">{allCatalog.length} real Amazon &amp; Shopify products</strong> by Price Range, Minimum Winning Score (70+, 80+), Max Reviews (low competition), Minimum Monthly Revenue, and Category — plus unlimited Live ScraperAPI fetching and CSV/Excel Export.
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
                  <AnalyzerView
                    product={activeProduct}
                    meta={meta}
                    currency={currency}
                    onSave={handleSaveProduct}
                    onToggleCompare={handleToggleCompare}
                    onProductUpdated={(updated) => setActiveProduct(updated)}
                  />
                </ErrorBoundary>
              )}

              {/* ==================== COMPARE ==================== */}
              {tab === 'compare' && (
                <ErrorBoundary sectionName="Product Comparison">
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
                </ErrorBoundary>
              )}

              {/* ==================== SAVED ==================== */}
              {tab === 'saved' && (
                <ErrorBoundary sectionName="Saved Watchlist">
                  <SavedView
                    items={savedItems}
                    meta={meta}
                    currency={currency}
                    user={authUser}
                    isPro={isPro}
                    onInspect={handleInspectProduct}
                    onDelete={handleDeleteSaved}
                    onToggleCompare={handleToggleCompare}
                    onRequirePro={(reason) => openUpgradeModal(reason)}
                    onOpenAuth={() => {
                      setAuthModalMode('login');
                      setAuthModalOpen(true);
                    }}
                  />
                </ErrorBoundary>
              )}

              {/* ==================== SETTINGS & APK ==================== */}
              {tab === 'settings' && (
                <ErrorBoundary sectionName="Settings">
                  <SettingsView
                    meta={meta}
                    currency={currency}
                    onCurrencyChange={setCurrency}
                    onSettingsSaved={refreshAll}
                    onOwnerUnlocked={handleOwnerUnlocked}
                    onOwnerLocked={handleOwnerLocked}
                    onOpenVipAccess={() => setVipModalOpen(true)}
                    ownerSessionUnlocked={isAdminUnlocked}
                  />
                </ErrorBoundary>
              )}
            </>
          )}

          {/* Paddle-ready legal footer: Terms, Privacy, Refund, Contact (modal views) */}
          <Footer />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar — ONLY shown on narrow phones (<640px) */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-lg border-t border-slate-800 px-2 pt-1.5 safe-bottom">
        <div className="grid grid-cols-5 gap-1">
          {mobileNav.map(({ id, label, Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (id === 'amazon' || id === 'shopify') setSelectedCategory('all');
                }}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                  active ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold mt-0.5 truncate max-w-full">
                  {id === 'amazon' ? 'Amazon' : id === 'shopify' ? 'Shopify' : label}
                </span>
                {badge !== undefined && badge > 0 && (
                  <span className="absolute top-0.5 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-sky-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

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

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        meta={meta}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onOwnerUnlocked={handleOwnerUnlocked}
      />

      {/* Pricing Comparison & Lemon Squeezy Upgrade Modal */}
      <UpgradeModal
        open={upgradeModalOpen}
        reason={upgradeReason}
        user={authUser}
        effectivePlan={isPro ? 'pro' : 'free'}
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
      />
    </div>
  );
}
